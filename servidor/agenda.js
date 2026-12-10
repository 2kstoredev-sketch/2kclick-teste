// 2Kagenda — agendamento de serviços: barbearia, salão de beleza, estética, studios (tatuagem, cílios, unhas, sobrancelha…).
// Serviços com preço e duração, profissionais com jornada e portfólio, horários livres calculados aqui (no fuso da loja),
// sinal por Pix para segurar o horário, lembretes pelo WhatsApp, avaliação do atendimento e comissão do profissional.
// Dois clientes nunca ficam no mesmo horário do mesmo profissional: o horário é conferido de novo dentro da transação.
'use strict';
const R = require('./regras');
const seg = require('./seguranca');
const C = require('./cardapio');

const ATIVOS = ['aguardando_sinal', 'confirmado'];
const STATUS = ['aguardando_sinal', 'confirmado', 'concluido', 'cancelado', 'faltou'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const TEMAS = ['escuro', 'rose', 'tattoo', 'claro'];
const CFG = { ativo: false, grade: 30, antecedencia: 60, dias: 30, sinalPct: 0, sinalMinutos: 30, cancelarHoras: 12, tema: 'escuro', titulo: '', frase: '' };
const JORNADA_PADRAO = [[], ...Array(5).fill([{ ini: '09:00', fim: '12:00' }, { ini: '13:00', fim: '19:00' }]), [{ ini: '09:00', fim: '14:00' }]];

// ---- fuso da loja ----
function deslocamento(fuso, t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
}
// "2026-12-10" + "14:30" no fuso da loja → milissegundos UTC.
function instante(dia, hhmm, fuso) {
  const [a, m, d] = dia.split('-').map(Number), [h, mi] = hhmm.split(':').map(Number), base = Date.UTC(a, m - 1, d, h, mi);
  return base - deslocamento(fuso, base - deslocamento(fuso, base));
}
const diaSemana = dia => { const [a, m, d] = dia.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)).getUTCDay(); };
const minutos = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const hhmm = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const diaNoFuso = (t, fuso) => new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(new Date(t));
const somaDias = (dia, n) => { const [a, m, d] = dia.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10); };

function criar(db, { wa = null, avisar = () => {}, log = () => {} } = {}) {
  const agora = () => Date.now();
  const cfgDa = l => ({ ...CFG, ...(R.configDa(l).agenda || {}) });
  const json = (t, p) => { try { return JSON.parse(t); } catch { return p; } };
  const prof = r => r && ({ id: r.id, nome: r.nome, foto: r.foto, bio: r.bio, especialidades: json(r.especialidades, []), whatsapp: r.whatsapp, comissao: r.comissao,
    jornada: json(r.jornada, JORNADA_PADRAO), portfolio: json(r.portfolio, []), ativo: !!r.ativo, ordem: r.ordem });
  const serv = r => r && ({ id: r.id, nome: r.nome, descricao: r.descricao, preco: r.preco, duracao: r.duracao, icone: r.icone, foto: r.foto, categoria: r.categoria,
    profissionais: json(r.profissionais, []), retornoDias: r.retorno_dias, sinal: !!r.sinal, ativo: !!r.ativo, ordem: r.ordem });
  const ag = r => r && ({ id: r.id, numero: r.numero, token: r.token, profissionalId: r.profissional_id, profissional: r.prof_nome || '', cliente: r.cliente, whatsapp: r.whatsapp,
    servicos: json(r.servicos, []), inicio: r.inicio, fim: r.fim, status: r.status, total: r.total, sinal: r.sinal, sinalPago: r.sinal_pago, obs: r.obs, origem: r.origem,
    usuario: r.usuario, criado: r.criado, nota: r.nota, comentario: r.comentario, motivo: r.motivo, lembrete24: r.lembrete24, lembrete2: r.lembrete2, expira: r.expira });
  const profissionais = (lojaId, todos) => db.prepare(`SELECT * FROM profissionais WHERE loja_id = ? ${todos ? '' : 'AND ativo = 1'} ORDER BY ordem, id`).all(lojaId).map(prof);
  const servicos = (lojaId, todos) => db.prepare(`SELECT * FROM servicos WHERE loja_id = ? ${todos ? '' : 'AND ativo = 1'} ORDER BY ordem, id`).all(lojaId).map(serv);
  const fazTodos = (p, ss) => ss.every(s => !s.profissionais.length || s.profissionais.includes(p.id));
  const SEL = 'SELECT a.*, p.nome AS prof_nome FROM agendamentos a LEFT JOIN profissionais p ON p.id = a.profissional_id';

  // Sinal não pago no prazo: o horário volta a ficar livre.
  function vencerSinais(lojaId) {
    const r = db.prepare(`UPDATE agendamentos SET status = 'cancelado', motivo = 'Sinal não pago no prazo' WHERE status = 'aguardando_sinal' AND expira IS NOT NULL AND expira < ? ${lojaId ? 'AND loja_id = ?' : ''}`)
      .run(...[new Date().toISOString(), ...(lojaId ? [lojaId] : [])]);
    return Number(r.changes);
  }
  const ocupados = (lojaId, profId, de, ate) => [
    ...db.prepare(`SELECT inicio, fim FROM agendamentos WHERE loja_id = ? AND profissional_id = ? AND status IN ('aguardando_sinal','confirmado') AND inicio < ? AND fim > ?`).all(lojaId, profId, ate, de),
    ...db.prepare('SELECT inicio, fim FROM bloqueios_agenda WHERE loja_id = ? AND (profissional_id IS NULL OR profissional_id = ?) AND inicio < ? AND fim > ?').all(lojaId, profId, ate, de)
  ].map(x => [Date.parse(x.inicio), Date.parse(x.fim)]);

  // Horários do dia para os serviços escolhidos. profId vazio = qualquer profissional que faça todos.
  function horarios(l, { servicos: ids, profissional, dia }) {
    const c = cfgDa(l), fuso = R.configDa(l).fuso;
    if (!DIA.test(String(dia || ''))) R.falha('Escolha o dia.');
    const hoje = diaNoFuso(agora(), fuso);
    if (dia < hoje || dia > somaDias(hoje, c.dias)) R.falha(`Dá para agendar de hoje até ${c.dias} dias à frente.`);
    const ss = servicos(l.id).filter(s => (ids || []).map(Number).includes(s.id));
    if (!ss.length) R.falha('Escolha pelo menos um serviço.');
    const dur = ss.reduce((t, s) => t + s.duracao, 0);
    let ps = profissionais(l.id).filter(p => fazTodos(p, ss));
    if (profissional) ps = ps.filter(p => p.id === Number(profissional));
    if (!ps.length) R.falha(profissional ? 'Esse profissional não faz todos os serviços escolhidos. Escolha outro ou "Qualquer profissional".' : 'Nenhum profissional faz todos esses serviços juntos.');
    vencerSinais(l.id);
    const minimo = agora() + c.antecedencia * 60000, ds = diaSemana(dia), mapa = new Map();
    const iniDia = new Date(instante(dia, '00:00', fuso)).toISOString(), fimDia = new Date(instante(somaDias(dia, 1), '00:00', fuso)).toISOString();
    for (const p of ps) {
      const oc = ocupados(l.id, p.id, iniDia, fimDia);
      for (const t of p.jornada[ds] || []) for (let m = minutos(t.ini); m + dur <= minutos(t.fim); m += c.grade) {
        const ini = instante(dia, hhmm(m), fuso), fim = ini + dur * 60000;
        const livre = ini >= minimo && !oc.some(([a, b]) => a < fim && b > ini);
        const h = mapa.get(hhmm(m)) || { hora: hhmm(m), livre: false, profissionais: [] };
        if (livre) { h.livre = true; h.profissionais.push(p.id); }
        mapa.set(h.hora, h);
      }
    }
    return { dia, duracao: dur, total: ss.reduce((t, s) => t + s.preco, 0), horarios: [...mapa.values()].sort((a, b) => a.hora.localeCompare(b.hora)) };
  }
  // Próximos dias com horário livre (a faixa de datas mostra os dias cheios apagados).
  function diasLivres(l, b) {
    const c = cfgDa(l), hoje = diaNoFuso(agora(), R.configDa(l).fuso), r = [];
    for (let i = 0; i <= Math.min(c.dias, 45); i++) { const dia = somaDias(hoje, i); try { r.push({ dia, livres: horarios(l, { ...b, dia }).horarios.filter(h => h.livre).length }); } catch (e) { if (e.status === 400 && /todos/.test(e.message)) throw e; r.push({ dia, livres: 0 }); } }
    return r;
  }
  function agendar(l, b, { origem = 'link', usuario = '' } = {}) {
    const c = cfgDa(l), fuso = R.configDa(l).fuso;
    if (origem === 'link' && !c.ativo) R.falha('A agenda online desta loja está desligada. Fale com ela pelo WhatsApp.', 403);
    if (!HORA.test(String(b.hora || ''))) R.falha('Escolha o horário.');
    const nome = R.texto(b.nome, 60), zap = R.digitos(b.whatsapp);
    if (nome.length < 2) R.falha('Informe seu nome.');
    if (origem === 'link' && (zap.length < 10 || zap.length > 13)) R.falha('Informe o WhatsApp com DDD (é por ele que chega a confirmação e o lembrete).');
    if (origem === 'link' && R.bloqueioDe(R.configDa(l), zap)?.modo === 'bloquear') R.falha('Não foi possível agendar por aqui. Fale com a loja pelo WhatsApp.', 403);
    return transacao(() => {
      const h = horarios(l, b), slot = h.horarios.find(x => x.hora === b.hora);
      if (!slot || !slot.livre) R.falha('Esse horário acabou de ser ocupado. Escolha outro.', 409);
      const profId = b.profissional ? Number(b.profissional) : slot.profissionais[0];
      if (!slot.profissionais.includes(profId)) R.falha('Esse horário acabou de ser ocupado. Escolha outro.', 409);
      const ss = servicos(l.id).filter(s => (b.servicos || []).map(Number).includes(s.id));
      const ini = instante(h.dia, b.hora, fuso), fim = ini + h.duracao * 60000;
      const sinalBase = ss.filter(s => s.sinal || c.sinalPct).reduce((t, s) => t + s.preco, 0);
      const sinal = origem === 'link' && c.sinalPct ? Math.round(sinalBase * c.sinalPct / 100) : 0;
      const numero = (db.prepare('SELECT MAX(numero) n FROM agendamentos WHERE loja_id = ?').get(l.id).n || 0) + 1, token = seg.token(18), criado = new Date().toISOString();
      const id = Number(db.prepare(`INSERT INTO agendamentos (loja_id, numero, token, profissional_id, cliente, whatsapp, servicos, inicio, fim, status, total, sinal, obs, origem, usuario, criado, expira)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(l.id, numero, token, profId, nome, zap, JSON.stringify(ss.map(s => ({ id: s.id, nome: s.nome, preco: s.preco, duracao: s.duracao }))),
        new Date(ini).toISOString(), new Date(fim).toISOString(), sinal ? 'aguardando_sinal' : 'confirmado', h.total, sinal, R.texto(b.obs, 200), origem, usuario, criado,
        sinal ? new Date(agora() + c.sinalMinutos * 60000).toISOString() : null).lastInsertRowid);
      return porId(id);
    });
  }
  let profundidade = 0; // remarcar abre uma transação e chama agendar, que também abre: só a de fora vale
  function transacao(fn) { if (profundidade) { profundidade++; try { return fn(); } finally { profundidade--; } } db.exec('BEGIN IMMEDIATE'); profundidade = 1; try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { profundidade = 0; } }
  const porId = id => ag(db.prepare(SEL + ' WHERE a.id = ?').get(id));
  const porToken = t => ag(db.prepare(SEL + ' WHERE a.token = ?').get(String(t || ''))) || R.falha('Agendamento não encontrado.', 404);
  const doPainel = (l, id) => { const a = porId(Number(id)); if (!a || a.id && db.prepare('SELECT loja_id FROM agendamentos WHERE id = ?').get(a.id).loja_id !== l.id) R.falha('Agendamento não encontrado.', 404); return a; };

  // ---- mensagens no WhatsApp (API oficial com modelo aprovado; sem ela, o painel abre o WhatsApp com o texto pronto) ----
  const quandoTxt = (l, iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: R.configDa(l).fuso, weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '').replace(',', ' às');
  function texto(l, a, tipo, base) {
    const serv = a.servicos.map(s => s.nome).join(' + '), q = quandoTxt(l, a.inicio), link = base ? `${base}/agenda/${l.slug}?ag=${a.token}` : '';
    const end = R.configDa(l).endereco;
    return {
      confirmado: `Olá, ${a.cliente.split(' ')[0]}! Seu horário na ${l.nome} está confirmado: ${serv} com ${a.profissional}, ${q}.${end ? ` Endereço: ${end}.` : ''} Para remarcar ou cancelar: ${link}`,
      aguardando_sinal: `Olá, ${a.cliente.split(' ')[0]}! Reservamos ${serv} com ${a.profissional}, ${q}. Para confirmar, pague o sinal de ${R.reais(a.sinal)} por Pix: ${link}`,
      lembrete24: `Lembrete da ${l.nome}: amanhã, ${q}, você tem ${serv} com ${a.profissional}. Se não puder vir, remarque por aqui: ${link}`,
      lembrete2: `Daqui a pouco, ${a.cliente.split(' ')[0]}! ${serv} com ${a.profissional} às ${new Date(a.inicio).toLocaleTimeString('pt-BR', { timeZone: R.configDa(l).fuso, hour: '2-digit', minute: '2-digit' })}. Até já! ${link}`,
      cancelado: `${l.nome}: o agendamento de ${serv} (${q}) foi cancelado.${a.motivo ? ' Motivo: ' + a.motivo + '.' : ''} Para marcar de novo: ${base ? base + '/agenda/' + l.slug : ''}`,
      concluido: `Obrigado pela visita, ${a.cliente.split(' ')[0]}! Como foi o atendimento com ${a.profissional}? Avalie aqui: ${link}`
    }[tipo];
  }
  function mensagem(l, a, tipo, base) {
    const t = texto(l, a, tipo, base);
    if (!t || !wa || !a.whatsapp) return null;
    try { return wa.enfileirarLivre({ lojaId: l.id, numero: a.whatsapp, modelo: 'agenda_aviso', parametros: [t], texto: t }); } catch (e) { log('agenda: aviso não enfileirado: ' + e.message); return null; }
  }
  // Lembretes automáticos: 24 h antes (se o horário foi marcado com antecedência) e 2 h antes.
  function lembretes(lojaPorId, base) {
    vencerSinais();
    const t = agora(), lista = db.prepare("SELECT a.*, p.nome AS prof_nome FROM agendamentos a LEFT JOIN profissionais p ON p.id = a.profissional_id WHERE a.status = 'confirmado' AND a.inicio > ? AND a.inicio < ?")
      .all(new Date(t).toISOString(), new Date(t + 24.5 * 3600e3).toISOString()).map(ag);
    let n = 0;
    for (const a of lista) {
      const l = lojaPorId(db.prepare('SELECT loja_id FROM agendamentos WHERE id = ?').get(a.id).loja_id), falta = Date.parse(a.inicio) - t;
      if (!l || !cfgDa(l).ativo && a.origem === 'link') continue;
      const tipo = falta <= 2.2 * 3600e3 ? (a.lembrete2 ? null : 'lembrete2') : (!a.lembrete24 && falta >= 20 * 3600e3 && Date.parse(a.criado) < t - 6 * 3600e3 ? 'lembrete24' : null);
      if (!tipo) continue;
      mensagem(l, a, tipo, base);
      db.prepare(`UPDATE agendamentos SET ${tipo} = ? WHERE id = ?`).run(new Date().toISOString(), a.id); n++;
    }
    return n;
  }

  // ---- telas ----
  function publico(l, base) {
    const c = cfgDa(l), cf = R.configDa(l), ss = servicos(l.id), ps = profissionais(l.id);
    const notas = Object.fromEntries(db.prepare('SELECT profissional_id id, ROUND(AVG(nota), 1) m, COUNT(*) q FROM agendamentos WHERE loja_id = ? AND nota IS NOT NULL GROUP BY profissional_id').all(l.id).map(x => [x.id, { nota: x.m, notas: x.q }]));
    return { slug: l.slug, nome: l.nome, segmento: l.segmento, logo: l.logo || '', capa: l.capa || '', cor1: l.cor1, cor2: l.cor2, whatsapp: l.whatsapp, cidade: l.cidade, endereco: cf.endereco,
      ativo: c.ativo && !R.BLOQUEADA.includes(l.status), tema: c.tema, titulo: c.titulo, frase: c.frase, dias: c.dias, sinalPct: c.sinalPct, sinalMinutos: c.sinalMinutos, cancelarHoras: c.cancelarHoras,
      pix: cf.pix.chave ? cf.pix : null, fuso: cf.fuso,
      servicos: ss.map(s => ({ id: s.id, nome: s.nome, descricao: s.descricao, preco: s.preco, duracao: s.duracao, icone: s.icone, foto: s.foto, categoria: s.categoria, profissionais: s.profissionais })),
      profissionais: ps.map(p => ({ id: p.id, nome: p.nome, foto: p.foto, bio: p.bio, especialidades: p.especialidades, portfolio: p.portfolio, ...(notas[p.id] || {}), servicos: ss.filter(s => !s.profissionais.length || s.profissionais.includes(p.id)).map(s => s.id) })) };
  }
  function publicoAg(token, lojaPorId) {
    vencerSinais();
    const a = porToken(token), l = lojaPorId(db.prepare('SELECT loja_id FROM agendamentos WHERE id = ?').get(a.id).loja_id), c = cfgDa(l), cf = R.configDa(l);
    const podeCancelar = ATIVOS.includes(a.status) && Date.parse(a.inicio) - agora() >= c.cancelarHoras * 3600e3;
    delete a.whatsapp; delete a.usuario; delete a.id;
    return { ...a, podeCancelar, loja: { slug: l.slug, nome: l.nome, whatsapp: l.whatsapp, cor1: l.cor1, cor2: l.cor2, logo: l.logo || '', endereco: cf.endereco, cidade: l.cidade, tema: c.tema, pix: a.status === 'aguardando_sinal' && cf.pix.chave ? cf.pix : null, cancelarHoras: c.cancelarHoras, fuso: cf.fuso, linkGoogle: a.nota >= 4 ? cf.linkGoogle : '' } };
  }
  function cancelarCliente(token, lojaPorId, base) {
    const a = porToken(token), lojaId = db.prepare('SELECT loja_id FROM agendamentos WHERE id = ?').get(a.id).loja_id, l = lojaPorId(lojaId), c = cfgDa(l);
    if (!ATIVOS.includes(a.status)) R.falha('Este agendamento já foi encerrado.', 409);
    if (Date.parse(a.inicio) - agora() < c.cancelarHoras * 3600e3) R.falha(`Pela regra da loja, só dá para cancelar ou remarcar até ${c.cancelarHoras} h antes. Fale com ela pelo WhatsApp.`, 409);
    db.prepare("UPDATE agendamentos SET status = 'cancelado', motivo = 'Cancelado pelo cliente' WHERE id = ?").run(a.id);
    avisar(lojaId, 'agenda', { tipo: 'cancelado', numero: a.numero, cliente: a.cliente });
    return porId(a.id);
  }
  function avaliar(token, b) {
    const a = porToken(token);
    if (a.status !== 'concluido') R.falha('Dá para avaliar depois do atendimento.');
    if (a.nota) R.falha('Este atendimento já foi avaliado. Obrigado!');
    const nota = R.inteiro(b.nota, 1, 5) ?? R.falha('Escolha de 1 a 5 estrelas.');
    db.prepare('UPDATE agendamentos SET nota = ?, comentario = ?, avaliado = ? WHERE id = ?').run(nota, R.texto(b.comentario, 300), new Date().toISOString(), a.id);
    return porId(a.id);
  }

  // ---- painel ----
  function dia(l, d) {
    if (!DIA.test(String(d || ''))) R.falha('Dia inválido.');
    vencerSinais(l.id);
    const fuso = R.configDa(l).fuso, de = new Date(instante(d, '00:00', fuso)).toISOString(), ate = new Date(instante(somaDias(d, 1), '00:00', fuso)).toISOString();
    return { dia: d, config: cfgDa(l), profissionais: profissionais(l.id, true), servicos: servicos(l.id, true),
      agendamentos: db.prepare(SEL + ' WHERE a.loja_id = ? AND a.inicio >= ? AND a.inicio < ? ORDER BY a.inicio').all(l.id, de, ate).map(ag),
      bloqueios: db.prepare('SELECT * FROM bloqueios_agenda WHERE loja_id = ? AND inicio < ? AND fim > ? ORDER BY inicio').all(l.id, ate, de),
      pendentes: db.prepare(SEL + " WHERE a.loja_id = ? AND a.status = 'aguardando_sinal' ORDER BY a.inicio").all(l.id).map(ag) };
  }
  const PROX = { aguardando_sinal: ['confirmado', 'cancelado'], confirmado: ['concluido', 'faltou', 'cancelado'], concluido: [], cancelado: [], faltou: [] };
  function mudar(l, id, b, base) {
    const a = doPainel(l, id);
    if (!STATUS.includes(b.status) || !PROX[a.status].includes(b.status)) R.falha(`O agendamento está "${a.status}" e não pode ir para "${b.status}".`, 409);
    const motivo = b.status === 'cancelado' ? R.texto(b.motivo, 120) : '';
    db.prepare(`UPDATE agendamentos SET status = ?, motivo = CASE WHEN ? <> '' THEN ? ELSE motivo END, sinal_pago = CASE WHEN ? = 'aguardando_sinal' AND ? = 'confirmado' THEN ? ELSE sinal_pago END, expira = NULL WHERE id = ?`)
      .run(b.status, motivo, motivo, a.status, b.status, new Date().toISOString(), a.id);
    const n = porId(a.id);
    if (['confirmado', 'cancelado', 'concluido'].includes(b.status)) mensagem(l, n, b.status, base);
    return n;
  }
  function remarcar(l, id, b) {
    const a = doPainel(l, id);
    if (!ATIVOS.includes(a.status)) R.falha('Só dá para remarcar agendamento ativo.');
    return transacao(() => {
      db.prepare("UPDATE agendamentos SET status = 'cancelado', motivo = 'Remarcado' WHERE id = ?").run(a.id); // libera o horário antigo para a conferência
      const novo = agendar(l, { servicos: a.servicos.map(s => s.id), profissional: b.profissional || a.profissionalId, dia: b.dia, hora: b.hora, nome: a.cliente, whatsapp: a.whatsapp, obs: a.obs }, { origem: a.origem === 'link' ? 'remarcado' : a.origem, usuario: b.usuario || '' });
      db.prepare('UPDATE agendamentos SET status = ?, sinal = ?, sinal_pago = ?, expira = NULL WHERE id = ?').run(a.status === 'aguardando_sinal' ? 'aguardando_sinal' : 'confirmado', a.sinal, a.sinalPago, novo.id);
      db.prepare('UPDATE agendamentos SET motivo = ? WHERE id = ?').run(`Remarcado para o nº ${novo.numero}`, a.id);
      return porId(novo.id);
    });
  }
  // ---- cadastros ----
  function salvarProf(l, b, id) {
    const nome = R.texto(b.nome, 50); if (nome.length < 2) R.falha('Informe o nome do profissional.');
    if (b.foto && !C.fotoValida(b.foto, l.id)) R.falha('Foto inválida. Envie de novo.');
    const port = (Array.isArray(b.portfolio) ? b.portfolio : []).filter(f => C.fotoValida(f, l.id) && f).slice(0, 30);
    const jornada = Array.isArray(b.jornada) && b.jornada.length === 7 ? b.jornada.map((ts, d) => (Array.isArray(ts) ? ts : []).slice(0, 3).map(t => {
      if (!HORA.test(String(t.ini)) || !HORA.test(String(t.fim)) || t.ini >= t.fim) R.falha(`${R.DIAS[d]}: confira as horas (início antes do fim, ex.: 09:00 às 12:00).`);
      return { ini: t.ini, fim: t.fim }; })) : JORNADA_PADRAO;
    const v = [nome, b.foto || '', R.texto(b.bio, 200), JSON.stringify((Array.isArray(b.especialidades) ? b.especialidades : String(b.especialidades || '').split(',')).map(x => R.texto(x, 30)).filter(Boolean).slice(0, 8)),
      R.digitos(b.whatsapp).slice(0, 13), R.inteiro(b.comissao ?? 0, 0, 100) ?? R.falha('Comissão de 0% a 100%.'), JSON.stringify(jornada), JSON.stringify(port), b.ativo === false ? 0 : 1];
    if (id) { const r = db.prepare('UPDATE profissionais SET nome=?, foto=?, bio=?, especialidades=?, whatsapp=?, comissao=?, jornada=?, portfolio=?, ativo=? WHERE id = ? AND loja_id = ?').run(...v, Number(id), l.id); if (!r.changes) R.falha('Profissional não encontrado.', 404); return prof(db.prepare('SELECT * FROM profissionais WHERE id = ?').get(Number(id))); }
    return prof(db.prepare('SELECT * FROM profissionais WHERE id = ?').get(Number(db.prepare('INSERT INTO profissionais (loja_id, nome, foto, bio, especialidades, whatsapp, comissao, jornada, portfolio, ativo, criado) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(l.id, ...v, new Date().toISOString()).lastInsertRowid)));
  }
  function salvarServ(l, b, id) {
    const nome = R.texto(b.nome, 60); if (nome.length < 2) R.falha('Informe o nome do serviço.');
    const preco = R.inteiro(b.preco, 0, 10000000) ?? R.falha('Preço inválido.'), duracao = R.inteiro(b.duracao, 5, 720) ?? R.falha('Duração de 5 a 720 minutos.');
    if (b.foto && !C.fotoValida(b.foto, l.id)) R.falha('Foto inválida. Envie de novo.');
    const ids = new Set(profissionais(l.id, true).map(p => p.id)), profs = (Array.isArray(b.profissionais) ? b.profissionais : []).map(Number).filter(x => ids.has(x));
    const v = [nome, R.texto(b.descricao, 200), preco, duracao, R.texto(b.icone, 20), b.foto || '', R.texto(b.categoria, 30), JSON.stringify(profs), R.inteiro(b.retornoDias ?? 0, 0, 365) ?? 0, b.sinal ? 1 : 0, b.ativo === false ? 0 : 1];
    if (id) { const r = db.prepare('UPDATE servicos SET nome=?, descricao=?, preco=?, duracao=?, icone=?, foto=?, categoria=?, profissionais=?, retorno_dias=?, sinal=?, ativo=? WHERE id = ? AND loja_id = ?').run(...v, Number(id), l.id); if (!r.changes) R.falha('Serviço não encontrado.', 404); return serv(db.prepare('SELECT * FROM servicos WHERE id = ?').get(Number(id))); }
    return serv(db.prepare('SELECT * FROM servicos WHERE id = ?').get(Number(db.prepare('INSERT INTO servicos (loja_id, nome, descricao, preco, duracao, icone, foto, categoria, profissionais, retorno_dias, sinal, ativo, criado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(l.id, ...v, new Date().toISOString()).lastInsertRowid)));
  }
  function bloquear(l, b) {
    const fuso = R.configDa(l).fuso;
    if (!DIA.test(String(b.dia || '')) || !HORA.test(String(b.ini || '')) || !HORA.test(String(b.fim || '')) || b.ini >= b.fim) R.falha('Informe o dia e as horas do bloqueio (início antes do fim).');
    const profId = b.profissional ? Number(b.profissional) : null;
    if (profId && !profissionais(l.id, true).some(p => p.id === profId)) R.falha('Profissional não encontrado.');
    db.prepare('INSERT INTO bloqueios_agenda (loja_id, profissional_id, inicio, fim, motivo, criado) VALUES (?,?,?,?,?,?)').run(l.id, profId, new Date(instante(b.dia, b.ini, fuso)).toISOString(), new Date(instante(b.dia, b.fim, fuso)).toISOString(), R.texto(b.motivo, 80), new Date().toISOString());
  }
  function salvarConfig(l, b) {
    const atual = cfgDa(l), c = { ...atual };
    if ('ativo' in b) c.ativo = !!b.ativo;
    for (const [k, min, max, msg] of [['grade', 5, 120, 'Intervalo da grade de 5 a 120 minutos.'], ['antecedencia', 0, 2880, 'Antecedência de 0 a 2880 minutos.'], ['dias', 1, 90, 'Agendar até 1 a 90 dias à frente.'],
      ['sinalPct', 0, 100, 'Sinal de 0% a 100%.'], ['sinalMinutos', 10, 1440, 'Prazo do sinal de 10 a 1440 minutos.'], ['cancelarHoras', 0, 168, 'Cancelar até 0 a 168 horas antes.']]) if (k in b) c[k] = R.inteiro(b[k], min, max) ?? R.falha(msg);
    if ('tema' in b) c.tema = TEMAS.includes(b.tema) ? b.tema : 'escuro';
    if ('titulo' in b) c.titulo = R.texto(b.titulo, 50);
    if ('frase' in b) c.frase = R.texto(b.frase, 90);
    if (c.sinalPct && !R.configDa(l).pix.chave) R.falha('Para cobrar sinal, cadastre a chave Pix da loja em Minha loja.');
    return c;
  }
  // Comissão e produção de cada profissional no período (atendimentos concluídos).
  function comissoes(l, de, ate) {
    const ps = profissionais(l.id, true), r = ps.map(p => ({ id: p.id, nome: p.nome, pct: p.comissao, atendimentos: 0, faltas: 0, total: 0, comissao: 0, nota: null }));
    const lista = db.prepare(SEL + ' WHERE a.loja_id = ? AND a.inicio >= ? AND a.inicio < ?').all(l.id, de, ate).map(ag);
    for (const a of lista) { const x = r.find(y => y.id === a.profissionalId); if (!x) continue; if (a.status === 'concluido') { x.atendimentos++; x.total += a.total; } if (a.status === 'faltou') x.faltas++; }
    for (const x of r) { x.comissao = Math.round(x.total * x.pct / 100); const n = lista.filter(a => a.profissionalId === x.id && a.nota); x.nota = n.length ? Math.round(n.reduce((s, a) => s + a.nota, 0) / n.length * 10) / 10 : null; }
    const feitos = lista.filter(a => a.status === 'concluido'), canc = lista.filter(a => a.status === 'cancelado').length, falt = lista.filter(a => a.status === 'faltou').length;
    return { de, ate, profissionais: r, totais: { atendimentos: feitos.length, faturamento: feitos.reduce((s, a) => s + a.total, 0), comissao: r.reduce((s, x) => s + x.comissao, 0), cancelados: canc, faltas: falt, ticket: feitos.length ? Math.round(feitos.reduce((s, a) => s + a.total, 0) / feitos.length) : 0 } };
  }
  return { cfgDa, horarios, diasLivres, agendar, publico, publicoAg, cancelarCliente, avaliar, dia, mudar, remarcar, salvarProf, salvarServ, bloquear, salvarConfig, comissoes, lembretes, vencerSinais,
    texto, profissionais, servicos, porToken, removerBloqueio: (l, id) => db.prepare('DELETE FROM bloqueios_agenda WHERE id = ? AND loja_id = ?').run(Number(id), l.id) };
}
module.exports = { criar, instante, JORNADA_PADRAO, TEMAS, CFG };
