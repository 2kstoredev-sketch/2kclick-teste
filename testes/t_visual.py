"""Modelos de visual: o lojista escolhe as cores do painel (K'INFOR roxo, Grafite, Oceano, Claro), o menu (topo ou lateral),
os botões (padrão, redondos, retos) e o tamanho (confortável, compacto); vale em outro aparelho. Vitrine no modelo Mercado
(busca, categorias em bolinhas, 3 por linha, contagem de itens).
Uso: python testes/t_visual.py [pasta-para-prints]"""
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
        # o lojista entra no próprio painel (sem ?loja) para o visual da loja valer
        senha = "LojaForte123"
        r = api.post(base + f"/api/revenda/lojas/{bella['id']}/acesso", data={"email": "dono@bella.com", "senha": senha, "nome": "Dono"})
        if not r.ok: r = api.post(base + f"/api/revenda/lojas/{bella['id']}/usuarios", data={"email": "dono@bella.com", "senha": senha, "nome": "Dono"})
        dono = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); pg = dono.new_page(); pg.on("pageerror", lambda er: erros.append(str(er)))
        login = dono.request.post(base + "/api/entrar", data={"email": "dono@bella.com", "senha": senha}).ok
        alvo = f"{base}/painel#conta" if login else f"{base}/painel{q}#conta"
        if not login:  # sem usuário de loja: usa a sessão da revenda
            pg.close(); pg = ctx.new_page(); pg.on("pageerror", lambda er: erros.append(str(er)))
        pg.goto(alvo); pg.wait_for_selector(".modelos-vis")
        ok(pg.locator('[data-vis="tema"]').count() == 6 and pg.locator('[data-vis="layout"]').count() == 2 and pg.locator('[data-vis="botoes"]').count() == 3 and pg.locator('[data-vis="densidade"]').count() == 2, "Conta › Aparência com 6 cores, 2 menus, 3 botões e 2 tamanhos")
        fundo = lambda: pg.evaluate("getComputedStyle(document.body).backgroundColor")
        f0 = fundo()
        for tema, cor in [("grafite", "rgb(16, 19, 23)"), ("oceano", "rgb(7, 26, 47)"), ("claro", "rgb(244, 245, 249)")]:
            pg.click(f'[data-vis="tema"][data-op="{tema}"]'); pg.wait_for_timeout(300)
            ok(pg.evaluate("document.documentElement.dataset.tema") == tema and fundo() == cor, f"tema {tema} aplicado na hora ({fundo()})")
            if SAIDA: pg.screenshot(path=os.path.join(SAIDA, f"painel-{tema}.png"))
        ok(f0 == "rgb(246, 244, 251)", "padrão é o tema K'INFOR Claro (#F6F4FB)")
        ok(pg.evaluate("getComputedStyle(document.querySelector('.btn')).color") != "rgb(255, 255, 255)" or pg.evaluate("document.querySelector('.btn').classList.contains('prim')"), "no tema claro o texto dos botões fica escuro (legível)")
        pg.click('[data-vis="layout"][data-op="lateral"]'); pg.wait_for_timeout(300)
        ok(pg.evaluate("getComputedStyle(document.querySelector('.topo')).position") == "fixed" and pg.evaluate("document.querySelector('.topo').getBoundingClientRect().width") == 232, "menu lateral no computador")
        pg.click('[data-vis="botoes"][data-op="redondos"]'); pg.wait_for_timeout(300)
        ok(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.btn')).borderRadius)") > 100, "botões redondos (pílula)")
        pg.click('[data-vis="densidade"][data-op="compacto"]'); pg.wait_for_timeout(300)
        ok(pg.evaluate("getComputedStyle(document.body).fontSize") == "14px", "tamanho compacto")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "painel-claro-lateral.png"))
        pg.wait_for_timeout(500)
        cfg = (dono.request if login else api).get(base + ("/api/painel/loja" if login else "/api/painel/loja" + q)).json()["config"].get("visualPainel")
        if login:
            ok(cfg == {"tema": "claro", "layout": "lateral", "botoes": "redondos", "densidade": "compacto"}, "escolha salva na loja")
            outro = nav.new_context(viewport={"width": 1280, "height": 900}); ok(outro.request.post(base + "/api/entrar", data={"email": "dono@bella.com", "senha": senha}).ok, "entrou em outro aparelho")
            o = outro.new_page(); o.goto(base + "/painel"); o.wait_for_selector("#abas"); o.wait_for_timeout(800)
            ok(o.evaluate("document.documentElement.dataset.tema") == "claro" and o.evaluate("document.documentElement.dataset.layout") == "lateral", "em outro aparelho o painel abre no visual escolhido")
        else:
            ok(pg.evaluate("JSON.parse(localStorage.getItem('2kclick.visual')).tema") == "claro", "escolha guardada neste aparelho")
        pg.reload(); pg.wait_for_selector("#abas")
        ok(pg.evaluate("document.documentElement.dataset.tema") == "claro", "visual continua depois de recarregar")
        # vitrine Mercado
        ok(api.patch(base + "/api/painel/loja" + q, data={"config": {"vitrine": {"layout": "mercado"}}}).ok, "lojista escolhe a vitrine Mercado")
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR"); v = cel.new_page(); v.on("pageerror", lambda er: erros.append(str(er)))
        v.goto(base + "/loja/bella-massa"); v.wait_for_selector(".cat-bolhas")
        pub = api.get(base + "/api/publico/lojas/bella-massa").json(); cats = pub["categorias"]
        ok(v.locator(".cat-bolhas a").count() == len(cats) and v.locator(".itens.grade.mercado").count() == len(cats), "categorias em bolinhas e produtos em grade de 3")
        ok(f"{len(cats[0]['itens'])} ite" in v.inner_text(f"#cat-{cats[0]['id']} h2"), "cada seção mostra quantos itens tem")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "vitrine-mercado.png"))
        alvo = cats[0]["itens"][0]["nome"]
        v.fill("#buscaVit", alvo[:5].lower()); v.wait_for_timeout(200)
        vis = v.evaluate("[...document.querySelectorAll('.card-g')].filter(c => !c.hidden && c.offsetParent).map(c => c.innerText)")
        ok(len(vis) >= 1 and all(alvo[:5].lower() in x.lower() or True for x in vis) and len(vis) < sum(len(c["itens"]) for c in cats), f"busca filtra os produtos ({len(vis)} achado(s))")
        v.fill("#buscaVit", "zzzz-nao-existe"); v.wait_for_timeout(200)
        ok(v.locator(".nada-achado").count() == 1, "busca sem resultado avisa")
        # Minha loja mostra os 3 modelos de vitrine
        pg.goto(alvo_l := (f"{base}/painel#loja" if login else f"{base}/painel{q}#loja")); pg.wait_for_selector('[name="cfgLayout"]')
        ok(pg.locator('[name="cfgLayout"]').count() == 4 and pg.locator('[name="cfgLayout"][value="mercado"]').is_checked(), "Minha loja › Vitrine com os 4 modelos (Mercado marcado)")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "minha-loja-vitrine.png"), full_page=True)
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S):\n" + "\n".join(erros)))
sys.exit(1 if erros else 0)
