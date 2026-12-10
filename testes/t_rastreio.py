"""Rastreio ao vivo (link do motoboy, iniciar, posição, distância/tempo, entregue), acompanhamento animado,
vitrine em grade com coração no cartão, nota dos produtos, faixa de promoção e puxar para atualizar (braço do robô).
Uso: python testes/t_rastreio.py [pasta-para-prints]"""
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
CASA = {"lat": -3.7400, "lng": -38.5000}     # destino marcado pelo cliente
LOJA = {"lat": -3.7600, "lng": -38.5200}     # onde o motoboy liga a localização (≈ 3,8 km × 1,3)
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR", timezone_id="America/Fortaleza"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True})
        pub = api.get(base + "/api/publico/lojas/bella-massa").json()
        itens = [i for c in pub["categorias"] for i in c["itens"]]; simples = next(i for i in itens if not i.get("grupos") and not i.get("variacoes") and not i.get("tamanhos"))
        bairro = pub["areas"][0]["bairro"]
        corpo = {"itens": [{"id": simples["id"], "qtd": 9}], "tipo": "entrega", "bairro": bairro, "endereco": "Rua das Flores, 123", "nome": "Paula Lima", "whatsapp": "85999990077",
                 "pagamento": "Pix", "avisoWhatsapp": False, "local": CASA}
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data=corpo); ok(r.status == 201, "pedido de entrega com a localização do cliente"); ped = r.json()
        pp = api.get(base + f"/api/publico/pedidos/{ped['token']}").json()
        ok(pp["temDestino"] and "destino" not in pp and "entregaToken" not in pp and pp["rastreio"] is None, "pedido público não expõe o destino nem o link do motoboy")
        # motoboy
        ent = api.post(base + "/api/painel/entregadores" + q, data={"nome": "Carlos Moto", "whatsapp": "85988887777"}).json()
        api.post(base + f"/api/painel/pedidos/{ped['numero']}/status" + q, data={"status": "preparo"})
        r = api.post(base + f"/api/painel/pedidos/{ped['numero']}/entregador" + q, data={"entregador": ent["id"]}); ok(r.ok, "motoboy escolhido no preparo")
        link = api.post(base + f"/api/painel/pedidos/{ped['numero']}/link-entrega" + q, data={}).json()["link"]; tok = link.rsplit("/", 1)[1]
        ok(link.startswith(base + "/e/") and len(tok) >= 18, "painel entrega o link do motoboy")
        msgs = json.loads(subprocess.run(["node", "-e", f"const {{DatabaseSync}}=require('node:sqlite');const d=new DatabaseSync(process.argv[1]);console.log(JSON.stringify(d.prepare(\"SELECT texto FROM notificacoes WHERE para='entregador'\").all()))", amb["BANCO"]], capture_output=True, text=True).stdout or "[]")
        ok(any(f"/e/{tok}" in m["texto"] for m in msgs), "mensagem do WhatsApp do motoboy leva o link de iniciar a entrega")
        E = lambda c, d=None: api.post(base + f"/api/publico/entrega/{tok}{c}", data=d or {})
        e = api.get(base + f"/api/publico/entrega/{tok}").json()
        ok(e["status"] == "preparo" and e["cliente"] == "Paula Lima" and e["destino"] == CASA, "página do motoboy: endereço, cliente e destino")
        ok(E("/posicao", LOJA).status == 409, "posição antes de iniciar é recusada")
        ok(E("/entregue").status == 409, "não marca entregue sem iniciar")
        e = E("/iniciar").json(); ok(e["status"] == "saiu", "Iniciar entrega põe o pedido em 'saiu para entrega'")
        ok(api.get(base + f"/api/publico/pedidos/{ped['token']}").json()["rastreio"] == {"aguardando": True}, "cliente vê 'aguardando a localização'")
        r = E("/posicao", {**LOJA, "precisao": 12}).json()["rastreio"]
        ok(r["km"] and 3.5 < r["km"] < 4.5 and r["minutos"] >= 8 and r["progresso"] == 0, f"distância e tempo pelo destino do cliente ({r['km']} km, {r['minutos']} min)")
        meio = {"lat": (LOJA["lat"] + CASA["lat"]) / 2, "lng": (LOJA["lng"] + CASA["lng"]) / 2}
        r = E("/posicao", {**meio, "precisao": 10}).json()["rastreio"]; ok(0.45 < r["progresso"] < 0.55, f"no meio do caminho: progresso {r['progresso']}")
        ok(E("/posicao", {"lat": 999, "lng": 1}).status == 400, "posição inválida é recusada")
        ok(E("/posicao", {**meio, "precisao": 9000}).json().get("ignorado"), "GPS muito impreciso é ignorado")
        ok(api.get(base + "/api/publico/entrega/tokenquenaoexiste123").status == 404, "link errado não abre")
        # tela do cliente com o mapa
        pg = ctx.new_page(); pg.on("pageerror", lambda er: erros.append(str(er)))
        pg.goto(base + f"/loja/bella-massa?pedido={ped['token']}"); pg.wait_for_selector("#rastreio #rsEta")
        ok("Chega em ~" in pg.inner_text("#rsEta") and "km" in pg.inner_text("#rsSub") and pg.locator("#rsMapa:not([hidden])").count() == 1, "cliente vê a moto, o tempo, a distância e 'Ver no mapa'")
        x0 = pg.evaluate("parseFloat(document.getElementById('rsMoto').style.left)")
        E("/posicao", {"lat": CASA["lat"] - 0.002, "lng": CASA["lng"] - 0.002, "precisao": 8}); pg.wait_for_timeout(1500)
        x1 = pg.evaluate("parseFloat(document.getElementById('rsMoto').style.left)")
        ok(x1 > x0 and "Chega em" in pg.inner_text("#rsEta"), f"a moto anda ao vivo, sem recarregar ({x0:.0f}% → {x1:.0f}%)")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "rastreio-cliente.png"), full_page=True)
        # página do motoboy
        mb = nav.new_context(viewport={"width": 400, "height": 860}, locale="pt-BR").new_page(); mb.on("pageerror", lambda er: erros.append(str(er)))
        mb.goto(base + f"/e/{tok}"); mb.wait_for_selector(".ent-topo")
        ok("Entrega nº" in mb.inner_text("body") and mb.locator("#entreguei").count() == 1 and mb.locator(".moto-robo").count() == 1, "página do motoboy com o robô na moto e o botão Entreguei")
        if SAIDA: mb.screenshot(path=os.path.join(SAIDA, "rastreio-motoboy.png"), full_page=True)
        mb.on("dialog", lambda d: d.accept()); mb.click("#entreguei"); mb.wait_for_timeout(600)
        ok("Entrega concluída" in mb.inner_text("body"), "motoboy marca entregue")
        pg.wait_for_timeout(1200)
        ok(api.get(base + f"/api/publico/pedidos/{ped['token']}").json()["status"] == "entregue" and pg.locator(".hp-fim").count() == 1, "cliente vê 'entregue' com a animação final")
        ok(E("/posicao", CASA).status == 409, "depois de entregue não recebe mais posição")
        # nota do produto
        api.post(base + f"/api/publico/pedidos/{ped['token']}/avaliacao", data={"nota": 5, "comentario": "Top"})
        s = api.get(base + "/api/publico/lojas/bella-massa/social").json()
        ok(s["itens"][simples["id"]]["nota"] == 5 and s["itens"][simples["id"]]["notas"] == 1, "nota do produto vem da avaliação do pedido")
        # vitrine em grade + faixa de promoção
        r = api.patch(base + "/api/painel/loja" + q, data={"config": {"vitrine": {"layout": "grade", "banner": {"ativo": True, "titulo": "Desconto de 20%", "subtitulo": "Só hoje", "alvo": "item:" + simples["id"]}}}})
        ok(r.ok and api.get(base + "/api/publico/lojas/bella-massa").json()["vitrine"]["layout"] == "grade", "lojista liga a grade e a faixa de promoção")
        ok(api.patch(base + "/api/painel/loja" + q, data={"config": {"vitrine": {"banner": {"ativo": True, "titulo": ""}}}}).status == 400, "faixa sem título é recusada")
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", has_touch=True, is_mobile=True); v = cel.new_page(); v.on("pageerror", lambda er: erros.append(str(er)))
        v.add_init_script("localStorage.setItem('2kclick.aparelho', 'aparelhoGrade00000001')")
        v.goto(base + "/loja/bella-massa"); v.wait_for_selector(".card-g")
        ok(v.locator(".itens.grade .card-g").count() >= 4 and v.locator("#bannerPromo").count() == 1, "vitrine em grade com a faixa de promoção")
        ok(v.locator(f'.card-g[data-item="{simples["id"]}"] .nota').inner_text().startswith("★ 5"), "cartão mostra a nota ★ 5")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vitrine-grade.png"), full_page=False)
        v.click(f'[data-curtir="{simples["id"]}"]'); v.wait_for_timeout(500)
        ok(v.locator(".fundo-janela").count() == 0 and v.locator(f'[data-curtir="{simples["id"]}"].on').count() == 1, "coração do cartão curte sem abrir o produto")
        ok(api.get(base + "/api/publico/lojas/bella-massa/social?cliente=aparelhoGrade00000001").json()["itens"][simples["id"]]["curtiu"], "curtida gravada no servidor")
        v.click("#bannerPromo"); v.wait_for_selector(".fundo-janela"); ok(simples["nome"] in v.inner_text(".fundo-janela"), "tocar na faixa abre o produto da promoção")
        v.keyboard.press("Escape")
        # puxar para atualizar (toque simulado)
        v.evaluate("window.scrollTo(0,0); window.__carregou = 0; const f = window.fetch; window.fetch = (...a) => { if (String(a[0]).includes('/api/publico/lojas/bella-massa') && !String(a[0]).includes('/social')) window.__carregou++; return f(...a); }")
        cdp = cel.new_cdp_session(v)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 195, "y": 120}]})
        for y in range(130, 420, 30): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 195, "y": y}]})
        v.wait_for_timeout(150)
        ok(v.locator(".puxar.pronto").count() == 1 and "Solte" in v.inner_text(".puxar .msg"), "puxar a tela desce o braço do robô ('Solte para atualizar')")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "puxar-atualizar.png"))
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); v.wait_for_timeout(1200)
        ok(v.evaluate("window.__carregou") >= 1, "soltar atualiza o cardápio")
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S):\n" + "\n".join(erros)))
sys.exit(1 if erros else 0)
