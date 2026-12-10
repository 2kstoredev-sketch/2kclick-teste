"""Mesa pelo QR Code: tela "Como podemos ajudar?", chamar o garçom, pedir a conta (pagamento e dividir), painel tocando com
o botão Atender, cliente vendo "Garçom a caminho" e "Atendido", e vídeo do produto (envio, pedaços para o iPhone e vitrine).
Uso: python testes/t_chamado.py [pasta-para-prints]"""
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
amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(livre()), "BACKUP_HORAS": "", "FOTOS": os.path.join(tmp, "fotos")}
node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); node("servidor/semear.js")
video = os.path.join(tmp, "v.mp4")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=480x480:rate=24", "-t", "3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", video], check=True)
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"autoatendimento": {"ativo": True, "aceiteAuto": True}, "instagram": "@bellamassa", "linkGoogle": "https://g.page/r/bella"}})
        ms = api.post(base + "/api/painel/mesas" + q, data={"tipo": "mesa", "de": 12, "ate": 13}).json()["mesas"]
        m12 = next(m for m in ms if m["numero"] == "12"); tk = m12["token"]
        pub = api.get(base + f"/api/publico/mesas/{tk}").json()
        ok(pub["chamar"] and pub["pedir"] and pub["loja"]["instagram"] == "bellamassa" and pub["conta"]["total"] == 0, "tela da mesa: chamar ligado, Instagram e conta zerada")
        # chamar o garçom (tocar 2 vezes não duplica)
        c1 = api.post(base + f"/api/publico/mesas/{tk}/chamar", data={"tipo": "garcom"}).json()
        c2 = api.post(base + f"/api/publico/mesas/{tk}/chamar", data={"tipo": "garcom"}).json()
        ok(len([c for c in c2["chamados"] if not c["atendido"]]) == 1, "chamar o garçom (tocar de novo não duplica)")
        # pedido pela mesa entra na conta
        corpo = {"itens": [{"id": "i5", "qtd": 2}], "mesaToken": tk, "nome": "Mesa 12", "pagamento": "Pix"}
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data=corpo)
        ok(r.status == 201, "pedido feito pela mesa")
        cc = api.post(base + f"/api/publico/mesas/{tk}/chamar", data={"tipo": "conta", "pagamento": "Pix", "pessoas": 2}).json()
        ok(cc["conta"]["total"] == 2800 and any(c["tipo"] == "conta" and c["pessoas"] == 2 for c in cc["chamados"]), "pedir a conta: total da mesa, Pix e dividir em 2")
        ch = api.get(base + "/api/painel/chamados" + q).json()
        conta = next(c for c in ch if c["tipo"] == "conta")
        ok(len(ch) == 2 and conta["mesa"]["numero"] == "12" and conta["pagamento"] == "Pix" and conta["conta"]["total"] == 2800, "painel recebe os 2 chamados com a mesa e o total")
        ok(api.post(base + f"/api/painel/chamados/{conta['id']}/atender" + q).ok and api.post(base + f"/api/painel/chamados/{conta['id']}/atender" + q).status == 409, "atender a conta (de novo avisa que já foi)")
        pub = api.get(base + f"/api/publico/mesas/{tk}").json()
        ok(any(c["tipo"] == "conta" and c["atendido"] for c in pub["chamados"]) and pub["conta"]["total"] == 0, "conta atendida: cliente vê e a mesa começa conta nova")
        ok(api.post(base + "/api/publico/mesas/token-invalido-123/chamar", data={"tipo": "garcom"}).status == 404, "QR inválido não chama")
        # vídeo do produto
        dados = open(video, "rb").read()
        rv = api.post(base + "/api/painel/videos" + q, headers={"Content-Type": "video/mp4"}, data=dados)
        ok(rv.status == 201 and rv.json()["url"].endswith(".mp4"), "envio do vídeo do produto")
        url = rv.json()["url"]
        ok(api.post(base + "/api/painel/videos" + q, headers={"Content-Type": "video/mp4"}, data=b"x" * 5000).status == 400, "arquivo que não é vídeo é recusado")
        pr = api.get(base + url, headers={"Range": "bytes=0-99"})
        ok(pr.status == 206 and pr.headers["content-range"].startswith("bytes 0-99/") and len(pr.body()) == 100, "vídeo servido em pedaços (Range) para o iPhone")
        painel = api.get(base + "/api/painel/loja" + q).json(); cat = next(c for c in painel["categorias"] if any(i["id"] == "i2" for i in c["itens"])); it = next(i for i in cat["itens"] if i["id"] == "i2")
        r = api.put(base + f"/api/painel/itens/{cat['id']}/i2" + q, data={"nome": it["nome"], "desc": it["desc"], "tamanhos": it["tamanhos"], "grupos": it["grupos"], "fotos": it.get("fotos", []), "video": url})
        ok(r.ok and next(i for c in api.get(base + "/api/publico/lojas/bella-massa").json()["categorias"] for i in c["itens"] if i["id"] == "i2").get("video") == url, "produto com vídeo na vitrine")
        ok(api.put(base + f"/api/painel/itens/{cat['id']}/i2" + q, data={"nome": it["nome"], "tamanhos": it["tamanhos"], "video": "/fotos/999/x.mp4"}).status == 400, "vídeo de outra loja é recusado")

        for c in api.get(base + "/api/painel/chamados" + q).json():
            if not c["atendido"]: api.post(base + f"/api/painel/chamados/{c['id']}/atender" + q)
        # ---------- tela do cliente na mesa 13 ----------
        tk13 = next(m for m in ms if m["numero"] == "13")["token"]
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", device_scale_factor=2); v = cel.new_page(); v.on("pageerror", lambda er: erros.append(str(er)))
        v.goto(f"{base}/m/{tk13}"); v.wait_for_selector("#mesaHub .mh-principal")
        ok("Como podemos ajudar" in v.inner_text("#mesaHub") and "Mesa 13" in v.inner_text("#mesaHub") and "Instagram" in v.inner_text("#mesaHub"), "QR da mesa abre 'Como podemos ajudar?'")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "mesa-hub.png"))
        # painel aberto recebe o chamado na hora
        pc = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR")
        # conta quantos sons o painel tocou (osciladores criados)
        pc.add_init_script("window.__osc = 0; const _C = window.AudioContext; if (_C) { const o = _C.prototype.createOscillator; _C.prototype.createOscillator = function () { window.__osc++; return o.call(this); }; }")
        pg = pc.new_page(); pg.on("pageerror", lambda er: erros.append("painel: " + str(er)))
        pg.goto(base + "/entrar"); pg.fill("input[type=email]", "revenda@kinfor.com.br"); pg.fill("input[type=password]", "SenhaForte123"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1200)
        pg.goto(base + "/painel" + q); pg.wait_for_timeout(1800)
        v.click(".mh-principal"); v.wait_for_selector(".mh-st.vindo")
        ok("Garçom a caminho" in v.inner_text("#mhStatus"), "cliente vê 'Garçom a caminho!'")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "mesa-chamou.png"))
        pg.wait_for_selector(".chamados-faixa", timeout=8000)
        ok("Mesa 13" in pg.inner_text(".chamados-faixa") and "chamou o garçom" in pg.inner_text(".chamados-faixa"), "painel mostra o chamado na hora (com som e o robô)")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "painel-chamado.png"))
        ok(pg.evaluate("window.__osc") > 0, "chamado tocou o som (campainha)")
        # sem som pela faixa: o próximo chamado não toca, mas aparece
        pg.click("#somFaixa"); pg.wait_for_timeout(300)
        ok(pg.evaluate("JSON.parse(localStorage.getItem('2kclick.sons')).chamado") == "desligado" and "Sem som" in pg.inner_text("#somFaixa"), "botão 🔕 deixa o chamado sem som neste aparelho")
        antes = pg.evaluate("window.__osc")
        api.post(base + f"/api/publico/mesas/{tk}/chamar", data={"tipo": "garcom"}); pg.wait_for_timeout(1500)
        ok(pg.evaluate("window.__osc") == antes and "Mesa 12" in pg.inner_text(".chamados-faixa"), "sem som: o chamado aparece na tela e não toca")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "painel-chamado-mudo.png"))
        for c in api.get(base + "/api/painel/chamados" + q).json():
            if not c["atendido"] and c["mesa"]["numero"] == "12": api.post(base + f"/api/painel/chamados/{c['id']}/atender" + q)
        pg.reload(); pg.wait_for_selector(".chamados-faixa")
        pg.click(".chamados-faixa [data-atender]"); pg.wait_for_timeout(500)
        ok(pg.locator(".chamados-faixa").count() == 0, "Atender tira da lista")
        v.wait_for_selector(".mh-st.ok", timeout=10000)
        ok("atendeu" in v.inner_text("#mhStatus"), "cliente vê que foi atendido (sem recarregar)")
        # Conta › Sons do painel: escolher o som e o volume
        pg.click('#abas [data-aba="conta"]'); pg.wait_for_selector("#cartaoSons")
        ok(pg.locator("#somChamado option").count() == 6 and pg.input_value("#somChamado") == "desligado", "Conta › Sons: 6 opções e o chamado está sem som")
        n0 = pg.evaluate("window.__osc"); pg.select_option("#somChamado", "sino"); pg.wait_for_timeout(300)
        ok(pg.evaluate("JSON.parse(localStorage.getItem('2kclick.sons')).chamado") == "sino" and pg.evaluate("window.__osc") > n0, "escolher o Sino salva e toca uma amostra")
        pg.select_option("#somPedido", "dingdong"); n1 = pg.evaluate("window.__osc"); pg.click('[data-testar="somPedido"]'); pg.wait_for_timeout(200)
        ok(pg.evaluate("window.__osc") > n1 and pg.evaluate("JSON.parse(localStorage.getItem('2kclick.sons')).pedido") == "dingdong", "som do pedido novo: Ding-dong com o botão Testar")
        if SAIDA: pg.locator("#cartaoSons").scroll_into_view_if_needed(); pg.screenshot(path=os.path.join(SAIDA, "painel-sons.png"))
        # pedir a conta pela tela
        v.click('[data-mh="conta"]'); v.wait_for_selector("#enviarConta")
        v.click('[data-pag="Pix"]'); v.click("#pMais"); v.click("#pMais")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "mesa-conta.png"))
        v.click("#enviarConta"); v.wait_for_timeout(800)
        ok("Conta pedida" in v.inner_text("#mhStatus") and "dividir em 3" in v.inner_text("#mhStatus"), "pedir a conta pela tela (Pix, dividir em 3)")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "mesa-conta-pedida.png"))
        # cardápio e vídeo do produto
        v.click('[data-mh="cardapio"]'); v.wait_for_selector('[data-item="i2"]')
        ok(v.locator("#abrirMesaHub").count() == 1 and v.locator('[data-item="i2"] .tem-video').count() >= 1, "cardápio com o botão 🔔 Garçom e o selo de vídeo")
        v.click('[data-item="i2"]'); v.wait_for_selector("#vidProd"); v.wait_for_timeout(1500)
        tocando = v.evaluate("() => { const x = document.querySelector('#vidProd'); return x && x.currentTime > 0 && !x.paused && x.muted; }")
        ok(tocando, "vídeo do produto toca sozinho, sem som")
        v.click("#vidSom"); ok(v.evaluate("() => !document.querySelector('#vidProd').muted"), "toque liga o som")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "produto-video.png"))
        v.reload(); v.wait_for_timeout(1200)
        ok(v.locator("#mesaHub").count() == 0, "depois de ir ao cardápio, recarregar continua no cardápio")
        # lojista desliga o chamado
        api.patch(base + "/api/painel/loja" + q, data={"config": {"autoatendimento": {"ativo": True, "chamar": False}}})
        ok(api.post(base + f"/api/publico/mesas/{tk}/chamar", data={"tipo": "garcom"}).status == 403, "chamado desligado é recusado")
        ok(len(erros) == 0, "sem erros de página " + "; ".join(erros[:3]))
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S)"))
sys.exit(1 if erros else 0)
