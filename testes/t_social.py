"""Social na vitrine: curtir, salvar, comentar, enviar para amigo e compartilhar o produto; painel de engajamento
com ranking, moderação (aprovar, ocultar, responder) e configuração; prévia do link do produto.
Uso: python testes/t_social.py [pasta-para-prints]"""
import os, sys, json, time, socket, tempfile, subprocess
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
A1, A2 = "aparelhoTeste000000001", "aparelhoTeste000000002"
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True})
        pub = api.get(base + "/api/publico/lojas/bella-massa").json()
        ok(pub.get("social") == {"comentarios": True, "moderar": False}, "vitrine recebe o social ligado por padrão")
        itens = [i for c in pub["categorias"] for i in c["itens"]]; simples = [i for i in itens if not i.get("grupos") and not i.get("variacoes") and not i.get("tamanhos")]
        itens = simples + [i for i in itens if i not in simples]; it1, it2 = itens[0]["id"], itens[1]["id"]
        P = lambda caminho, corpo: api.post(base + f"/api/publico/lojas/bella-massa/itens/{caminho}", data=corpo)
        # curtir / descurtir / dois aparelhos
        r = P(f"{it1}/curtir", {"cliente": A1, "valor": True}).json(); ok(r["total"] == 1 and r["marcado"], "curtiu (1)")
        ok(P(f"{it1}/curtir", {"cliente": A1, "valor": True}).json()["total"] == 1, "curtir de novo no mesmo aparelho não soma")
        ok(P(f"{it1}/curtir", {"cliente": A2, "valor": True}).json()["total"] == 2, "outro aparelho soma (2)")
        ok(P(f"{it1}/curtir", {"cliente": A2, "valor": False}).json()["total"] == 1, "descurtir tira (1)")
        ok(P(f"{it1}/curtir", {"cliente": "x", "valor": True}).status == 400, "aparelho inválido é recusado")
        ok(P("nao-existe/curtir", {"cliente": A1, "valor": True}).status == 404, "produto inexistente é recusado")
        P(f"{it2}/salvar", {"cliente": A1, "valor": True})
        for t, c in [("visto", ""), ("visto", ""), ("visto", ""), ("compartilhado", "sistema"), ("enviado", "whatsapp")]: P(f"{it1}/evento", {"cliente": A1, "tipo": t, "canal": c})
        ok(P(f"{it1}/evento", {"tipo": "hack"}).status == 400, "evento desconhecido é recusado")
        s = api.get(base + f"/api/publico/lojas/bella-massa/social?cliente={A1}").json()
        ok(s["ativo"] and s["itens"][it1]["curtidas"] == 1 and s["itens"][it1]["curtiu"] and s["itens"][it2]["salvou"], "contagens da vitrine com o que este aparelho curtiu e salvou")
        # comentários
        r = P(f"{it1}/comentarios", {"cliente": A1, "nome": "Ana", "texto": "Melhor pizza da cidade!"}); ok(r.status == 201 and r.json()["situacao"] == "publicado", "comentário publicado na hora")
        for ruim in ["chama no 85 99999-0000", "veja www.golpe.com", "segue @perfil_x", "https://x.co/a"]:
            ok(P(f"{it1}/comentarios", {"cliente": A1, "nome": "Ana", "texto": ruim}).status == 400, f"recusa link/telefone/@: {ruim}")
        ok(P(f"{it1}/comentarios", {"cliente": A1, "nome": "A", "texto": "oi"}).status == 400, "nome curto é recusado")
        c = api.get(base + f"/api/publico/lojas/bella-massa/itens/{it1}/comentarios").json()["comentarios"]
        ok(len(c) == 1 and c[0]["nome"] == "Ana" and "cliente" not in c[0], "lista pública sem o código do aparelho")
        # painel: moderação ligada
        api.patch(base + "/api/painel/loja" + q, data={"config": {"social": {"ativo": True, "comentarios": True, "moderar": True}}})
        r = P(f"{it1}/comentarios", {"cliente": A2, "nome": "Bruno", "texto": "Chegou quentinha, recomendo"}).json(); ok(r["situacao"] == "pendente", "com aprovação ligada, o comentário fica pendente")
        ok(len(api.get(base + f"/api/publico/lojas/bella-massa/itens/{it1}/comentarios").json()["comentarios"]) == 1, "pendente não aparece para os outros")
        ok(any(x.get("pendente") for x in api.get(base + f"/api/publico/lojas/bella-massa/itens/{it1}/comentarios?cliente={A2}").json()["comentarios"]), "quem comentou vê o seu como aguardando")
        # pedido com o produto para a conversão
        corpo = {"itens": [{"id": it1, "qtd": 9}], "tipo": "retirada", "nome": "Ana", "whatsapp": "85999990077", "pagamento": "Pix", "avisoWhatsapp": False}
        rp = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data=corpo)
        if not rp.ok: print("pedido:", rp.text())
        hoje = time.strftime("%Y-%m-%d")
        de, ate = hoje + "T00:00:00-03:00", time.strftime("%Y-%m-%d", time.localtime(time.time() + 86400)) + "T00:00:00-03:00"
        e = api.get(base + f"/api/painel/social{q}&de={de}&ate={ate}").json()
        x = next(i for i in e["itens"] if i["id"] == it1)
        ok(x["vistos"] == 3 and x["curtidas"] == 1 and x["compartilhados"] == 1 and x["enviados"] == 1 and x["comentarios"] == 2, "painel: vistos, curtidas, compartilhados, enviados e comentários do produto")
        ok(rp.ok and x["pedidos"] == 1 and x["conversao"] == 33.3, "painel: pedidos e conversão (1 de 3 visualizações)")
        ok(e["itens"][0]["id"] == it1 and e["totais"]["pendentes"] == 1 and e["canais"].get("whatsapp") == 1, "produto mais engajado primeiro, pendentes e canais")
        pend = next(cm for cm in e["comentarios"] if cm["situacao"] == "pendente")
        api.patch(base + f"/api/painel/comentarios/{pend['id']}{q}", data={"situacao": "publicado", "resposta": "Obrigado, Bruno! Volte sempre."})
        c = api.get(base + f"/api/publico/lojas/bella-massa/itens/{it1}/comentarios").json()["comentarios"]
        ok(len(c) == 2 and c[0]["resposta"] == "Obrigado, Bruno! Volte sempre.", "aprovado e respondido aparece com a resposta da loja")
        ana = next(cm for cm in e["comentarios"] if cm["nome"] == "Ana")
        api.patch(base + f"/api/painel/comentarios/{ana['id']}{q}", data={"situacao": "oculto"})
        ok(len(api.get(base + f"/api/publico/lojas/bella-massa/itens/{it1}/comentarios").json()["comentarios"]) == 1, "ocultar tira da vitrine")
        # prévia do link do produto
        html = urllib_html = api.get(base + f"/loja/bella-massa?item={it1}").text()
        ok(f'?item={it1}' in html and itens[0]["nome"] in html and 'og:type" content="product"' in html, "link do produto tem prévia com nome e foto do produto")
        # vitrine na tela
        pg = ctx.new_page(); pg.on("pageerror", lambda er: erros.append(str(er)))
        pg.add_init_script(f"localStorage.setItem('2kclick.aparelho', '{A1}')")
        pg.goto(base + "/loja/bella-massa"); pg.wait_for_selector(".item")
        ok(pg.locator("#salvos .destaque").count() == 1, "linha 'Salvos por você' com o produto salvo")
        ok(pg.locator(f'[data-item="{it1}"].item .soc-mini').count() == 1, "cartão mostra curtidas e comentários")
        pg.click(f'[data-item="{it1}"].item'); pg.wait_for_selector("#socBarra .soc-bt")
        ok(pg.locator("#socCurtir.on").count() == 1, "na janela do produto o coração já vem marcado")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "social-produto.png"))
        pg.click("#socCurtir"); pg.wait_for_timeout(400)
        ok(pg.locator("#socCurtir.on").count() == 0 and api.get(base + f"/api/publico/lojas/bella-massa/social?cliente={A1}").json()["itens"][it1]["curtidas"] == 0, "descurtir pela tela")
        pg.click("#socComentar"); pg.wait_for_selector("#socForm")
        pg.fill("#socNome", "Carla"); pg.fill("#socTexto", "Massa fininha perfeita"); pg.click("#socForm button"); pg.wait_for_timeout(500)
        ok("aguardando a loja aprovar" in pg.inner_text("#socComent"), "comentar pela tela (aguardando aprovação)")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "social-comentarios.png"))
        pg.evaluate("() => { window.__abertos = []; window.open = u => window.__abertos.push(u); }")
        pg.click("#socEnviar"); ok("wa.me" in (pg.evaluate("window.__abertos")[0] if pg.evaluate("window.__abertos.length") else "") and f"item%3D{it1}" in pg.evaluate("window.__abertos")[0], "enviar para amigo abre o WhatsApp com o link do produto")
        pg.click("#socSalvar"); pg.wait_for_timeout(400)
        ok(pg.locator("#salvos .destaque").count() == 2, "salvar pela tela entra na linha de salvos")
        # painel do lojista na tela
        pl = ctx.new_page(); pl.on("pageerror", lambda er: erros.append(str(er)))
        pl.goto(base + f"/painel{q}#relatorios"); pl.wait_for_selector('[data-vista="engajamento"]'); pl.click('[data-vista="engajamento"]'); pl.wait_for_selector(".eng-item")
        t = pl.inner_text("#rel")
        ok("Produtos de que os clientes mais gostam" in t and "Carla" in t and "Aprovar" in t, "painel › Relatórios › Curtidas e comentários")
        if SAIDA: pl.screenshot(path=os.path.join(SAIDA, "social-painel.png"), full_page=True)
        pl.click('[data-soc="ativo"]'); pl.wait_for_timeout(600)
        ok(api.get(base + "/api/publico/lojas/bella-massa").json().get("social") is None and api.post(base + f"/api/publico/lojas/bella-massa/itens/{it1}/curtir", data={"cliente": A1, "valor": True}).status == 403, "desligar no painel tira da vitrine e recusa curtidas")
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S):\n" + "\n".join(erros)))
sys.exit(1 if erros else 0)
