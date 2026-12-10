"""Autoatendimento na mesa pelo QR Code (2Kclick): mesas com token, pedido do cliente na mesa, taxa de serviço opcional,
segurança do token (outra loja, QR trocado, mesa desligada), avisos de WhatsApp e a placa de QR para imprimir.
Uso: python testes/t_mesa.py [pasta-para-prints]"""
import os, re, sys, json, time, socket, tempfile, subprocess, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SAIDA = sys.argv[1] if len(sys.argv) > 1 else None
MSG = []
erros = []
def ok(c, t):
    print(("OK   " if c else "FALHA"), t)
    if not c: erros.append(t)
class Meta(BaseHTTPRequestHandler):
    def do_POST(self):
        MSG.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b'{"messages":[{"id":"wamid.1"}]}')
    def log_message(self, *a): pass
def livre():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

tmp = tempfile.mkdtemp(); meta = HTTPServer(("127.0.0.1", 0), Meta); threading.Thread(target=meta.serve_forever, daemon=True).start()
amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(livre()), "BACKUP_HORAS": "", "WA_TOKEN": "tk", "WA_TELEFONE_ID": "1", "WA_API": f"http://127.0.0.1:{meta.server_address[1]}/v26.0"}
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
        rev = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); pg = rev.new_page()
        pg.on("pageerror", lambda e: erros.append(str(e)))
        api = rev.request
        r = api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}); ok(r.ok, "revenda entrou")
        lojas = api.get(base + "/api/revenda/lojas").json()
        lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        bella = next(l for l in lojas if l["slug"] == "bella-massa"); outra = next(l for l in lojas if l["slug"] != "bella-massa")
        q = f"?loja={bella['id']}"
        # Loja aberta e autoatendimento ligado com taxa de 10%
        api.patch(base + "/api/painel/loja" + q, data={"aberta": True, "config": {"autoatendimento": {"ativo": True, "taxaServico": True, "taxaPct": 10, "entregaNaMesa": True, "aceiteAuto": True}}})
        r = api.post(base + "/api/painel/mesas" + q, data={"tipo": "mesa", "de": 1, "ate": 12}).json()
        ok(r["criadas"] == 12 and len(r["mesas"]) == 12, "12 mesas criadas, cada uma com o seu QR")
        m5 = next(m for m in r["mesas"] if m["numero"] == "5")
        ok(len(m5["token"]) >= 20, "token do QR longo e aleatório")
        # Cliente abre o QR no celular
        cli = nav.new_context(viewport={"width": 400, "height": 860}, locale="pt-BR").new_page(); cli.on("pageerror", lambda e: erros.append(str(e)))
        cli.goto(base + "/m/" + m5["token"]); cli.wait_for_selector("#mesaHub"); cli.click('[data-mh="cardapio"]'); cli.wait_for_selector(".item")
        ok("Mesa 5" in cli.inner_text(".faixa-mesa") and "10%" in cli.inner_text(".faixa-mesa"), "vitrine abre já na Mesa 5, avisando a taxa de serviço")
        zap = cli.locator(".ajuda-mesa .am-zap").get_attribute("href") or ""
        ok("wa.me/55" in zap and "Mesa%205" in zap and cli.locator(".zap-flutua").count() == 1, "contato da loja e ajuda pelo WhatsApp dizendo a mesa")
        if SAIDA: cli.screenshot(path=os.path.join(SAIDA, "mesa-1-vitrine.png"))
        cli.locator(".item", has_text="Pizza: monte a sua").click()
        cli.locator(".chip", has_text="Grande").click(); cli.locator("label.opcao", has_text="Calabresa").click(); cli.locator("label.opcao", has_text="Quatro queijos").click()
        cli.click("#adicionar"); cli.click("#abrirSacola"); cli.wait_for_selector("#finalizar")
        ok(cli.locator("#zap").count() == 1 and cli.locator("#bairro").count() == 0 and cli.locator("#pag").count() == 0, "sacola da mesa: só nome e WhatsApp (sem endereço nem pagamento)")
        cli.fill("#nome", "Ana"); cli.fill("#zap", "85999990000")
        if SAIDA: cli.screenshot(path=os.path.join(SAIDA, "mesa-2-sacola.png"))
        cli.click("#finalizar"); cli.wait_for_selector(".passos")
        ok("Mesa 5" in cli.inner_text("h1") and "Taxa de serviço" in cli.inner_text("body"), "acompanhamento do pedido com a mesa e a taxa de serviço")
        ok("pedido%20n%C2%BA" in (cli.locator(".ajuda-mesa .am-zap").get_attribute("href") or ""), "ajuda pelo WhatsApp também no acompanhamento, com o número do pedido")
        if SAIDA: cli.screenshot(path=os.path.join(SAIDA, "mesa-3-acompanhamento.png"))
        peds = api.get(base + "/api/painel/pedidos" + q).json(); pm = peds[0]
        ok(pm["tipo"] == "mesa" and pm["mesa"] == {"tipo": "mesa", "numero": "5"} and pm["status"] == "preparo" and pm["taxa"] == round(pm["subtotal"] * 0.1) and pm["origem"] == "mesa", "pedido entrou como Mesa 5, direto em preparo, com 10% de serviço")
        # Avisos no WhatsApp: pronto e servido
        api.post(base + f"/api/painel/pedidos/{pm['numero']}/status" + q, data={"status": "pronto"}); api.post(base + f"/api/painel/pedidos/{pm['numero']}/status" + q, data={"status": "entregue"})
        time.sleep(1.5)
        txt = json.dumps(MSG, ensure_ascii=False)
        ok("já vai para a mesa 5" in txt and "Bom apetite" in txt, "cliente recebe no WhatsApp: pronto (indo para a mesa) e servido")
        # Sem taxa de serviço
        api.patch(base + "/api/painel/loja" + q, data={"config": {"autoatendimento": {"ativo": True, "taxaServico": False}}})
        corpo = {"itens": [pm["itens"][0]["escolha"]], "mesaToken": m5["token"], "nome": "", "whatsapp": ""}
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data=corpo); ok(r.status == 201, "pedido sem nome nem WhatsApp vira 'Mesa 5'")
        p2 = api.get(base + "/api/painel/pedidos" + q).json()[0]; ok(p2["taxa"] == 0 and p2["cliente"] == "Mesa 5", "sem taxa de serviço quando a loja desliga")
        # Segurança do token
        r = api.post(base + f"/api/publico/lojas/{outra['slug']}/pedidos", data=corpo); ok(r.status == 403, "token de uma loja não serve para pedir em outra")
        api.post(base + f"/api/painel/mesas/{m5['id']}/novo-qr" + q)
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data=corpo); ok(r.status == 403, "QR trocado: o antigo para de valer")
        ok(api.get(base + "/m/" + m5["token"]).status == 404, "página do QR antigo não abre")
        m6 = next(m for m in api.get(base + "/api/painel/mesas" + q).json() if m["numero"] == "6")
        api.patch(base + f"/api/painel/mesas/{m6['id']}" + q, data={"ativa": False})
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={**corpo, "mesaToken": m6["token"]}); ok(r.status == 403, "mesa desligada não recebe pedido")
        r = api.post(base + "/api/publico/lojas/bella-massa/pedidos", data={**corpo, "mesaToken": "x" * 22}); ok(r.status == 403, "token inventado é recusado")
        # Placa para imprimir
        pg.goto(base + f"/qr?loja=bella-massa&mesas=1&painel={bella['id']}"); pg.wait_for_selector(".placa")
        ok(pg.locator(".placa").count() == 11 and "MESA 1" in pg.inner_text(".placa >> nth=0"), "folha com uma placa por mesa ligada (11)")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "mesa-4-placas.png"), full_page=False)
        pg.goto(base + f"/painel{q}#loja"); pg.wait_for_selector("#cartaoMesas .chip-mesa")
        ok(pg.locator(".chip-mesa").count() == 12, "painel mostra as 12 mesas")
        # Comandas: criadas pelo painel, separadas das mesas, com placa em cartão (8 por folha)
        pg.fill('[data-msde="comanda"]', "1"); pg.fill('[data-msate="comanda"]', "10"); pg.click('[data-mscriar="comanda"]')
        pg.wait_for_function("document.querySelectorAll('[data-mslista=comanda] .chip-mesa').length === 10")
        ok(pg.locator('[data-mslista="mesa"] .chip-mesa').count() == 12 and "Comanda 1" in pg.inner_text('[data-mslista="comanda"]'), "painel cria comandas pelo botão próprio e lista separado das mesas")
        if SAIDA: pg.locator("#cartaoMesas").screenshot(path=os.path.join(SAIDA, "mesa-5-painel.png"))
        cm = next(m for m in api.get(base + "/api/painel/mesas" + q).json() if m["tipo"] == "comanda" and m["numero"] == "7")
        cli.goto(base + "/m/" + cm["token"]); cli.wait_for_selector("#mesaHub"); cli.click('[data-mh="cardapio"]'); cli.wait_for_selector(".item")
        ok("Comanda 7" in cli.inner_text(".faixa-mesa") and "Comanda%207" in (cli.locator(".ajuda-mesa .am-zap").get_attribute("href") or ""), "QR da comanda abre na Comanda 7, com ajuda pelo WhatsApp")
        pg.goto(base + f"/qr?loja=bella-massa&mesas=comanda&painel={bella['id']}"); pg.wait_for_selector(".placa")
        ok(pg.locator(".placa").count() == 10 and "COMANDA 1" in pg.inner_text(".placa >> nth=0") and "MESA" not in pg.inner_text("body") and pg.locator(".folha.c8").count() == 2, "placas só das comandas, 8 por folha (2 folhas)")
        if SAIDA: pg.screenshot(path=os.path.join(SAIDA, "mesa-6-comandas.png"), full_page=True)
        nav.close()
finally:
    srv.terminate()
print("\nERROS:", erros if erros else "nenhum")
