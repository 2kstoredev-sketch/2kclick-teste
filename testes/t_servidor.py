"""Teste de ponta a ponta do 2Kclick com o servidor de verdade.

Cria um banco temporário, o usuário da revenda e as lojas de exemplo; depois a revenda cria o acesso
do lojista, o cliente faz um pedido e o lojista recebe em tempo real.
Uso: python testes/t_servidor.py [pasta-para-prints]   (precisa do Node 22+ e do Playwright)
"""
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import json
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SAIDA = sys.argv[1] if len(sys.argv) > 1 else None


def porta_livre():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def foto(pagina, nome):
    if SAIDA:
        pagina.screenshot(path=os.path.join(SAIDA, nome))


# Servidor falso da API do WhatsApp (Meta): guarda as mensagens recebidas.
MENSAGENS = []


class MetaFalsa(BaseHTTPRequestHandler):
    def do_POST(self):
        corpo = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert self.headers["Authorization"] == "Bearer token-teste"
        assert self.path == "/v26.0/123456/messages", self.path
        MENSAGENS.append(corpo)
        resp = json.dumps({"messages": [{"id": f"wamid.{len(MENSAGENS)}"}]}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(resp)

    def log_message(self, *a):
        pass


# Sistema integrado de mentira: recebe os webhooks do 2Kclick.
WEBHOOKS = []


class Receptor(BaseHTTPRequestHandler):
    def do_POST(self):
        corpo = self.rfile.read(int(self.headers["Content-Length"])).decode()
        WEBHOOKS.append({"h": dict(self.headers), "corpo": corpo})
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")

    def log_message(self, *a):
        pass


def mensagens(modelo):
    return [m for m in MENSAGENS if m["template"]["name"] == modelo]


def esperar(cond, segundos=8):
    fim = time.time() + segundos
    while time.time() < fim:
        if cond():
            return True
        time.sleep(0.1)
    raise AssertionError("tempo esgotado esperando condição")


def main():
    tmp = tempfile.mkdtemp()
    meta = HTTPServer(("127.0.0.1", 0), MetaFalsa)
    threading.Thread(target=meta.serve_forever, daemon=True).start()
    receptor = HTTPServer(("127.0.0.1", 0), Receptor)
    threading.Thread(target=receptor.serve_forever, daemon=True).start()
    amb = {**os.environ, "BANCO": os.path.join(tmp, "teste.db"), "PORTA": str(porta_livre()), "BACKUP_HORAS": "",
           "INTEGRACAO_PERMITIR_LOCAL": "1", "WA_TOKEN": "token-teste", "WA_TELEFONE_ID": "123456", "WA_API": f"http://127.0.0.1:{meta.server_address[1]}/v26.0"}
    node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
    node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda Teste", "SenhaForte123")
    node("servidor/semear.js")
    srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    base = f"http://127.0.0.1:{amb['PORTA']}"
    erros = []
    try:
        for _ in range(50):
            try:
                socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
            except OSError:
                time.sleep(0.1)
        with sync_playwright() as p:
            nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])

            def nova(largura=1280):
                ctx = nav.new_context(viewport={"width": largura, "height": 860}, bypass_csp=True, locale="pt-BR", timezone_id="America/Sao_Paulo")  # o teste usa avaliações que a CSP bloqueia
                pg = ctx.new_page()
                pg.on("console", lambda m: m.type == "error" and not re.search(r"status of 4\d\d", m.text) and erros.append(m.text))
                pg.on("pageerror", lambda e: erros.append(str(e)))
                return pg

            # 1) Revenda entra e cria o acesso do lojista
            rev = nova()
            rev.goto(base + "/revenda")
            rev.wait_for_url("**/entrar**")
            rev.fill("#email", "revenda@kinfor.com.br"); rev.fill("#senha", "SenhaForte123"); rev.click("#entrar")
            rev.wait_for_selector(".loja-compacta")
            foto(rev, "s1-revenda.png")
            rev.fill("#busca", "bella")
            rev.wait_for_function("document.querySelectorAll('.loja-compacta').length === 1")
            rev.locator(".loja-compacta", has_text="Pizzaria Bella Massa").click()
            rev.wait_for_selector(".acoes-grandes")
            rev.click(".acoes-grandes [data-acao=acesso]")
            rev.fill("#email", "dono@bellamassa.com.br"); rev.click("#gerar")
            rev.wait_for_selector(".erro-caixa")
            senha = re.search(r"Senha provisória: (\S+)", rev.locator(".erro-caixa").inner_text()).group(1)
            rev.keyboard.press("Escape")

            # 2) Lojista entra no painel
            loj = nova()
            loj.goto(base + "/entrar")
            loj.fill("#email", "dono@bellamassa.com.br"); loj.fill("#senha", senha); loj.click("#entrar")
            loj.wait_for_selector(".quadro")
            loj.click("body")  # libera o som
            # Cadastra o motoboy
            loj.goto(base + "/painel#loja")
            loj.wait_for_selector("#entNome")
            loj.fill("#entNome", "João Motoboy"); loj.fill("#entZap", "85988887777"); loj.click("#addEnt")
            loj.wait_for_selector("text=João Motoboy")
            loj.goto(base + "/painel#pedidos")
            loj.wait_for_selector(".quadro")
            antes = loj.locator(".coluna").first.locator(".pedido").count()

            # 3) Cliente faz o pedido
            cli = nova(400)
            cli.goto(base + "/loja/bella-massa")
            cli.wait_for_selector(".item")
            cli.locator(".item", has_text="Pizza: monte a sua").click()
            cli.locator(".chip", has_text="Grande").click()
            cli.locator("label.opcao", has_text="Calabresa").click()
            cli.locator("label.opcao", has_text="Quatro queijos").click()
            assert "60,90" in cli.locator("#valor").inner_text()
            cli.click("#adicionar")
            cli.click("#abrirSacola")
            cli.select_option("#bairro", "1")  # Aldeota
            cli.fill("#end", "Rua das Flores, 200"); cli.fill("#nome", "Cliente Teste"); cli.fill("#zap", "85999998888")
            cli.fill("#cupom", "bemvindo10"); cli.click("#aplicar")
            cli.wait_for_function("document.querySelector('#totalF').innerText.includes('60,81')")
            foto(cli, "s2-sacola.png")
            cli.click("#finalizar")
            cli.wait_for_selector(".passos")
            numero = cli.locator("h1").inner_text().split("nº")[1].strip()
            foto(cli, "s3-acompanhar.png")

            # 4) Chega no painel em tempo real; lojista aceita; cliente vê mudar
            loj.wait_for_function(f"document.body.innerText.includes('#{numero}')", timeout=8000)
            assert loj.locator(".coluna").first.locator(".pedido").count() == antes + 1
            foto(loj, "s4-painel.png")
            # Tempo do pedido com cor (até 15 min = verde) e previsão
            card = loj.locator(".pedido", has_text=f"#{numero}")
            assert card.locator(".tempo.f-ok").count() == 1 and "previsão" in card.inner_text(), card.inner_text()
            loj.click(f"[data-avancar='{numero}']")
            cli.wait_for_function("document.querySelector('.passo.atual') && document.querySelector('.passo.atual').innerText.includes('Em preparo')", timeout=8000)

            # 4b) WhatsApp: cliente recebe "recebido" e "em preparo"; motoboy entra na rota e recebe endereço e mapa
            # Primeira mensagem: resumo completo (modo, previsão, itens com meio a meio, pagamento); depois "em preparo"
            esperar(lambda: len(mensagens("pedido_resumo")) >= 1 and len(mensagens("pedido_status")) >= 1)
            p0 = [x["text"] for x in mensagens("pedido_resumo")[0]["template"]["components"][0]["parameters"]]
            assert mensagens("pedido_resumo")[0]["to"] == "5585999998888"
            assert p0[0] == "Cliente Teste" and p0[1] == numero and "recebemos" in p0[3] and p0[4] == "Entrega em Rua das Flores, 200 - Aldeota", p0
            assert p0[5].startswith("até ") and "½ Calabresa + ½ Quatro queijos" in p0[6] and "Total R$" in p0[7] and "/loja/bella-massa?pedido=" in p0[8], p0
            assert all("\n" not in t for t in p0), "variável com quebra de linha"
            loj.click(f"[data-avancar='{numero}']")  # Saiu para entrega: pede o motoboy
            loj.check("input[name=ent]"); loj.click("#ok")
            esperar(lambda: len(mensagens("entrega_motoboy")) == 1)
            m = mensagens("entrega_motoboy")[0]
            pm = [x["text"] for x in m["template"]["components"][0]["parameters"]]
            assert m["to"] == "5585988887777", m["to"]
            assert pm[0] == numero and "Rua das Flores, 200" in pm[4] and pm[5].startswith("https://www.google.com/maps/search/?api=1&query=") and "wa.me/5585999998888" in pm[3], pm
            assert all("\n" not in t for t in pm), "variável com quebra de linha"
            esperar(lambda: any("saiu para entrega com João Motoboy" in x["template"]["components"][0]["parameters"][3]["text"] for x in mensagens("pedido_status")))
            cli.wait_for_function("document.body.innerText.includes('Saiu para entrega com João')", timeout=8000)
            loj.wait_for_function("document.body.innerText.includes('Motoboy ✓ enviado')", timeout=8000)
            foto(loj, "s4b-motoboy.png")

            # 4c) Comanda 80 mm e caixa: conclui a entrega, imprime e fecha o acerto do motoboy
            loj.evaluate("() => { window.print = () => { window.__impresso = document.getElementById('area-impressao').innerHTML; }; }")
            loj.click(f"[data-imprimir='{numero}']")
            loj.wait_for_function("window.__impresso && window.__impresso.includes('PEDIDO #')", timeout=5000)
            impresso = loj.evaluate("window.__impresso")
            assert f"PEDIDO #{numero}" in impresso and "Rua das Flores, 200" in impresso and "João Motoboy" in impresso and "60,81" in impresso, impresso[:300]
            loj.click(f"[data-avancar='{numero}']")  # Concluir (entregue)
            loj.wait_for_function(f"!document.querySelector(\"[data-avancar='{numero}']\")", timeout=5000)
            loj.goto(base + "/painel#caixa")
            loj.wait_for_selector("[data-fecharacerto]")
            texto_caixa = loj.locator("#caixa").inner_text().replace("\xa0", " ")
            assert "João Motoboy" in texto_caixa and "R$ 6,00" in texto_caixa, texto_caixa[:400]
            foto(loj, "s4c-caixa.png")
            loj.evaluate("() => { window.print = () => { window.__impresso = document.getElementById('area-impressao').innerHTML; }; }")
            loj.click("[data-imprimiracerto]")
            loj.wait_for_function("window.__impresso.includes('ACERTO DO MOTOBOY')", timeout=5000)
            loj.click("[data-fecharacerto]"); loj.click("#sim")
            loj.wait_for_selector("#caixa >> text=Acertado")
            # Fechamento de caixa completo: recusa um pedido com motivo e confere cancelamentos, estatísticas e a impressão
            corpo = json.dumps({"itens": [{"id": "i5", "qtd": 3}], "tipo": "retirada", "nome": "Pedido Recusado", "whatsapp": "85999990077", "pagamento": "Pix", "avisoWhatsapp": False}).encode()
            recusado = json.loads(urllib.request.urlopen(urllib.request.Request(base + "/api/publico/lojas/bella-massa/pedidos", corpo, {"Content-Type": "application/json"})).read())["numero"]
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector(f"[data-recusar='{recusado}']")
            loj.click(f"[data-recusar='{recusado}']"); loj.select_option("#motivo", "Item em falta"); loj.click("#sim")
            loj.wait_for_selector(f".pedido >> text=Motivo: Item em falta")
            loj.goto(base + "/painel#caixa"); loj.wait_for_selector("#caixa >> text=Estatísticas do dia")
            tc = loj.locator("#caixa").inner_text().replace("\xa0", " ")
            assert "Item em falta" in tc and "Pizza: monte a sua" in tc and re.search(r"\d+,\d%|\d+%", tc), tc[:900]
            foto(loj, "s4d-fechamento.png")
            loj.evaluate("() => { window.print = () => { window.__impresso = document.getElementById('area-impressao').innerText; }; }")
            loj.click("#imprimirFechamento")
            loj.wait_for_function("window.__impresso && window.__impresso.includes('FECHAMENTO DE CAIXA')", timeout=5000)
            fech = loj.evaluate("window.__impresso").replace("\xa0", " ")
            assert "CANCELAMENTOS" in fech and "Item em falta" in fech and "Efetivados" in fech and "Pix (" in fech and "." not in re.search(r"Cancelados\s*\d+ \(([^)]*)\)", fech).group(1), fech
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector(".quadro")

            # 5) Engano de uso mostra orientação; o erro fica registrado
            loj.goto(base + "/painel#loja")
            loj.wait_for_selector("#zapLoja")
            loj.fill("#zapLoja", "85"); loj.click("#salvarLoja")
            loj.wait_for_selector(".janela >> text=WhatsApp incompleto")
            foto(loj, "s5-erro-uso.png")
            loj.keyboard.press("Escape")
            # 5b) Editor do cardápio: grupo de adicionais, item com foto e tamanhos
            import numpy as np, cv2
            foto_teste = os.path.join(tmp, "pastel.jpg")
            img = np.full((900, 1400, 3), (40, 140, 230), np.uint8); cv2.circle(img, (700, 450), 300, (30, 200, 250), -1)
            cv2.imwrite(foto_teste, img)
            loj.goto(base + "/painel#cardapio")
            loj.wait_for_selector("#grupos")
            loj.click("#grupos"); loj.click("#novoGrupo")
            loj.fill("#gnome", "Molhos"); loj.fill("#gmin", "0"); loj.fill("#gmax", "2")
            loj.fill("[data-onome='0']", "Barbecue"); loj.fill("[data-opreco='0']", "2,00")
            loj.click("#addOp"); loj.fill("[data-onome='1']", "Alho"); loj.fill("[data-opreco='1']", "0")
            loj.click("#gsalvar")
            loj.wait_for_selector("#listaGrupos >> text=Molhos")
            loj.keyboard.press("Escape")
            loj.click("#novoItem")
            loj.fill("#nome", "Pastel de teste"); loj.fill("#desc", "Pastel crocante de carne")
            with loj.expect_file_chooser() as fc:
                loj.click("#trocarFoto")
            fc.value.set_files(foto_teste)
            loj.wait_for_selector("#previa img")
            loj.click("#addTam"); loj.fill("[data-tnome='0']", "Pequeno"); loj.fill("[data-tpreco='0']", "10,00")
            loj.click("#addTam"); loj.fill("[data-tnome='1']", "Grande"); loj.fill("[data-tpreco='1']", "15,00")
            loj.locator("label.item-linha", has_text="Molhos").locator("input").check()
            foto(loj, "s5b-editor.png")
            loj.click("#salvar")
            loj.wait_for_selector(".item-linha >> text=Pastel de teste")
            assert loj.locator(".item-linha", has_text="Pastel de teste").locator(".mini img").count() == 1
            # Vitrine mostra a foto e o servidor calcula o preço com tamanho e molho
            dados = json.loads(urllib.request.urlopen(base + "/api/publico/lojas/bella-massa").read())
            item = [i for c in dados["categorias"] for i in c["itens"] if i["nome"] == "Pastel de teste"][0]
            assert item["foto"].startswith("/fotos/") and item["tamanhos"][1]["preco"] == 1500, item
            gid = [g for g, G in dados["grupos"].items() if G["nome"] == "Molhos"][0]
            assert urllib.request.urlopen(base + item["foto"]).read()[:2] == b"\xff\xd8", "foto não é JPEG"
            corpo = json.dumps({"itens": [{"id": item["id"], "tam": 1, "sel": {gid: [0, 1]}, "qtd": 2}], "tipo": "retirada", "nome": "Teste Preço",
                                "whatsapp": "85999990000", "pagamento": "Pix", "avisoWhatsapp": False}).encode()
            r = json.loads(urllib.request.urlopen(urllib.request.Request(base + "/api/publico/lojas/bella-massa/pedidos", corpo, {"Content-Type": "application/json"})).read())
            assert r["total"] == 3400, r  # (15,00 + 2,00 + 0,00) x 2
            cli.goto(base + "/loja/bella-massa?item=" + item["id"])
            cli.wait_for_selector(".janela .foto-g img")
            cli.wait_for_selector(".janela >> text=Molhos")

            # 5b2) Produto de grade (roupa) com várias fotos e foto por cor
            fotos3 = []
            for n, cor in enumerate([(20, 20, 20), (240, 240, 240), (200, 120, 40)]):
                arq = os.path.join(tmp, f"camisa{n}.jpg"); cv2.imwrite(arq, np.full((800, 600, 3), cor, np.uint8)); fotos3.append(arq)
            loj.goto(base + "/painel#cardapio"); loj.wait_for_selector("#novoItem")
            loj.click("#novoItem")
            loj.fill("#nome", "Camiseta de teste"); loj.fill("#desc", "Algodão")
            with loj.expect_file_chooser() as fc:
                loj.click("#trocarFoto")
            fc.value.set_files(fotos3)
            loj.wait_for_function("document.querySelectorAll('#previa .mini-foto').length === 3", timeout=15000)
            loj.check("#usaGrade")
            loj.fill("#gCores", "Preto, Branco"); loj.press("#gCores", "Tab")
            loj.fill("#gTams", "P, M"); loj.press("#gTams", "Tab")
            for k, q in {"Preto|P": "2", "Preto|M": "0", "Branco|P": "1", "Branco|M": "3"}.items():
                loj.fill(f"[data-est='{k}']", q)
            loj.select_option("[data-fcor='Branco']", label="Foto 3")
            loj.fill("#preco", "49,90")
            foto(loj, "s5b2-grade.png")
            loj.click("#salvar")
            loj.wait_for_selector(".item-linha >> text=Camiseta de teste")
            dados = json.loads(urllib.request.urlopen(base + "/api/publico/lojas/bella-massa").read())
            cam = [i for c in dados["categorias"] for i in c["itens"] if i["nome"] == "Camiseta de teste"][0]
            assert len(cam["fotos"]) == 3 and cam["foto"] == cam["fotos"][0], cam
            assert cam["variacoes"]["fotoDaCor"]["Branco"] == cam["fotos"][2] and cam["variacoes"]["estoque"]["Preto|M"] == 0 and cam["preco"] == 4990, cam["variacoes"]
            cli.goto(base + "/loja/bella-massa?item=" + cam["id"])
            cli.wait_for_selector("#galCont")
            assert cli.locator("#galCont").inner_text() == "1/3"
            cli.locator(".chip", has_text="Branco").click()
            cli.wait_for_function("document.querySelector('#galCont').innerText === '3/3'", timeout=5000)
            cli.locator(".chip", has_text="Preto").click()
            assert cli.locator("[data-tamv='1']").is_disabled(), "Preto M sem estoque"
            foto(cli, "s5b3-galeria.png")

            # 5c) QR Code da loja: lê o código impresso e confere o endereço
            qr = nova()
            qr.goto(base + "/qr?loja=bella-massa")
            qr.wait_for_selector(".placa .qr svg")
            png = os.path.join(tmp, "qr.png")
            qr.locator(".placa .qr").first.screenshot(path=png)
            lido, _, _ = cv2.QRCodeDetector().detectAndDecode(cv2.imread(png))
            assert lido == base + "/loja/bella-massa", lido
            qr.select_option("#copias", "4")
            assert qr.locator(".placa").count() == 4
            foto(qr, "s5c-qr.png")

            loj.goto(base + "/painel#relatorios")
            loj.wait_for_selector(".propaganda")
            loj.wait_for_selector("#rel .kpi")
            foto(loj, "s6-relatorios.png")
            # Relatório de pedidos com busca e pedidos por cliente; planilha CSV
            loj.click("[data-vista=pedidos]"); loj.wait_for_selector(f"tr[data-verped='{numero}']")
            loj.fill("#relBusca", "Cliente Teste"); loj.click("#relBuscar")
            loj.wait_for_function("document.querySelectorAll('tr[data-verped]').length === 1", timeout=5000)
            assert loj.locator(f"tr[data-verped='{numero}']").count() == 1
            with loj.expect_download() as dl:
                loj.click("#relCsv")
            csv = open(dl.value.path(), encoding="utf-8-sig").read()
            assert "Cliente Teste" in csv and "Pedido Recusado" not in csv, csv
            loj.fill("#relBusca", ""); loj.click("#relBuscar")
            loj.click("[data-vista=clientes]"); loj.wait_for_selector(".tabela-rel >> text=Pedido Recusado", state="detached", timeout=5000)
            loj.wait_for_selector(".tabela-rel >> text=Cliente Teste")
            foto(loj, "s6b-clientes.png")
            # Opções de impressão: letra grande, sem adicionais e agrupada; reimpressão a partir do relatório
            loj.goto(base + "/painel#conta"); loj.wait_for_selector("#impFonte")
            loj.select_option("#impFonte", "grande"); loj.uncheck("#impAdicionais"); loj.check("#impAgrupar")
            loj.goto(base + "/painel#relatorios"); loj.wait_for_selector("[data-vista=pedidos]")
            loj.click("[data-vista=pedidos]"); loj.wait_for_selector(f"tr[data-verped='{numero}']")
            loj.evaluate("() => { window.print = () => { window.__impresso = document.getElementById('area-impressao').innerHTML; }; }")
            loj.click(f"tr[data-verped='{numero}']"); loj.click("#reimprimir")
            loj.wait_for_function("window.__impresso && window.__impresso.includes('PEDIDO #')", timeout=5000)
            imp = loj.evaluate("window.__impresso")
            assert "cp-grande" in imp and "Calabresa" not in imp and "Pizza: monte a sua" in imp, imp[:500]

            # Pedidos, pagamento e horário: aceite automático, tempos, formas de pagamento e horário com 2 turnos
            from datetime import datetime
            from zoneinfo import ZoneInfo
            hoje = (datetime.now(ZoneInfo("America/Sao_Paulo")).weekday() + 1) % 7  # 0 = domingo
            loj.goto(base + "/painel#loja"); loj.wait_for_selector("#cartaoConfig")
            loj.check("#cfgHorarioAuto")
            loj.fill("[data-dia='1'][data-turno='0'][data-k='ini']", "18:00"); loj.click("#salvarCfg")
            loj.wait_for_selector(".janela >> text=Segunda, 1º turno: preencha a hora de abrir e a de fechar")
            loj.keyboard.press("Escape")
            loj.fill("[data-dia='1'][data-turno='0'][data-k='ini']", "00:00"); loj.fill("[data-dia='1'][data-turno='0'][data-k='fim']", "00:00")
            loj.click("#copiarSegunda")
            loj.check("#cfgAceite"); loj.fill("#cfgTempoRet", "25"); loj.uncheck("[data-forma='Cartão de débito']"); loj.check("[data-forma='Vale-refeição']")
            foto(loj, "s6c-config.png")
            loj.click("#salvarCfg")
            loj.wait_for_selector("text=a loja está aberta agora")
            pub = json.loads(urllib.request.urlopen(base + "/api/publico/lojas/bella-massa").read())
            assert pub["aberta"] and pub["pagamentos"] == ["Pix", "Cartão de crédito", "Dinheiro", "Vale-refeição"] and pub["horario"].startswith("Hoje: 00:00"), pub["pagamentos"]
            ruim = json.dumps({"itens": [{"id": "i5", "qtd": 3}], "tipo": "retirada", "nome": "Débito", "whatsapp": "85999990088", "pagamento": "Cartão de débito"}).encode()
            try:
                urllib.request.urlopen(urllib.request.Request(base + "/api/publico/lojas/bella-massa/pedidos", ruim, {"Content-Type": "application/json"})); raise AssertionError("aceitou débito")
            except urllib.error.HTTPError as e:
                assert e.code == 400 and "formas de pagamento da loja" in json.loads(e.read())["erro"]
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector(".quadro")
            corpo = json.dumps({"itens": [{"id": "i5", "qtd": 3}], "tipo": "retirada", "nome": "Aceite Automático", "whatsapp": "85999990099", "pagamento": "Vale-refeição"}).encode()
            auto = json.loads(urllib.request.urlopen(urllib.request.Request(base + "/api/publico/lojas/bella-massa/pedidos", corpo, {"Content-Type": "application/json"})).read())
            loj.wait_for_function("document.querySelectorAll('.coluna')[1].innerText.includes('Aceite Automático')", timeout=8000)
            acomp = json.loads(urllib.request.urlopen(base + "/api/publico/pedidos/" + auto["token"]).read())
            assert acomp["status"] == "preparo" and acomp["previsao"], acomp
            from datetime import timezone
            delta = (datetime.fromisoformat(acomp["previsao"].replace("Z", "+00:00")) - datetime.fromisoformat(acomp["criado"].replace("Z", "+00:00"))).total_seconds()
            assert abs(delta - 25 * 60) < 2, delta
            esperar(lambda: any(m["to"] == "5585999990099" and "aceito" in m["template"]["components"][0]["parameters"][3]["text"] for m in mensagens("pedido_resumo")))
            cli.goto(base + "/loja/bella-massa?pedido=" + auto["token"]); cli.wait_for_selector("text=Pronto para retirar até")
            # Horário automático fecha a loja quando hoje não tem turno
            semana = [[] if d == hoje else [{"ini": "00:00", "fim": "00:00"}] for d in range(7)]
            r = loj.request.patch(base + "/api/painel/loja", data={"config": {"horarioAuto": True, "semana": semana}})
            assert r.ok and r.json()["aberta"] is False, r.text()
            loj.wait_for_selector("#estadoLoja >> text=Fechada")
            pub = json.loads(urllib.request.urlopen(base + "/api/publico/lojas/bella-massa").read())
            assert not pub["aberta"] and pub["abreAs"].startswith("amanhã às 00:00") and pub["horario"] == "Hoje não abre", pub
            cli.goto(base + "/loja/bella-massa"); cli.wait_for_selector("text=Fechado agora · abre amanhã às 00:00")
            # 0.9.0 — endereço, Pix, frete grátis, agendamento, fidelidade e avaliação no Google
            def pub(caminho, corpo=None):
                req = urllib.request.Request(base + caminho, json.dumps(corpo).encode() if corpo is not None else None, {"Content-Type": "application/json"})
                try:
                    return 200, json.loads(urllib.request.urlopen(req).read())
                except urllib.error.HTTPError as e:
                    return e.code, json.loads(e.read())
            def painel(metodo, caminho, corpo=None):
                r = loj.request.fetch(base + caminho, method=metodo, data=corpo)
                return r.status, r.json()
            cod, ruim = painel("PATCH", "/api/painel/loja", {"config": {"pix": {"tipo": "CPF", "chave": "123", "titular": "Fulano"}}})
            assert cod == 400 and "11 números" in ruim["erro"], ruim
            cod, cfgr = painel("PATCH", "/api/painel/loja", {"config": {"endereco": "Av. Doutor Theberge, 1118 - Álvaro Weyne", "pix": {"tipo": "CNPJ", "chave": "11.222.333/0001-81", "titular": "Pizzaria Bella Massa LTDA", "banco": "PagSeguro"},
                "freteGratisAcima": 15000, "agendamento": True, "antecedencia": 30, "fidelidade": {"ativo": True, "pedidos": 2, "pct": 10}, "linkGoogle": "https://g.page/r/teste/review"}})
            assert cod == 200 and cfgr["config"]["pix"]["banco"] == "PagSeguro" and cfgr["aberta"] is False, cfgr
            # Loja fechada pelo horário, mas aceita pedido agendado para amanhã ao meio-dia
            from datetime import timedelta
            amanha = (datetime.now(ZoneInfo("America/Sao_Paulo")) + timedelta(days=1)).replace(hour=12, minute=0, second=0, microsecond=0)
            base_ped = {"itens": [{"id": "i5", "qtd": 3}], "tipo": "retirada", "nome": "Encomenda", "whatsapp": "85911110000", "pagamento": "Pix"}
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", base_ped)
            assert cod == 400 and "Você pode agendar" in r["erro"], r
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "agendado": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()})
            assert cod == 400 and "30 minutos de antecedência" in r["erro"], r
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "agendado": amanha.isoformat()})
            assert cod == 200 or cod == 201, r
            ag = pub("/api/publico/pedidos/" + r["token"])[1]
            assert ag["agendado"] == ag["previsao"] and datetime.fromisoformat(ag["agendado"].replace("Z", "+00:00")) == amanha, ag
            assert ag["loja"]["pix"]["chave"] == "11.222.333/0001-81" and ag["loja"]["endereco"].startswith("Av. Doutor"), ag["loja"]
            cli.goto(base + "/loja/bella-massa?pedido=" + r["token"]); cli.wait_for_selector("#copiarPix"); cli.wait_for_selector("text=Agendado para")
            foto(cli, "s11-pix-agendado.png")
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector(".pedido.f-agendado >> text=Agendado para")
            # Volta ao normal para os passos seguintes
            r = loj.request.patch(base + "/api/painel/loja", data={"config": {"horarioAuto": False, "aceiteAuto": False}, "aberta": True})
            assert r.ok and r.json()["aberta"] is True
            # Troco claro, CPF na nota e observação
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "pagamento": "Dinheiro", "troco": "20"})
            assert cod == 400 and "menor que o total" in r["erro"], r
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "cpf": "111.111.111-11"})
            assert cod == 400 and "CPF ou CNPJ" in r["erro"], r
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "pagamento": "Dinheiro", "troco": "100", "cpf": "529.982.247-25", "obs": "Interfone quebrado"})
            tro = pub("/api/publico/pedidos/" + r["token"])[1]
            assert "troco para R$ 100,00 · levar R$ 58,00" in tro["pagamento"].replace("\xa0", " ") and tro["obs"] == "Interfone quebrado" and "cpf" not in tro, tro
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector(".pedido >> text=Interfone quebrado")
            loj.evaluate("() => { window.print = () => { window.__impresso = document.getElementById('area-impressao').innerText; }; }")
            loj.click(f"[data-imprimir='{r['numero']}']")
            loj.wait_for_function("window.__impresso && window.__impresso.includes('OBS.')", timeout=5000)
            imp = loj.evaluate("window.__impresso").replace("\xa0", " ")
            assert "LEVAR TROCO: R$ 58,00" in imp and "52998224725" in imp, imp
            # Cupom em reais com pedido mínimo e validade
            r = loj.request.patch(base + "/api/painel/loja", data={"cupons": [{"codigo": "DEZREAIS", "tipo": "valor", "valor": 1000, "minimo": 5000, "validade": "2099-12-31"},
                                                                              {"codigo": "VENCIDO", "tipo": "pct", "valor": 10, "validade": "2020-01-01"}]})
            assert r.ok, r.text()
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "cupom": "dezreais"})
            assert cod == 400 and "a partir de R$" in r["erro"].replace("\xa0", " "), r
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "cupom": "vencido"})
            assert cod == 400 and "venceu" in r["erro"], r
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "itens": [{"id": "i5", "qtd": 4}], "cupom": "dezreais"})
            assert r["total"] == 5600 - 1000, r
            # Fidelidade: a cada 2 pedidos concluídos, 10% no seguinte
            fid = {**base_ped, "whatsapp": "85922223333", "nome": "Cliente Fiel"}
            for _ in range(2):
                n = pub("/api/publico/lojas/bella-massa/pedidos", fid)[1]["numero"]
                for st_ in ["preparo", "pronto", "entregue"]:
                    assert painel("POST", f"/api/painel/pedidos/{n}/status", {"status": st_})[0] == 200
            assert pub("/api/publico/lojas/bella-massa/selos?whatsapp=85922223333")[1]["selos"] == 2
            cod, premio = pub("/api/publico/lojas/bella-massa/pedidos", fid)
            assert premio["total"] == 4200 - 420, premio
            assert pub("/api/publico/lojas/bella-massa/selos?whatsapp=85922223333")[1]["selos"] == 0
            # Avaliação depois de concluído; nota alta mostra o link do Google; só uma vez
            cod, r = pub(f"/api/publico/pedidos/{premio['token']}/avaliacao", {"nota": 5})
            assert cod == 400 and "concluído" in r["erro"], r
            for st_ in ["preparo", "pronto", "entregue"]:
                painel("POST", f"/api/painel/pedidos/{premio['numero']}/status", {"status": st_})
            cli.goto(base + "/loja/bella-massa?pedido=" + premio["token"]); cli.wait_for_selector("[data-nota='5']")
            cli.click("[data-nota='5']"); cli.fill("#comentario", "Chegou quentinha!"); cli.click("#enviarNota")
            cli.wait_for_selector("text=Conte também no Google")
            assert pub(f"/api/publico/pedidos/{premio['token']}/avaliacao", {"nota": 1})[0] == 400
            foto(cli, "s12-avaliacao.png")
            # Pedir de novo: a sacola volta com os mesmos itens
            cli.click("#pedirDeNovo"); cli.wait_for_selector("#finalizar")
            assert "Refrigerante" in cli.locator(".janela").inner_text(), cli.locator(".janela").inner_text()[:300]
            cli.keyboard.press("Escape")
            loj.goto(base + "/painel#relatorios"); loj.wait_for_selector("[data-vista=resumo]"); loj.click("[data-vista=resumo]"); loj.wait_for_selector("#rel .kpi")
            assert "5 ★" in loj.locator("#rel").inner_text() and "Chegou quentinha!" in loj.locator("#rel").inner_text()
            # Pausa rápida: fecha por 15 min e volta pelo botão
            cod, pz = painel("POST", "/api/painel/pausa", {"minutos": 15})
            assert cod == 200 and pz["pausada"], pz
            assert pub("/api/publico/lojas/bella-massa")[1]["aberta"] is False
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", base_ped)
            assert cod == 400 and "pausou" in r["erro"], r
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector("#fimPausa"); loj.click("#fimPausa")
            loj.wait_for_selector("#pausar")
            assert pub("/api/publico/lojas/bella-massa")[1]["aberta"] is True
            # Busca no cardápio
            loj.goto(base + "/painel#cardapio"); loj.wait_for_selector("#buscaItem")
            loj.fill("#buscaItem", "refri")
            assert loj.locator(".item-linha:visible").count() >= 1 and all("refri" in t.lower() for t in loj.locator(".item-linha:visible").all_inner_texts())
            foto(loj, "s13-busca-cardapio.png")
            # Reajuste em massa: +R$ 2,00 em produtos e adicionais (opção grátis continua grátis), prévia, aplicar e desfazer
            preco = lambda d, nome: [i for c in d["categorias"] for i in c["itens"] if i["nome"] == nome][0]
            antes = pub("/api/publico/lojas/bella-massa")[1]
            loj.fill("#buscaItem", "")
            loj.click("#reajuste"); loj.fill("#rjValor", "2,00"); loj.check("#rjAdic")
            loj.click("#rjVer"); loj.wait_for_selector("#rjPrevia >> text=vão mudar")
            foto(loj, "s14-reajuste.png")
            loj.click("#rjAplicar"); loj.wait_for_selector("#desfazerReajuste")
            depois = pub("/api/publico/lojas/bella-massa")[1]
            assert preco(depois, "Refrigerante 2L")["preco"] == preco(antes, "Refrigerante 2L")["preco"] + 200
            assert [t["preco"] for t in preco(depois, "Pizza: monte a sua")["tamanhos"]] == [t["preco"] + 200 for t in preco(antes, "Pizza: monte a sua")["tamanhos"]]
            sab = lambda d: {o["nome"]: o["preco"] for o in [G for G in d["grupos"].values() if G["nome"] == "Escolha os sabores"][0]["opcoes"]}
            assert sab(depois)["Calabresa"] == 0 and sab(depois)["Quatro queijos"] == sab(antes)["Quatro queijos"] + 200, sab(depois)
            loj.click("#desfazerReajuste"); loj.click("#sim"); loj.wait_for_selector("#desfazerReajuste", state="detached")
            assert preco(pub("/api/publico/lojas/bella-massa")[1], "Refrigerante 2L")["preco"] == preco(antes, "Refrigerante 2L")["preco"]
            # Histórico: salva uma cópia, reajusta +10% e volta pela versão guardada antes do reajuste
            loj.click("#historico"); loj.fill("#hsMotivo", "antes do teste"); loj.click("#hsSalvar")
            loj.wait_for_selector(".janela >> text=Cópia salva: antes do teste"); loj.keyboard.press("Escape")
            assert painel("POST", "/api/painel/reajuste", {"tipo": "pct", "valor": 10, "produtos": True, "aplicar": True})[0] == 200
            assert preco(pub("/api/publico/lojas/bella-massa")[1], "Refrigerante 2L")["preco"] == round(preco(antes, "Refrigerante 2L")["preco"] * 1.1)
            loj.click("#historico"); loj.locator(".item-linha", has_text="Antes do reajuste +10%").locator("[data-versao]").click()
            loj.wait_for_selector(".janela >> text=preço(s) voltam")
            foto(loj, "s14b-historico.png")
            loj.click("#hsRestaurar"); loj.wait_for_selector("text=Cardápio restaurado")
            assert preco(pub("/api/publico/lojas/bella-massa")[1], "Refrigerante 2L")["preco"] == preco(antes, "Refrigerante 2L")["preco"]
            vs = painel("GET", "/api/painel/versoes")[1]
            assert vs[0]["motivo"].startswith("Antes de restaurar") and any(v["motivo"] == "Cópia salva: antes do teste" for v in vs), [v["motivo"] for v in vs]
            # Duplicar categoria e item (para só renomear)
            ncat = len(antes["categorias"])
            loj.locator("[data-dupcat]").first.click(); loj.wait_for_selector(".cat-bloco h3 >> text=(cópia)")
            loj.locator(".item-linha", has_text="Refrigerante 2L").first.locator("[data-dupitem]").click()
            loj.wait_for_selector("#nome"); loj.fill("#nome", "Refrigerante 1L"); loj.fill("#preco", "9,00"); loj.click("#salvar")
            loj.wait_for_selector(".item-linha >> text=Refrigerante 1L")
            d2 = pub("/api/publico/lojas/bella-massa")[1]
            assert len(d2["categorias"]) == ncat + 1 and preco(d2, "Refrigerante 1L")["preco"] == 900, [c["nome"] for c in d2["categorias"]]
            # Bloquear cliente: trote não consegue pedir; "só revisar" não entra no aceite automático
            assert painel("POST", "/api/painel/bloqueios", {"whatsapp": "85911110000", "nome": "Trote", "motivo": "Pedido trote", "modo": "bloquear"})[0] == 200
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", base_ped)
            assert cod == 403 and "Fale com a loja" in r["erro"], r
            painel("PATCH", "/api/painel/loja", {"config": {"aceiteAuto": True}})
            painel("POST", "/api/painel/bloqueios", {"whatsapp": "5585933334444", "motivo": "Endereço falso", "modo": "revisar"})
            cod, r = pub("/api/publico/lojas/bella-massa/pedidos", {**base_ped, "whatsapp": "85933334444", "nome": "Suspeito"})
            assert cod in (200, 201) and pub("/api/publico/pedidos/" + r["token"])[1]["status"] == "novo", r
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector(".alerta-revisar >> text=Endereço falso")
            foto(loj, "s15-revisar.png")
            painel("PATCH", "/api/painel/loja", {"config": {"aceiteAuto": False}})
            loj.goto(base + "/painel#loja"); loj.wait_for_selector("[data-desbloq='85911110000']"); loj.click("[data-desbloq='85911110000']")
            loj.wait_for_selector("[data-desbloq='85911110000']", state="detached")
            assert pub("/api/publico/lojas/bella-massa/pedidos", base_ped)[0] in (200, 201)
            # Revenda: duplicar a loja (segunda unidade) e copiar um produto para outra loja
            r = rev.request.post(base + "/api/revenda/lojas/1/duplicar", data={"nome": "Bella Massa Unidade 2", "whatsapp": "85988880002", "cidade": "Caucaia/CE"})
            assert r.status == 201, r.text()
            dup = pub("/api/publico/lojas/" + r.json()["slug"])[1]
            orig = pub("/api/publico/lojas/bella-massa")[1]
            assert sum(len(c["itens"]) for c in dup["categorias"]) == sum(len(c["itens"]) for c in orig["categorias"]) and dup["aberta"] is False
            ft = preco(dup, "Pastel de teste")["foto"]
            assert ft.startswith(f"/fotos/{r.json()['id']}/") and urllib.request.urlopen(base + ft).read()[:2] == b"\xff\xd8", ft
            acai = rev.request.get(base + "/api/revenda/lojas").json()["lojas"]
            acai_id = [x for x in acai if x["nome"] == "Açaí da Praia"][0]["id"]
            cat_dest = rev.request.get(base + f"/api/revenda/lojas/{acai_id}/cardapio").json()[0]["id"]
            pizza_id = preco(orig, "Pizza: monte a sua")["id"]
            r = rev.request.post(base + "/api/revenda/copiar", data={"de": 1, "para": acai_id, "tipo": "item", "item": pizza_id, "categoriaDestino": cat_dest})
            assert r.ok and r.json()["copiados"] == 1, r.text()
            ac = pub("/api/publico/lojas/acai-da-praia")[1]
            pz = preco(ac, "Pizza: monte a sua")
            assert any(ac["grupos"][g]["nome"] == "Escolha os sabores" for g in pz["grupos"]), pz
            rev.goto(base + "/revenda#lojas"); rev.wait_for_selector(".loja-compacta")
            rev.locator(".loja-compacta", has_text="Pizzaria Bella Massa").first.click(); rev.click("[data-acao=copiar]")
            rev.wait_for_selector("#cpTipo"); rev.select_option("#cpTipo", "categoria"); rev.wait_for_selector("#cpCat")
            foto(rev, "s16-copiar.png")
            rev.keyboard.press("Escape")
            # Prévia do link da loja (Open Graph) para o WhatsApp
            html = urllib.request.urlopen(base + "/loja/bella-massa").read().decode()
            assert '<meta property="og:title" content="Pizzaria Bella Massa">' in html and 'og:image' in html, html[:600]
            r = loj.request.patch(base + "/api/painel/loja", data={"config": {"agendamento": False, "fidelidade": {"ativo": False, "pedidos": 2, "pct": 10}, "freteGratisAcima": 0}})
            assert r.ok

            # 6) Revenda: erros, backup, bloqueio por inadimplência
            rev.goto(base + "/revenda#erros")
            rev.wait_for_selector("text=WhatsApp incompleto")
            foto(rev, "s7-erros.png")
            rev.goto(base + "/revenda#backups")
            rev.click("#agora")
            rev.wait_for_selector("td >> text=manual")
            # Revenda no celular: fixa a loja, abre as ações e muda o status
            cel = nova(390)
            cel.goto(base + "/revenda#lojas")
            cel.wait_for_url("**/entrar**")
            cel.fill("#email", "revenda@kinfor.com.br"); cel.fill("#senha", "SenhaForte123"); cel.click("#entrar")
            cel.wait_for_selector(".loja-compacta")
            cel.locator(".loja-compacta", has_text="Açaí da Praia").locator("[data-fixar]").click()
            cel.wait_for_function("document.querySelector('.loja-compacta').innerText.includes('Açaí da Praia')")
            foto(cel, "s8-revenda-celular.png")
            cel.locator(".loja-compacta", has_text="Pizzaria Bella Massa").click()
            cel.wait_for_selector(".acoes-grandes")
            assert cel.locator(".acoes-grandes a[href='/painel?loja=1#cardapio']").count() == 1
            foto(cel, "s9-acoes-celular.png")
            cel.keyboard.press("Escape")
            r = cel.request.get(base + "/manifest.webmanifest"); assert r.ok and r.json()["short_name"] == "2Kclick"
            rev.goto(base + "/revenda#lojas")
            rev.wait_for_selector(".loja-compacta")
            rev.locator(".loja-compacta", has_text="Pizzaria Bella Massa").click()
            rev.click(".acoes-grandes [data-acao=status]")
            rev.select_option("#st", "inadimplente"); rev.click("#ok")
            rev.wait_for_selector("text=Loja atualizada")
            cli.goto(base + "/loja/bella-massa")
            cli.wait_for_selector("text=fora do ar")

            # 6b) Painel do lojista no celular: abas de pedidos; pedido novo leva para a aba Novos
            rev.goto(base + "/revenda#lojas"); rev.wait_for_selector(".loja-compacta")
            rev.locator(".loja-compacta", has_text="Pizzaria Bella Massa").click()
            rev.click(".acoes-grandes [data-acao=status]"); rev.select_option("#st", "ativa"); rev.click("#ok")
            rev.wait_for_selector("text=Loja atualizada")
            lc = nova(390)
            lc.goto(base + "/entrar")
            lc.fill("#email", "dono@bellamassa.com.br"); lc.fill("#senha", senha); lc.click("#entrar")
            lc.wait_for_selector(".abas-pedidos")
            assert lc.locator(".quadro").count() == 0
            lc.click("[data-col='saida']")
            lc.wait_for_selector(".lista-pedidos .pedido")
            corpo = json.dumps({"itens": [{"id": "i5", "qtd": 3}], "tipo": "retirada", "nome": "Balcão Celular", "whatsapp": "85999990011", "pagamento": "Pix"}).encode()
            urllib.request.urlopen(urllib.request.Request(base + "/api/publico/lojas/bella-massa/pedidos", corpo, {"Content-Type": "application/json"}))
            lc.wait_for_function("document.querySelector('[data-col=novo]').classList.contains('sel') && document.body.innerText.includes('Balcão Celular')", timeout=8000)
            foto(lc, "s10-pedidos-celular.png")

            # 7b) PDV online: venda direta no balcão (entra no caixa), agendamento e entrega em bairro fora da lista com taxa
            loj.goto(base + "/painel#pedidos"); loj.wait_for_selector("a >> text=Lançar pedido")
            assert "/loja/bella-massa?balcao=1" in loj.locator("a", has_text="Lançar pedido").get_attribute("href")
            def lancar(modo, extra=None):
                loj.goto(base + "/loja/bella-massa?balcao=1"); loj.wait_for_selector(".faixa-balcao")
                loj.locator(".item h3", has_text=re.compile(r"^Refrigerante 2L$")).first.click(); loj.click("#adicionar")
                loj.click("#abrirSacola"); loj.wait_for_selector("#bLancar")
                loj.click(f"[data-bmodo={modo}]")
                if extra: extra()
                loj.select_option("#bPag", "Dinheiro"); loj.fill("#bTroco", "50")
                loj.click("#bLancar"); loj.wait_for_selector("text=lançado")
            painel("POST", "/api/painel/pausa", {"minutos": 30})  # loja pausada: o balcão continua lançando
            lancar("direta")
            foto(loj, "s18-pdv-online.png")
            ult = painel("GET", "/api/painel/pedidos")[1][0]
            assert ult["origem"] == "balcao" and ult["status"] == "entregue" and ult["cliente"] == "Cliente balcão" and "troco" in ult["pagamento"], ult
            def agenda():
                loj.click("[data-agtipo=retirada]"); loj.select_option("#bDia", index=2); loj.fill("#bHora", "15:30")
            lancar("agendar", agenda)
            ag = painel("GET", "/api/painel/pedidos")[1][0]
            assert ag["agendado"] and ag["status"] == "preparo" and ag["tipo"] == "retirada", ag
            def entrega():
                loj.select_option("#bOrigem", "whatsapp"); loj.select_option("#bBairro", "__outro"); loj.fill("#bBairroNome", "Bairro Novo"); loj.fill("#bTaxa", "8,00"); loj.fill("#bEnd", "Rua X, 10")
                loj.fill("#bNome", "Cliente do Zap")
            lancar("entrega", entrega)
            en = painel("GET", "/api/painel/pedidos")[1][0]
            assert en["origem"] == "whatsapp" and en["bairro"] == "Bairro Novo" and en["taxa"] == 800 and en["status"] == "preparo", en
            painel("POST", "/api/painel/pausa", {"minutos": 0})
            loj.goto(base + "/painel#pedidos"); loj.goto(base + "/painel#caixa"); loj.wait_for_selector("#caixa >> text=Por origem do pedido")
            assert "Balcão" in loj.locator("#caixa").inner_text()

            # 8) API de integração: chave, webhook assinado, eventos com cursor, confirmação sem duplicar, status e cardápio
            import hmac, hashlib
            def v1(metodo, caminho, chave, corpo=None):
                req = urllib.request.Request(base + "/api/v1" + caminho, json.dumps(corpo).encode() if corpo is not None else None, method=metodo,
                                             headers={**({"Authorization": "Bearer " + chave} if chave else {}), "Content-Type": "application/json"})
                try:
                    return 200, json.loads(urllib.request.urlopen(req).read())
                except urllib.error.HTTPError as e:
                    return e.code, json.loads(e.read())
            loj.goto(base + "/painel#integracoes"); loj.wait_for_selector("#chCriar", state="attached")
            loj.locator("summary", has_text="Nova chave").click()
            loj.fill("#chNome", "KStore do caixa"); loj.check("[data-escopo='cardapio.escrever']"); loj.click("#chCriar")
            loj.wait_for_selector("#segredo"); chave = loj.locator("#segredo").inner_text().strip(); loj.keyboard.press("Escape")
            assert chave.startswith("kc_"), chave
            loj.locator("summary", has_text="Novo webhook").click()
            loj.fill("#whUrl", f"http://127.0.0.1:{receptor.server_address[1]}/2kclick"); loj.click("#whCriar")
            loj.wait_for_selector("#segredo"); segredo = loj.locator("#segredo").inner_text().strip(); loj.keyboard.press("Escape")
            foto(loj, "s17-integracoes.png")
            assert v1("GET", "/eventos", None)[0] == 401 and v1("GET", "/eventos", "kc_errada")[0] == 401
            # Código do PDV no item vai junto no pedido
            lj = painel("GET", "/api/painel/loja")[1]
            cat_pz = [c for c in lj["categorias"] if any(i["nome"] == "Pizza: monte a sua" for i in c["itens"])][0]
            pz = [i for i in cat_pz["itens"] if i["nome"] == "Pizza: monte a sua"][0]
            assert painel("PUT", f"/api/painel/itens/{cat_pz['id']}/{pz['id']}", {"nome": pz["nome"], "desc": pz["desc"], "codigo": "PZ-01", "categoria": cat_pz["id"],
                          "tamanhos": pz["tamanhos"], "grupos": pz["grupos"], "fotos": pz.get("fotos", [])})[0] == 200
            # Lê tudo pelo cursor
            desde, todos = 0, []
            while True:
                cod, ev = v1("GET", f"/eventos?desde={desde}&limite=5", chave)
                assert cod == 200, ev
                todos += ev["pedidos"]; desde = ev["proximo"]
                if not ev["temMais"]:
                    break
            assert len(todos) == len({p_["numero"] for p_ in todos}) and len(todos) > 10
            # Pedido novo: webhook assinado + aparece no cursor
            cod, novo = pub("/api/publico/lojas/bella-massa/pedidos", {"itens": [{"id": pz["id"], "tam": 1, "sel": {"sabores": [0, 4]}, "qtd": 1, "obs": "sem cebola"}],
                            "tipo": "retirada", "nome": "Via Integração", "whatsapp": "85977776666", "pagamento": "Dinheiro", "troco": "100", "cpf": "52998224725"})
            esperar(lambda: any(json.loads(w["corpo"])["evento"] == "pedido.criado" and json.loads(w["corpo"])["pedido"]["numero"] == novo["numero"] for w in WEBHOOKS))
            w = [w for w in WEBHOOKS if json.loads(w["corpo"])["evento"] == "pedido.criado"][-1]
            esperado = "v1=" + hmac.new(segredo.encode(), f"{w['h']['X-2Kclick-Timestamp']}.{w['corpo']}".encode(), hashlib.sha256).hexdigest()
            assert w["h"]["X-2Kclick-Assinatura"] == esperado, "assinatura do webhook não confere"
            pw = json.loads(w["corpo"])["pedido"]
            it0 = pw["itens"][0]
            assert it0["codigo"] == "PZ-01" and it0["observacao"] == "sem cebola" and [o["fracao"] for o in it0["opcoes"]] == [0.5, 0.5] and it0["tamanho"].startswith("Grande"), it0
            assert pw["pagamento"]["forma"] == "Dinheiro" and pw["pagamento"]["trocoPara"] == 10000 and pw["pagamento"]["troco"] == 10000 - pw["valores"]["total"] and pw["cliente"]["documento"] == "52998224725", pw
            ev = v1("GET", f"/eventos?desde={desde}", chave)[1]
            assert [p_["numero"] for p_ in ev["pedidos"]] == [novo["numero"]], ev
            desde = ev["proximo"]
            # Confirmar é idempotente; outro código para o mesmo pedido é recusado (não duplica no PDV)
            assert v1("POST", f"/pedidos/{novo['numero']}/confirmar", chave, {"codigoExterno": "VENDA-1"})[1]["jaConfirmado"] is False
            assert v1("POST", f"/pedidos/{novo['numero']}/confirmar", chave, {"codigoExterno": "VENDA-1"})[1]["jaConfirmado"] is True
            cod, r = v1("POST", f"/pedidos/{novo['numero']}/confirmar", chave, {"codigoExterno": "VENDA-2"})
            assert cod == 409 and "VENDA-1" in r["erro"], r
            assert v1("GET", f"/pedidos?naoConfirmados=1&status=novo", chave)[1]["pedidos"] and all(p_["integracao"]["confirmado"] is None for p_ in v1("GET", "/pedidos?naoConfirmados=1", chave)[1]["pedidos"])
            # Status pela API: cliente vê e o webhook avisa; passo inválido explica o que pode
            cod, r = v1("POST", f"/pedidos/{novo['numero']}/status", chave, {"status": "entregue"})
            assert cod == 409 and "Próximos possíveis: preparo, cancelado" in r["erro"], r
            assert v1("POST", f"/pedidos/{novo['numero']}/status", chave, {"status": "preparo"})[1]["status"] == "preparo"
            assert pub("/api/publico/pedidos/" + novo["token"])[1]["status"] == "preparo"
            esperar(lambda: any(json.loads(x["corpo"])["evento"] == "pedido.status" for x in WEBHOOKS))
            assert [p_["numero"] for p_ in v1("GET", f"/eventos?desde={desde}", chave)[1]["pedidos"]] == [novo["numero"]]
            # Cardápio: lê com o código do PDV e pausa o item pelo código
            card = v1("GET", "/cardapio", chave)[1]
            assert any(i["codigo"] == "PZ-01" for c in card["categorias"] for i in c["itens"])
            assert v1("PATCH", "/cardapio/itens/PZ-01", chave, {"disponivel": False})[1]["disponivel"] is False
            assert preco(pub("/api/publico/lojas/bella-massa")[1], "Pizza: monte a sua")["indisponivel"] is True
            v1("PATCH", "/cardapio/itens/PZ-01", chave, {"disponivel": True})
            # Permissões: chave só de leitura não muda status; chave revogada para de funcionar
            cod, so_ler = painel("POST", "/api/painel/integracoes/chaves", {"nome": "Só leitura", "escopos": ["pedidos.ler"]})
            assert v1("POST", f"/pedidos/{novo['numero']}/status", so_ler["chave"], {"status": "pronto"})[0] == 403
            assert painel("DELETE", f"/api/painel/integracoes/chaves/{so_ler['id']}")[0] == 200
            assert v1("GET", "/eventos", so_ler["chave"])[0] == 401
            # Webhook para endereço interno é recusado fora do modo de teste (unidade em t_regras); botão Testar e histórico de envios
            loj.goto(base + "/painel#pedidos"); loj.goto(base + "/painel#integracoes"); loj.wait_for_selector("[data-testarwh]"); loj.click("[data-testarwh]")
            esperar(lambda: any(json.loads(x["corpo"])["evento"] == "teste" for x in WEBHOOKS))
            loj.goto(base + "/painel#pedidos"); loj.goto(base + "/painel#integracoes"); loj.wait_for_selector(".tabela-rel >> text=entregue")
            assert urllib.request.urlopen(base + "/docs/api").read().decode().startswith("# API de integração 2Kclick")

            # 7) Lojista não entra na área da revenda
            r = loj.request.get(base + "/api/revenda/lojas")
            assert r.status == 403, r.status
            nav.close()
    except Exception:
        print("ERROS NO NAVEGADOR:", erros[-5:])
        raise
    finally:
        srv.terminate()
        log = srv.communicate(timeout=5)[0]
    if "ERRO" in log:
        print(log); sys.exit(1)
    if erros:
        print("ERROS NO NAVEGADOR:\n" + "\n".join(erros)); sys.exit(1)
    print(f"OK: pedido nº {numero} da loja ao painel em tempo real; erros, backup e bloqueio funcionando.")


if __name__ == "__main__":
    main()
