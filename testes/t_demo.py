"""Teste de ponta a ponta da demonstração do 2Kclick.

Sobe um servidor local na pasta demo/, faz um pedido na loja do cliente e confere
se ele chega no painel do lojista e se o status volta para a tela do cliente.
Uso: python testes/t_demo.py  (precisa do Playwright com Chromium ou Chrome)
"""
import http.server
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "demo")
SAIDA = sys.argv[1] if len(sys.argv) > 1 else None


def servidor():
    os.chdir(RAIZ)
    h = http.server.SimpleHTTPRequestHandler
    h.log_message = lambda *a: None
    s = socketserver.TCPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f"http://127.0.0.1:{s.server_address[1]}"


def foto(pagina, nome):
    if SAIDA:
        pagina.screenshot(path=os.path.join(SAIDA, nome), full_page=False)


def main():
    srv, base = servidor()
    erros = []
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 860})
        ctx.on("weberror", lambda e: erros.append(str(e.error)))

        inicio = ctx.new_page()
        inicio.on("console", lambda m: m.type == "error" and erros.append(m.text))
        inicio.goto(base + "/index.html")
        inicio.wait_for_timeout(1200)
        foto(inicio, "1-inicio.png")

        painel = ctx.new_page()
        painel.on("console", lambda m: m.type == "error" and erros.append(m.text))
        painel.goto(base + "/painel.html?loja=bella-massa")
        painel.wait_for_selector(".quadro")
        antes = painel.locator(".coluna").first.locator(".pedido").count()

        loja = ctx.new_page()
        loja.set_viewport_size({"width": 400, "height": 860})
        loja.on("console", lambda m: m.type == "error" and erros.append(m.text))
        loja.goto(base + "/loja.html?loja=bella-massa")
        loja.wait_for_selector(".item")
        foto(loja, "2-loja.png")

        # Pizza meio a meio, tamanho Grande, borda de catupiry
        loja.locator(".item", has_text="Pizza: monte a sua").click()
        assert loja.locator("#adicionar").is_disabled(), "deveria exigir os sabores"
        loja.locator(".chip", has_text="Grande").click()
        loja.locator("label.opcao", has_text="Calabresa").click()
        loja.locator("label.opcao", has_text="Quatro queijos").click()
        loja.locator("label.opcao", has_text="Catupiry +").click()
        foto(loja, "3-item.png")
        valor = loja.locator("#valor").inner_text()
        assert "68,90" in valor, f"preço errado: {valor}"  # Grande 54,90 + Quatro queijos 6,00 + borda 8,00
        loja.locator("#adicionar").click()
        loja.locator("#abrirSacola").click()
        loja.select_option("#bairro", "Aldeota")
        loja.fill("#end", "Rua das Flores, 200")
        loja.fill("#nome", "Teste Automático")
        loja.fill("#zap", "85999998888")
        loja.fill("#cupom", "bemvindo10")
        loja.locator("#aplicar").click()
        foto(loja, "4-sacola.png")
        total = loja.locator("#totalF").inner_text()
        loja.locator("#finalizar").click()
        loja.wait_for_selector(".passos")
        foto(loja, "5-acompanhar.png")
        numero = loja.locator("h1").inner_text().split("nº")[1].strip()

        # O pedido chega no painel (evento de armazenamento entre abas)
        painel.wait_for_function(f"document.body.innerText.includes('#{numero}')", timeout=5000)
        assert painel.locator(".coluna").first.locator(".pedido").count() == antes + 1
        foto(painel, "6-painel.png")
        painel.locator(f"[data-avancar='{numero}']").click()
        loja.wait_for_function("document.querySelector('.passo.atual') && document.querySelector('.passo.atual').innerText.includes('Em preparo')", timeout=5000)

        # Loja de roupas: só deixa escolher tamanho com estoque
        loja.goto(base + "/loja.html?loja=moda-bela")
        loja.locator(".item", has_text="Camiseta básica").click()
        assert loja.locator("[data-tamv='G']").is_disabled(), "Preto G está sem estoque"
        loja.locator("[data-tamv='M']").click()
        foto(loja, "7-roupa.png")
        loja.locator("#adicionar").click()

        # Loja inadimplente fica fora do ar
        loja.goto(base + "/loja.html?loja=espetinho-do-ze")
        assert "fora do ar" in loja.locator("body").inner_text()

        rev = ctx.new_page()
        rev.on("console", lambda m: m.type == "error" and erros.append(m.text))
        rev.goto(base + "/revenda.html")
        rev.wait_for_selector(".loja-linha")
        assert "WhatsApp incompleto" in rev.locator("body").inner_html()
        foto(rev, "8-revenda.png")
        painel.goto(base + "/painel.html?loja=bella-massa#relatorios")
        painel.wait_for_selector(".barras")
        foto(painel, "9-relatorios.png")
        nav.close()
    srv.shutdown()
    print("total do pedido:", total, "· pedido nº", numero)
    if erros:
        print("ERROS NO NAVEGADOR:\n" + "\n".join(erros))
        sys.exit(1)
    print("OK: loja, painel e revenda funcionando.")


if __name__ == "__main__":
    main()
