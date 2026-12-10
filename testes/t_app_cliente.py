"""Vitrine Clássico (sem foto), tempos e último pedido por tipo (entrega até X, retirada até Y; servidor recusa depois),
endereço com mapa, barra inferior (Cardápio, Meus pedidos, Perfil), pedir de novo com o preço de hoje e endereços salvos.
Uso: python testes/t_app_cliente.py [pasta-para-prints]"""
import os, sys, time, socket, tempfile, subprocess, datetime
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
# horário de hoje que fecha daqui a 15 minutos (no fuso de São Paulo)
agora = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))
fim = (agora + datetime.timedelta(minutes=15)).strftime("%H:%M"); ini = (agora - datetime.timedelta(hours=3)).strftime("%H:%M")
if fim < ini: ini = "00:00"
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        semana = [[{"ini": ini, "fim": fim}]] * 7
        r = api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"horarioAuto": True, "semana": semana, "fuso": "America/Sao_Paulo", "ultimoPedido": {"entrega": 30, "retirada": 5},
            "endereco": "Rua Coronel Virgílio Nogueira, 147", "vitrine": {"layout": "classico"}}})
        ok(r.ok, "lojista: último pedido de entrega 30 min e retirada 5 min antes de fechar, vitrine Clássico")
        pub = api.get(base + "/api/publico/lojas/bella-massa").json()
        ok(pub["limites"] and pub["limites"]["fecha"] == fim and pub["vitrine"]["layout"] == "classico", f"vitrine recebe os limites do dia ({pub['limites']})")
        itens = [i for c in pub["categorias"] for i in c["itens"]]; simples = next(i for i in itens if not i.get("grupos") and not i.get("variacoes") and not i.get("tamanhos"))
        bairro = pub["areas"][0]["bairro"]
        corpo = {"itens": [{"id": simples["id"], "qtd": 9}], "bairro": bairro, "endereco": "Rua das Flores, 123", "nome": "Paula", "whatsapp": "85999990077", "pagamento": "Pix", "avisoWhatsapp": False}
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={**corpo, "tipo": "entrega"})
        ok(r.status == 409 and "vão até" in r.json().get("erro", r.text()) and "retirar" in r.text(), "entrega recusada depois do limite, com a dica de retirar")
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={**corpo, "tipo": "retirada"})
        ok(r.status == 201, "retirada ainda aceita (limite de 5 min)")
        # repetir com o preço de hoje
        q2 = api.post(base + "/api/publico/lojas/bella-massa/repetir", data={"itens": [{"id": simples["id"], "qtd": 2}, {"id": "nao-existe", "qtd": 1, "nome": "Sumiu"}]}).json()
        ok(len(q2["itens"]) == 1 and q2["itens"][0]["total"] == simples["preco"] * 2 and q2["faltando"] == ["Sumiu"], "pedir de novo recalcula o preço e avisa o que saiu do cardápio")
        # tela do cliente
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR"); v = cel.new_page(); v.on("pageerror", lambda er: erros.append(str(er)))
        v.goto(base + "/loja/bella-massa"); v.wait_for_selector(".item.classico")
        ok(v.locator(".item.classico .foto").count() == 0 and v.locator(".item.classico .ingr").count() >= 1, "Clássico: lista só de texto, ingredientes em maiúsculas")
        t = v.inner_text(".loja-topo, header, body")
        ok("Entrega ~" in t and "pedidos até" in t and "Retirada ~" in t and "Rua Coronel Virgílio Nogueira" in t, "topo mostra tempos, último pedido e endereço com mapa")
        ok(v.locator(".barra-app button").count() == 3, "barra inferior: Cardápio, Meus pedidos e Perfil")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vitrine-classico.png"))
        # faz um pedido pela tela (retirada) para aparecer em Meus pedidos
        v.click(f'[data-item="{simples["id"]}"]'); v.wait_for_selector(".fundo-janela")
        for _ in range(8): v.click("#mais")
        v.click("#adicionar")
        v.wait_for_timeout(300); v.click("#abrirSacola"); v.wait_for_selector(".fundo-janela")
        if v.locator('[data-tipo="retirada"]').count(): v.click('[data-tipo="retirada"]')
        v.fill("#nome", "Paula Lima"); v.fill("#zap", "85999990077"); v.wait_for_timeout(200)
        v.click("#finalizar")
        v.wait_for_timeout(1500)
        pedido_feito = "pedido=" in v.url
        ok(pedido_feito and v.locator(".barra-app").count() == 1, "pedido feito pela tela; a barra continua no acompanhamento")
        v.click('[data-app="pedidos"]'); v.wait_for_selector(".mp-card")
        ok("Pedido nº" in v.inner_text(".mp-card") and v.locator("[data-mprep]").count() >= 1, "Meus pedidos lista o pedido com 'Acompanhar' e 'Pedir de novo'")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "meus-pedidos.png"))
        v.click("[data-mprep] >> nth=0"); v.wait_for_timeout(1500)
        ok("pedido=" not in v.url and v.evaluate("JSON.parse(localStorage.getItem('2kclick.sacola.bella-massa') || '[]').length") >= 1, "pedir de novo põe os itens na sacola")
        v.keyboard.press("Escape"); v.wait_for_timeout(200)
        v.click('[data-app="perfil"]'); v.wait_for_selector("#pfNome")
        ok(v.input_value("#pfNome") == "Paula Lima" and v.input_value("#pfZap") == "85999990077", "Perfil já vem com nome e WhatsApp")
        v.fill("#pfNome", "Paula L."); v.click("#pfOk"); v.wait_for_timeout(200)
        ok(v.evaluate("JSON.parse(localStorage.getItem('2kclick.cliente')).nome") == "Paula L.", "Perfil salva os dados")
        if SAIDA: v.click('[data-app="perfil"]'); v.wait_for_selector("#pfNome"); v.screenshot(path=os.path.join(SAIDA, "perfil.png")) if SAIDA else None
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S):\n" + "\n".join(erros)))
sys.exit(1 if erros else 0)
