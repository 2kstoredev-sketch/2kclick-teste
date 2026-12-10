"""Painel do lojista › Visão geral (estilo dashboard): vendas de hoje, pedidos, ticket, tipos, cancelados, gráfico por hora,
formas de pagamento, mais pedidos, últimos pedidos, fidelidade e filtros de período.
Uso: python testes/t_visao.py [pasta-para-prints]"""
import os, sys, time, socket, tempfile, subprocess
from playwright.sync_api import sync_playwright
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SAIDA = sys.argv[1] if len(sys.argv) > 1 else None
erros = []
def ok(c, t):
    print(("OK   " if c else "FALHA"), t, flush=True)
    if not c: erros.append(t)
def livre():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p
tmp = tempfile.mkdtemp()
amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(livre()), "BACKUP_HORAS": ""}
node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); node("servidor/semear.js")
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1366, "height": 900}, locale="pt-BR"); api = ctx.request
        api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"})
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        lb = next(l for l in lojas if l["slug"] == "mercadinho-bom-preco"); q = f"?loja={lb['id']}"
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"fidelidade": {"ativo": True, "modo": "pontos", "cada": 1000, "meta": 50, "pct": 10}}})
        pub = api.get(base + "/api/publico/lojas/mercadinho-bom-preco").json(); bairro = pub["areas"][0]["bairro"]
        def pedir(itens, tipo="entrega", pag="Pix", nome="Ana Lima", zap="85999990001"):
            c = {"itens": itens, "tipo": tipo, "nome": nome, "whatsapp": zap, "pagamento": pag, "avisoWhatsapp": False}
            if tipo == "entrega": c.update({"bairro": bairro, "endereco": "Rua A, 10"})
            r = api.post(base + "/api/publico/lojas/mercadinho-bom-preco/pedidos", data=c); assert r.status == 201, r.text(); return r.json()
        a = pedir([{"id": "i1", "qtd": 2}])                                     # 2 × 26,90 = 53,80 + taxa
        b = pedir([{"id": "i6", "qtd": 1}, {"id": "i8", "qtd": 3}], "retirada", "Dinheiro", "Bruno", "85999990002")
        c = pedir([{"id": "i8", "qtd": 4}], "retirada", "Cartão de crédito", "Carla", "85999990003")
        api.post(base + f"/api/painel/pedidos/{c['numero']}/status" + q, data={"status": "cancelado", "motivo": "Teste"})
        pg = ctx.new_page(); pg.on("pageerror", lambda e: erros.append(str(e)))
        pg.goto(base + "/painel" + q + "#visao"); pg.wait_for_selector(".pm-grade", timeout=10000); pg.wait_for_timeout(1500)
        t = pg.inner_text("#visaoArea").replace("\xa0", " ")
        ok(pg.locator('#abas [data-aba="visao"]').count() == 1 and "Visão geral" in pg.inner_text("#abas"), "aba Visão geral no painel")
        # A demonstração também cria pedidos de hoje (conforme a hora): soma tudo o que é de hoje .
        # o painel conta o dia no fuso da loja (Fortaleza, UTC-3)
        import datetime as _dt
        diaLoja = lambda iso: (_dt.datetime.fromisoformat(iso.replace("Z", "+00:00")) - _dt.timedelta(hours=3)).date()
        hoje = (_dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(hours=3)).date()
        deHoje = [x for x in api.get(base + "/api/painel/pedidos" + q).json() if diaLoja(x["criado"]) == hoje]
        validos = [x for x in deHoje if x["status"] != "cancelado"]; canc = len(deHoje) - len(validos)
        ok(f"R$ {sum(x['total'] for x in validos) / 100:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") in t, "vendas de hoje (sem o cancelado)")
        ok(f"Pedidos\n{len(validos)}" in t and f"Cancelados\n{canc}" in t and canc >= 1, "pedidos e cancelados")
        ok("Entrega" in t and "Retirada" in t, "tipos de pedido com %")
        ok("Programa de fidelidade" in pg.inner_text(".pm-destaque") and "1 ponto a cada" in pg.inner_text(".pm-destaque").replace("\xa0", " "), "cartão da fidelidade por pontos")
        ok("Arroz" in pg.inner_text(".pm-ranking") and "Bruno" in pg.inner_text(".pm-atividade"), "mais pedidos e últimos pedidos")
        ok(pg.locator(".pm-rosca li").count() == 2 and pg.locator(".pm-linha .pm-atual").count() == 1, "rosca de pagamentos e gráfico por hora")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "painel-visao.png"), full_page=True)
        pg.click('[data-vper="7"]'); pg.wait_for_timeout(1500)
        ok("Últimos 7 dias" in pg.inner_text("#visaoArea") and "Vendas por dia" in pg.inner_text("#visaoArea"), "filtro 7 dias: gráfico por dia")
        pg.evaluate("KC.visual({tema:'claro'})"); pg.click('[data-vper="hoje"]'); pg.wait_for_timeout(1500)
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "painel-visao-claro.png"))
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", device_scale_factor=2, storage_state=ctx.storage_state())
        pc = cel.new_page(); pc.on("pageerror", lambda e: erros.append(str(e))); pc.goto(base + "/painel" + q + "#visao"); pc.wait_for_selector(".pm-grade"); pc.wait_for_timeout(1500)
        if SAIDA: pc.screenshot(path=os.path.join(SAIDA, "painel-visao-cel.png"), full_page=True)
        ok(len(erros) == 0, "sem erros: " + "; ".join(erros[:3]))
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S)"))
sys.exit(1 if erros else 0)
