"""Cashback de ponta a ponta com o servidor de verdade (só HTTP, sem navegador).
Uso: python testes/t_cashback.py   (precisa do Node 22+)"""
import json, os, socket, subprocess, tempfile, time, urllib.request, urllib.error

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def porta_livre():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def main():
    tmp = tempfile.mkdtemp(); porta = porta_livre()
    amb = {**os.environ, "BANCO": os.path.join(tmp, "t.db"), "PORTA": str(porta), "BACKUP_HORAS": ""}
    node = lambda *a: subprocess.run(["node", *a], cwd=RAIZ, env=amb, check=True, capture_output=True, text=True)
    node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123"); node("servidor/semear.js")
    srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    base = f"http://127.0.0.1:{porta}"
    try:
        for _ in range(50):
            try: socket.create_connection(("127.0.0.1", porta), 0.2).close(); break
            except OSError: time.sleep(0.1)
        cookie = {}

        def api(metodo, rota, corpo=None):
            req = urllib.request.Request(base + rota, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None,
                                         headers={"Content-Type": "application/json", **cookie})
            try:
                with urllib.request.urlopen(req) as r:
                    if r.headers.get("Set-Cookie"): cookie["Cookie"] = r.headers["Set-Cookie"].split(";")[0]
                    return r.status, json.loads(r.read() or b"{}")
            except urllib.error.HTTPError as e:
                return e.code, json.loads(e.read() or b"{}")

        assert api("POST", "/api/entrar", {"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"})[0] == 200
        lojas = api("GET", "/api/revenda/lojas")[1]; lojas = lojas.get("lojas", lojas)
        loja = next(l for l in lojas if "bella" in l["slug"]); lid, slug = loja["id"], loja["slug"]
        q = f"?loja={lid}"
        st, cfg = api("GET", "/api/painel/loja" + q); cfg = cfg.get("config", {})
        st, r = api("PATCH", "/api/painel/loja" + q, {"aberta": True, "config": {**cfg, "horarioAuto": False, "aceiteAuto": False,
                                                               "cashback": {"ativo": True, "pct": 10, "maxUso": 50}}})
        assert st == 200, r
        zap = "85999990001"
        assert api("GET", f"/api/publico/lojas/{slug}/cashback?whatsapp={zap}")[1] == {"ativo": True, "saldo": 0, "pct": 10, "maxUso": 50}
        item = api("GET", f"/api/publico/lojas/{slug}")[1]
        item = item.get("loja", item); it = next(i for c in item["categorias"] for i in c["itens"] if not i.get("tamanhos") and i.get("preco") and not i.get("grupos"))
        pedido = lambda **x: api("POST", f"/api/publico/lojas/{slug}/pedidos", {"itens": [{"id": it["id"], "qtd": 10}], "tipo": "retirada", "nome": "Ana", "whatsapp": zap, "pagamento": "Pix", "avisoWhatsapp": False, **x})
        st, p1 = pedido(); assert st in (200, 201), p1
        total1 = p1.get("total") or p1.get("pedido", {}).get("total")
        num1 = p1.get("numero") or p1.get("pedido", {}).get("numero")
        # pedido ainda não concluído: sem saldo
        assert api("GET", f"/api/publico/lojas/{slug}/cashback?whatsapp={zap}")[1]["saldo"] == 0
        for s in ("preparo", "pronto", "entregue"):
            st, r = api("POST", f"/api/painel/pedidos/{num1}/status{q}", {"status": s})
            if st != 200 and s == "pronto": continue
            assert st == 200, (s, r)
        saldo = api("GET", f"/api/publico/lojas/{slug}/cashback?whatsapp={zap}")[1]["saldo"]
        assert saldo == round(total1 * 10 / 100), (saldo, total1)
        # usa o saldo no segundo pedido; o desconto aparece e o saldo cai
        st, p2 = pedido(usarCashback=True); assert st in (200, 201), p2
        t2 = p2.get("total") or p2.get("pedido", {}).get("total"); num2 = p2.get("numero") or p2.get("pedido", {}).get("numero")
        assert t2 == total1 - saldo, (t2, total1, saldo)
        assert api("GET", f"/api/publico/lojas/{slug}/cashback?whatsapp={zap}")[1]["saldo"] == 0
        # cancelar o segundo devolve o saldo
        st, r = api("POST", f"/api/painel/pedidos/{num2}/status{q}", {"status": "cancelado", "motivo": "teste"}); assert st == 200, r
        assert api("GET", f"/api/publico/lojas/{slug}/cashback?whatsapp={zap}")[1]["saldo"] == saldo
        # outro cliente não enxerga esse saldo
        assert api("GET", f"/api/publico/lojas/{slug}/cashback?whatsapp=85999990002")[1]["saldo"] == 0
        print("OK: cashback ganha ao concluir, é usado no pedido e volta no cancelamento.")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
