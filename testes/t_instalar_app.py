"""Instalar como app: botão no entrar, no painel e na revenda; passo a passo no iPhone (Safari e outro navegador),
Android e computador; some quando já está instalado. Uso: python testes/t_instalar_app.py [pasta-para-prints]"""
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
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1"
ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36"
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        def pagina(ua=None, vp=(390, 844), url="/entrar"):
            ctx = nav.new_context(user_agent=ua, viewport={"width": vp[0], "height": vp[1]}, locale="pt-BR", device_scale_factor=2 if ua else 1)
            pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(base + url); pg.wait_for_timeout(700); return ctx, pg, errs
        ctx, pg, errs = pagina(IPHONE)
        ok(pg.is_visible("[data-instalar-app]"), "iPhone: botão Instalar no entrar")
        pg.click("[data-instalar-app]"); pg.wait_for_selector(".ia-janela")
        t = pg.inner_text(".ia-janela")
        ok("Compartilhar" in t and "Adicionar à Tela de Início" in t and "2Kclick" in t and pg.is_visible(".ia-ico"), "iPhone Safari: passo a passo com o ícone da marca")
        pg.wait_for_timeout(400)
        if SAIDA: os.makedirs(SAIDA, exist_ok=True); pg.screenshot(path=os.path.join(SAIDA, "inst-iphone.png"))
        pg.click("[data-ia-ok]"); ok(pg.locator(".ia-fundo").count() == 0, "Entendi fecha")
        ctx.close()
        ctx, pg, errs2 = pagina(IPHONE_CHROME); pg.click("[data-instalar-app]")
        ok("Safari" in pg.inner_text(".ia-janela") and pg.is_visible("#iaCopiar"), "iPhone com Chrome: orienta abrir no Safari")
        ctx.close()
        ctx, pg, errs3 = pagina(ANDROID); pg.click("[data-instalar-app]")
        ok("Instalar app" in pg.inner_text(".ia-janela"), "Android (sem pedido do navegador): passo a passo pelo menu")
        pg.wait_for_timeout(400)
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "inst-android.png"))
        ctx.close()
        ctx, pg, errs4 = pagina(None, (1280, 800))
        pg.click("[data-instalar-app]"); ok("Chrome" in pg.inner_text(".ia-janela"), "computador: instalar pelo Chrome ou Edge")
        ctx.request.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"})
        pg.goto(base + "/revenda"); pg.wait_for_timeout(800); ok(pg.is_visible("#abas [data-instalar-app]"), "botão Instalar app na revenda")
        lojas = ctx.request.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        pg.goto(base + "/painel?loja=" + str(lojas[0]["id"])); pg.wait_for_timeout(1000); ok(pg.is_visible("#abas [data-instalar-app]"), "botão Instalar app no painel")
        pg.click("#abas [data-instalar-app]"); ok(pg.is_visible(".ia-janela") and "#visao" not in pg.url and "conta" not in pg.url.split("#")[-1], "botão não troca a aba do painel")
        ctx.close()
        # já instalado (aberto pelo ícone): o botão some
        ctx = nav.new_context(user_agent=IPHONE); ctx.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
        pg = ctx.new_page(); pg.goto(base + "/entrar"); pg.wait_for_timeout(600)
        ok(not pg.is_visible("[data-instalar-app]"), "aberto pelo ícone (instalado): botão some")
        ok(not (errs + errs2 + errs3 + errs4), "sem erros de JavaScript")
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO CERTO" if not erros else f"{len(erros)} FALHA(S): " + "; ".join(erros)))
sys.exit(1 if erros else 0)
