"""Totem de autoatendimento no balcão: configurar no painel, tela inicial, comer aqui/levar, cardápio, sacola, sugestão,
nome no teclado da tela, Pix com QR, senha, volta sozinho para o início, pedido no painel como Totem e PIN para sair.
Uso: python testes/t_totem.py [pasta-para-prints]"""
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
def foto(pg, n):
    if SAIDA: os.makedirs(SAIDA, exist_ok=True); pg.screenshot(path=os.path.join(SAIDA, n + ".png"))
tmp = tempfile.mkdtemp()
amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(livre()), "BACKUP_HORAS": "", "FOTOS": os.path.join(tmp, "fotos")}
node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); node("servidor/semear.js"); node("servidor/semear.js", "--demos")
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        loja = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={loja['id']}"
        pix = {"tipo": "E-mail", "chave": "pix@bellamassa.com.br", "titular": "Bella Massa", "banco": "Banco"}
        r = api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"pix": pix, "totem": {"ativo": True, "pin": "1234", "descanso": 20, "imprimir": True}}})
        cfg = r.json()["config"]["totem"]
        ok(r.ok and cfg["ativo"] and len(cfg["token"]) >= 16 and cfg["pin"] == "1234", "painel liga o totem e gera o link")
        ok(api.patch(base + "/api/painel/loja" + q, data={"config": {"totem": {"ativo": True, "pix": False, "caixa": False}}}).status == 400, "totem sem forma de pagamento é recusado")
        ok(api.patch(base + "/api/painel/loja" + q, data={"config": {"totem": {"ativo": True, "pin": "12"}}}).status == 400, "PIN curto é recusado")
        tk = cfg["token"]
        pub = api.get(base + f"/api/publico/totem/{tk}").json()
        ok(pub["slug"] == "bella-massa" and pub["pix"] and pub["caixa"] and pub["temPin"] and "pin" not in pub and "token" not in pub, "dados públicos do totem sem PIN nem código")
        ok(api.get(base + "/api/publico/totem/codigo-que-nao-existe-123").status == 404, "link de totem inválido")
        ok(api.post(base + f"/api/publico/totem/{tk}/pin", data={"pin": "9999"}).status == 403 and api.post(base + f"/api/publico/totem/{tk}/pin", data={"pin": "1234"}).ok, "PIN para sair")
        ok("kc-totem" not in api.get(base + "/loja/bella-massa").text() and "kc-totem" in api.get(base + f"/totem/{tk}").text(), "página do totem")
        # Muitos pedidos seguidos no mesmo aparelho (totem): não cai no limite da vitrine.
        st = [api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={"itens": [{"id": "i5", "qtd": 1}], "totemToken": tk, "nome": "Cliente " + str(n), "consumo": "levar", "pagamento": "Pagar no caixa"}).status for n in range(14)]
        ok(all(s == 201 for s in st), "14 pedidos seguidos no totem (sem o limite da vitrine)")
        ok(api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={"itens": [{"id": "i5", "qtd": 1}], "totemToken": tk, "nome": "Ana", "pagamento": "Dinheiro"}).status == 400, "forma de pagamento fora do totem é recusada")
        ok(api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={"itens": [{"id": "i5", "qtd": 1}], "totemToken": "x" * 20, "nome": "Ana", "pagamento": "Pix"}).status == 403, "código de totem errado não pede")
        peds = api.get(base + "/api/painel/pedidos" + q).json()
        p0 = next(x for x in peds if x["cliente"] == "Cliente 0")
        ok(p0["origem"] == "totem" and p0["tipo"] == "retirada" and "PARA LEVAR" in p0["obs"] and p0["pagamento"] == "Pagar no caixa" and p0["status"] == "novo", "pedido do totem no painel: origem Totem, para levar, pagar no caixa")

        # ---------- Tela do totem ----------
        pg = ctx.new_page(); errosJs = []; pg.on("pageerror", lambda e: errosJs.append(str(e)))
        pg.emulate_media(media="screen")
        pg.goto(base + f"/totem/{tk}"); pg.wait_for_selector(".totem-descanso"); time.sleep(0.6)
        foto(pg, "totem1-inicio")
        ok(pg.is_visible("#ttComecar") and pg.locator(".td-caixa h1").inner_text() == "Pizzaria Bella Massa", "tela inicial com logo, nome e Toque para começar")
        pg.click("#ttComecar", force=True); pg.wait_for_selector(".totem-consumo"); foto(pg, "totem2-consumo")
        pg.click("[data-consumo=aqui]"); pg.wait_for_selector(".card-g"); time.sleep(0.4)
        ok(pg.locator("#totemTela").is_hidden() and pg.is_visible(".abas") and pg.evaluate("getComputedStyle(document.querySelector('.abas')).position") == "fixed", "cardápio em grade com categorias na lateral")
        ok(pg.locator(".barra-app, .zap-flutua, .nota-loja").count() == 0 or not pg.locator(".zap-flutua").is_visible(), "sem WhatsApp, avaliações e menu do app no totem")
        foto(pg, "totem3-cardapio")
        # item simples pelo "+", depois a sacola
        # pizza com escolha: abre o item e adiciona
        pg.locator("section:has(h2:text-is('Bebidas')) .card-g").first.click(); pg.wait_for_selector("#adicionar")
        foto(pg, "totem3b-item"); pg.click("#adicionar"); time.sleep(0.4)
        pg.wait_for_selector("#abrirSacola"); pg.click("#abrirSacola"); pg.wait_for_selector(".totem-checkout")
        foto(pg, "totem4-sacola")
        ok(pg.locator(".tt-linha").count() >= 1 and "Comer aqui" in pg.inner_text(".totem-checkout h2"), "sacola do totem com o item e 'Comer aqui'")
        antes = pg.inner_text(".tt-total b"); pg.locator("[data-mais]").first.click(); time.sleep(0.2)
        ok(pg.inner_text(".tt-total b") != antes and pg.locator(".tt-qtd b").first.inner_text() == "2", "botão + soma a quantidade e o total")
        pg.click("#ttAvancar")
        if pg.locator(".tt-sug").count():
            foto(pg, "totem5-sugestao"); ok(pg.locator("[data-sug]").count() >= 1, "sugestão de acompanhamento")
            pg.locator("[data-sug]").first.click(); time.sleep(0.2)
            ok("na sacola" in pg.locator("[data-sug]").first.inner_text(), "sugestão entra na sacola com um toque")
            pg.click("#ttAvancar")
        pg.wait_for_selector(".tt-teclado")
        for k in "ANA": pg.click(f"[data-tecla='{k}']")
        pg.click("[data-tecla=' ']"); pg.click("[data-tecla='L']"); pg.click("[data-tecla='⌫']")
        ok(pg.input_value("#ttNome") == "Ana " and not pg.is_disabled("#ttAvancar"), "nome pelo teclado da tela (maiúscula só no começo, apagar)")
        foto(pg, "totem6-nome")
        pg.click("#ttAvancar"); pg.wait_for_selector("[data-pagar]"); foto(pg, "totem7-pagar")
        ok(pg.locator("[data-pagar]").count() == 2, "Pix na tela ou pagar no caixa")
        pg.click("[data-pagar=Pix]"); pg.wait_for_selector(".totem-fim"); time.sleep(0.8)
        foto(pg, "totem8-senha")
        senha = pg.inner_text(".tf-senha b")
        ok(senha.isdigit() and pg.is_visible(".tf-pix img") and "Comer aqui" in pg.inner_text(".tf-senha"), "senha grande, QR do Pix com o valor e 'Comer aqui'")
        ok(pg.locator(".ticket-totem .tk-n").inner_text() == senha, "comprovante para imprimir com a senha")
        peds = api.get(base + "/api/painel/pedidos" + q).json(); pa = next(x for x in peds if str(x["numero"]) == senha)
        ok(pa["cliente"] == "Ana" and pa["origem"] == "totem" and pa["pagamento"] == "Pix" and "COMER AQUI" in pa["obs"], "pedido da Ana no painel: Totem, Pix, comer aqui")
        pg.click("#ttNovo"); pg.wait_for_selector(".totem-descanso")
        ok(pg.evaluate("localStorage.getItem('2kclick.sacola.bella-massa.totem')") == "[]", "novo pedido: volta ao início com a sacola vazia")
        # Abandonado no meio: pergunta se ainda está aí e recomeça.
        pg.click("#ttComecar", force=True); pg.click("[data-consumo=levar]"); pg.wait_for_selector(".card-g")
        pg.locator("section:has(h2:text-is('Bebidas')) .card-g").first.click(); pg.wait_for_selector("#adicionar"); pg.click("#adicionar"); time.sleep(0.3)
        time.sleep(21.5); ok(pg.is_visible(".totem-ainda"), "parado: 'Ainda está aí?' com contagem")
        foto(pg, "totem9-ainda")
        pg.click("#ttRecomecar"); pg.wait_for_selector(".totem-descanso")
        ok(pg.evaluate("localStorage.getItem('2kclick.sacola.bella-massa.totem')") == "[]", "recomeçar zera a sacola")
        # Área do responsável: 5 toques no canto e PIN
        for _ in range(5): pg.click(".totem-canto", force=True)
        pg.wait_for_selector("#ttPinIn"); ok(True, "5 toques no canto abrem a área do responsável")
        pg.fill("#ttPinIn", "0000"); pg.click("#ttRecarregar"); time.sleep(0.4)
        ok("PIN incorreto" in pg.inner_text("body"), "PIN errado não sai")
        # celular/tablet em pé
        tb = ctx.new_page(); tb.set_viewport_size({"width": 800, "height": 1280}); tb.goto(base + f"/totem/{tk}"); tb.wait_for_selector(".totem-descanso"); tb.click("#ttComecar", force=True); tb.click("[data-consumo=aqui]"); tb.wait_for_selector(".card-g"); time.sleep(0.4)
        foto(tb, "totem10-tablet")
        ok(tb.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "tablet em pé sem rolagem para o lado")
        # painel mostra o cartão do totem com o link
        pn = ctx.new_page(); pn.goto(base + "/painel" + q); pn.wait_for_selector("text=Minha loja", timeout=15000)
        ok(not errosJs, "sem erros de JavaScript no totem: " + "; ".join(errosJs[:3]))
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO CERTO" if not erros else f"{len(erros)} FALHA(S): " + "; ".join(erros)))
sys.exit(1 if erros else 0)
