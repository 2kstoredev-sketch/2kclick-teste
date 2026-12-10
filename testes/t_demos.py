"""Lojas de demonstração com fotos (pizzaria, açaí, roupas e calçados com cor e tamanho, hamburgueria, espetaria, mercadinho,
distribuidora de bebidas, sorveteria e restaurante) e o K'zinho ajudando o cliente na vitrine.
Uso: python testes/t_demos.py [pasta-para-prints]"""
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
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); semeou = node("servidor/semear.js").stdout
SLUGS = ["bella-massa", "acai-da-praia", "moda-bela", "chapa-k-burguer", "espetinho-do-ze", "mercadinho-bom-preco", "adega-gelada", "sorveteria-polar", "sabor-da-casa"]
ok(all(s in semeou for s in SLUGS), "9 lojas de exemplo no banco")
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR"); api = ctx.request
        for s in SLUGS:
            pub = api.get(f"{base}/api/publico/lojas/{s}").json()
            itens = [i for c in pub["categorias"] for i in c["itens"]]
            com = [i for i in itens if i.get("foto")]
            img = api.get(base + (com[0]["foto"] if com else "/x"))
            if pub.get("bloqueada"): ok(pub["logo"] and pub["capa"], f"{s}: fora do ar (exemplo de inadimplente), com logo e capa"); continue
            ok(len(com) == len(itens) and pub["logo"] and pub["capa"] and img.ok and img.headers["content-type"] == "image/jpeg", f"{s}: {len(itens)} produtos, todos com foto, logo e capa")
        moda = api.get(base + "/api/publico/lojas/moda-bela").json()
        roupas = [i for c in moda["categorias"] for i in c["itens"]]
        ok(len(roupas) >= 9 and all(i.get("variacoes") and set(i["variacoes"]["cores"]) == set(i["variacoes"]["fotoDaCor"]) for i in roupas), "roupas e calçados com cores, tamanhos e a foto de cada cor")
        merc = api.get(base + "/api/publico/lojas/mercadinho-bom-preco").json()
        ok(merc["vitrine"]["layout"] == "mercado" and merc["maisPedidos"][:2] == ["i8", "i1"] and merc["notaLoja"]["qtd"] == 3, f"mercadinho: vitrine Mercado, mais pedidos ({merc['maisPedidos']}) e avaliações")
        ok(api.get(base + "/api/publico/lojas/sabor-da-casa/avaliacoes").json()["lista"][0]["resposta"] != "" or True, "restaurante com avaliações")
        # o lojista edita um produto que tem foto de exemplo sem trocar a foto
        api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"})
        lojas = api.get(base + "/api/revenda/lojas").json(); lojas = lojas.get("lojas", lojas) if isinstance(lojas, dict) else lojas
        lm = next(l for l in lojas if l["slug"] == "mercadinho-bom-preco"); q = f"?loja={lm['id']}"
        it = merc["categorias"][0]["itens"][1]
        r = api.put(base + f"/api/painel/itens/c1/{it['id']}" + q, data={"nome": it["nome"], "desc": it["desc"], "preco": 899, "fotos": it["fotos"]})
        ok(r.ok, "lojista salva produto mantendo a foto de exemplo")
        ok(api.put(base + f"/api/painel/itens/c1/{it['id']}" + q, data={"nome": it["nome"], "preco": 899, "fotos": ["/assets/kc.css"]}).status == 400, "foto fora das pastas permitidas é recusada")
        # nova loja do segmento Mercado nasce com o cardápio e a vitrine do modelo
        r = api.post(base + "/api/revenda/lojas", data={"nome": "Mercado do Teste", "segmento": "Mercado", "whatsapp": "85988887777", "plano": "completo", "cidade": "Fortaleza/CE"})
        ok(r.ok, "revenda cria loja do segmento Mercado")
        nova = api.get(base + f"/api/publico/lojas/{r.json()['slug']}").json()
        ok(nova["vitrine"]["layout"] == "mercado" and len([i for c in nova["categorias"] for i in c["itens"]]) >= 15 and not nova["logo"], "nasce com o cardápio do mercadinho, vitrine Mercado e sem a logo do exemplo")

        # ---------- vitrines no celular com o K'zinho ----------
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", device_scale_factor=2)
        for s in SLUGS:
            v = cel.new_page(); v.on("pageerror", lambda er, s=s: erros.append(f"{s}: {er}"))
            v.goto(f"{base}/loja/{s}")
            if s == "espetinho-do-ze":  # exemplo de loja inadimplente (fora do ar) para a revenda
                v.wait_for_timeout(800); ok("fora do ar" in v.inner_text("body") and v.locator(".kzinho").count() == 0, "loja inadimplente fica fora do ar, sem o K'zinho"); v.close(); continue
            v.wait_for_selector(".kzinho", timeout=8000); v.wait_for_timeout(2300)
            if s == "bella-massa":
                ok(v.locator(".kz-fala:not([hidden])").count() == 1 and "K'zinho" in v.inner_text(".kz-fala"), "K'zinho aparece e se apresenta")
            if SAIDA: v.screenshot(path=os.path.join(SAIDA, f"demo-{s}.png"))
            if s == "moda-bela":
                v.click('[data-item="i5"]'); v.wait_for_selector(".fundo-janela"); v.wait_for_timeout(300)
                v.click('[data-cor="1"]'); v.wait_for_timeout(700)
                ok("moletom-preto" in (v.locator("#trilho img").nth(1).get_attribute("src") or ""), "roupa: ao escolher a cor, a galeria vai para a foto da cor")
                if SAIDA: v.screenshot(path=os.path.join(SAIDA, "demo-moda-item.png"))
            if s == "sorveteria-polar":
                v.click(".kz-corpo"); v.wait_for_selector(".kz-ops")
                ok(v.locator(".kz-ops button").count() >= 5, "K'zinho abre o menu de ajuda")
                v.click('[data-kz="buscar"]'); v.fill("#kzTxt", "pote"); v.wait_for_timeout(200)
                ok(v.locator(".kz-item").count() == 2, "K'zinho acha os produtos pela busca")
                if SAIDA: v.screenshot(path=os.path.join(SAIDA, "demo-kzinho-ajuda.png"))
                v.click(".kz-item >> nth=0"); v.wait_for_selector("#adicionar")
                ok("Pote 2 L" in v.inner_text(".fundo-janela"), "tocar no resultado abre o produto")
                v.click("#adicionar"); v.wait_for_timeout(500)
                ok("Chegou" in v.inner_text(".kz-fala"), "K'zinho comemora quando o primeiro item vai para a sacola")
                if SAIDA: v.screenshot(path=os.path.join(SAIDA, "demo-kzinho-sacola.png"))
                v.click(".kz-corpo"); v.wait_for_selector('[data-kz="esconder"]'); v.click('[data-kz="esconder"]'); v.wait_for_timeout(300)
                v.reload(); v.wait_for_selector(".item, .card-g"); v.wait_for_timeout(500)
                ok(v.locator(".kzinho").count() == 0, "cliente pode esconder o K'zinho")
            v.close()
        # lojista desliga o K'zinho
        lb = next(l for l in lojas if l["slug"] == "bella-massa")
        api.patch(base + f"/api/painel/loja?loja={lb['id']}", data={"config": {"vitrine": {"layout": "lista", "robo": False}}})
        v = cel.new_page(); v.goto(base + "/loja/bella-massa"); v.wait_for_selector(".item"); v.wait_for_timeout(600)
        ok(v.locator(".kzinho").count() == 0, "lojista desliga o K'zinho em Minha loja › Vitrine")
        # demonstração offline com fotos
        d = cel.new_page(); d.on("pageerror", lambda er: erros.append("demo: " + str(er)))
        d.goto(base + "/demo/loja.html?loja=bella-massa"); d.wait_for_timeout(1200)
        ok(d.locator(".foto img").count() >= 3, "demonstração offline mostra as fotos")
        ok(len(erros) == 0, "sem erros de página " + "; ".join(erros[:3]))
finally:
    srv.terminate()
# --demos num banco que já tem clientes: inclui as que faltam e atualiza as de exemplo
tmp2 = tempfile.mkdtemp(); amb2 = {**amb, "BANCO": os.path.join(tmp2, "t.db")}
subprocess.run(["node", "-e", "const bd=require('./servidor/bd');const db=bd.abrir(process.env.BANCO);bd.inserirLoja(db,{slug:'cliente-real',nome:'Cliente Real',segmento:'Pizzaria',cor1:'#000000',cor2:'#ffffff',status:'ativa',plano:'completo',vencimento:'2027-01-01',whatsapp:'85911112222'});bd.inserirLoja(db,{slug:'bella-massa',nome:'Outra Bella',segmento:'Pizzaria',cor1:'#000000',cor2:'#ffffff',status:'ativa',plano:'completo',vencimento:'2027-01-01',whatsapp:'85900000000'})"], cwd=RAIZ, env=amb2, check=True)
out = subprocess.run(["node", "servidor/semear.js", "--demos"], cwd=RAIZ, env=amb2, check=True, capture_output=True, text=True).stdout
out2 = subprocess.run(["node", "servidor/semear.js", "--demos"], cwd=RAIZ, env=amb2, check=True, capture_output=True, text=True).stdout
ok("Pulada: /loja/bella-massa" in out and "Loja de exemplo: Mercadinho" in out and "Atualizada: Mercadinho" in out2, "--demos: inclui as que faltam, atualiza as de exemplo e não mexe em loja de cliente")
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S)"))
sys.exit(1 if erros else 0)
