"""Caixa do 2Kclick (para quem usa sem a 2kStore): abrir com fundo, sangria, pedidos concluídos e cancelados, fechar com o que foi
contado, conferência impressa nos modelos da 2kStore e envio aos administradores (Telegram com arquivo, WhatsApp com texto pronto); caixa cego.
Uso: python testes/t_caixa.py [pasta-para-prints]"""
import os, sys, json, time, socket, tempfile, subprocess, threading, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SAIDA = sys.argv[1] if len(sys.argv) > 1 else None
TG = []; erros = []
def ok(c, t):
    print(("OK   " if c else "FALHA"), t, flush=True)
    if not c: erros.append(t)
class Tele(BaseHTTPRequestHandler):
    def do_POST(self):
        TG.append((self.path, self.rfile.read(int(self.headers["Content-Length"])).decode("utf-8", "replace")))
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b'{"ok":true}')
    def log_message(self, *a): pass
def livre():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p
tmp = tempfile.mkdtemp(); tele = HTTPServer(("127.0.0.1", 0), Tele); threading.Thread(target=tele.serve_forever, daemon=True).start()
amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(livre()), "BACKUP_HORAS": "", "TELEGRAM_API": f"http://127.0.0.1:{tele.server_address[1]}"}
node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); node("servidor/semear.js")
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
def pedido(nome, pag):
    corpo0 = json.dumps({"itens": [{"id": "i5", "qtd": 4}], "tipo": "retirada", "nome": nome, "whatsapp": "85999990077", "pagamento": pag, "avisoWhatsapp": False}).encode()
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(base + "/api/publico/lojas/bella-massa/pedidos", corpo0, {"Content-Type": "application/json"})).read())["numero"]
    except urllib.error.HTTPError as e: print("ERRO PEDIDO", e.read()); raise
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); pg = ctx.new_page(); pg.on("pageerror", lambda e: erros.append(str(e)))
        api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "entrou")
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); q = f"?loja={bella['id']}"
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"caixa": {"modelo": "kstore", "imprimir": "auto", "enviar": {"telegram": True, "whatsapp": True}, "telegramToken": "123456:ABCDEFGHIJKLMNOPQRSTUVWXYZ", "telegramChats": "111", "zaps": "85999990000"}}})
        r = api.patch(base + "/api/painel/loja" + q, data={"config": {"caixa": {"telegramToken": "errado"}}}); ok(r.status == 400, "token do Telegram inválido é recusado")
        r = api.post(base + "/api/painel/caixa/movimento" + q, data={"tipo": "sangria", "valor": 100, "motivo": "x"}); ok(r.status == 409, "sem caixa aberto não lança sangria")
        r = api.post(base + "/api/painel/caixa/abrir" + q, data={"fundo": 5000}).json(); ok(r["aberto"]["numero"] == 1 and r["aberto"]["fundo"] == 5000, "caixa nº 1 aberto com fundo de R$ 50,00")
        ok(api.post(base + "/api/painel/caixa/abrir" + q, data={"fundo": 0}).status == 409, "não abre dois caixas")
        n1, n2, n3 = pedido("Ana", "Pix"), pedido("Bia", "Dinheiro"), pedido("Caio", "Pix")
        for n in (n1, n2):
            for st in ("preparo", "pronto", "entregue"): api.post(base + f"/api/painel/pedidos/{n}/status" + q, data={"status": st})
        api.post(base + f"/api/painel/pedidos/{n3}/status" + q, data={"status": "cancelado", "motivo": "Cliente desistiu"})
        ok(api.post(base + "/api/painel/caixa/movimento" + q, data={"tipo": "sangria", "valor": 2000, "motivo": ""}).status == 400, "sangria sem motivo é recusada")
        api.post(base + "/api/painel/caixa/movimento" + q, data={"tipo": "sangria", "valor": 2000, "motivo": "Depósito"})
        s = api.get(base + "/api/painel/caixa" + q).json(); d = s["dados"]
        pix = next(f for f in d["formas"] if f["forma"] == "Pix"); din = next(f for f in d["formas"] if f["forma"] == "Dinheiro")
        ok(d["estat"]["vendas"] == 2 and len(d["cancelamentos"]["vendas"]) == 1 and d["cancelamentos"]["vendas"][0]["motivo"] == "Cliente desistiu", "2 pedidos concluídos e 1 cancelado com motivo")
        ok(din["calculado"] == pix["calculado"] + 5000 - 2000, "dinheiro na gaveta = vendas em dinheiro + fundo − sangria")
        # Fechamento pela tela
        pg.goto(base + f"/painel{q}#caixa"); pg.wait_for_selector("#cxFechar")
        ok("Caixa nº 1 aberto" in pg.inner_text("#cxSessao") and pg.locator("#caixa").count() == 1, "tela do caixa: aberto, com o movimento do dia embaixo")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "caixa-1-aberto.png"), full_page=False)
        pg.evaluate("() => { window.__impressos = []; window.print = () => { window.__impressos.push(document.getElementById('area-impressao').innerHTML); }; window.open = (u) => { window.__abertos = (window.__abertos || []).concat(u); }; }")
        pg.click("#cxFechar"); pg.wait_for_selector("[data-dcl]")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "caixa-2-fechar.png"), full_page=False)
        pg.fill("[data-dcl='0']", f"{pix['calculado']/100:.2f}".replace(".", ","))
        pg.click("#fcOk")
        for _ in range(40):
            if pg.evaluate("window.__impressos.length") > 0: break
            pg.wait_for_timeout(200)
        h = pg.evaluate("window.__impressos[0]")
        ok("FECHAMENTO DE CAIXA" in h and "VALORES APURADOS" in h and "VENDA BRUTA" in h, "fechou e imprimiu no modelo tradicional")
        pg.wait_for_selector("text=Enviar pelo WhatsApp", timeout=8000)
        ok("wa.me/5585999990000?text=" in pg.inner_html(".janela, dialog, body"), "WhatsApp: botão com o fechamento escrito para o administrador")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "caixa-3-enviar.png"), full_page=False)
        ok(any(pth.endswith("/sendMessage") and "Fechamento de caixa 1" in b for pth, b in TG) and any(pth.endswith("/sendDocument") and "fechamento-caixa-1.html" in b for pth, b in TG), "Telegram: mensagem e o arquivo do fechamento")
        s = api.get(base + "/api/painel/caixa" + q).json()
        ok(s["aberto"] is None and s["historico"][0]["numero"] == 1 and s["historico"][0]["declarado"]["Pix"] == pix["calculado"], "caixa fechado e guardado com o que foi informado")
        d = api.get(base + f"/api/painel/caixa/{s['historico'][0]['id']}" + q).json()["dados"]
        ok(next(f for f in d["formas"] if f["forma"] == "Dinheiro")["informado"] == 0, "o que não foi informado conta como zero")
        # Caixa cego: tela não mostra valores e nada sai na impressora
        api.patch(base + "/api/painel/loja" + q, data={"config": {"caixa": {"modelo": "restaurante", "cego": True, "enviar": {"telegram": True}, "telegramToken": "123456:ABCDEFGHIJKLMNOPQRSTUVWXYZ", "telegramChats": "111"}}})
        api.post(base + "/api/painel/caixa/abrir" + q, data={"fundo": 0})
        pg.goto(base + f"/painel{q}#caixa"); pg.reload(); pg.wait_for_selector("#cxFechar")
        ok("Caixa cego" in pg.inner_text("#cxSessao") and pg.locator("#caixa").count() == 0 and pg.locator(".kpi").count() == 0, "caixa cego: sem valores e sem o movimento do dia na tela")
        pg.evaluate("() => { window.__impressos = []; window.print = () => window.__impressos.push(1); }"); TG.clear()
        pg.click("#cxFechar"); pg.wait_for_selector("[data-dcl]"); ok(pg.locator("[data-dif]").count() == 0, "caixa cego: o operador não vê o sistema nem a diferença")
        pg.click("#fcOk"); pg.wait_for_timeout(1500)
        ok(pg.evaluate("window.__impressos.length") == 0 and any(pth.endswith("/sendMessage") for pth, b in TG), "caixa cego: nada impresso, fechamento só para os administradores")
        nav.close()
finally:
    srv.terminate()
print("\nERROS:", erros if erros else "nenhum")
