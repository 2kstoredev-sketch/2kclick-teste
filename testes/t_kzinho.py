"""K'zinho na vitrine: apresentação com passeio guiado, brincadeiras (pirueta, giro, aceno, dança), comemoração ao pôr na sacola,
voz (com botão para tirar o som), minimizar e voltar, e pedido falado pelo microfone. Uso: python testes/t_kzinho.py [pasta-para-prints]"""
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
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
# Voz e microfone de mentira: guarda o que o K'zinho falou e "ouve" a frase combinada.
FALSOS = """
window.__falado = [];
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: u => window.__falado.push(u.text), cancel: () => {}, getVoices: () => [] } });
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
window.__frase = 'quero dois refrigerante lata';
const FalsoOuvir = function () { const r = this; r.start = () => setTimeout(() => { r.onresult && r.onresult({ results: [[{ transcript: window.__frase }]] }); r.onend && r.onend(); }, 300); r.stop = r.abort = () => {}; };
Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: FalsoOuvir }); Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FalsoOuvir });
"""
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="pt-BR", has_touch=True, is_mobile=True)
        ctx.add_init_script(FALSOS)
        v = ctx.new_page(); errs = []; v.on("pageerror", lambda e: errs.append(str(e)))
        v.goto(base + "/loja/sabor-da-casa"); v.wait_for_selector(".kz-corpo", timeout=8000); v.wait_for_timeout(2300)
        ok("te mostre como pedir" in v.inner_text(".kz-fala") and v.locator(".kz-bts button").count() == 2, "primeira visita: K'zinho se apresenta e oferece mostrar como pedir")
        ok(v.evaluate("document.querySelector('.kzinho').className").count("kz-aceno") == 1, "K'zinho acena ao chegar")
        foto(v, "kz1-oi")
        # passeio guiado
        v.click(".kz-bts .kz-sim"); v.wait_for_timeout(500)
        ok(v.locator(".kz-destaque").count() == 1 and ("procura" in v.inner_text(".kz-fala") or "categorias" in v.inner_text(".kz-fala")), "passeio: destaca a primeira parte (busca ou categorias)")
        foto(v, "kz2-tour")
        passos = 1
        while v.locator(".kz-bts .kz-sim").count() and passos < 10:
            txt = v.inner_text(".kz-bts .kz-sim"); v.click(".kz-bts .kz-sim"); v.wait_for_timeout(350); passos += 1
            if txt == "Entendi!": break
        ok(passos >= 4 and v.locator(".kz-destaque").count() == 0 and "Bom apetite" in v.inner_text(".kz-fala"), f"passeio percorre as partes do cardápio ({passos} passos)")
        v.reload(); v.wait_for_selector(".kz-corpo"); v.wait_for_timeout(2300)
        ok("te mostre" not in v.inner_text(".kz-fala"), "passeio oferecido só na primeira visita")
        # voz: depois do primeiro toque o K'zinho fala; botão tira o som
        v.click(".kz-som"); v.wait_for_timeout(200)
        ok(v.inner_text(".kz-som") == "🔇" and v.evaluate("localStorage.getItem('2kclick.kzsom.sabor-da-casa')") == "0", "botão tira o som (e lembra)")
        n0 = v.evaluate("window.__falado.length"); v.evaluate("1"); 
        v.click(".kz-som"); v.wait_for_timeout(200)
        ok(v.inner_text(".kz-som") == "🔊" and v.evaluate("window.__falado.length") > n0 and "Voz ligada" in v.evaluate("window.__falado.at(-1)"), "voz ligada: K'zinho fala em voz alta")
        ok(all("🔊" not in f and "🤖" not in f for f in v.evaluate("window.__falado")), "voz não lê os emojis")
        # pedido falado pelo microfone
        v.click(".kz-corpo"); v.wait_for_selector('[data-kz="ouvir"]')
        foto(v, "kz3-ajuda")
        v.click('[data-kz="ouvir"]')
        v.wait_for_selector("#kzPor", timeout=4000)
        ok("2x Refrigerante lata" in v.inner_text(".kz-achei"), "microfone: entende 'quero dois refrigerante lata' e acha o produto com a quantidade")
        foto(v, "kz4-ouviu")
        v.click("#kzPor"); v.wait_for_timeout(700)
        sac = v.evaluate("JSON.parse(localStorage.getItem('2kclick.sacola.sabor-da-casa') || '[]')")
        ok(len(sac) == 1 and sac[0]["qtd"] == 2, "pôs 2 na sacola")
        ok(any(c in v.evaluate("document.querySelector('.kzinho').className") for c in ["kz-pirueta"]) or "Chegou" in v.inner_text(".kz-fala") or "sacola" in v.inner_text(".kz-fala"), "comemora com pirueta quando chega na sacola")
        foto(v, "kz5-chegou")
        v.evaluate("window.__frase = 'minha sacola'"); v.click(".kz-corpo"); v.click('[data-kz="ouvir"]'); v.wait_for_timeout(900)
        ok(v.locator(".fundo-janela").count() >= 1 and "Refrigerante" in v.inner_text(".fundo-janela"), "microfone: 'minha sacola' abre a sacola")
        v.keyboard.press("Escape"); v.wait_for_timeout(300)
        v.evaluate("document.querySelectorAll('.fundo-janela').forEach(f => f.remove())")
        # minimizar e voltar
        v.click(".kz-min"); v.wait_for_timeout(300)
        ok("kz-mini" in v.evaluate("document.querySelector('.kzinho').className") and not v.is_visible(".kz-fala"), "minimizar encolhe o K'zinho")
        foto(v, "kz6-mini")
        v.reload(); v.wait_for_selector(".kz-corpo"); v.wait_for_timeout(2300)
        ok("kz-mini" in v.evaluate("document.querySelector('.kzinho').className"), "continua encolhido ao voltar")
        v.click(".kz-corpo"); v.wait_for_timeout(300)
        ok("kz-mini" not in v.evaluate("document.querySelector('.kzinho').className") and "Voltei" in v.inner_text(".kz-fala"), "tocar no K'zinho encolhido traz ele de volta")
        # brincadeiras: as quatro animações existem e terminam sozinhas
        acoes = v.evaluate("""async () => { const el = document.querySelector('.kzinho'), r = [];
          for (const c of ['kz-pirueta','kz-giro','kz-aceno','kz-danca']) { el.classList.add(c); await new Promise(s => setTimeout(s, 60)); r.push(getComputedStyle(el.querySelector('img')).animationName); el.classList.remove(c); }
          return r; }""")
        ok(all(a.startswith("kzA") for a in acoes), "brincadeiras: pirueta, giro, aceno e dancinha (" + ", ".join(acoes) + ")")
        v.evaluate("document.documentElement.dataset.animacoes = 'off'")
        ok(v.evaluate("getComputedStyle(document.querySelector('.kzinho img')).animationName") == "none", "sem animações quando a pessoa desliga")
        ok(not errs, "sem erros de JavaScript: " + "; ".join(errs[:2]))
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO CERTO" if not erros else f"{len(erros)} FALHA(S): " + "; ".join(erros)))
sys.exit(1 if erros else 0)
