"""2Kagenda: loja de barbearia, serviços de exemplo, profissionais com jornada, horários livres no fuso da loja, agendar pelo link,
não deixar dois no mesmo horário, sinal por Pix (vence e libera), lembrete, concluir, avaliar (nota do profissional), cancelar pelo cliente
(regra de horas), remarcar, bloqueio, comissões e as telas (cliente e painel).
Uso: python testes/t_agenda.py [pasta-para-prints]"""
import os, sys, json, time, socket, tempfile, subprocess, datetime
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
node("servidor/admin.js", "revenda@kinfor.com.br", "Revenda", "SenhaForte123")
srv = subprocess.Popen(["node", "servidor/servidor.js"], cwd=RAIZ, env=amb, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
base = f"http://127.0.0.1:{amb['PORTA']}"
for _ in range(50):
    try: socket.create_connection(("127.0.0.1", int(amb["PORTA"])), 0.2).close(); break
    except OSError: time.sleep(0.1)
def sql(q):
    return json.loads(subprocess.run(["node", "-e", "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1]);const q=process.argv[2];console.log(JSON.stringify(/^select/i.test(q)?d.prepare(q).all():d.prepare(q).run()))", amb["BANCO"], q], capture_output=True, text=True).stdout or "null")
# próxima terça-feira (dia útil cheio) no fuso da loja
hoje = datetime.date.today()
terca = hoje + datetime.timedelta(days=((1 - hoje.weekday()) % 7) or 7)
DIA = terca.isoformat()
try:
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1280, "height": 900}, locale="pt-BR", timezone_id="America/Sao_Paulo"); api = ctx.request
        ok(api.post(base + "/api/entrar", data={"email": "revenda@kinfor.com.br", "senha": "SenhaForte123"}).ok, "revenda entrou")
        r = api.post(base + "/api/revenda/lojas", data={"nome": "Barbearia Vintage", "segmento": "Barbearia", "whatsapp": "85988887777", "plano": "completo", "cidade": "Fortaleza/CE"})
        ok(r.status == 201, "loja de segmento Barbearia criada"); lj = r.json(); q = f"?loja={lj['id']}"; slug = lj["slug"]
        api.patch(base + "/api/revenda/lojas/" + str(lj["id"]), data={"status": "ativa"})
        api.patch(base + "/api/painel/loja" + q, data={"config": {"pix": {"tipo": "CPF", "chave": "52998224725", "titular": "Joao da Silva", "banco": "Nubank"}, "endereco": "Rua A, 10"}})
        P = lambda c, d: api.post(base + c + q, data=d)
        # cadastros
        joao = P("/api/painel/agenda/profissionais", {"nome": "Vicente Cruz", "especialidades": ["Master barber", "Corte clássico", "Barba"], "comissao": 40}).json()
        ana = P("/api/painel/agenda/profissionais", {"nome": "Arthur Mendes", "especialidades": "Senior barber, Degradê", "comissao": 50,
                 "jornada": [[], [{"ini": "14:00", "fim": "18:00"}], [{"ini": "14:00", "fim": "18:00"}], [], [], [], []]}).json()
        ok(joao["jornada"][2] == [{"ini": "09:00", "fim": "12:00"}, {"ini": "13:00", "fim": "19:00"}] and ana["especialidades"] == ["Senior barber", "Degradê"], "profissionais com jornada padrão e personalizada")
        ok(P("/api/painel/agenda/profissionais", {"nome": "X", "jornada": [[{"ini": "10:00", "fim": "09:00"}], [], [], [], [], [], []]}).status == 400, "jornada com hora invertida é recusada")
        corte = P("/api/painel/agenda/servicos", {"nome": "Corte masculino", "preco": 6000, "duracao": 40, "icone": "tesoura"}).json()
        barba = P("/api/painel/agenda/servicos", {"nome": "Barba completa", "preco": 4500, "duracao": 30, "icone": "barba", "profissionais": [joao["id"]]}).json()
        ok(P("/api/painel/agenda/servicos", {"nome": "Ruim", "preco": 100, "duracao": 2}).status == 400, "duração menor que 5 min é recusada")
        # agenda desligada
        ok(api.post(base + f"/api/publico/agenda/{slug}", data={"servicos": [corte["id"]], "dia": DIA, "hora": "09:00", "nome": "Ana", "whatsapp": "85999990000"}).status == 403, "com a agenda desligada o link não agenda")
        ok(api.patch(base + "/api/painel/agenda/config" + q, data={"ativo": True, "grade": 30, "antecedencia": 0, "dias": 30, "cancelarHoras": 2}).ok, "agenda ligada")
        pub = api.get(base + f"/api/publico/agenda/{slug}").json()
        ok(pub["ativo"] and len(pub["servicos"]) == 2 and pub["profissionais"][0]["servicos"] == [corte["id"], barba["id"]] and pub["profissionais"][1]["servicos"] == [corte["id"]], "página pública: serviços e quem faz cada um")
        h = api.get(base + f"/api/publico/agenda/{slug}/horarios?servicos={corte['id']},{barba['id']}&dia={DIA}").json()
        livres = [x["hora"] for x in h["horarios"] if x["livre"]]
        ok(h["duracao"] == 70 and h["total"] == 10500 and livres[0] == "09:00" and "10:30" in livres and "11:00" not in livres and "13:00" in livres and "17:30" in livres and "18:00" not in livres,
           "corte + barba (70 min): só com o Vicente, sem passar do almoço nem do fim da jornada")
        ok(all(x["profissionais"] == [joao["id"]] for x in h["horarios"] if x["livre"]), "Arthur não faz barba: fica de fora")
        ok(api.get(base + f"/api/publico/agenda/{slug}/horarios?servicos={barba['id']}&profissional={ana['id']}&dia={DIA}").status == 400, "pedir barba com o Arthur avisa que ele não faz")
        # agendar
        A = lambda d: api.post(base + f"/api/publico/agenda/{slug}", data=d)
        r = A({"servicos": [corte["id"], barba["id"]], "dia": DIA, "hora": "09:00", "nome": "Carlos Lima", "whatsapp": "85999991111"})
        ok(r.status == 201 and r.json()["status"] == "confirmado", "agendou corte + barba às 09:00 (confirmado, sem sinal)"); a1 = r.json()
        ok(A({"servicos": [corte["id"]], "profissional": joao["id"], "dia": DIA, "hora": "09:30", "nome": "Outro", "whatsapp": "85999992222"}).status == 409, "09:30 com o Vicente está ocupado (o atendimento das 09:00 vai até 10:10)")
        r = A({"servicos": [corte["id"]], "dia": DIA, "hora": "09:30", "nome": "Bruno", "whatsapp": "85999993333"}).json()
        livres2 = [x["hora"] for x in api.get(base + f"/api/publico/agenda/{slug}/horarios?servicos={corte['id']}&profissional={joao['id']}&dia={DIA}").json()["horarios"] if x["livre"]]
        ok("09:00" not in livres2 and "10:00" not in livres2 and "11:00" in livres2, "horários ocupados somem da grade do profissional")
        msgs = sql("SELECT texto FROM notificacoes WHERE para = 'cliente'")
        ok(any("confirmado" in m["texto"] and "Vicente" in m["texto"] for m in msgs), "confirmação vai para o WhatsApp do cliente (fila)")
        # sinal
        api.patch(base + "/api/painel/agenda/config" + q, data={"sinalPct": 50, "sinalMinutos": 15})
        r = A({"servicos": [corte["id"]], "profissional": ana["id"], "dia": DIA, "hora": "14:00", "nome": "Dani", "whatsapp": "85999994444"}).json()
        ok(r["status"] == "aguardando_sinal", "com sinal de 50% o horário fica aguardando o Pix")
        s = api.get(base + f"/api/publico/agendamentos/{r['token']}").json()
        ok(s["sinal"] == 3000 and s["loja"]["pix"]["chave"] == "52998224725" and s["expira"], "página do cliente mostra o sinal de R$ 30 e a chave Pix")
        sql(f"UPDATE agendamentos SET expira = '2000-01-01T00:00:00.000Z' WHERE token = '{r['token']}'")
        h2 = api.get(base + f"/api/publico/agenda/{slug}/horarios?servicos={corte['id']}&profissional={ana['id']}&dia={DIA}").json()
        ok(next(x for x in h2["horarios"] if x["hora"] == "14:00")["livre"] and api.get(base + f"/api/publico/agendamentos/{r['token']}").json()["status"] == "cancelado", "sinal não pago no prazo libera o horário")
        r = A({"servicos": [corte["id"]], "profissional": ana["id"], "dia": DIA, "hora": "14:00", "nome": "Dani", "whatsapp": "85999994444"}).json()
        d = api.get(base + f"/api/painel/agenda{q}&dia={DIA}").json()
        pend = next(x for x in d["pendentes"] if x["numero"] == r["numero"])
        ok(api.post(base + f"/api/painel/agenda/{pend['id']}/status" + q, data={"status": "confirmado"}).json()["status"] == "confirmado", "lojista marca 'Sinal recebido' e confirma")
        api.patch(base + "/api/painel/agenda/config" + q, data={"sinalPct": 0})
        # bloqueio
        ok(P("/api/painel/agenda/bloqueios", {"dia": DIA, "ini": "15:00", "fim": "16:00", "profissional": ana["id"], "motivo": "Curso"}).ok, "bloqueio do Arthur das 15 às 16")
        h3 = [x["hora"] for x in api.get(base + f"/api/publico/agenda/{slug}/horarios?servicos={corte['id']}&profissional={ana['id']}&dia={DIA}").json()["horarios"] if x["livre"]]
        ok("15:00" not in h3 and "14:30" not in h3 and "16:00" in h3, "horário bloqueado não aparece (nem o que invadiria o bloqueio)")
        # concluir, avaliar, comissão
        d = api.get(base + f"/api/painel/agenda{q}&dia={DIA}").json()
        x1 = next(x for x in d["agendamentos"] if x["numero"] == a1["numero"])
        ok(x1["mensagem"] and "wa.me" not in x1["mensagem"] and x1["link"].endswith(a1["token"]), "painel traz a mensagem pronta para o WhatsApp")
        api.post(base + f"/api/painel/agenda/{x1['id']}/status" + q, data={"status": "concluido"})
        ok(api.post(base + f"/api/publico/agendamentos/{a1['token']}/avaliacao", data={"nota": 5, "comentario": "Top demais"}).ok, "cliente avalia o atendimento")
        pub = api.get(base + f"/api/publico/agenda/{slug}").json()
        ok(pub["profissionais"][0]["nota"] == 5 and pub["profissionais"][0]["notas"] == 1, "nota do profissional aparece na página (★ 5 com 1 avaliação)")
        de = DIA + "T00:00:00-03:00"; ate = (terca + datetime.timedelta(days=1)).isoformat() + "T00:00:00-03:00"
        c = api.get(base + f"/api/painel/agenda/comissoes{q}&de={de}&ate={ate}").json()
        vc = next(x for x in c["profissionais"] if x["nome"] == "Vicente Cruz")
        ok(vc["atendimentos"] == 1 and vc["total"] == 10500 and vc["comissao"] == 4200 and c["totais"]["faturamento"] == 10500, "comissão do Vicente: 40% de R$ 105 = R$ 42")
        # cancelar e remarcar
        r = A({"servicos": [corte["id"]], "profissional": joao["id"], "dia": DIA, "hora": "16:00", "nome": "Eva", "whatsapp": "85999995555"}).json()
        ok(api.post(base + f"/api/publico/agendamentos/{r['token']}/cancelar").json()["status"] == "cancelado", "cliente cancela pelo link (antes do prazo)")
        r = A({"servicos": [corte["id"]], "profissional": joao["id"], "dia": DIA, "hora": "16:00", "nome": "Eva", "whatsapp": "85999995555"}).json()
        idr = next(x for x in api.get(base + f"/api/painel/agenda{q}&dia={DIA}").json()["agendamentos"] if x["numero"] == r["numero"] and x["status"] == "confirmado")["id"]
        n = api.post(base + f"/api/painel/agenda/{idr}/remarcar" + q, data={"dia": DIA, "hora": "17:00"}).json()
        ok(n["status"] == "confirmado" and n["numero"] != r["numero"] and api.get(base + f"/api/publico/agendamentos/{r['token']}").json()["status"] == "cancelado", "remarcar: novo horário confirmado e o antigo liberado")
        ini = datetime.datetime.now(datetime.UTC).replace(tzinfo=None) + datetime.timedelta(minutes=30)
        sql(f"UPDATE agendamentos SET inicio = '{ini.isoformat()}Z', fim = '{(ini + datetime.timedelta(minutes=40)).isoformat()}Z' WHERE numero = {n['numero']}")
        ok(api.post(base + f"/api/publico/agendamentos/{n['token']}/cancelar").status == 409, "faltando menos de 2 h o cliente não cancela pelo link (regra da loja)")
        # lembrete 2 h antes pelo relógio do servidor (30 s)
        time.sleep(32)
        ok(sql(f"SELECT lembrete2 FROM agendamentos WHERE numero = {n['numero']}")[0]["lembrete2"] is not None and any("Daqui a pouco" in m["texto"] for m in sql("SELECT texto FROM notificacoes")), "lembrete de 2 h antes entra sozinho na fila do WhatsApp")
        # telas
        A({"servicos": [corte["id"]], "profissional": joao["id"], "dia": DIA, "hora": "13:00", "nome": "Gil", "whatsapp": "85999997777"})
        cel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", timezone_id="America/Sao_Paulo"); v = cel.new_page(); v.on("pageerror", lambda er: erros.append(str(er)))
        v.goto(base + f"/agenda/{slug}"); v.wait_for_selector(".ag-serv")
        ok("Pronto para um" in v.inner_text(".ag-topo") and v.locator(".ag-prof").count() == 3, "página do cliente no tema escuro e dourado, com 'Qualquer profissional' e os 2 barbeiros")
        v.click(f'[data-serv="{corte["id"]}"]'); v.wait_for_selector(".ag-hora")
        v.click(f'[data-prof="{joao["id"]}"]'); v.wait_for_selector(".ag-hora")
        v.click(f'[data-dia="{DIA}"]'); v.wait_for_selector(".ag-hora:not([disabled])")
        ok(v.locator('.ag-hora[data-hora="13:00"][disabled]').count() == 1 and v.locator('.ag-hora[data-hora="13:30"][disabled]').count() == 1 and v.locator('.ag-hora[data-hora="14:00"]:not([disabled])').count() == 1, "horários ocupados aparecem riscados")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "agenda-cliente.png"), full_page=True)
        v.click('.ag-hora[data-hora="11:00"]'); v.fill("#agNome", "Fábio Souza"); v.fill("#agZap", "85999996666"); v.click("#agendar"); v.wait_for_selector(".ag-ok")
        ok("Horário confirmado" in v.inner_text(".ag-ok") and "Vicente Cruz" in v.inner_text(".ag-ok"), "cliente agenda pela tela e vê a confirmação")
        if SAIDA: v.screenshot(path=os.path.join(SAIDA, "agenda-confirmado.png"), full_page=True)
        pl = ctx.new_page(); pl.on("pageerror", lambda er: erros.append(str(er)))
        pl.goto(base + f"/painel{q}#agenda"); pl.wait_for_selector(".ag-p-cols")
        pl.fill("#agDia", DIA); pl.dispatch_event("#agDia", "change"); pl.wait_for_selector("text=Fábio Souza")
        ok(pl.locator('#abas [data-aba="agenda"]').is_visible() and pl.locator(".ag-p-col").count() == 2 and "Curso" in pl.inner_text(".ag-p-cols"), "painel: agenda do dia por profissional, com o bloqueio")
        if SAIDA: pl.screenshot(path=os.path.join(SAIDA, "agenda-painel.png"), full_page=True)
        pl.click('[data-agv="comissoes"]'); pl.wait_for_selector("table"); ok("Vicente Cruz" in pl.inner_text("table"), "painel: comissões")
        nav.close()
finally:
    srv.terminate()
print("\n" + ("TUDO OK" if not erros else f"{len(erros)} FALHA(S):\n" + "\n".join(erros)))
sys.exit(1 if erros else 0)
