"""Vitrine que vende mais: preço De/Por com %, selos, Mais pedidos automático, "+" rápido, cupom pelo link, faixas de aviso
e de loja fechada, fidelidade por pontos, avaliações públicas (pedido e entrega) com resposta da loja, busca de sabores,
menu de categorias, botão de dúvidas no WhatsApp e app instalável da loja.
Uso: python testes/t_vitrine_vendas.py [pasta-para-prints]"""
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
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        painel = api.get(base + "/api/painel/loja" + q).json()
        r = api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "pedidoMinimo": 1000,
            "cupons": [{"codigo": "PRIMEIRO", "tipo": "pct", "valor": 10}],
            "config": {"horarioAuto": False, "fidelidade": {"ativo": True, "modo": "pontos", "cada": 1000, "meta": 10, "pct": 15},
                       "vitrine": {"layout": "lista", "aviso": "Entrega grátis no Centro hoje · Pix na entrega", "maisPedidos": True, "avaliacoes": True, "zap": True}}})
        ok(r.ok, "lojista: fidelidade por pontos (1 a cada R$ 10, meta 10, 15%), faixa de aviso e cupom PRIMEIRO")
        cfg = api.get(base + "/api/painel/loja" + q).json()["config"]
        ok(cfg["fidelidade"]["modo"] == "pontos" and cfg["fidelidade"]["meta"] == 10 and cfg["vitrine"]["aviso"].startswith("Entrega"), "configuração gravada")
        # produto com preço De, selos e serve
        cat_beb = next(c for c in painel["categorias"] if any(i["id"] == "i5" for i in c["itens"]))
        refri = next(i for i in cat_beb["itens"] if i["id"] == "i5")
        corpo = {"nome": refri["nome"], "desc": refri.get("desc", ""), "preco": 1400, "precoDe": 1990, "selos": ["gelada", "novidade", "xyz"], "serve": 4}
        r = api.put(base + f"/api/painel/itens/{cat_beb['id']}/i5" + q, data=corpo)
        ok(r.ok, "item com preço De R$ 19,90, selos e 'serve 4'")
        r = api.put(base + f"/api/painel/itens/{cat_beb['id']}/i5" + q, data={**corpo, "precoDe": 1000})
        ok(r.status == 400 and "maior" in r.text(), "preço De menor que o de agora é recusado")
        # mais sabores com ingredientes (busca aparece acima de 8 opções)
        G = painel["grupos"]["sabores"]
        extras = ["Bacon", "Milho", "Atum", "Palmito", "Nordestina", "Carne do sol"]
        ops = [*G["opcoes"], *[{"nome": n, "preco": 0} for n in extras]]
        ops[0] = {**ops[0], "desc": "Molho, mussarela, calabresa e cebola"}
        r = api.put(base + "/api/painel/grupos/sabores" + q, data={**G, "opcoes": ops})
        ok(r.ok and api.get(base + "/api/painel/loja" + q).json()["grupos"]["sabores"]["opcoes"][0].get("desc", "").startswith("Molho"), "sabor com ingredientes gravado")
        # pedidos para montar "Mais pedidos", fidelidade e avaliações
        pub0 = api.get(base + "/api/publico/lojas/bella-massa").json(); bairro = pub0["areas"][0]["bairro"]
        def pedir(itens, zap="85999990123", nome="Marcos Silva"):
            r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={"itens": itens, "tipo": "entrega", "bairro": bairro, "endereco": "Rua das Flores, 10",
                "nome": nome, "whatsapp": zap, "pagamento": "Pix", "avisoWhatsapp": False})
            assert r.status == 201, r.text(); return r.json()
        feitos = [pedir([{"id": "i5", "qtd": 3}]), pedir([{"id": "i5", "qtd": 2}, {"id": "i6", "qtd": 1}]), pedir([{"id": "i6", "qtd": 2}, {"id": "i5", "qtd": 1}])]
        for f in feitos:
            for st in ("preparo", "saiu", "entregue"): api.post(base + f"/api/painel/pedidos/{f['numero']}/status" + q, data={"status": st})
        sel = api.get(base + "/api/publico/lojas/bella-massa/selos?whatsapp=85999990123").json()
        # subtotais: 4200 → 4 pts; 3400 → 3; 2600 → 2  = 9
        ok(sel["modo"] == "pontos" and sel["selos"] == 9 and sel["meta"] == 10 and sel["cada"] == 1000, f"fidelidade por pontos soma 9 pontos dos 3 pedidos ({sel})")
        r = api.post(base + f"/api/publico/pedidos/{feitos[0]['token']}/avaliacao", data={"nota": 5, "notaEntrega": 4, "comentario": "Pizza quentinha, chegou rápido!"})
        ok(r.ok and r.json()["notaEntrega"] == 4, "cliente avalia o pedido (5) e a entrega (4)")
        api.post(base + f"/api/publico/pedidos/{feitos[1]['token']}/avaliacao", data={"nota": 3, "comentario": "Demorou um pouco."})
        r = api.post(base + f"/api/painel/avaliacoes/{feitos[1]['numero']}/resposta" + q, data={"texto": "Poxa, Marcos! Já ajustamos a cozinha. Obrigado!"})
        ok(r.ok, "loja responde a avaliação pelo painel")
        import datetime as _d
        hoje = _d.date.today(); rel = api.get(base + "/api/painel/relatorio" + q + f"&de={hoje - _d.timedelta(days=1)}&ate={hoje + _d.timedelta(days=1)}").json()
        ok(any(a.get("resposta", "").startswith("Poxa") for a in rel["avaliacoes"]) and any(a.get("notaEntrega") == 4 for a in rel["avaliacoes"]), "relatório traz nota da entrega e a resposta")
        av = api.get(base + "/api/publico/lojas/bella-massa/avaliacoes").json()
        ok(av["ativo"] and av["resumo"]["qtd"] == 2 and av["resumo"]["media"] == 4 and av["resumo"]["entrega"] == 4 and av["resumo"]["distribuicao"]["5"] == 1, f"resumo público ({av['resumo']})")
        ok(av["lista"][0]["nome"] in ("Marcos S.",) and any(x["resposta"] for x in av["lista"]) and "whatsapp" not in str(av), "lista com nome abreviado, resposta e sem WhatsApp")
        pub = api.get(base + "/api/publico/lojas/bella-massa").json()
        ok(pub["maisPedidos"][:2] == ["i5", "i6"] and pub["notaLoja"]["media"] == 4, f"Mais pedidos pelas vendas ({pub['maisPedidos']}) e nota da loja")
        i5 = next(i for c in pub["categorias"] for i in c["itens"] if i["id"] == "i5")
        ok(i5["precoDe"] == 1990 and i5["selos"] == ["gelada", "novidade"] and i5["serve"] == 4, "vitrine recebe preço De, selos válidos e serve")
        ok(pub["fidelidade"] == {"modo": "pontos", "cada": 1000, "meta": 10, "pct": 15}, "vitrine recebe a fidelidade por pontos")
        man = api.get(base + "/loja/bella-massa/manifest.webmanifest")
        mj = man.json()
        ok(man.ok and mj["start_url"].startswith("/loja/bella-massa") and mj["name"] == pub["nome"] and mj["theme_color"] == pub["cor1"], "app da loja: manifest próprio")
        ok('rel="manifest" href="/loja/bella-massa/manifest.webmanifest"' in api.get(base + "/loja/bella-massa").text(), "página da loja aponta o manifest")
        ok(api.get(base + "/api/publico/lojas/bella-massa/selos?whatsapp=85999990123").json()["selos"] == 9, "pontos continuam iguais")

        # ---------- tela do cliente ----------
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", device_scale_factor=2); v = cel.new_page(); v.on("pageerror", lambda er: erros.append(str(er)))
        v.add_init_script("localStorage.setItem('2kclick.cliente', JSON.stringify({nome:'Marcos Silva', zap:'85999990123'}))")
        v.goto(base + "/loja/bella-massa?cupom=primeiro"); v.wait_for_selector(".mais-pedidos")
        ok("PRIMEIRO" in v.inner_text(".faixa-cupom") and "10% de desconto" in v.inner_text(".faixa-cupom"), "cupom do link ativado na faixa")
        ok("Entrega grátis no Centro" in v.inner_text(".faixa-aviso"), "faixa de aviso do lojista")
        ok("★ 4" in v.inner_text("#verAval") and "2 avaliações" in v.inner_text("#verAval"), "nota da loja no topo")
        ok("Ganhe pontos" in v.inner_text(".fid-topo"), "fidelidade por pontos no topo")
        ok("O favorito" in v.inner_text(".mais-pedidos .destaque:first-child") and v.locator(".mais-pedidos .mais-rapido").count() >= 2, "Mais pedidos com '🔥 O favorito!' e botão +")
        lin = v.locator('.item[data-item="i5"]')
        ok("19,90" in lin.inner_text() and "-30%" in lin.inner_text() and "Bebida gelada" in lin.inner_text() and "Serve 4" in lin.inner_text(), "lista: preço riscado, -30% e selos")
        ok(v.locator(".zap-duvida").count() == 1 and v.locator("#menuCats").count() == 1, "botão Dúvidas? e menu de categorias")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vv-topo.png"))
        v.locator(".mais-pedidos .destaque:first-child").scroll_into_view_if_needed()
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vv-mais-pedidos.png"))
        v.click('.mais-pedidos [data-rapido="i5"]'); v.wait_for_timeout(300)
        v.click('.mais-pedidos [data-rapido="i5"]'); v.wait_for_timeout(300)
        ok("2 itens" in v.inner_text("#abrirSacola"), "+ rápido põe direto na sacola (e soma)")
        v.click("#menuCats"); v.wait_for_selector(".menu-cats")
        ok(v.locator(".menu-cats button").count() >= 3, "menu ☰ lista as categorias")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vv-menu.png"))
        v.click('.menu-cats [data-ircat]:last-child'); v.wait_for_timeout(500)
        # pizza: busca de sabor, ingredientes e aviso do preço
        v.click('[data-item="i2"]'); v.wait_for_selector(".busca-op")
        ok("sabor mais caro" in v.inner_text(".nota-grupo") and "Molho, mussarela" in v.inner_text(".fundo-janela"), "pizza: aviso do preço e ingredientes do sabor")
        v.fill(".busca-op", "carne do"); v.wait_for_timeout(200)
        vis = v.locator('[data-opg="sabores"]:not([hidden])').count()
        ok(vis == 1, f"busca de sabor filtra (sobrou {vis})")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vv-pizza.png"))
        v.keyboard.press("Escape"); v.wait_for_timeout(300)
        if v.locator(".fundo-janela").count(): v.locator(".fundo-janela [data-fechar], .fundo-janela .fechar").first.click(); v.wait_for_timeout(300)
        # sacola: cupom já aplicado e pontos
        v.click("#abrirSacola"); v.wait_for_selector("#fidelidade .fid-pontos", timeout=5000)
        t = v.inner_text(".fundo-janela")
        ok(v.input_value("#cupom") == "PRIMEIRO" and "Desconto (PRIMEIRO)" in t, "sacola: cupom do link já aplicado")
        ok("9 de 10" in t and "Faltam 1" in t and "+2 pontos" in t, "sacola: pontos, quanto falta e quanto o pedido vale")
        if SAIDA: v.locator("#fidelidade").scroll_into_view_if_needed(); v.screenshot(path=os.path.join(SAIDA, "vv-sacola.png"))
        v.reload(); v.wait_for_selector("#verAval")
        v.click("#verAval"); v.wait_for_selector(".av-card")
        t = v.inner_text(".fundo-janela")
        ok("Resposta da loja" in t and "Entrega" in t and "Marcos S." in t, "avaliações: resumo, nota da entrega e resposta")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vv-avaliacoes.png"))
        # loja fechada: faixa vermelha, cardápio continua
        api.patch(base + "/api/painel/loja" + q, data={"aberta": False})
        v2 = cel.new_page(); v2.goto(base + "/loja/bella-massa"); v2.wait_for_selector(".faixa-fechada")
        ok("Loja fechada agora" in v2.inner_text(".faixa-fechada") and v2.locator(".item").count() >= 3, "loja fechada: faixa vermelha e cardápio à vista")
        v2.click('.mais-pedidos [data-rapido="i5"]'); v2.wait_for_timeout(300)
        ok("fechada" in v2.inner_text("body").lower(), "+ rápido avisa que a loja está fechada")
        if SAIDA: v2.screenshot(path=os.path.join(SAIDA, "vv-fechada.png"))
        # painel: campos novos
        pc = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); pg = pc.new_page(); pg.on("pageerror", lambda er: erros.append(str(er)))
        pg.goto(base + "/entrar"); pg.fill("input[type=email]", "revenda@kinfor.com.br"); pg.fill("input[type=password]", "SenhaForte123"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1200)
        pg.goto(base + "/painel" + q); pg.wait_for_timeout(1500)
        ok(len(erros) == 0, "sem erros de página " + "; ".join(erros[:3]))
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S)"))
sys.exit(1 if erros else 0)
