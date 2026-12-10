"""K'zinho também na mesa/comanda (QR Code) e na agenda (2Kagenda): apresentação com passeio guiado, dicas a cada passo, voz com botão
para tirar o som, minimizar, comemoração ao agendar e microfone ("quero corte e barba amanhã"). Uso: python testes/t_kzinho_mesa_agenda.py [prints]"""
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
def foto(pg, n):
    if SAIDA: os.makedirs(SAIDA, exist_ok=True); pg.screenshot(path=os.path.join(SAIDA, n + ".png"))
tmp = tempfile.mkdtemp()
amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(livre()), "BACKUP_HORAS": ""}
node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); node("servidor/semear.js")
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
FALSOS = """
window.__falado = [];
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: u => window.__falado.push(u.text), cancel: () => {}, getVoices: () => [] } });
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
window.__frase = 'quero corte e barba amanhã';
const FalsoOuvir = function () { const r = this; r.start = () => setTimeout(() => { r.onresult && r.onresult({ results: [[{ transcript: window.__frase }]] }); r.onend && r.onend(); }, 300); r.stop = () => {}; };
Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: FalsoOuvir }); Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FalsoOuvir });
"""
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        adm = nav.new_context(locale="pt-BR", timezone_id="America/Sao_Paulo"); api = adm.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"autoatendimento": {"ativo": True}}})
        api.post(base + "/api/painel/mesas" + q, data={"tipo": "mesa", "de": 5, "ate": 5})
        m5 = next(m for m in api.get(base + "/api/painel/mesas" + q).json() if m["numero"] == "5")
        ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="pt-BR", has_touch=True, is_mobile=True, timezone_id="America/Sao_Paulo")
        ctx.add_init_script(FALSOS)
        v = ctx.new_page(); errs = []; v.on("pageerror", lambda e: errs.append(str(e)))
        # ---- Mesa (QR Code) ----
        v.goto(base + "/m/" + m5["token"]); v.wait_for_selector(".kz-corpo", timeout=8000); v.wait_for_timeout(2400)
        ok("garçom" in v.inner_text(".kz-fala") and v.locator("#mesaHub").count() == 1 and v.evaluate("getComputedStyle(document.querySelector('.kzinho')).zIndex") == "75", "mesa: K'zinho aparece na tela de atendimento e explica garçom, conta e cardápio")
        foto(v, "kz-mesa-0-atendimento")
        v.click("[data-mh=cardapio]"); v.wait_for_timeout(2200)
        ok("Mesa 5" in v.inner_text(".kz-fala") and v.locator(".kz-bts button").count() == 2, "mesa: no cardápio, boas-vindas e oferece mostrar como pedir")
        foto(v, "kz-mesa-1-boas-vindas")
        v.click(".kz-bts .kz-sim"); v.wait_for_timeout(500)
        ok(v.locator(".faixa-mesa.kz-destaque").count() == 1 and "Mesa 5" in v.inner_text(".kz-fala"), "mesa: passeio começa mostrando a faixa da mesa")
        foto(v, "kz-mesa-2-passeio")
        for _ in range(10):
            if not v.locator(".kz-bts .kz-sim").count(): break
            v.click(".kz-bts .kz-sim"); v.wait_for_timeout(250)
        v.click(".kz-corpo"); v.wait_for_selector(".kz-ops")
        t = v.inner_text(".kz-ops")
        ok("Mesa 5" in t and "Falar o que eu quero" in t and "Esconder" in t, "mesa: ajuda com WhatsApp da mesa, microfone e esconder")
        foto(v, "kz-mesa-3-ajuda")
        v.keyboard.press("Escape"); v.wait_for_timeout(300)
        if v.locator(".fundo-janela").count(): v.locator(".fundo-janela [data-fechar], .fundo-janela .fechar").first.click(); v.wait_for_timeout(300)
        z = v.locator(".zap-flutua").first.bounding_box(); k = v.locator(".kzinho").bounding_box()
        ok(not z or z["x"] > k["x"] + k["width"], "mesa: botão do WhatsApp não fica em cima do K'zinho")
        v.click(".kz-min"); ok("kz-mini" in v.get_attribute(".kzinho", "class"), "mesa: minimizar")
        v.click(".kz-corpo"); v.wait_for_timeout(300); ok("kz-mini" not in v.get_attribute(".kzinho", "class"), "mesa: tocar traz de volta")
        # ---- Agenda ----
        r = api.post(base + "/api/revenda/lojas", data={"nome": "Barbearia Vintage", "segmento": "Barbearia", "whatsapp": "85988887777", "plano": "completo", "cidade": "Fortaleza/CE"}); lj = r.json(); qa = f"?loja={lj['id']}"
        api.patch(base + "/api/revenda/lojas/" + str(lj["id"]), data={"status": "ativa"})
        api.post(base + "/api/painel/agenda/profissionais" + qa, data={"nome": "Vicente Cruz", "especialidades": ["Master barber"]})
        api.post(base + "/api/painel/agenda/servicos" + qa, data={"nome": "Corte masculino", "preco": 6000, "duracao": 40, "icone": "tesoura"})
        api.post(base + "/api/painel/agenda/servicos" + qa, data={"nome": "Barba completa", "preco": 4500, "duracao": 30, "icone": "barba"})
        api.patch(base + "/api/painel/agenda/config" + qa, data={"ativo": True, "grade": 30, "antecedencia": 0, "dias": 30, "cancelarHoras": 2})
        a = ctx.new_page(); a.on("pageerror", lambda e: errs.append(str(e)))
        a.goto(base + "/agenda/" + lj["slug"]); a.wait_for_selector(".kz-corpo", timeout=8000); a.wait_for_timeout(2000)
        ok("marcar o seu horário" in a.inner_text(".kz-fala"), "agenda: K'zinho se apresenta e oferece mostrar como agendar")
        foto(a, "kz-agenda-1-boas-vindas")
        a.click(".kz-bts .kz-sim"); a.wait_for_timeout(400)
        ok(a.locator(".ag-servs.kz-destaque").count() == 1, "agenda: passeio guiado destaca os serviços")
        a.click(".kz-bts button:not(.kz-sim)"); a.wait_for_timeout(300)
        a.mouse.click(10, 10); a.evaluate("navigator.userActivation") 
        a.click(".kz-corpo"); a.wait_for_selector(".kz-ops"); a.click("text=Falar o que eu quero"); a.wait_for_timeout(2500)
        sel = a.locator(".ag-serv.sel").count()
        ok(sel == 2 and "Marquei" in a.inner_text(".kz-fala"), "agenda: microfone entende 'corte e barba amanhã' e marca os dois serviços")
        foto(a, "kz-agenda-2-microfone")
        ok(any("Marquei" in f for f in a.evaluate("window.__falado")), "agenda: K'zinho fala em voz alta")
        a.click(".kz-som"); a.wait_for_timeout(200); n = len(a.evaluate("window.__falado"))
        a.click(".kz-corpo"); a.wait_for_selector(".kz-ops"); a.keyboard.press("Escape")
        if not a.locator(".ag-hora:not([disabled])").count() and a.locator(".ag-dia:not([disabled])").count(): a.locator(".ag-dia:not([disabled])").first.click(); a.wait_for_timeout(800)
        a.locator(".ag-hora:not([disabled])").first.click(); a.wait_for_timeout(400)
        ok("Quase lá" in a.inner_text(".kz-fala") and len(a.evaluate("window.__falado")) == n, "agenda: dica ao escolher o horário, sem voz depois de tirar o som")
        a.fill("#agNome", "Ana Souza"); a.fill("#agZap", "85999990000"); a.click("#agendar"); a.wait_for_selector(".ag-ok", timeout=8000); a.wait_for_timeout(600)
        ok("Agendado!" in a.inner_text(".kz-fala") or "reservado" in a.inner_text(".kz-fala"), "agenda: comemora ao agendar")
        foto(a, "kz-agenda-3-agendado")
        ok(not errs, "sem erros de JavaScript: " + "; ".join(errs[:3]))
        nav.close()
finally:
    srv.terminate()
print("\nERROS:", erros if erros else "nenhum")
