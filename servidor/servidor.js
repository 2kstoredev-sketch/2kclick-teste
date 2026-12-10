// 2Kclick — servidor web e API. Só usa o que já vem no Node.js (22 ou mais novo).
// Rodar: node servidor/servidor.js   (variáveis: PORTA, BANCO, HTTPS=1 atrás de proxy com certificado)
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const bd = require('./bd');
const seg = require('./seguranca');
const R = require('./regras');
const { modelo, SEGMENTOS } = require('./modelos');
const backup = require('./backup');
const whatsapp = require('./whatsapp');
const C = require('./cardapio');
const F = require('./ferramentas');
const I = require('./integracao');
const Social = require('./social');
const Agenda = require('./agenda');

const RAIZ = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const DIAS_SESSAO = 30;

function criarApp(db, opcoes = {}) {
  const https = !!opcoes.https;
  const log = opcoes.log || (() => {});
  const pastaBackup = opcoes.pastaBackup || path.join(RAIZ, 'dados', 'backups');
  const pastaFotos = opcoes.pastaFotos || path.join(RAIZ, 'dados', 'fotos');

  // ---------- Registro de erros ----------
  // Erros iguais em 10 minutos viram um registro só, com a contagem de vezes.
  function registrarErro(nivel, origem, mensagem, detalhe = '', usuario = '', lojaId = null) {
    const agora = new Date().toISOString(), desde = new Date(Date.now() - 10 * 60000).toISOString();
    mensagem = String(mensagem).slice(0, 500); detalhe = String(detalhe).slice(0, 4000); origem = String(origem).slice(0, 200);
    try {
      const igual = db.prepare('SELECT id FROM erros WHERE nivel = ? AND origem = ? AND mensagem = ? AND ultimo > ? AND resolvido = 0').get(nivel, origem, mensagem, desde);
      if (igual) { db.prepare('UPDATE erros SET vezes = vezes + 1, ultimo = ? WHERE id = ?').run(agora, igual.id); return igual.id; }
      return Number(db.prepare('INSERT INTO erros (nivel,origem,mensagem,detalhe,usuario,loja_id,primeiro,ultimo) VALUES (?,?,?,?,?,?,?,?)')
        .run(nivel, origem, mensagem, detalhe, usuario || '', lojaId, agora, agora).lastInsertRowid);
    } catch (e) { log('não foi possível registrar o erro: ' + e.message); return 0; }
  }
  const errosDaTela = new Map(); // limite por IP para erros enviados pelas telas

  // ---------- Tempo real (Server-Sent Events) ----------
  const ouvintesLoja = new Map();   // loja_id -> Set(res)
  const ouvintesPedido = new Map(); // token -> Set(res)
  function assinar(mapa, chave, req, res) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    if (!mapa.has(chave)) mapa.set(chave, new Set());
    mapa.get(chave).add(res);
    req.on('close', () => { const s = mapa.get(chave); if (s) { s.delete(res); if (!s.size) mapa.delete(chave); } });
  }
  function avisar(mapa, chave, tipo, dados) {
    const s = mapa.get(chave);
    if (s) for (const res of s) res.write(`event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`);
  }
  const pulso = setInterval(() => {
    for (const m of [ouvintesLoja, ouvintesPedido]) for (const s of m.values()) for (const res of s) res.write(': ok\n\n');
  }, 25000);
  pulso.unref();

  // ---------- WhatsApp ----------
  const caixa = require('./caixa').criar({ db, R, bd, log });
  const wa = whatsapp.criar(db, opcoes.whatsapp || {}, { log, registrarErro, aoMudar: (lojaId, pedidoId) => avisar(ouvintesLoja, lojaId, 'aviso', { pedidoId }) });
  wa.iniciar();
  const integ = I.criar(db, { permitirLocal: !!opcoes.integracaoLocal }, { log, registrarErro });
  integ.iniciar();
  // Toda mudança de pedido ganha um número de sequência novo (cursor dos eventos da API) e dispara os webhooks.
  function pedidoMudou(pedidoId, evento, base) {
    db.prepare('UPDATE pedidos SET seq = (SELECT COALESCE(MAX(seq), 0) + 1 FROM pedidos) WHERE id = ?').run(pedidoId);
    if (!evento) return;
    const row = linhaApi(pedidoId), loja = lojaPorId(row.loja_id);
    integ.enfileirar(loja.id, evento, { loja: { id: loja.id, slug: loja.slug, nome: loja.nome }, pedido: I.pedidoApi(row, loja, base || opcoes.urlPublica || '') });
  }
  const linhaApi = id => db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.id = ?').get(id);

  // ---------- Horário automático ----------
  // A cada 30 s: se a loja tem horário automático e o horário virou (abriu ou fechou), muda a loja.
  // O botão manual continua valendo até a próxima virada do horário.
  function conferirHorarios(agora = new Date()) {
    for (const r of db.prepare("SELECT id, config, aberta FROM lojas WHERE config LIKE '%\"horarioAuto\":true%'").all()) {
      try {
        const cfg = R.configDa({ config: JSON.parse(r.config) });
        if (!cfg.horarioAuto) continue;
        const dentro = R.dentroDoHorario(cfg, agora);
        if (cfg.estadoAuto === dentro) continue;
        bd.atualizarLoja(db, r.id, { config: { ...cfg, estadoAuto: dentro }, aberta: dentro });
        if (!!r.aberta !== dentro) { avisar(ouvintesLoja, r.id, 'loja', { aberta: dentro }); log(`loja ${r.id} ${dentro ? 'aberta' : 'fechada'} pelo horário`); }
      } catch (e) { registrarErro('sistema', 'horário automático', e.message, e.stack || '', '', r.id); }
    }
  }
  // Fim da pausa rápida: avisa o painel que a loja voltou a receber.
  function conferirPausas(agora = Date.now()) {
    for (const r of db.prepare("SELECT id, config, aberta FROM lojas WHERE config LIKE '%\"pausaAte\":\"%'").all()) {
      const cfg = R.configDa({ config: JSON.parse(r.config) });
      if (cfg.pausaAte && Date.parse(cfg.pausaAte) <= agora) {
        bd.atualizarLoja(db, r.id, { config: { ...cfg, pausaAte: null } });
        avisar(ouvintesLoja, r.id, 'loja', { aberta: !!r.aberta, pausaAte: null });
      }
    }
  }
  // 2Kagenda: sinais vencidos liberam o horário e os lembretes (24 h e 2 h antes) entram na fila do WhatsApp.
  let ultimaBase = opcoes.urlPublica || '';
  const agenda = Agenda.criar(db, { wa, log, avisar: (lojaId, tipo, dados) => avisar(ouvintesLoja, lojaId, tipo, dados) });
  const conferirAgenda = () => { try { agenda.lembretes(id => lojaPorId(id), ultimaBase); } catch (e) { log('agenda: ' + e.message); } };
  const relogio = setInterval(() => { conferirHorarios(); conferirPausas(); conferirAgenda(); }, 30000);
  relogio.unref();
  // Endereço público usado nos links das mensagens (acompanhar pedido).
  const baseDe = req => (ultimaBase = opcoes.urlPublica || `${https || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}`);
  const entregadorDa = (lojaId, id) => db.prepare('SELECT * FROM entregadores WHERE id = ? AND loja_id = ?').get(Number(id), lojaId);
  // Pedido completo (com id interno) para montar as mensagens.
  const pedidoInterno = row => ({ ...bd.pedidoDeLinha(row), id: row.id });

  // ---------- Utilitários HTTP ----------
  function enviar(res, status, corpo, extra = {}) {
    const txt = JSON.stringify(corpo);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
    res.end(txt);
  }
  function lerCorpo(req, limite = 200 * 1024) {
    return new Promise((ok, erro) => {
      const tipo = req.headers['content-type'] || '';
      if (!tipo.startsWith('application/json')) return erro(new R.ErroRegra('Envie os dados em JSON.', 415));
      let tam = 0; const partes = [];
      req.on('data', p => { tam += p.length; if (tam > limite) { erro(new R.ErroRegra('Dados grandes demais.', 413)); req.destroy(); } else partes.push(p); });
      req.on('end', () => { try { ok(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { erro(new R.ErroRegra('JSON inválido.')); } });
      req.on('error', erro);
    });
  }
  function cookies(req) {
    return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  }
  // Limite das rotas públicas por IP. Sem PROXY=1 atrás do Nginx todos os clientes viriam do mesmo IP local,
  // então o endereço local não é limitado (fica para o Nginx).
  const limitar = (req, nome, max, minutos) => {
    const quem = ip(req);
    if (!opcoes.confiarProxy && /^(::1|127\.|::ffff:127\.)/.test(quem)) return false;
    return seg.excedeu(nome + '|' + quem, max, minutos * 60000);
  };
  const ip = req => (opcoes.confiarProxy && req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',')[0].trim() : req.socket.remoteAddress) || '';

  // ---------- Sessão ----------
  function usuarioDa(req) {
    const t = cookies(req).sessao || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!t) return null;
    const u = db.prepare(`SELECT u.id, u.nome, u.email, u.papel, u.loja_id FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token = ? AND s.expira > ? AND u.ativo = 1`).get(seg.hashSessao(t), new Date().toISOString());
    return u ? { ...u, token: t } : null;
  }
  function exigir(req, papel) {
    const u = usuarioDa(req);
    if (!u) R.falha('Entre com seu usuário para continuar.', 401);
    if (papel && u.papel !== papel) R.falha('Seu usuário não tem acesso a esta área.', 403);
    return u;
  }
  const cookieSessao = (t, maxAge) => `sessao=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`;

  // ---------- Lojas ----------
  const lojaPorId = id => bd.lojaDeLinha(db.prepare('SELECT * FROM lojas WHERE id = ?').get(id));
  const lojaPorSlug = s => bd.lojaDeLinha(db.prepare('SELECT * FROM lojas WHERE slug = ?').get(s));
  function lojaDoPainel(req, url) {
    const u = exigir(req);
    if (u.papel === 'lojista') return lojaPorId(u.loja_id) || R.falha('Loja não encontrada.', 404);
    const id = Number(url.searchParams.get('loja'));
    return (id && lojaPorId(id)) || R.falha('Escolha a loja no painel da revenda.', 404);
  }
  function pedidosDa(lojaId, limite = 300, numero = null) {
    const linhas = numero === null ? db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.loja_id = ? ORDER BY p.criado DESC LIMIT ?').all(lojaId, limite)
      : db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.loja_id = ? AND p.numero = ?').all(lojaId, numero);
    const avisos = wa.avisosDe(linhas.map(l => l.id)), cfg = R.configDa(lojaPorId(lojaId) || {});
    return linhas.map(l => ({ ...bd.pedidoDeLinha(l), entregador: l.entregador || null, avisos: avisos[l.id] || [], revisar: (R.bloqueioDe(cfg, l.whatsapp) || {}).motivo ?? null }));
  }

  // Validação do que o lojista pode mudar na loja.
  function camposDaLoja(b, l) {
    const c = {}, lojaId = l.id;
    if ('config' in b) {
      if (!b.config || typeof b.config !== 'object') R.falha('Configuração inválida.');
      c.config = R.validarConfig(l.config, b.config);
      // Ao ligar o horário automático (ou mudar o horário), a loja já fica aberta ou fechada conforme a hora atual.
      if (c.config.horarioAuto) { const dentro = R.dentroDoHorario(c.config); c.config.estadoAuto = dentro; c.aberta = dentro; }
    }
    for (const k of ['logo', 'capa']) if (k in b) { if (!C.fotoValida(b[k], lojaId)) R.falha('Imagem inválida. Envie de novo.'); c[k] = b[k]; }
    if ('aberta' in b) { c.aberta = !!b.aberta; if (c.aberta && R.configDa(l).pausaAte) c.config = { ...(c.config || R.configDa(l)), pausaAte: null }; }
    if ('horario' in b) c.horario = R.texto(b.horario, 60);
    if ('pedidoMinimo' in b) c.pedidoMinimo = R.inteiro(b.pedidoMinimo, 0, 1000000) ?? R.falha('Pedido mínimo inválido.');
    if ('whatsapp' in b) { c.whatsapp = R.digitos(b.whatsapp); if (c.whatsapp.length < 10 || c.whatsapp.length > 13) R.falha('WhatsApp incompleto: use DDD + número.'); }
    for (const k of ['cor1', 'cor2']) if (k in b) { if (!R.corValida(b[k])) R.falha('Cor inválida.'); c[k] = b[k]; }
    if ('areas' in b) {
      if (!Array.isArray(b.areas) || b.areas.length > 200) R.falha('Áreas de entrega inválidas.');
      c.areas = b.areas.map(a => {
        const bairro = R.texto(a.bairro, 50), taxa = R.inteiro(a.taxa, 0, 100000);
        if (bairro.length < 2 || taxa === null) R.falha('Cada área precisa de bairro e taxa.');
        return { bairro, taxa, tempo: R.texto(a.tempo, 20) || '30–45 min' };
      });
    }
    if ('cupons' in b) {
      if (!Array.isArray(b.cupons) || b.cupons.length > 50) R.falha('Cupons inválidos.');
      c.cupons = b.cupons.map(x => {
        const codigo = R.texto(x.codigo, 20).toUpperCase();
        if (!/^[A-Z0-9]{3,20}$/.test(codigo)) R.falha('Código de cupom: 3 a 20 letras ou números, sem espaço.');
        const extra = {};
        if (x.minimo) extra.minimo = R.inteiro(x.minimo, 0, 10000000) ?? R.falha(`Cupom ${codigo}: valor mínimo inválido.`);
        if (x.validade) { if (!/^\d{4}-\d{2}-\d{2}$/.test(x.validade)) R.falha(`Cupom ${codigo}: data de validade inválida.`); extra.validade = x.validade; }
        if (x.tipo === 'frete') return { codigo, tipo: 'frete', valor: 0, ...extra };
        if (x.tipo === 'valor') return { codigo, tipo: 'valor', valor: R.inteiro(x.valor, 1, 10000000) ?? R.falha(`Cupom ${codigo}: informe o valor do desconto em reais (ex.: 10,00).`), ...extra };
        const valor = R.inteiro(x.valor, 1, 90) ?? R.falha('Desconto do cupom entre 1% e 90%.');
        return { codigo, tipo: 'pct', valor, ...extra };
      });
    }
    return c;
  }

  // Loja como o painel usa: com a configuração completa, as formas de pagamento possíveis e os pontos para corrigir.
  // Guarda a versão atual do cardápio (fica no histórico: as 60 mais recentes de cada loja).
  function guardarVersao(l, motivo, req) {
    const u = req ? usuarioDa(req) : null;
    db.prepare('INSERT INTO versoes (loja_id, criado, motivo, usuario, itens, cardapio) VALUES (?,?,?,?,?,?)').run(l.id, new Date().toISOString(), R.texto(motivo, 160),
      u ? u.email : '', l.categorias.reduce((s, c) => s + c.itens.length, 0), JSON.stringify({ categorias: l.categorias, grupos: l.grupos }));
    db.prepare('DELETE FROM versoes WHERE loja_id = ? AND id NOT IN (SELECT id FROM versoes WHERE loja_id = ? ORDER BY id DESC LIMIT 60)').run(l.id, l.id);
  }
  const ultimoReajuste = lojaId => db.prepare('SELECT id, criado, descricao, qtd FROM reajustes WHERE loja_id = ? AND desfeito IS NULL AND criado > ? ORDER BY id DESC LIMIT 1')
    .get(lojaId, new Date(Date.now() - 48 * 3600000).toISOString()) || null;
  const respostaLoja = l => ({ ...l, config: R.configDa(l), formas: R.FORMAS, tiposPix: R.TIPOS_PIX, pausada: R.pausada(R.configDa(l)), ultimoReajuste: ultimoReajuste(l.id), horarioHoje: R.horarioTexto(l), abreAs: l.aberta ? '' : R.proximaAbertura(l), problemas: R.problemas(l), whatsappApi: wa.ativo });

  // ---------- Rotas ----------
  const rotas = [];
  const rota = (metodo, padrao, fn) => rotas.push({ metodo, re: new RegExp('^' + padrao.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

  // Sessão
  rota('POST', '/api/entrar', async (req, res) => {
    const b = await lerCorpo(req);
    const email = R.texto(b.email, 120).toLowerCase(), chave = ip(req) + '|' + email;
    if (seg.bloqueado(chave) || limitar(req, 'entrar', 40, 15)) R.falha('Muitas tentativas. Espere 15 minutos e tente de novo.', 429);
    const u = db.prepare('SELECT * FROM usuarios WHERE email = ? AND ativo = 1').get(email);
    if (!u || !seg.conferir(String(b.senha || ''), u.senha)) { seg.errou(chave); R.falha('E-mail ou senha incorretos.', 401); }
    seg.acertou(chave);
    const t = seg.token();
    db.prepare('INSERT INTO sessoes VALUES (?,?,?)').run(seg.hashSessao(t), u.id, new Date(Date.now() + DIAS_SESSAO * 864e5).toISOString());
    log(`entrada: ${u.email} (${u.papel})`);
    enviar(res, 200, { usuario: { nome: u.nome, email: u.email, papel: u.papel, lojaId: u.loja_id } }, { 'Set-Cookie': cookieSessao(t, DIAS_SESSAO * 86400) });
  });
  rota('POST', '/api/sair', async (req, res) => {
    const u = usuarioDa(req);
    if (u) db.prepare('DELETE FROM sessoes WHERE token = ?').run(seg.hashSessao(u.token));
    enviar(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao('', 0) });
  });
  rota('GET', '/api/eu', async (req, res) => {
    const u = exigir(req);
    enviar(res, 200, { usuario: { nome: u.nome, email: u.email, papel: u.papel, lojaId: u.loja_id } });
  });
  rota('POST', '/api/senha', async (req, res) => {
    const u = exigir(req), b = await lerCorpo(req);
    const atual = db.prepare('SELECT senha FROM usuarios WHERE id = ?').get(u.id).senha;
    if (!seg.conferir(String(b.atual || ''), atual)) R.falha('A senha atual não confere.');
    if (String(b.nova || '').length < 8) R.falha('A nova senha precisa ter pelo menos 8 caracteres.');
    db.prepare('UPDATE usuarios SET senha = ? WHERE id = ?').run(seg.gerarHash(b.nova), u.id);
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?').run(u.id, seg.hashSessao(u.token));
    enviar(res, 200, { ok: true });
  });

  // Público: vitrine, cupom, pedido e acompanhamento
  rota('GET', '/api/publico/lojas/:slug', async (req, res, p) => {
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404), pub = R.lojaPublica(l);
    enviar(res, 200, pub.bloqueada ? pub : { ...pub, ...extrasVitrine(l) });
  });
  // Mais pedidos (últimos 30 dias, pela quantidade vendida) e a nota da loja. Guardado por 10 minutos para não pesar.
  const cacheVitrine = new Map();
  function extrasVitrine(l) {
    const c = cacheVitrine.get(l.id);
    if (c && c.ate > Date.now()) return c.dados;
    const desde = new Date(Date.now() - 30 * 864e5).toISOString(), conta = {}, pedidosCom = {};
    for (const r of db.prepare("SELECT itens FROM pedidos WHERE loja_id = ? AND criado >= ? AND status <> 'cancelado' ORDER BY criado DESC LIMIT 3000").all(l.id, desde)) {
      let itens = []; try { itens = JSON.parse(r.itens); } catch { /* ignora */ }
      const vistos = new Set();
      for (const i of itens) { if (!i.id) continue; conta[i.id] = (conta[i.id] || 0) + (i.qtd || 1); if (!vistos.has(i.id)) { vistos.add(i.id); pedidosCom[i.id] = (pedidosCom[i.id] || 0) + 1; } }
    }
    const ativos = new Set(R.itensDe(l).filter(i => !i.oculto && !i.indisponivel).map(i => i.id));
    const maisPedidos = Object.keys(conta).filter(id => ativos.has(id) && pedidosCom[id] >= 2).sort((a, b) => conta[b] - conta[a]).slice(0, 8);
    const n = db.prepare('SELECT COUNT(nota) qtd, AVG(nota) media, COUNT(nota_entrega) qe, AVG(nota_entrega) me FROM pedidos WHERE loja_id = ? AND nota IS NOT NULL').get(l.id);
    const arred = v => v == null ? null : Math.round(v * 10) / 10;
    const dados = { maisPedidos, notaLoja: n.qtd ? { media: arred(n.media), qtd: n.qtd, entrega: n.qe ? arred(n.me) : null } : null };
    cacheVitrine.set(l.id, { ate: Date.now() + 10 * 60000, dados });
    return dados;
  }
  // Avaliações públicas da loja: nota do pedido e da entrega, comentário e a resposta da loja. Nome do cliente abreviado.
  rota('GET', '/api/publico/lojas/:slug/avaliacoes', async (req, res, p, url) => {
    if (limitar(req, 'avaliacoes', 60, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404);
    if (R.BLOQUEADA.includes(l.status) || !R.configDa(l).vitrine.avaliacoes) return enviar(res, 200, { ativo: false });
    const pag = Math.max(0, Math.min(50, Number(url.searchParams.get('pagina')) || 0));
    const r = db.prepare('SELECT COUNT(nota) qtd, AVG(nota) media, COUNT(nota_entrega) qe, AVG(nota_entrega) me FROM pedidos WHERE loja_id = ? AND nota IS NOT NULL').get(l.id);
    const dist = Object.fromEntries([1, 2, 3, 4, 5].map(k => [k, 0]));
    db.prepare('SELECT nota, COUNT(*) n FROM pedidos WHERE loja_id = ? AND nota IS NOT NULL GROUP BY nota').all(l.id).forEach(x => { dist[x.nota] = x.n; });
    const abreviar = nome => { const ps = String(nome || 'Cliente').trim().split(/\s+/); return ps.length > 1 ? `${ps[0]} ${ps[ps.length - 1][0]}.` : ps[0]; };
    const lista = db.prepare("SELECT cliente, nota, nota_entrega, comentario, resposta, avaliado, tipo FROM pedidos WHERE loja_id = ? AND nota IS NOT NULL AND (comentario <> '' OR resposta <> '') ORDER BY avaliado DESC LIMIT 20 OFFSET ?").all(l.id, pag * 20)
      .map(x => ({ nome: abreviar(x.cliente), nota: x.nota, notaEntrega: x.nota_entrega, comentario: x.comentario, resposta: x.resposta, data: x.avaliado, tipo: x.tipo }));
    const arred = v => v == null ? null : Math.round(v * 10) / 10;
    enviar(res, 200, { ativo: true, resumo: { qtd: r.qtd, media: arred(r.media), entrega: r.qe ? arred(r.me) : null, distribuicao: dist }, lista, mais: lista.length === 20 });
  });
  // "Pedir de novo" (Meus pedidos): refaz a sacola de um pedido antigo com os preços e a disponibilidade de agora.
  rota('POST', '/api/publico/lojas/:slug/repetir', async (req, res, p) => {
    if (limitar(req, 'repetir', 60, 10)) R.falha('Muitas tentativas. Espere alguns minutos.', 429);
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404), b = await lerCorpo(req), itens = [], faltando = [], usado = {};
    for (const e of (Array.isArray(b.itens) ? b.itens : []).slice(0, 30)) {
      try { const x = R.calcularLinha(l, e || {}, usado); itens.push({ escolha: e, nome: x.nome, qtd: x.qtd, total: x.total, detalhe: x.detalhe }); }
      catch (er) { if (!(er instanceof R.ErroRegra)) throw er; faltando.push(String((e && e.nome) || 'um item')); }
    }
    enviar(res, 200, { itens, faltando });
  });
  // Entrega por raio: o cliente manda a localização e recebe a distância e a taxa (a conta de verdade é refeita no pedido).
  rota('POST', '/api/publico/lojas/:slug/raio', async (req, res, p) => {
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404), cfg = R.configDa(l), b = await lerCorpo(req);
    const r = R.taxaPorRaio(cfg, b.lat, b.lng); enviar(res, 200, r);
  });
  rota('POST', '/api/publico/lojas/:slug/cupom', async (req, res, p) => {
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404);
    const b = await lerCorpo(req);
    if (limitar(req, 'cupom', 20, 10)) R.falha('Muitas tentativas de cupom. Espere alguns minutos.', 429);
    const c = R.cupomValido(l, b.codigo) || R.falha('Cupom não encontrado.', 404);
    enviar(res, 200, c);
  });
  // Cria o pedido (vitrine do cliente e PDV online do lojista usam a mesma regra de preço).
  function criarPedido(l, b, req, balcao, mesa = null, totem = false) {
    const r = bd.transacao(db, () => {
      const selos = mesa ? 0 : selosDe(l, R.digitos(b.whatsapp));
      const cashback = mesa ? 0 : saldoCashback(l, R.digitos(b.whatsapp));
      const { pedido, baixas, previsaoMin, agendado } = R.montarPedido(l, b, { selos, cashback, balcao, mesa, totem });
      // Aceite automático: o pedido já entra em preparo. Cliente "para revisar" nunca entra no aceite automático.
      if (R.configDa(l).aceiteAuto && !R.bloqueioDe(R.configDa(l), pedido.whatsapp)) pedido.status = 'preparo';
      // Mesa: o cliente está dentro da loja; por padrão o pedido já vai para a produção.
      if (mesa) pedido.status = R.configDa(l).autoatendimento.aceiteAuto ? 'preparo' : 'novo';
      // Totem: pago no caixa ou no Pix (a equipe confere); "já vai para a produção" é opção da loja.
      if (totem && R.configDa(l).totem.aceiteAuto) pedido.status = 'preparo';
      // PDV online: o lojista já está atendendo; "já entregue" é a venda de balcão paga e levada na hora.
      if (balcao) pedido.status = b.concluido ? 'entregue' : 'preparo';
      const numero = (db.prepare('SELECT MAX(numero) n FROM pedidos WHERE loja_id = ?').get(l.id).n || 1000) + 1;
      const token = seg.token(18), agora = Date.now(), criado = new Date(agora).toISOString(), previsao = agendado || new Date(agora + previsaoMin * 60000).toISOString();
      const avisoWhatsapp = !!pedido.whatsapp && b.avisoWhatsapp !== false;
      const id = Number(db.prepare(`INSERT INTO pedidos (loja_id,numero,token,criado,status,cliente,whatsapp,tipo,bairro,endereco,pagamento,itens,subtotal,taxa,desconto,cupom,total,aviso_whatsapp,previsao,agendado,obs,cpf,fidelidade,origem,usuario,mesa_tipo,mesa_numero)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(l.id, numero, token, criado, pedido.status, pedido.cliente, pedido.whatsapp, pedido.tipo,
        pedido.bairro, pedido.endereco, pedido.pagamento, JSON.stringify(pedido.itens), pedido.subtotal, pedido.taxa, pedido.desconto, pedido.cupom, pedido.total, avisoWhatsapp ? 1 : 0, previsao,
        pedido.agendado, pedido.obs, pedido.cpf, pedido.fidelidade ? 1 : 0, pedido.origem, balcao ? (usuarioDa(req) || {}).email || '' : '', mesa ? mesa.tipo : '', mesa ? mesa.numero : '').lastInsertRowid);
      if (pedido.cashbackUsado) db.prepare('UPDATE pedidos SET cashback_usado = ? WHERE id = ?').run(pedido.cashbackUsado, id);
      // Entrega: o cliente pode marcar onde está (localização do celular) para o rastreio calcular distância e tempo.
      const loc = b.local || {}, lat = Number(loc.lat), lng = Number(loc.lng);
      if (pedido.tipo === 'entrega' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng))
        db.prepare('UPDATE pedidos SET destino = ? WHERE id = ?').run(JSON.stringify({ lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }), id);
      if (baixas.length) {
        const cats = l.categorias;
        baixas.forEach(x => { const it = cats.flatMap(c => c.itens).find(i => i.id === x.id); it.variacoes.estoque[x.variacao] -= x.qtd; });
        bd.atualizarLoja(db, l.id, { categorias: cats });
      }
      return { loja: l, pedido: { ...pedido, id, numero, token, criado, previsao, avisoWhatsapp, mesa: mesa ? { tipo: mesa.tipo, numero: mesa.numero } : null } };
    });
    wa.avisarCliente(r.loja, r.pedido, r.pedido.status, baseDe(req), null, { resumo: true });
    pedidoMudou(r.pedido.id, 'pedido.criado', baseDe(req));
    avisar(ouvintesLoja, r.loja.id, 'pedido', pedidosDa(r.loja.id, 1, r.pedido.numero)[0]);
    log(`pedido ${r.pedido.numero} na loja ${r.loja.slug}${balcao ? ' (PDV online: ' + r.pedido.origem + ')' : ''}`);
    return r.pedido;
  }
  // Mesa/comanda pelo QR Code: o token do QR é conferido aqui (não dá para pedir em nome de outra mesa nem de outra loja).
  const mesaDoToken = token => db.prepare('SELECT m.*, l.slug FROM mesas m JOIN lojas l ON l.id = m.loja_id WHERE m.token = ?').get(String(token || ''));
  function mesaValida(l, token) {
    const m = mesaDoToken(token);
    if (!m || m.loja_id !== l.id || !m.ativa) R.falha('Este QR Code não está mais valendo. Chame um atendente.', 403);
    if (!R.configDa(l).autoatendimento.ativo) R.falha('O pedido pela mesa está desligado nesta loja. Chame um atendente.', 403);
    return m;
  }
  rota('GET', '/api/publico/mesas/:token', async (req, res, p) => {
    if (limitar(req, 'mesa', 60, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    const m = mesaDoToken(p.token); if (!m || !m.ativa) R.falha('Este QR Code não está mais valendo. Chame um atendente.', 404);
    enviar(res, 200, mesaPublica(m));
  });
  // Tela da mesa: chamados abertos (e os atendidos há pouco) e a conta da mesa desde a última conta paga (no máximo 8 horas).
  function contaDaMesa(m) {
    const ultima = db.prepare("SELECT MAX(atendido) u FROM chamados WHERE mesa_id = ? AND tipo = 'conta' AND atendido IS NOT NULL").get(m.id).u || '';
    const desde = [ultima, new Date(Date.now() - 8 * 3600000).toISOString()].sort().pop();
    const ps = db.prepare("SELECT numero, itens, subtotal, taxa, total, criado FROM pedidos WHERE loja_id = ? AND mesa_tipo = ? AND mesa_numero = ? AND status <> 'cancelado' AND criado > ? ORDER BY criado")
      .all(m.loja_id, m.tipo, m.numero, desde);
    const itens = ps.flatMap(x => JSON.parse(x.itens).map(i => ({ nome: i.nome, qtd: i.qtd, total: i.total, detalhe: i.detalhe || '' })));
    return { pedidos: ps.length, itens, subtotal: ps.reduce((a, x) => a + x.subtotal, 0), taxa: ps.reduce((a, x) => a + x.taxa, 0), total: ps.reduce((a, x) => a + x.total, 0) };
  }
  function mesaPublica(m) {
    const l = lojaPorId(m.loja_id), cfg = R.configDa(l);
    const chamados = db.prepare("SELECT id, tipo, criado, atendido, pagamento, pessoas FROM chamados WHERE mesa_id = ? AND (atendido IS NULL OR atendido > ?) ORDER BY id DESC LIMIT 6")
      .all(m.id, new Date(Date.now() - 15 * 60000).toISOString());
    return { slug: m.slug, tipo: m.tipo, numero: m.numero, chamar: cfg.autoatendimento.chamar !== false, pedir: !!cfg.autoatendimento.ativo,
      loja: { nome: l.nome, logo: l.logo || '', cor1: l.cor1, cor2: l.cor2, whatsapp: l.whatsapp, instagram: cfg.instagram || '', linkGoogle: cfg.linkGoogle || '', pagamentos: cfg.pagamentos },
      chamados, conta: contaDaMesa(m) };
  }
  rota('POST', '/api/publico/mesas/:token/chamar', async (req, res, p) => {
    if (limitar(req, 'chamar', 12, 10)) R.falha('Muitos chamados seguidos. Espere um pouco: a equipe já foi avisada.', 429);
    const m = mesaDoToken(p.token); if (!m || !m.ativa) R.falha('Este QR Code não está mais valendo. Chame um atendente.', 404);
    const l = lojaPorId(m.loja_id), b = await lerCorpo(req);
    if (R.BLOQUEADA.includes(l.status)) R.falha('Esta loja está fora do ar no momento.', 403);
    if (R.configDa(l).autoatendimento.chamar === false) R.falha('O chamado pelo celular está desligado nesta loja. Chame um atendente.', 403);
    const tipo = b.tipo === 'conta' ? 'conta' : 'garcom';
    // Mesmo pedido ainda aberto: não duplica (o cliente pode tocar várias vezes).
    const aberto = db.prepare('SELECT id FROM chamados WHERE mesa_id = ? AND tipo = ? AND atendido IS NULL').get(m.id, tipo);
    if (!aberto) {
      const pagamento = tipo === 'conta' ? R.texto(b.pagamento, 30) : '', pessoas = tipo === 'conta' ? R.inteiro(b.pessoas ?? 1, 1, 30) ?? 1 : 1, obs = R.texto(b.obs, 140);
      const id = Number(db.prepare('INSERT INTO chamados (loja_id, mesa_id, tipo, obs, pagamento, pessoas, criado) VALUES (?,?,?,?,?,?,?)').run(l.id, m.id, tipo, obs, pagamento, pessoas, new Date().toISOString()).lastInsertRowid);
      avisar(ouvintesLoja, l.id, 'chamado', chamadoPainel(db.prepare('SELECT c.*, m.tipo AS mesa_tipo, m.numero AS mesa_numero FROM chamados c JOIN mesas m ON m.id = c.mesa_id WHERE c.id = ?').get(id)));
    }
    enviar(res, 201, mesaPublica(m));
  });
  const chamadoPainel = c => ({ id: c.id, tipo: c.tipo, mesa: { tipo: c.mesa_tipo, numero: c.mesa_numero }, obs: c.obs, pagamento: c.pagamento, pessoas: c.pessoas, criado: c.criado, atendido: c.atendido, atendidoPor: c.atendido_por });
  rota('GET', '/api/painel/chamados', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    const lista = db.prepare(`SELECT c.*, m.tipo AS mesa_tipo, m.numero AS mesa_numero FROM chamados c JOIN mesas m ON m.id = c.mesa_id WHERE c.loja_id = ? AND (c.atendido IS NULL OR c.atendido > ?) ORDER BY c.atendido IS NOT NULL, c.id`)
      .all(l.id, new Date(Date.now() - 3600000).toISOString());
    enviar(res, 200, lista.map(c => { const x = chamadoPainel(c); if (c.tipo === 'conta' && !c.atendido) x.conta = contaDaMesa({ id: c.mesa_id, loja_id: l.id, tipo: c.mesa_tipo, numero: c.mesa_numero }); return x; }));
  });
  rota('POST', '/api/painel/chamados/:id/atender', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    const r = db.prepare('UPDATE chamados SET atendido = ?, atendido_por = ? WHERE id = ? AND loja_id = ? AND atendido IS NULL').run(new Date().toISOString(), (usuarioDa(req) || {}).email || '', Number(p.id), l.id);
    if (!r.changes) R.falha('Esse chamado já foi atendido.', 409);
    avisar(ouvintesLoja, l.id, 'chamadoAtendido', { id: Number(p.id) });
    enviar(res, 200, { ok: true });
  });
  // Totem do balcão: o endereço /totem/<código> é conferido em cada pedido (link vazado: gere outro no painel).
  const lojaDoTotem = token => { const t = String(token || ''); if (!/^[\w-]{16,40}$/.test(t)) return null;
    const row = db.prepare("SELECT id FROM lojas WHERE json_extract(config, '$.totem.token') = ?").get(t); const l = row && lojaPorId(row.id);
    return l && R.configDa(l).totem.ativo && R.configDa(l).totem.token === t ? l : null; };
  const totemPublico = l => { const c = R.configDa(l), t = c.totem;
    return { slug: l.slug, descanso: t.descanso, consumo: t.consumo, sugestao: t.sugestao, pix: t.pix && !!c.pix.chave, caixa: t.caixa, imprimir: t.imprimir, mensagem: t.mensagem, temPin: !!t.pin }; };
  rota('GET', '/api/publico/totem/:token', async (req, res, p) => {
    const l = lojaDoTotem(p.token) || R.falha('Este totem foi desligado ou o link mudou. Peça ao responsável para abrir o link novo do painel.', 404);
    enviar(res, 200, totemPublico(l));
  });
  // Sair do modo totem (ou recarregar o cardápio): só com o PIN que a loja cadastrou.
  rota('POST', '/api/publico/totem/:token/pin', async (req, res, p) => {
    if (limitar(req, 'totem-pin', 8, 10)) R.falha('Muitas tentativas de PIN. Espere 10 minutos.', 429);
    const l = lojaDoTotem(p.token) || R.falha('Totem não encontrado.', 404), b = await lerCorpo(req), pin = R.configDa(l).totem.pin;
    if (pin && R.digitos(b.pin) !== pin) R.falha('PIN incorreto.', 403);
    enviar(res, 200, { ok: true });
  });
  rota('POST', '/api/publico/lojas/:slug/pedidos', async (req, res, p) => {
    const b = await lerCorpo(req), l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404);
    // O totem é um aparelho só fazendo muitos pedidos seguidos: tem limite próprio, bem maior.
    const totem = b.totemToken ? lojaDoTotem(b.totemToken) : null;
    if (b.totemToken && (!totem || totem.id !== l.id)) R.falha('Este totem foi desligado ou o link mudou. Chame um atendente.', 403);
    if (totem ? limitar(req, 'totem', 240, 10) : limitar(req, 'pedido', 12, 10)) R.falha('Muitos pedidos seguidos deste aparelho. Espere alguns minutos ou fale com a loja pelo WhatsApp.', 429);
    const ped = criarPedido(l, b, req, false, !totem && b.mesaToken ? mesaValida(l, b.mesaToken) : null, !!totem);
    enviar(res, 201, { numero: ped.numero, token: ped.token, total: ped.total });
  });
  // PDV online: o lojista lança o pedido que chegou pelo balcão, WhatsApp ou telefone (entra no caixa e nos relatórios).
  rota('POST', '/api/painel/pedidos', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const ped = criarPedido(l, b, req, true);
    enviar(res, 201, pedidosDa(l.id, 1, ped.numero)[0]);
  });
  // Cashback: o que o cliente ganhou nos pedidos concluídos menos o que já usou nos pedidos que não foram cancelados.
  function saldoCashback(l, whatsapp) {
    if (!whatsapp || !R.configDa(l).cashback.ativo) return 0;
    const r = db.prepare("SELECT COALESCE(SUM(CASE WHEN status = 'entregue' THEN cashback_ganho ELSE 0 END), 0) g, COALESCE(SUM(CASE WHEN status <> 'cancelado' THEN cashback_usado ELSE 0 END), 0) u FROM pedidos WHERE loja_id = ? AND whatsapp = ?").get(l.id, whatsapp);
    return Math.max(0, r.g - r.u);
  }
  rota('GET', '/api/publico/lojas/:slug/cashback', async (req, res, p, url) => {
    if (limitar(req, 'cashback', 30, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404), cfg = R.configDa(l);
    if (!cfg.cashback.ativo) return enviar(res, 200, { ativo: false });
    enviar(res, 200, { ativo: true, saldo: saldoCashback(l, R.digitos(url.searchParams.get('whatsapp'))), pct: cfg.cashback.pct, maxUso: cfg.cashback.maxUso });
  });
  // Fidelidade do cliente desde o último prêmio: pedidos concluídos ou, no modo pontos, os pontos somados desses pedidos.
  function selosDe(l, whatsapp) {
    if (!whatsapp) return 0;
    const cfg = R.configDa(l);
    const ultimo = db.prepare("SELECT MAX(criado) u FROM pedidos WHERE loja_id = ? AND whatsapp = ? AND fidelidade = 1 AND status <> 'cancelado'").get(l.id, whatsapp).u || '';
    if (cfg.fidelidade.modo === 'pontos') return db.prepare("SELECT subtotal FROM pedidos WHERE loja_id = ? AND whatsapp = ? AND status = 'entregue' AND criado > ?").all(l.id, whatsapp, ultimo)
      .reduce((s, x) => s + R.pontosDoPedido(cfg, x.subtotal), 0);
    return db.prepare("SELECT COUNT(*) n FROM pedidos WHERE loja_id = ? AND whatsapp = ? AND status = 'entregue' AND criado > ?").get(l.id, whatsapp, ultimo).n;
  }
  function pedidoPublico(token) {
    const row = db.prepare('SELECT p.*, l.slug, l.nome AS loja_nome, l.whatsapp AS loja_zap, l.cor1, l.cor2, l.cidade, l.config AS loja_config, e.nome AS entregador FROM pedidos p JOIN lojas l ON l.id = p.loja_id LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.token = ?').get(token);
    if (!row) R.falha('Pedido não encontrado.', 404);
    const ped = bd.pedidoDeLinha(row), cfg = R.configDa({ config: JSON.parse(row.loja_config || '{}') });
    delete ped.whatsapp; delete ped.entregadorId; delete ped.cpf; delete ped.entregaToken; delete ped.destino;
    ped.rastreio = rastreioPublico(row); ped.temDestino = !!row.destino;
    ped.entregador = row.entregador ? row.entregador.split(' ')[0] : null;
    return { ...ped, loja: { autoatendimento: R.configDa({ config: JSON.parse(row.loja_config || '{}') }).autoatendimento.entregaNaMesa, slug: row.slug, nome: row.loja_nome, whatsapp: row.loja_zap, cor1: row.cor1, cor2: row.cor2, cidade: row.cidade, endereco: cfg.endereco,
      pix: ped.pagamento.startsWith('Pix') && cfg.pix.chave ? cfg.pix : null, linkGoogle: ped.nota >= 4 ? cfg.linkGoogle : '' } };
  }
  rota('GET', '/api/publico/lojas/:slug/selos', async (req, res, p, url) => {
    if (limitar(req, 'selos', 30, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    const l = lojaPorSlug(p.slug) || R.falha('Loja não encontrada.', 404), cfg = R.configDa(l);
    if (!cfg.fidelidade.ativo) return enviar(res, 200, { ativo: false });
    const f = cfg.fidelidade;
    enviar(res, 200, { ativo: true, modo: f.modo, selos: selosDe(l, R.digitos(url.searchParams.get('whatsapp'))), meta: R.metaFidelidade(cfg), pct: f.pct, ...(f.modo === 'pontos' ? { cada: f.cada } : {}) });
  });
  // Avaliação do cliente depois de concluído (uma vez por pedido).
  rota('POST', '/api/publico/pedidos/:token/avaliacao', async (req, res, p) => {
    if (limitar(req, 'avaliacao', 10, 10)) R.falha('Muitas avaliações seguidas. Espere alguns minutos.', 429);
    const b = await lerCorpo(req), row = db.prepare('SELECT id, loja_id, status, avaliado, tipo FROM pedidos WHERE token = ?').get(p.token) || R.falha('Pedido não encontrado.', 404);
    if (row.status !== 'entregue') R.falha('Dá para avaliar depois que o pedido for concluído.');
    if (row.avaliado) R.falha('Este pedido já foi avaliado. Obrigado!');
    const nota = R.inteiro(b.nota, 1, 5) ?? R.falha('Escolha de 1 a 5 estrelas.');
    // Nota da entrega: só em pedido de entrega e é opcional.
    const notaEntrega = row.tipo === 'entrega' && b.notaEntrega ? R.inteiro(b.notaEntrega, 1, 5) ?? R.falha('Nota da entrega: de 1 a 5 estrelas.') : null;
    db.prepare('UPDATE pedidos SET nota = ?, nota_entrega = ?, comentario = ?, avaliado = ? WHERE id = ?').run(nota, notaEntrega, R.texto(b.comentario, 300), new Date().toISOString(), row.id);
    cacheVitrine.delete(row.loja_id);
    avisar(ouvintesLoja, row.loja_id, 'avaliacao', { nota });
    pedidoMudou(row.id, 'pedido.avaliado', baseDe(req));
    enviar(res, 200, pedidoPublico(p.token));
  });
  // Social da vitrine: curtir, salvar, comentar, enviar e compartilhar (sem cadastro; o aparelho tem um código aleatório).
  const social = Social.criar(db);
  const lojaSocial = slug => { const l = lojaPorSlug(slug) || R.falha('Loja não encontrada.', 404); if (R.BLOQUEADA.includes(l.status)) R.falha('Loja fora do ar.', 403); return l; };
  rota('GET', '/api/publico/lojas/:slug/social', async (req, res, p, url) => {
    if (limitar(req, 'social-ver', 120, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    const l = lojaSocial(p.slug), itens = social.contagens(l, url.searchParams.get('cliente'));
    // Com o social desligado vão só as notas dos produtos (avaliações dos pedidos).
    enviar(res, 200, R.configDa(l).social.ativo ? { ativo: true, itens } : { ativo: false, itens: Object.fromEntries(Object.entries(itens).filter(([, x]) => x.nota).map(([k, x]) => [k, { nota: x.nota, notas: x.notas }])) });
  });
  for (const [acao, tipo] of [['curtir', 'curtida'], ['salvar', 'salvo']]) rota('POST', `/api/publico/lojas/:slug/itens/:item/${acao}`, async (req, res, p) => {
    if (limitar(req, 'social-reagir', 120, 10)) R.falha('Muitas curtidas seguidas. Espere alguns minutos.', 429);
    const l = lojaSocial(p.slug), r = social.reagir(l, p.item, await lerCorpo(req), tipo);
    if (tipo === 'curtida' && r.marcado) avisar(ouvintesLoja, l.id, 'social', { tipo: 'curtida', item: r.item });
    enviar(res, 200, r);
  });
  rota('POST', '/api/publico/lojas/:slug/itens/:item/evento', async (req, res, p) => {
    if (limitar(req, 'social-evento', 240, 10)) return enviar(res, 200, { ok: true }); // contagem: acima do limite, só ignora
    enviar(res, 200, social.evento(lojaSocial(p.slug), p.item, await lerCorpo(req)));
  });
  rota('GET', '/api/publico/lojas/:slug/itens/:item/comentarios', async (req, res, p, url) => {
    if (limitar(req, 'social-ver', 120, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    enviar(res, 200, social.comentarios(lojaSocial(p.slug), p.item, url.searchParams.get('cliente')));
  });
  rota('POST', '/api/publico/lojas/:slug/itens/:item/comentarios', async (req, res, p) => {
    if (limitar(req, 'social-comentar', 10, 10)) R.falha('Muitos comentários seguidos. Espere alguns minutos.', 429);
    const l = lojaSocial(p.slug), r = social.comentar(l, p.item, await lerCorpo(req));
    avisar(ouvintesLoja, l.id, 'social', { tipo: 'comentario', item: r.item, itemNome: r.itemNome, situacao: r.situacao, nome: r.comentario.nome });
    log(`comentário ${r.situacao} em ${r.itemNome} (loja ${l.slug})`);
    enviar(res, 201, r);
  });
  rota('GET', '/api/painel/social', async (req, res, p, url) => { const l = lojaDoPainel(req, url), [de, ate] = periodo(url, 366); enviar(res, 200, social.painel(l, de, ate)); });
  rota('PATCH', '/api/painel/comentarios/:id', async (req, res, p, url) => enviar(res, 200, social.moderar(lojaDoPainel(req, url), p.id, await lerCorpo(req))));
  // ---------- Rastreio ao vivo (link do motoboy) ----------
  // Distância em linha reta × 1,3 (as ruas não são retas) e moto a 22 km/h na cidade, contando sinal e trânsito.
  const kmEntre = (a, b) => { const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng), h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3; };
  function rastreioPublico(row) {
    if (row.status !== 'saiu' || row.tipo !== 'entrega') return null;
    const r = row.rastreio ? JSON.parse(row.rastreio) : null, dest = row.destino ? JSON.parse(row.destino) : null;
    if (!r || !r.atual) return { aguardando: true };
    const km = dest ? kmEntre(r.atual, dest) : null, kmIni = dest && r.inicio ? kmEntre(r.inicio, dest) : null;
    const chegou = km !== null && km < 0.12;
    return { lat: r.atual.lat, lng: r.atual.lng, em: r.atual.em, inicioEm: r.inicio ? r.inicio.em : r.atual.em, km: km === null ? null : Math.round(km * 10) / 10,
      minutos: km === null ? null : chegou ? 0 : Math.max(1, Math.round(km / 22 * 60)), progresso: km === null || !kmIni ? null : chegou ? 1 : Math.max(0, Math.min(0.97, 1 - km / kmIni)), chegou };
  }
  function garantirTokenEntrega(id) {
    const r = db.prepare('SELECT entrega_token FROM pedidos WHERE id = ?').get(id);
    if (r && !r.entrega_token) db.prepare('UPDATE pedidos SET entrega_token = ? WHERE id = ?').run(seg.token(18), id);
  }
  const pedidoDoMotoboy = token => db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.entrega_token = ?').get(String(token || '')) || R.falha('Link de entrega não encontrado ou trocado. Peça um novo à loja.', 404);
  function entregaPublica(row) {
    const l = lojaPorId(row.loja_id), ped = bd.pedidoDeLinha(row);
    return { numero: ped.numero, status: ped.status, cliente: ped.cliente, whatsapp: ped.whatsapp, endereco: ped.endereco, bairro: ped.bairro, cidade: l.cidade, destino: ped.destino,
      itens: ped.itens.map(i => ({ qtd: i.qtd, nome: i.nome, detalhe: i.detalhe || '' })), total: ped.total, pagamento: ped.pagamento, obs: ped.obs, entregador: row.entregador || '',
      rastreando: !!(row.rastreio && JSON.parse(row.rastreio).atual) && ped.status === 'saiu', loja: { nome: l.nome, cor1: l.cor1, cor2: l.cor2, whatsapp: l.whatsapp, logo: l.logo || '' } };
  }
  rota('GET', '/api/publico/entrega/:token', async (req, res, p) => {
    if (limitar(req, 'entrega-ver', 120, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429);
    enviar(res, 200, entregaPublica(pedidoDoMotoboy(p.token)));
  });
  // Motoboy toca em "Iniciar entrega": o pedido passa para "saiu para entrega" (o cliente é avisado como no painel).
  rota('POST', '/api/publico/entrega/:token/iniciar', async (req, res, p) => {
    if (limitar(req, 'entrega-acao', 30, 10)) R.falha('Muitas tentativas. Espere alguns minutos.', 429);
    const row = pedidoDoMotoboy(p.token), l = lojaPorId(row.loja_id);
    if (row.status === 'preparo' || row.status === 'pronto') mudarStatus(l, row.numero, { status: 'saiu' }, req);
    else if (row.status !== 'saiu') R.falha(row.status === 'novo' ? 'A loja ainda não aceitou este pedido.' : 'Este pedido já foi encerrado.', 409);
    enviar(res, 200, entregaPublica(pedidoDoMotoboy(p.token)));
  });
  rota('POST', '/api/publico/entrega/:token/posicao', async (req, res, p) => {
    if (limitar(req, 'entrega-pos', 400, 10)) return enviar(res, 200, { ok: true, ignorado: true });
    const row = pedidoDoMotoboy(p.token), b = await lerCorpo(req), lat = Number(b.lat), lng = Number(b.lng), prec = Number(b.precisao) || 0;
    if (row.status !== 'saiu') R.falha('A entrega não está em andamento.', 409);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (!lat && !lng)) R.falha('Localização inválida.');
    if (prec > 3000) return enviar(res, 200, { ok: true, ignorado: true }); // GPS muito impreciso: espera o próximo
    const atual = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, em: new Date().toISOString(), precisao: Math.round(prec) }, r = row.rastreio ? JSON.parse(row.rastreio) : {};
    db.prepare('UPDATE pedidos SET rastreio = ? WHERE id = ?').run(JSON.stringify({ inicio: r.inicio || atual, atual }), row.id);
    const pub = rastreioPublico(db.prepare('SELECT * FROM pedidos WHERE id = ?').get(row.id));
    avisar(ouvintesPedido, row.token, 'posicao', pub);
    enviar(res, 200, { ok: true, rastreio: pub });
  });
  rota('POST', '/api/publico/entrega/:token/entregue', async (req, res, p) => {
    if (limitar(req, 'entrega-acao', 30, 10)) R.falha('Muitas tentativas. Espere alguns minutos.', 429);
    const row = pedidoDoMotoboy(p.token);
    if (row.status !== 'saiu') R.falha(row.status === 'entregue' ? 'Este pedido já está como entregue.' : 'Toque em "Iniciar entrega" primeiro.', 409);
    mudarStatus(lojaPorId(row.loja_id), row.numero, { status: 'entregue' }, req);
    enviar(res, 200, entregaPublica(pedidoDoMotoboy(p.token)));
  });
  // Painel: link do motoboy para mandar por fora (sem WhatsApp oficial) ou trocar se vazar.
  rota('POST', '/api/painel/pedidos/:numero/link-entrega', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), row = db.prepare('SELECT * FROM pedidos WHERE loja_id = ? AND numero = ?').get(l.id, Number(p.numero)) || R.falha('Pedido não encontrado.', 404);
    if (row.tipo !== 'entrega') R.falha('Só pedido de entrega tem link do motoboy.');
    if (b.novo) db.prepare('UPDATE pedidos SET entrega_token = ? WHERE id = ?').run(seg.token(18), row.id); else garantirTokenEntrega(row.id);
    enviar(res, 200, { link: `${baseDe(req)}/e/${db.prepare('SELECT entrega_token t FROM pedidos WHERE id = ?').get(row.id).t}` });
  });
  // ---------- 2Kagenda (barbearia, salão, estética, studios) ----------
  const lojaAgenda = slug => { const l = lojaPorSlug(slug) || R.falha('Loja não encontrada.', 404); if (R.BLOQUEADA.includes(l.status)) R.falha('Esta loja está fora do ar.', 403); return l; };
  const filtroHorario = url => ({ servicos: String(url.searchParams.get('servicos') || '').split(',').filter(Boolean), profissional: url.searchParams.get('profissional') || '', dia: url.searchParams.get('dia') || '' });
  const mensagemDoAg = (l, a, base) => { const falta = Date.parse(a.inicio) - Date.now(); const tipo = a.status === 'aguardando_sinal' ? 'aguardando_sinal' : a.status === 'confirmado' ? (falta < 3 * 3600e3 ? 'lembrete2' : falta < 26 * 3600e3 ? 'lembrete24' : 'confirmado') : a.status === 'concluido' ? 'concluido' : a.status === 'cancelado' ? 'cancelado' : '';
    return tipo ? agenda.texto(l, a, tipo, base) : ''; };
  rota('GET', '/api/publico/agenda/:slug', async (req, res, p) => { if (limitar(req, 'agenda-ver', 120, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429); enviar(res, 200, agenda.publico(lojaAgenda(p.slug))); });
  rota('GET', '/api/publico/agenda/:slug/dias', async (req, res, p, url) => { if (limitar(req, 'agenda-ver', 120, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429); enviar(res, 200, agenda.diasLivres(lojaAgenda(p.slug), filtroHorario(url))); });
  rota('GET', '/api/publico/agenda/:slug/horarios', async (req, res, p, url) => { if (limitar(req, 'agenda-ver', 120, 10)) R.falha('Muitas consultas. Espere alguns minutos.', 429); enviar(res, 200, agenda.horarios(lojaAgenda(p.slug), filtroHorario(url))); });
  rota('POST', '/api/publico/agenda/:slug', async (req, res, p) => {
    if (limitar(req, 'agenda-marcar', 8, 10)) R.falha('Muitos agendamentos seguidos deste aparelho. Espere alguns minutos ou fale com a loja.', 429);
    const l = lojaAgenda(p.slug), a = agenda.agendar(l, await lerCorpo(req), { origem: 'link' }), base = baseDe(req);
    const t = agenda.texto(l, a, a.status, base); if (t) wa.enfileirarLivre({ lojaId: l.id, numero: a.whatsapp, modelo: 'agenda_aviso', parametros: [t], texto: t });
    avisar(ouvintesLoja, l.id, 'agenda', { tipo: 'novo', numero: a.numero, cliente: a.cliente, inicio: a.inicio, profissional: a.profissional, status: a.status });
    log(`agendamento ${a.numero} na loja ${l.slug} (${a.status})`);
    enviar(res, 201, { numero: a.numero, token: a.token, status: a.status });
  });
  rota('GET', '/api/publico/agendamentos/:token', async (req, res, p) => enviar(res, 200, agenda.publicoAg(p.token, lojaPorId)));
  rota('POST', '/api/publico/agendamentos/:token/cancelar', async (req, res, p) => {
    if (limitar(req, 'agenda-acao', 20, 10)) R.falha('Muitas tentativas. Espere alguns minutos.', 429);
    agenda.cancelarCliente(p.token, lojaPorId, baseDe(req)); enviar(res, 200, agenda.publicoAg(p.token, lojaPorId));
  });
  rota('POST', '/api/publico/agendamentos/:token/avaliacao', async (req, res, p) => {
    if (limitar(req, 'avaliacao', 10, 10)) R.falha('Muitas avaliações seguidas. Espere alguns minutos.', 429);
    agenda.avaliar(p.token, await lerCorpo(req)); enviar(res, 200, agenda.publicoAg(p.token, lojaPorId));
  });
  rota('GET', '/api/painel/agenda', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), d = agenda.dia(l, url.searchParams.get('dia')), base = baseDe(req);
    const comMsg = a => ({ ...a, mensagem: mensagemDoAg(l, a, base), link: `${base}/agenda/${l.slug}?ag=${a.token}` });
    enviar(res, 200, { ...d, agendamentos: d.agendamentos.map(comMsg), pendentes: d.pendentes.map(comMsg), linkAgenda: `${base}/agenda/${l.slug}`, whatsappApi: wa.ativo, pix: !!R.configDa(l).pix.chave });
  });
  rota('GET', '/api/painel/agenda/horarios', async (req, res, p, url) => enviar(res, 200, agenda.horarios(lojaDoPainel(req, url), filtroHorario(url))));
  rota('POST', '/api/painel/agenda', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), a = agenda.agendar(l, b, { origem: ['balcao', 'whatsapp', 'telefone', 'outro'].includes(b.origem) ? b.origem : 'balcao', usuario: nomeUsu(req) });
    if (b.avisar !== false && a.whatsapp) { const t = agenda.texto(l, a, 'confirmado', baseDe(req)); wa.enfileirarLivre({ lojaId: l.id, numero: a.whatsapp, modelo: 'agenda_aviso', parametros: [t], texto: t }); }
    avisar(ouvintesLoja, l.id, 'agenda', { tipo: 'novo', numero: a.numero }); enviar(res, 201, a);
  });
  rota('POST', '/api/painel/agenda/:id/status', async (req, res, p, url) => { const l = lojaDoPainel(req, url), a = agenda.mudar(l, p.id, await lerCorpo(req), baseDe(req)); avisar(ouvintesLoja, l.id, 'agenda', { tipo: 'status', numero: a.numero }); enviar(res, 200, a); });
  rota('POST', '/api/painel/agenda/:id/remarcar', async (req, res, p, url) => { const l = lojaDoPainel(req, url), b = await lerCorpo(req), a = agenda.remarcar(l, p.id, { ...b, usuario: nomeUsu(req) });
    if (a.whatsapp) { const t = agenda.texto(l, a, 'confirmado', baseDe(req)); wa.enfileirarLivre({ lojaId: l.id, numero: a.whatsapp, modelo: 'agenda_aviso', parametros: [t], texto: t }); }
    avisar(ouvintesLoja, l.id, 'agenda', { tipo: 'status', numero: a.numero }); enviar(res, 200, a); });
  rota('POST', '/api/painel/agenda/profissionais', async (req, res, p, url) => enviar(res, 201, agenda.salvarProf(lojaDoPainel(req, url), await lerCorpo(req))));
  rota('PUT', '/api/painel/agenda/profissionais/:id', async (req, res, p, url) => enviar(res, 200, agenda.salvarProf(lojaDoPainel(req, url), await lerCorpo(req), p.id)));
  rota('POST', '/api/painel/agenda/servicos', async (req, res, p, url) => enviar(res, 201, agenda.salvarServ(lojaDoPainel(req, url), await lerCorpo(req))));
  rota('PUT', '/api/painel/agenda/servicos/:id', async (req, res, p, url) => enviar(res, 200, agenda.salvarServ(lojaDoPainel(req, url), await lerCorpo(req), p.id)));
  rota('POST', '/api/painel/agenda/bloqueios', async (req, res, p, url) => { agenda.bloquear(lojaDoPainel(req, url), await lerCorpo(req)); enviar(res, 201, { ok: true }); });
  rota('DELETE', '/api/painel/agenda/bloqueios/:id', async (req, res, p, url) => { agenda.removerBloqueio(lojaDoPainel(req, url), p.id); enviar(res, 200, { ok: true }); });
  rota('PATCH', '/api/painel/agenda/config', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), c = agenda.salvarConfig(l, await lerCorpo(req));
    bd.atualizarLoja(db, l.id, { config: { ...R.configDa(l), agenda: c } }); enviar(res, 200, c);
  });
  rota('GET', '/api/painel/agenda/comissoes', async (req, res, p, url) => { const l = lojaDoPainel(req, url), [de, ate] = periodo(url, 366); enviar(res, 200, agenda.comissoes(l, de, ate)); });
  rota('GET', '/api/publico/pedidos/:token', async (req, res, p) => enviar(res, 200, pedidoPublico(p.token)));
  rota('GET', '/api/publico/pedidos/:token/eventos', async (req, res, p) => { pedidoPublico(p.token); assinar(ouvintesPedido, p.token, req, res); });

  // Painel do lojista (a revenda também entra, informando ?loja=id)
  rota('GET', '/api/painel/loja', async (req, res, p, url) => {
    enviar(res, 200, respostaLoja(lojaDoPainel(req, url)));
  });
  rota('PATCH', '/api/painel/loja', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), c = camposDaLoja(await lerCorpo(req), l);
    bd.atualizarLoja(db, l.id, c);
    const nova = lojaPorId(l.id);
    if (nova.aberta !== l.aberta) avisar(ouvintesLoja, l.id, 'loja', { aberta: nova.aberta });
    enviar(res, 200, respostaLoja(nova));
  });
  // Pausa rápida: fecha a loja por alguns minutos e ela reabre sozinha (0 = encerrar a pausa).
  rota('POST', '/api/painel/pausa', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const min = R.inteiro(b.minutos, 0, 240) ?? R.falha('Escolha por quantos minutos pausar.');
    const cfg = R.configDa(l);
    bd.atualizarLoja(db, l.id, { config: { ...cfg, pausaAte: min ? new Date(Date.now() + min * 60000).toISOString() : null } });
    const nova = lojaPorId(l.id);
    avisar(ouvintesLoja, l.id, 'loja', { aberta: nova.aberta, pausaAte: R.configDa(nova).pausaAte });
    log(`loja ${l.slug} ${min ? 'pausada por ' + min + ' min' : 'saiu da pausa'}`);
    enviar(res, 200, respostaLoja(nova));
  });
  // ---- Reajuste de preços em massa (com prévia e desfazer) ----
  rota('POST', '/api/painel/reajuste', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), u = usuarioDa(req);
    const r = F.reajustar(l, b);
    const descricao = `${b.tipo === 'pct' ? (b.valor > 0 ? '+' : '') + String(b.valor).replace('.', ',') + '%' : (b.valor > 0 ? '+' : '-') + R.reais(Math.abs(Math.round(b.valor)))} em ${[b.produtos ? 'produtos' : '', b.adicionais ? 'adicionais' : ''].filter(Boolean).join(' e ')}`;
    if (!b.aplicar) return enviar(res, 200, { previa: true, descricao, total: r.mudancas.length, mudancas: r.mudancas.slice(0, 300) });
    bd.transacao(db, () => {
      guardarVersao(l, `Antes do reajuste ${descricao}`, req);
      db.prepare('INSERT INTO reajustes (loja_id, criado, descricao, qtd, antes, usuario) VALUES (?,?,?,?,?,?)')
        .run(l.id, new Date().toISOString(), descricao, r.mudancas.length, JSON.stringify({ categorias: l.categorias, grupos: l.grupos }), u ? u.email : '');
      bd.atualizarLoja(db, l.id, { categorias: r.categorias, grupos: r.grupos });
    });
    log(`reajuste na loja ${l.slug}: ${descricao} (${r.mudancas.length} preços)`);
    enviar(res, 200, { aplicados: r.mudancas.length, descricao, loja: respostaLoja(lojaPorId(l.id)) });
  });
  rota('POST', '/api/painel/reajuste/desfazer', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), ult = ultimoReajuste(l.id) || R.falha('Não há reajuste das últimas 48 horas para desfazer.');
    const antes = JSON.parse(db.prepare('SELECT antes FROM reajustes WHERE id = ?').get(ult.id).antes);
    bd.transacao(db, () => {
      guardarVersao(l, `Antes de desfazer o reajuste ${ult.descricao}`, req);
      bd.atualizarLoja(db, l.id, antes);
      db.prepare('UPDATE reajustes SET desfeito = ? WHERE id = ?').run(new Date().toISOString(), ult.id);
    });
    enviar(res, 200, respostaLoja(lojaPorId(l.id)));
  });
  // ---- Histórico do cardápio: ver, salvar agora, comparar e restaurar ----
  rota('GET', '/api/painel/versoes', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    enviar(res, 200, db.prepare('SELECT id, criado, motivo, usuario, itens FROM versoes WHERE loja_id = ? ORDER BY id DESC').all(l.id));
  });
  rota('POST', '/api/painel/versoes', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    guardarVersao(l, 'Cópia salva: ' + (R.texto(b.motivo, 120) || 'sem descrição'), req);
    enviar(res, 201, { ok: true });
  });
  const acharVersao = (l, id) => db.prepare('SELECT * FROM versoes WHERE id = ? AND loja_id = ?').get(Number(id), l.id) || R.falha('Versão não encontrada. Atualize a tela.', 404);
  rota('GET', '/api/painel/versoes/:id/diferencas', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), v = acharVersao(l, p.id);
    enviar(res, 200, F.diferencas(JSON.parse(v.cardapio), l));
  });
  rota('POST', '/api/painel/versoes/:id/restaurar', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), v = acharVersao(l, p.id);
    const quando = new Date(v.criado).toLocaleString('pt-BR', { timeZone: R.configDa(l).fuso, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    bd.transacao(db, () => {
      guardarVersao(l, `Antes de restaurar a versão de ${quando}`, req);
      bd.atualizarLoja(db, l.id, JSON.parse(v.cardapio));
    });
    log(`loja ${l.slug}: cardápio restaurado para a versão ${v.id} (${quando})`);
    enviar(res, 200, respostaLoja(lojaPorId(l.id)));
  });
  // ---- Duplicar categoria e item (para depois só renomear) ----
  rota('POST', '/api/painel/categorias/:cat/duplicar', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), cat = acharCat(l, p.cat);
    if (l.categorias.length >= 100) R.falha('A loja já tem 100 categorias.');
    const nova = F.clonarCategoria(cat, ' (cópia)');
    l.categorias.splice(l.categorias.indexOf(cat) + 1, 0, nova);
    gravarCardapio(l);
    enviar(res, 201, nova);
  });
  rota('POST', '/api/painel/itens/:cat/:item/duplicar', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), cat = acharCat(l, p.cat), it = acharItem(cat, p.item);
    const novo = F.clonarItem(it, ' (cópia)');
    cat.itens.splice(cat.itens.indexOf(it) + 1, 0, novo);
    gravarCardapio(l);
    enviar(res, 201, { categoria: cat.id, item: novo });
  });
  // ---- Clientes bloqueados (trote, calote): bloquear de vez ou só não aceitar automático ----
  rota('POST', '/api/painel/bloqueios', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), cfg = R.configDa(l);
    const whatsapp = R.numeroLocal(b.whatsapp);
    if (whatsapp.length < 10 || whatsapp.length > 11) R.falha('Informe o WhatsApp do cliente com DDD.');
    const modo = b.modo === 'revisar' ? 'revisar' : 'bloquear';
    const item = { whatsapp, nome: R.texto(b.nome, 60), motivo: R.texto(b.motivo, 120) || 'Sem motivo informado', modo, criado: new Date().toISOString() };
    const bloqueados = [item, ...cfg.bloqueados.filter(x => x.whatsapp !== whatsapp)].slice(0, 1000);
    bd.atualizarLoja(db, l.id, { config: { ...cfg, bloqueados } });
    log(`loja ${l.slug}: cliente ${whatsapp} ${modo === 'bloquear' ? 'bloqueado' : 'em revisão'}`);
    enviar(res, 200, respostaLoja(lojaPorId(l.id)));
  });
  rota('DELETE', '/api/painel/bloqueios/:numero', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), cfg = R.configDa(l), n = R.numeroLocal(p.numero);
    if (!cfg.bloqueados.some(x => x.whatsapp === n)) R.falha('Esse cliente não está na lista.', 404);
    bd.atualizarLoja(db, l.id, { config: { ...cfg, bloqueados: cfg.bloqueados.filter(x => x.whatsapp !== n) } });
    enviar(res, 200, respostaLoja(lojaPorId(l.id)));
  });
  rota('PATCH', '/api/painel/itens/:cat/:item', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const it = (l.categorias.find(c => c.id === p.cat) || { itens: [] }).itens.find(i => i.id === p.item) || R.falha('Item não encontrado.', 404);
    if ('preco' in b) it.preco = R.inteiro(b.preco, 0, 10000000) ?? R.falha('Preço inválido.');
    for (const k of ['indisponivel', 'oculto', 'destaque']) if (k in b) it[k] = !!b[k];
    if ('pausaAte' in b || 'pausaDe' in b) {
      if (!b.pausaAte) { delete it.pausaDe; delete it.pausaAte; }
      else { const de = b.pausaDe ? Date.parse(b.pausaDe) : Date.now(), ate = Date.parse(b.pausaAte);
        if (Number.isNaN(de) || Number.isNaN(ate)) R.falha('Pausa do item: datas inválidas.'); if (ate <= de) R.falha('Pausa do item: o fim precisa ser depois do começo.');
        it.pausaDe = new Date(de).toISOString(); it.pausaAte = new Date(ate).toISOString(); }
    }
    if ('nome' in b) { it.nome = R.texto(b.nome, 60); if (it.nome.length < 2) R.falha('Nome do item muito curto.'); }
    if ('desc' in b) it.desc = R.texto(b.desc, 200);
    bd.atualizarLoja(db, l.id, { categorias: l.categorias });
    enviar(res, 200, it);
  });
  rota('POST', '/api/painel/itens', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const cat = l.categorias.find(c => c.id === b.categoria) || R.falha('Categoria não encontrada.');
    const nome = R.texto(b.nome, 60), preco = R.inteiro(b.preco, 1, 10000000);
    if (nome.length < 2) R.falha('Dê um nome ao item.');
    if (preco === null) R.falha('Informe o preço.');
    const it = { id: 'i' + seg.token(6), nome, desc: R.texto(b.desc, 200), preco, icone: cat.itens[0] ? cat.itens[0].icone : 'prato' };
    cat.itens.push(it);
    bd.atualizarLoja(db, l.id, { categorias: l.categorias });
    enviar(res, 201, it);
  });
  // ---- Editor do cardápio ----
  const acharCat = (l, id) => l.categorias.find(c => c.id === id) || R.falha('Categoria não encontrada. Atualize a tela.', 404);
  const acharItem = (cat, id) => cat.itens.find(i => i.id === id) || R.falha('Item não encontrado. Atualize a tela.', 404);
  const gravarCardapio = l => bd.atualizarLoja(db, l.id, { categorias: l.categorias, grupos: l.grupos });
  rota('PUT', '/api/painel/itens/:cat/:item', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), cat = acharCat(l, p.cat), atual = acharItem(cat, p.item);
    const novo = C.validarItem(l, atual, b);
    cat.itens[cat.itens.indexOf(atual)] = novo;
    // Trocar de categoria
    if (b.categoria && b.categoria !== cat.id) {
      const destino = acharCat(l, b.categoria);
      cat.itens.splice(cat.itens.indexOf(novo), 1); destino.itens.push(novo);
    }
    gravarCardapio(l);
    enviar(res, 200, novo);
  });
  rota('DELETE', '/api/painel/itens/:cat/:item', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), cat = acharCat(l, p.cat);
    guardarVersao(l, `Antes de excluir o item ${acharItem(cat, p.item).nome}`, req);
    cat.itens.splice(cat.itens.indexOf(acharItem(cat, p.item)), 1);
    gravarCardapio(l);
    enviar(res, 200, { ok: true });
  });
  rota('POST', '/api/painel/itens/:cat/:item/mover', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), cat = acharCat(l, p.cat);
    C.mover(cat.itens, cat.itens.indexOf(acharItem(cat, p.item)), Number(b.direcao));
    gravarCardapio(l);
    enviar(res, 200, l.categorias);
  });
  rota('PATCH', '/api/painel/categorias/:cat', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), cat = acharCat(l, p.cat);
    const nome = R.texto(b.nome, 40);
    if (nome.length < 2) R.falha('Dê um nome à categoria.');
    cat.nome = nome; gravarCardapio(l);
    enviar(res, 200, cat);
  });
  rota('DELETE', '/api/painel/categorias/:cat', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), cat = acharCat(l, p.cat);
    if (cat.itens.length) R.falha('Só dá para excluir categoria vazia. Mova ou exclua os itens dela antes.');
    guardarVersao(l, `Antes de excluir a categoria ${cat.nome}`, req);
    l.categorias.splice(l.categorias.indexOf(cat), 1); gravarCardapio(l);
    enviar(res, 200, { ok: true });
  });
  rota('POST', '/api/painel/categorias/:cat/mover', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    C.mover(l.categorias, l.categorias.indexOf(acharCat(l, p.cat)), Number(b.direcao)); gravarCardapio(l);
    enviar(res, 200, l.categorias);
  });
  rota('POST', '/api/painel/grupos', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), g = C.validarGrupo(await lerCorpo(req));
    const id = 'g' + seg.token(6);
    l.grupos[id] = g; gravarCardapio(l);
    enviar(res, 201, { id, ...g });
  });
  rota('PUT', '/api/painel/grupos/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    if (!l.grupos[p.id]) R.falha('Grupo não encontrado. Atualize a tela.', 404);
    l.grupos[p.id] = C.validarGrupo(await lerCorpo(req)); gravarCardapio(l);
    enviar(res, 200, { id: p.id, ...l.grupos[p.id] });
  });
  rota('DELETE', '/api/painel/grupos/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    if (!l.grupos[p.id]) R.falha('Grupo não encontrado.', 404);
    guardarVersao(l, `Antes de excluir o grupo de adicionais ${l.grupos[p.id].nome}`, req);
    delete l.grupos[p.id];
    l.categorias.forEach(c => c.itens.forEach(i => { if (i.grupos) { i.grupos = i.grupos.filter(g => g !== p.id); if (!i.grupos.length) delete i.grupos; } }));
    gravarCardapio(l);
    enviar(res, 200, { ok: true });
  });
  // Fotos: o navegador já manda reduzida (até 1000 px). Aqui confere e grava.
  rota('POST', '/api/painel/fotos', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req, 2.2 * 1024 * 1024);
    enviar(res, 201, { url: C.salvarFoto(pastaFotos, l.id, b.imagem) });
  });
  // Vídeo do produto: corpo binário (MP4, MOV ou WebM), até 25 MB.
  rota('POST', '/api/painel/videos', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), LIM = 25 * 1024 * 1024;
    if (!/^video\//.test(req.headers['content-type'] || '')) R.falha('Envie um arquivo de vídeo (MP4, MOV ou WebM).', 415);
    if (Number(req.headers['content-length'] || 0) > LIM) R.falha('O vídeo passou de 25 MB. Corte para até 30 segundos ou grave em qualidade menor.', 413);
    const buf = await new Promise((ok, erro) => { const partes = []; let tam = 0;
      req.on('data', x => { tam += x.length; if (tam > LIM) { erro(new R.ErroRegra('O vídeo passou de 25 MB. Corte para até 30 segundos ou grave em qualidade menor.', 413)); req.destroy(); } else partes.push(x); });
      req.on('end', () => ok(Buffer.concat(partes))); req.on('error', erro); });
    enviar(res, 201, { url: C.salvarVideo(pastaFotos, l.id, buf) });
  });
  rota('POST', '/api/painel/categorias', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const nome = R.texto(b.nome, 40);
    if (nome.length < 2) R.falha('Dê um nome à categoria.');
    const cat = { id: 'c' + seg.token(6), nome, itens: [] };
    l.categorias.push(cat);
    bd.atualizarLoja(db, l.id, { categorias: l.categorias });
    enviar(res, 201, cat);
  });
  rota('GET', '/api/painel/pedidos', async (req, res, p, url) => enviar(res, 200, pedidosDa(lojaDoPainel(req, url).id)));
  // ---------- Mesas e comandas (QR Code do autoatendimento) ----------
  const mesasDa = lojaId => db.prepare('SELECT id, tipo, numero, token, ativa, criado FROM mesas WHERE loja_id = ? ORDER BY tipo, CAST(numero AS INTEGER), numero').all(lojaId).map(m => ({ ...m, ativa: !!m.ativa }));
  rota('GET', '/api/painel/mesas', async (req, res, p, url) => enviar(res, 200, mesasDa(lojaDoPainel(req, url).id)));
  rota('POST', '/api/painel/mesas', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), tipo = b.tipo === 'comanda' ? 'comanda' : 'mesa';
    const de = R.inteiro(Number(b.de), 1, 9999) ?? R.falha('Número inicial inválido (1 a 9999).'), ate = R.inteiro(Number(b.ate ?? b.de), de, 9999) ?? R.falha('O número final precisa ser maior ou igual ao inicial.');
    if (ate - de > 299) R.falha('Crie no máximo 300 de uma vez.');
    const ins = db.prepare('INSERT OR IGNORE INTO mesas (loja_id, tipo, numero, token, criado) VALUES (?,?,?,?,?)'), agora = new Date().toISOString();
    let criadas = 0; bd.transacao(db, () => { for (let n = de; n <= ate; n++) criadas += Number(ins.run(l.id, tipo, String(n), seg.token(16), agora).changes); });
    enviar(res, 201, { criadas, mesas: mesasDa(l.id) });
  });
  const mesaDaLoja = (l, id) => db.prepare('SELECT * FROM mesas WHERE id = ? AND loja_id = ?').get(Number(id), l.id) || R.falha('Mesa não encontrada.', 404);
  rota('POST', '/api/painel/mesas/:id/novo-qr', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url); mesaDaLoja(l, p.id);
    db.prepare('UPDATE mesas SET token = ? WHERE id = ?').run(seg.token(16), Number(p.id)); enviar(res, 200, mesasDa(l.id));
  });
  rota('PATCH', '/api/painel/mesas/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req); mesaDaLoja(l, p.id);
    db.prepare('UPDATE mesas SET ativa = ? WHERE id = ?').run(b.ativa ? 1 : 0, Number(p.id)); enviar(res, 200, mesasDa(l.id));
  });
  rota('DELETE', '/api/painel/mesas/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url); mesaDaLoja(l, p.id);
    db.prepare('DELETE FROM mesas WHERE id = ?').run(Number(p.id)); enviar(res, 200, mesasDa(l.id));
  });
  // Mudança de status (painel e API de integração usam a mesma regra).
  function mudarStatus(l, numero, b, req) {
    const row = db.prepare('SELECT * FROM pedidos WHERE loja_id = ? AND numero = ?').get(l.id, Number(numero)) || R.falha('Pedido não encontrado.', 404);
    if (!R.STATUS_PEDIDO.includes(b.status)) R.falha(`Status inválido. Use um destes: ${R.STATUS_PEDIDO.join(', ')}.`);
    if (!R.PROXIMAS[row.status].includes(b.status)) R.falha(`O pedido está "${row.status}" e não pode ir para "${b.status}". Próximos possíveis: ${R.PROXIMAS[row.status].join(', ') || 'nenhum (pedido encerrado)'}.`, 409);
    let ent = null;
    const motivo = b.status === 'cancelado' ? R.texto(b.motivo, 120) : '';
    if (b.status === 'saiu' && b.entregador) ent = entregadorDa(l.id, b.entregador) || R.falha('Motoboy não encontrado. Atualize a tela.');
    if (ent && !ent.ativo) R.falha('Esse motoboy foi desativado. Escolha outro.');
    if (b.status === 'entregue' && !row.cashback_ganho && row.whatsapp && R.configDa(l).cashback.ativo && row.origem !== 'mesa') {
      const ganho = Math.max(0, Math.round((row.total - row.taxa) * R.configDa(l).cashback.pct / 100));
      if (ganho) db.prepare('UPDATE pedidos SET cashback_ganho = ? WHERE id = ?').run(ganho, row.id);
    }
    db.prepare('UPDATE pedidos SET status = ?, entregador_id = COALESCE(?, entregador_id), motivo = CASE WHEN ? <> \'\' THEN ? ELSE motivo END WHERE id = ?').run(b.status, ent ? ent.id : null, motivo, motivo, row.id);
    const interno = pedidoInterno(db.prepare('SELECT * FROM pedidos WHERE id = ?').get(row.id));
    wa.avisarCliente(l, interno, b.status, baseDe(req), ent);
    if (ent) { garantirTokenEntrega(row.id); wa.avisarEntregador(l, pedidoInterno(db.prepare('SELECT * FROM pedidos WHERE id = ?').get(row.id)), ent, baseDe(req)); }
    const ped = pedidosDa(l.id, 1, interno.numero)[0];
    avisar(ouvintesLoja, l.id, 'status', ped);
    avisar(ouvintesPedido, row.token, 'status', { status: b.status });
    pedidoMudou(row.id, b.status === 'cancelado' ? 'pedido.cancelado' : 'pedido.status', baseDe(req));
    return ped;
  }
  rota('POST', '/api/painel/pedidos/:numero/status', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    enviar(res, 200, mudarStatus(l, p.numero, b, req));
  });
  // Põe (ou troca) o motoboy na rota do pedido e avisa ele pelo WhatsApp.
  rota('POST', '/api/painel/pedidos/:numero/entregador', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const row = db.prepare('SELECT * FROM pedidos WHERE loja_id = ? AND numero = ?').get(l.id, Number(p.numero)) || R.falha('Pedido não encontrado.', 404);
    if (row.tipo !== 'entrega') R.falha('Esse pedido é para retirada na loja; não precisa de motoboy.');
    if (!['preparo', 'saiu'].includes(row.status)) R.falha('Só dá para escolher o motoboy de pedido em preparo ou que saiu para entrega.');
    const ent = entregadorDa(l.id, b.entregador) || R.falha('Escolha o motoboy.');
    if (!ent.ativo) R.falha('Esse motoboy foi desativado. Escolha outro.');
    db.prepare('UPDATE pedidos SET entregador_id = ? WHERE id = ?').run(ent.id, row.id);
    garantirTokenEntrega(row.id);
    wa.avisarEntregador(l, pedidoInterno(db.prepare('SELECT * FROM pedidos WHERE id = ?').get(row.id)), ent, baseDe(req));
    pedidoMudou(row.id, 'pedido.atualizado', baseDe(req));
    const ped = pedidosDa(l.id, 1, row.numero)[0];
    avisar(ouvintesLoja, l.id, 'status', ped);
    enviar(res, 200, ped);
  });
  // Motoboys da loja.
  rota('GET', '/api/painel/entregadores', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    enviar(res, 200, db.prepare('SELECT id, nome, whatsapp, valor_entrega AS valorEntrega FROM entregadores WHERE loja_id = ? AND ativo = 1 ORDER BY nome').all(l.id));
  });
  rota('POST', '/api/painel/entregadores', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const nome = R.texto(b.nome, 50), zap = R.digitos(b.whatsapp);
    if (nome.length < 2) R.falha('Informe o nome do motoboy.');
    if (zap.length < 10 || zap.length > 13) R.falha('WhatsApp do motoboy incompleto: use DDD + número.');
    const id = Number(db.prepare('INSERT INTO entregadores (loja_id,nome,whatsapp) VALUES (?,?,?)').run(l.id, nome, zap).lastInsertRowid);
    enviar(res, 201, { id, nome, whatsapp: zap });
  });
  rota('PATCH', '/api/painel/entregadores/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const e = entregadorDa(l.id, p.id) || R.falha('Motoboy não encontrado.', 404);
    const v = b.valorEntrega === null || b.valorEntrega === '' ? null : R.inteiro(b.valorEntrega, 0, 100000);
    if (b.valorEntrega !== null && b.valorEntrega !== '' && v === null) R.falha('Valor por entrega inválido. Use 0 ou mais (ex.: 5,00). Deixe vazio para pagar a taxa de entrega do pedido.');
    db.prepare('UPDATE entregadores SET valor_entrega = ? WHERE id = ?').run(v, e.id);
    enviar(res, 200, { id: e.id, nome: e.nome, whatsapp: e.whatsapp, valorEntrega: v });
  });
  // Caixa do período: totais por forma de pagamento e acerto de cada motoboy.
  const periodo = (url, maxDias = 31) => {
    const de = url.searchParams.get('de'), ate = url.searchParams.get('ate');
    if (!de || !ate || isNaN(Date.parse(de)) || isNaN(Date.parse(ate)) || Date.parse(ate) <= Date.parse(de)) R.falha('Período inválido. Escolha a data de novo.');
    if (Date.parse(ate) - Date.parse(de) > (maxDias + 1) * 864e5) R.falha(`O período pode ter no máximo ${maxDias} dias. Escolha datas mais próximas.`);
    return [new Date(de).toISOString(), new Date(ate).toISOString()];
  };
  const forma = pag => String(pag).split(' (')[0];
  const troco = (pag, total) => { const m = /troco para R\$\s*([\d.,]+)/i.exec(pag); if (!m) return 0; const v = Math.round(parseFloat(m[1].replace(/\./g, '').replace(',', '.')) * 100); return v > total ? v - total : 0; };
  // ---- Caixa da loja (abrir, sangria/reforço, fechar, conferência e envio aos administradores) ----
  const nomeUsu = req => (usuarioDa(req) || {}).nome || '';
  rota('GET', '/api/painel/caixa', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), c = caixa.aberto(l.id);
    enviar(res, 200, { aberto: c, dados: c ? caixa.dados(l, c) : null, historico: caixa.historico(l.id).filter(x => !x.aberto), formas: R.configDa(l).pagamentos, config: R.configDa(l).caixa, emailLigado: !!(opcoes.email || {}).chave });
  });
  rota('GET', '/api/painel/caixa/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), c = caixa.porId(l.id, Number(p.id)) || R.falha('Caixa não encontrado.', 404);
    enviar(res, 200, { caixa: c, dados: caixa.dados(l, c) });
  });
  rota('POST', '/api/painel/caixa/abrir', async (req, res, p, url) => { const l = lojaDoPainel(req, url), b = await lerCorpo(req); enviar(res, 200, { aberto: caixa.abrir(l, b.fundo, nomeUsu(req)) }); });
  rota('POST', '/api/painel/caixa/movimento', async (req, res, p, url) => { const l = lojaDoPainel(req, url), b = await lerCorpo(req); const c = caixa.movimento(l, b, nomeUsu(req)); enviar(res, 200, { aberto: c, dados: caixa.dados(l, c) }); });
  rota('POST', '/api/painel/caixa/fechar', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), c = caixa.fechar(l, b, nomeUsu(req));
    enviar(res, 200, { caixa: c, dados: caixa.dados(l, c) });
  });
  // O painel manda o fechamento já montado (HTML do modelo escolhido) para ir junto como arquivo.
  rota('POST', '/api/painel/caixa/:id/enviar', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req, 1024 * 1024), c = caixa.porId(l.id, Number(p.id)) || R.falha('Caixa não encontrado.', 404);
    enviar(res, 200, await caixa.enviar(l, c, typeof b.html === 'string' ? b.html.slice(0, 900000) : '', { apiTelegram: opcoes.apiTelegram, email: opcoes.email }));
  });
  rota('GET', '/api/painel/acerto', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), [de, ate] = periodo(url);
    const todas = db.prepare('SELECT * FROM pedidos WHERE loja_id = ? AND criado >= ? AND criado < ? ORDER BY criado').all(l.id, de, ate);
    const canc = todas.filter(r => r.status === 'cancelado').map(bd.pedidoDeLinha);
    const peds = todas.filter(r => r.status !== 'cancelado').map(r => ({ ...bd.pedidoDeLinha(r), entregadorId: r.entregador_id }));
    const somar = lista => { const f = {}; lista.forEach(x => { const k = forma(x.pagamento); f[k] = f[k] || { qtd: 0, total: 0 }; f[k].qtd++; f[k].total += x.total; }); return f; };
    const concluidos = peds.filter(x => x.status === 'entregue');
    const ents = db.prepare('SELECT id, nome, whatsapp, valor_entrega, ativo FROM entregadores WHERE loja_id = ?').all(l.id);
    const motoboys = ents.map(e => {
      const lista = peds.filter(x => x.tipo === 'entrega' && x.entregadorId === e.id);
      if (!lista.length) return null;
      const entregues = lista.filter(x => x.status === 'entregue');
      const pendentes = entregues.filter(x => !x.acerto);
      const dinheiro = x => forma(x.pagamento) === 'Dinheiro';
      return { id: e.id, nome: e.nome, whatsapp: e.whatsapp, valorEntrega: e.valor_entrega,
        entregas: lista.map(x => ({ numero: x.numero, cliente: x.cliente, bairro: x.bairro, total: x.total, taxa: x.taxa, pagamento: x.pagamento, status: x.status, acerto: x.acerto, troco: dinheiro(x) ? troco(x.pagamento, x.total) : 0 })),
        qtdEntregues: entregues.length, emRota: lista.length - entregues.length,
        dinheiroAReceber: pendentes.filter(dinheiro).reduce((s, x) => s + x.total, 0),
        trocoLevado: pendentes.filter(dinheiro).reduce((s, x) => s + troco(x.pagamento, x.total), 0),
        repasse: pendentes.reduce((s, x) => s + (e.valor_entrega ?? x.taxa), 0),
        pendentes: pendentes.length, acertados: entregues.length - pendentes.length };
    }).filter(Boolean);
    // Fechamento: produtos vendidos (concluídos), cancelamentos e estatísticas do período.
    const produtos = {};
    concluidos.forEach(x => x.itens.forEach(i => { const k = i.nome; produtos[k] = produtos[k] || { qtd: 0, total: 0 }; produtos[k].qtd += i.qtd; produtos[k].total += i.total; }));
    const qtdTotal = peds.length + canc.length, pct = n => qtdTotal ? Math.round(n / qtdTotal * 1000) / 10 : 0;
    const fechamento = {
      subtotal: concluidos.reduce((s, x) => s + x.subtotal, 0), taxas: concluidos.reduce((s, x) => s + x.taxa, 0), descontos: concluidos.reduce((s, x) => s + x.desconto, 0),
      produtos: Object.entries(produtos).map(([nome, v]) => ({ nome, ...v })).sort((a, b) => b.total - a.total),
      cancelados: { qtd: canc.length, total: canc.reduce((s, x) => s + x.total, 0), lista: canc.map(x => ({ numero: x.numero, cliente: x.cliente, total: x.total, motivo: x.motivo, pagamento: x.pagamento })) },
      estatisticas: { recebidos: qtdTotal, efetivados: concluidos.length, andamento: peds.length - concluidos.length, cancelados: canc.length,
        pctEfetivados: pct(concluidos.length), pctCancelados: pct(canc.length), ticketMedio: concluidos.length ? Math.round(concluidos.reduce((s, x) => s + x.total, 0) / concluidos.length) : 0,
        entregas: concluidos.filter(x => x.tipo === 'entrega').length, retiradas: concluidos.filter(x => x.tipo === 'retirada').length }
    };
    const porOrigem = {};
    concluidos.forEach(x => { const o = x.origem || 'cardapio'; porOrigem[o] = porOrigem[o] || { qtd: 0, total: 0 }; porOrigem[o].qtd++; porOrigem[o].total += x.total; });
    fechamento.porOrigem = porOrigem;
    enviar(res, 200, { de, ate, fechamento, formasConcluidos: somar(concluidos), formasTodos: somar(peds),
      totalConcluidos: concluidos.reduce((s, x) => s + x.total, 0), totalTodos: peds.reduce((s, x) => s + x.total, 0),
      qtdConcluidos: concluidos.length, qtdAndamento: peds.length - concluidos.length, taxas: peds.reduce((s, x) => s + x.taxa, 0),
      descontos: peds.reduce((s, x) => s + x.desconto, 0), motoboys,
      semMotoboy: peds.filter(x => x.tipo === 'entrega' && !x.entregadorId).length, retiradas: peds.filter(x => x.tipo === 'retirada').length });
  });
  // Fecha o acerto do motoboy: marca as entregas concluídas do período como acertadas.
  rota('POST', '/api/painel/acerto', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req);
    const e = entregadorDa(l.id, b.entregador) || R.falha('Motoboy não encontrado.', 404);
    const u = new URL(url); u.searchParams.set('de', b.de || ''); u.searchParams.set('ate', b.ate || '');
    const [de, ate] = periodo(u);
    const r = db.prepare("UPDATE pedidos SET acerto = ? WHERE loja_id = ? AND entregador_id = ? AND status = 'entregue' AND acerto IS NULL AND criado >= ? AND criado < ?")
      .run(new Date().toISOString(), l.id, e.id, de, ate);
    if (!r.changes) R.falha('Não há entregas concluídas sem acerto para esse motoboy no período.');
    log(`acerto do motoboy ${e.nome} (${r.changes} entregas) na loja ${l.slug}`);
    enviar(res, 200, { acertados: r.changes });
  });
  // Relatório de pedidos do período, com busca, e pedidos por cliente.
  rota('GET', '/api/painel/relatorio', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), [de, ate] = periodo(url, 366);
    const busca = R.texto(url.searchParams.get('busca'), 60).toLowerCase(), dig = R.digitos(busca);
    let linhas = db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.loja_id = ? AND p.criado >= ? AND p.criado < ? ORDER BY p.criado DESC').all(l.id, de, ate)
      .map(r => ({ ...bd.pedidoDeLinha(r), entregador: r.entregador || null }));
    if (busca) linhas = linhas.filter(x => String(x.numero) === busca.replace('#', '') || x.cliente.toLowerCase().includes(busca) || x.bairro.toLowerCase().includes(busca)
      || (dig.length >= 4 && x.whatsapp.includes(dig)) || x.itens.some(i => i.nome.toLowerCase().includes(busca)));
    const validos = linhas.filter(x => x.status !== 'cancelado');
    const cli = new Map();
    validos.forEach(x => { const c = cli.get(x.whatsapp) || { nome: x.cliente, whatsapp: x.whatsapp, qtd: 0, total: 0, ultimo: x.criado, primeiro: x.criado };
      c.qtd++; c.total += x.total; if (x.criado > c.ultimo) { c.ultimo = x.criado; c.nome = x.cliente; } if (x.criado < c.primeiro) c.primeiro = x.criado; cli.set(x.whatsapp, c); });
    const porForma = {}, porItem = {}, porBairro = {};
    validos.forEach(x => { const f = forma(x.pagamento); porForma[f] = (porForma[f] || 0) + x.total;
      x.itens.forEach(i => { porItem[i.nome] = (porItem[i.nome] || 0) + i.total; });
      const b = x.tipo === 'entrega' ? x.bairro : 'Retirada'; porBairro[b] = (porBairro[b] || 0) + x.total; });
    enviar(res, 200, { de, ate, total: linhas.length, pedidos: linhas.slice(0, 1000),
      resumo: { notaMedia: (() => { const n = linhas.filter(x => x.nota); return n.length ? Math.round(n.reduce((s, x) => s + x.nota, 0) / n.length * 10) / 10 : null; })(), qtdNotas: linhas.filter(x => x.nota).length, qtd: validos.length, cancelados: linhas.length - validos.length, faturamento: validos.reduce((s, x) => s + x.total, 0),
        ticketMedio: validos.length ? Math.round(validos.reduce((s, x) => s + x.total, 0) / validos.length) : 0, porForma, porItem, porBairro },
      clientes: [...cli.values()].sort((a, b) => b.total - a.total),
      avaliacoes: linhas.filter(x => x.nota).map(x => ({ numero: x.numero, cliente: x.cliente, nota: x.nota, notaEntrega: x.notaEntrega, comentario: x.comentario, resposta: x.resposta, avaliado: x.avaliado })) });
  });
  // Resposta da loja a uma avaliação (aparece embaixo do comentário na vitrine). Texto vazio apaga a resposta.
  rota('POST', '/api/painel/avaliacoes/:numero/resposta', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), b = await lerCorpo(req), texto = R.texto(b.texto, 300);
    const r = db.prepare('UPDATE pedidos SET resposta = ?, respondido = ? WHERE loja_id = ? AND numero = ? AND nota IS NOT NULL').run(texto, texto ? new Date().toISOString() : null, l.id, Number(p.numero));
    if (!r.changes) R.falha('Avaliação não encontrada.', 404);
    enviar(res, 200, { ok: true, resposta: texto });
  });
  rota('DELETE', '/api/painel/entregadores/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    db.prepare('UPDATE entregadores SET ativo = 0 WHERE id = ? AND loja_id = ?').run(Number(p.id), l.id);
    enviar(res, 200, { ok: true });
  });
  rota('GET', '/api/painel/eventos', async (req, res, p, url) => { const l = lojaDoPainel(req, url); assinar(ouvintesLoja, l.id, req, res); });

  // Revenda K'INFOR
  rota('GET', '/api/revenda/lojas', async (req, res) => {
    exigir(req, 'revenda');
    const planos = Object.fromEntries(db.prepare('SELECT * FROM planos').all().map(x => [x.id, { nome: x.nome, mensal: x.mensal }]));
    const contagem = Object.fromEntries(db.prepare("SELECT loja_id, COUNT(*) n FROM pedidos WHERE status <> 'cancelado' GROUP BY loja_id").all().map(x => [x.loja_id, x.n]));
    const inicioDia = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    const hoje = Object.fromEntries(db.prepare("SELECT loja_id, COUNT(*) n, MAX(criado) ultimo FROM pedidos WHERE status <> 'cancelado' AND criado >= ? GROUP BY loja_id").all(inicioDia).map(x => [x.loja_id, x]));
    const ultimo = Object.fromEntries(db.prepare('SELECT loja_id, MAX(criado) u FROM pedidos GROUP BY loja_id').all().map(x => [x.loja_id, x.u]));
    const acessos = Object.fromEntries(db.prepare("SELECT loja_id, email FROM usuarios WHERE papel = 'lojista'").all().map(x => [x.loja_id, x.email]));
    const lojas = db.prepare('SELECT * FROM lojas ORDER BY id DESC').all().map(bd.lojaDeLinha).map(l => ({
      id: l.id, slug: l.slug, nome: l.nome, segmento: l.segmento, cor1: l.cor1, status: l.status, plano: l.plano, vencimento: l.vencimento,
      whatsapp: l.whatsapp, cidade: l.cidade, aberta: l.aberta, pedidos: contagem[l.id] || 0, pedidosHoje: hoje[l.id] ? hoje[l.id].n : 0,
      ultimoPedido: ultimo[l.id] || null, acesso: acessos[l.id] || null, problemas: R.problemas(l), logo: l.logo || '' }));
    enviar(res, 200, { planos, segmentos: Object.keys(SEGMENTOS), lojas });
  });
  rota('POST', '/api/revenda/lojas', async (req, res) => {
    exigir(req, 'revenda');
    const b = await lerCorpo(req);
    const nome = R.texto(b.nome, 60), whatsapp = R.digitos(b.whatsapp);
    if (nome.length < 3) R.falha('Informe o nome da loja.');
    if (!(b.segmento in SEGMENTOS)) R.falha('Escolha o segmento.');
    if (whatsapp.length < 10) R.falha('WhatsApp com DDD e número completo.');
    if (!db.prepare('SELECT 1 FROM planos WHERE id = ?').get(b.plano)) R.falha('Escolha o plano.');
    let slug = R.slugDe(R.texto(b.slug, 40) || nome), n = 1;
    while (db.prepare('SELECT 1 FROM lojas WHERE slug = ?').get(slug)) slug = R.slugDe(nome) + '-' + (++n);
    const id = bd.inserirLoja(db, { slug, nome, segmento: b.segmento, cor1: R.corValida(b.cor1) ? b.cor1 : '#5b0fa0', cor2: R.corValida(b.cor2) ? b.cor2 : '#ffb300',
      status: 'implantacao', plano: b.plano, vencimento: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), whatsapp,
      cidade: R.texto(b.cidade, 60), horario: '18:00 às 23:00', ...modelo(b.segmento) });
    enviar(res, 201, { id, slug });
  });
  rota('PATCH', '/api/revenda/lojas/:id', async (req, res, p) => {
    exigir(req, 'revenda');
    const l = lojaPorId(Number(p.id)) || R.falha('Loja não encontrada.', 404), b = await lerCorpo(req), c = {};
    if ('status' in b) { if (!R.STATUS_LOJA.includes(b.status)) R.falha('Status inválido.'); c.status = b.status; }
    if ('plano' in b) { if (!db.prepare('SELECT 1 FROM planos WHERE id = ?').get(b.plano)) R.falha('Plano inválido.'); c.plano = b.plano; }
    if ('vencimento' in b) { if (!/^\d{4}-\d{2}-\d{2}$/.test(b.vencimento)) R.falha('Data de vencimento inválida.'); c.vencimento = b.vencimento; }
    if ('nome' in b) { c.nome = R.texto(b.nome, 60); if (c.nome.length < 3) R.falha('Nome muito curto.'); }
    if ('cidade' in b) c.cidade = R.texto(b.cidade, 60);
    bd.atualizarLoja(db, l.id, c);
    enviar(res, 200, { ok: true });
  });
  // Duplicar a loja (segunda unidade com o mesmo cardápio): copia cardápio, adicionais, fotos, cores, áreas, cupons e configuração.
  rota('POST', '/api/revenda/lojas/:id/duplicar', async (req, res, p) => {
    exigir(req, 'revenda');
    const o = lojaPorId(Number(p.id)) || R.falha('Loja não encontrada.', 404), b = await lerCorpo(req);
    const nome = R.texto(b.nome, 60), whatsapp = R.digitos(b.whatsapp);
    if (nome.length < 3) R.falha('Informe o nome da nova loja (ex.: Pizzaria Bella Massa - Unidade 2).');
    if (whatsapp.length < 10 || whatsapp.length > 13) R.falha('WhatsApp da nova loja com DDD e número completo.');
    let slug = R.slugDe(nome), n = 1;
    while (db.prepare('SELECT 1 FROM lojas WHERE slug = ?').get(slug)) slug = R.slugDe(nome) + '-' + (++n);
    const cfg = { ...R.configDa(o), bloqueados: [], pausaAte: null };
    delete cfg.estadoAuto;
    const id = bd.transacao(db, () => {
      const novo = bd.inserirLoja(db, { slug, nome, segmento: o.segmento, cor1: o.cor1, cor2: o.cor2, status: 'implantacao', plano: o.plano,
        vencimento: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), whatsapp, cidade: R.texto(b.cidade, 60) || o.cidade,
        aberta: false, horario: o.horario, pedidoMinimo: o.pedidoMinimo, areas: o.areas, cupons: o.cupons, grupos: o.grupos, categorias: [] });
      const levado = F.levarFotos({ categorias: o.categorias, logo: o.logo, capa: o.capa }, o.id, novo, pastaFotos);
      bd.atualizarLoja(db, novo, { ...levado, config: cfg });
      return novo;
    });
    log(`loja ${o.slug} duplicada como ${slug}`);
    enviar(res, 201, { id, slug });
  });
  // Lista enxuta do cardápio de uma loja (para escolher o que copiar).
  rota('GET', '/api/revenda/lojas/:id/cardapio', async (req, res, p) => {
    exigir(req, 'revenda');
    const l = lojaPorId(Number(p.id)) || R.falha('Loja não encontrada.', 404);
    enviar(res, 200, l.categorias.map(c => ({ id: c.id, nome: c.nome, itens: c.itens.map(i => ({ id: i.id, nome: i.nome })) })));
  });
  // Copiar de uma loja para outra: tudo, uma categoria ou um produto.
  rota('POST', '/api/revenda/copiar', async (req, res) => {
    exigir(req, 'revenda');
    const b = await lerCorpo(req);
    const de = lojaPorId(Number(b.de)) || R.falha('Loja de origem não encontrada.', 404), para = lojaPorId(Number(b.para)) || R.falha('Escolha a loja de destino.', 404);
    if (de.id === para.id && b.tipo !== 'item') R.falha('Para repetir dentro da mesma loja, use Duplicar no Cardápio do painel.');
    const r = F.copiarEntreLojas(de, para, b, pastaFotos);
    guardarVersao(para, `Antes de receber cópia do cardápio de ${de.nome}`, req);
    bd.atualizarLoja(db, para.id, { categorias: r.categorias, grupos: r.grupos });
    log(`cardápio copiado de ${de.slug} para ${para.slug}: ${b.tipo} (${r.copiados} itens)`);
    enviar(res, 200, { copiados: r.copiados });
  });
  // Cria (ou renova a senha de) o acesso do lojista. A senha aparece uma vez só.
  rota('POST', '/api/revenda/lojas/:id/acesso', async (req, res, p) => {
    exigir(req, 'revenda');
    const l = lojaPorId(Number(p.id)) || R.falha('Loja não encontrada.', 404), b = await lerCorpo(req);
    const email = R.texto(b.email, 120).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) R.falha('E-mail inválido.');
    const senha = seg.senhaProvisoria(), hash = seg.gerarHash(senha);
    const existente = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (existente && existente.loja_id !== l.id) R.falha('Esse e-mail já é usado por outro acesso.');
    if (existente) { db.prepare('UPDATE usuarios SET senha = ?, ativo = 1 WHERE id = ?').run(hash, existente.id); db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(existente.id); }
    else db.prepare("INSERT INTO usuarios (nome,email,senha,papel,loja_id) VALUES (?,?,?,'lojista',?)").run(R.texto(b.nome, 60) || l.nome, email, hash, l.id);
    enviar(res, 200, { email, senha });
  });

  // ================= API de integração v1 (ver docs/API.md) =================
  const apiLoja = (req, escopo) => { const c = integ.autenticar(req, ip, escopo); return { c, l: lojaPorId(c.loja_id) || R.falha('Loja não encontrada.', 404) }; };
  const baseApi = req => opcoes.urlPublica || baseDe(req);
  rota('GET', '/api/v1/loja', async (req, res) => {
    const { c, l } = apiLoja(req);
    const pub = R.lojaPublica(l);
    enviar(res, 200, { id: l.id, slug: l.slug, nome: l.nome, cidade: l.cidade, whatsapp: l.whatsapp, status: l.status, aberta: pub.aberta, horario: pub.horario,
      link: `${baseApi(req)}/loja/${l.slug}`, pagamentos: pub.pagamentos, chave: { nome: c.nome, escopos: c.escopos.split(',') } });
  });
  // Eventos com cursor: devolve os pedidos que mudaram depois do "desde" (número de sequência). Nunca perde nem repete pedido.
  rota('GET', '/api/v1/eventos', async (req, res, p, url) => {
    const { l } = apiLoja(req, 'pedidos.ler');
    const desde = Math.max(0, Number(url.searchParams.get('desde')) || 0), limite = Math.min(100, Math.max(1, Number(url.searchParams.get('limite')) || 50));
    const linhas = db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.loja_id = ? AND p.seq > ? ORDER BY p.seq LIMIT ?').all(l.id, desde, limite + 1);
    const lista = linhas.slice(0, limite).map(r => I.pedidoApi(r, l, baseApi(req)));
    enviar(res, 200, { pedidos: lista, proximo: lista.length ? lista[lista.length - 1].seq : desde, temMais: linhas.length > limite });
  });
  rota('GET', '/api/v1/pedidos', async (req, res, p, url) => {
    const { l } = apiLoja(req, 'pedidos.ler');
    const st = (url.searchParams.get('status') || '').split(',').filter(x => R.STATUS_PEDIDO.includes(x));
    const de = url.searchParams.get('de'), ate = url.searchParams.get('ate'), limite = Math.min(200, Math.max(1, Number(url.searchParams.get('limite')) || 50));
    if ((de && isNaN(Date.parse(de))) || (ate && isNaN(Date.parse(ate)))) R.falha('Data inválida em "de" ou "ate". Use o formato ISO, ex.: 2026-11-29T00:00:00-03:00');
    const conds = ['p.loja_id = ?'], args = [l.id];
    if (st.length) { conds.push(`p.status IN (${st.map(() => '?').join(',')})`); args.push(...st); }
    if (de) { conds.push('p.criado >= ?'); args.push(new Date(de).toISOString()); }
    if (ate) { conds.push('p.criado < ?'); args.push(new Date(ate).toISOString()); }
    if (url.searchParams.get('naoConfirmados') === '1') conds.push('p.integrado IS NULL');
    const linhas = db.prepare(`SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE ${conds.join(' AND ')} ORDER BY p.criado DESC LIMIT ?`).all(...args, limite);
    enviar(res, 200, { pedidos: linhas.map(r => I.pedidoApi(r, l, baseApi(req))) });
  });
  const pedidoDaApi = (l, numero) => db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.loja_id = ? AND p.numero = ?').get(l.id, Number(numero))
    || R.falha('Pedido não encontrado nesta loja.', 404);
  rota('GET', '/api/v1/pedidos/:numero', async (req, res, p) => {
    const { l } = apiLoja(req, 'pedidos.ler');
    enviar(res, 200, I.pedidoApi(pedidoDaApi(l, p.numero), l, baseApi(req)));
  });
  // Confirma que o sistema integrado recebeu o pedido. Pode repetir sem problema (idempotente);
  // código externo diferente para o mesmo pedido é recusado (evita pedido duplicado no PDV).
  rota('POST', '/api/v1/pedidos/:numero/confirmar', async (req, res, p) => {
    const { l } = apiLoja(req, 'pedidos.status'), b = await lerCorpo(req);
    const row = pedidoDaApi(l, p.numero), codigo = R.texto(b.codigoExterno, 60);
    if (row.integrado) {
      if (codigo && row.codigo_externo && codigo !== row.codigo_externo) R.falha(`Este pedido já foi confirmado com o código externo ${row.codigo_externo}. Não confirme de novo com outro código (seria pedido duplicado).`, 409);
      return enviar(res, 200, { jaConfirmado: true, pedido: I.pedidoApi(row, l, baseApi(req)) });
    }
    db.prepare('UPDATE pedidos SET integrado = ?, codigo_externo = ? WHERE id = ?').run(new Date().toISOString(), codigo, row.id);
    pedidoMudou(row.id);
    enviar(res, 200, { jaConfirmado: false, pedido: I.pedidoApi(pedidoDaApi(l, p.numero), l, baseApi(req)) });
  });
  rota('POST', '/api/v1/pedidos/:numero/status', async (req, res, p) => {
    const { l } = apiLoja(req, 'pedidos.status'), b = await lerCorpo(req);
    mudarStatus(l, p.numero, { status: b.status, motivo: b.motivo, entregador: b.entregadorId }, req);
    enviar(res, 200, I.pedidoApi(pedidoDaApi(l, p.numero), l, baseApi(req)));
  });
  rota('GET', '/api/v1/cardapio', async (req, res) => {
    const { l } = apiLoja(req, 'cardapio.ler');
    enviar(res, 200, { categorias: l.categorias.map(c => ({ id: c.id, nome: c.nome, itens: c.itens.map(i => ({ id: i.id, codigo: i.codigo || null, nome: i.nome, descricao: i.desc || '',
      preco: i.tamanhos && i.tamanhos.length ? null : i.preco, tamanhos: i.tamanhos || [], disponivel: !i.indisponivel, visivel: !i.oculto, grupos: i.grupos || [],
      grade: i.variacoes ? { cores: i.variacoes.cores, tamanhos: i.variacoes.tamanhos, estoque: i.variacoes.estoque } : null, foto: i.foto ? baseApi(req) + i.foto : null })) })),
      grupos: Object.entries(l.grupos).map(([id, G]) => ({ id, nome: G.nome, min: G.min, max: G.max, opcoes: G.opcoes })) });
  });
  // Sincronizar com o PDV: disponibilidade (acabou o produto), preço e código. Aceita o id do 2Kclick ou o código do PDV.
  function aplicarNoItem(l, id, b) {
    const it = R.itensDe(l).find(i => i.id === id || (i.codigo && i.codigo === id)) || R.falha(`Item ${id} não encontrado (use o id do 2Kclick ou o código do PDV).`, 404);
    if ('disponivel' in b) it.indisponivel = !b.disponivel;
    if ('codigo' in b) {
      const c = R.texto(b.codigo, 40);
      if (c && R.itensDe(l).some(x => x !== it && x.codigo === c)) R.falha(`O código ${c} já está em outro item (${R.itensDe(l).find(x => x !== it && x.codigo === c).nome}).`, 409);
      if (c) it.codigo = c; else delete it.codigo;
    }
    let mudouPreco = false;
    if ('preco' in b && b.preco !== null) {
      if (it.tamanhos && it.tamanhos.length) R.falha(`${it.nome} tem tamanhos: envie "tamanhos": [{"nome": "...", "preco": centavos}].`);
      const v = R.inteiro(b.preco, 1, 10000000) ?? R.falha(`Preço inválido em ${it.nome}: envie em centavos (ex.: 1290 para R$ 12,90).`);
      mudouPreco = v !== it.preco; it.preco = v;
    }
    if ('tamanhos' in b) {
      if (!Array.isArray(b.tamanhos) || !it.tamanhos) R.falha(`${it.nome} não tem tamanhos.`);
      b.tamanhos.forEach(t => { const x = it.tamanhos.find(y => y.nome === t.nome) || R.falha(`Tamanho "${t.nome}" não existe em ${it.nome}.`); const v = R.inteiro(t.preco, 1, 10000000) ?? R.falha(`Preço inválido no tamanho ${t.nome}.`); mudouPreco = mudouPreco || v !== x.preco; x.preco = v; });
    }
    return { it, mudouPreco };
  }
  const itemDaApi = it => ({ id: it.id, codigo: it.codigo || null, nome: it.nome, disponivel: !it.indisponivel, preco: it.preco, tamanhos: it.tamanhos || [] });
  rota('PATCH', '/api/v1/cardapio/itens/:id', async (req, res, p) => {
    const { c, l } = apiLoja(req, 'cardapio.escrever'), b = await lerCorpo(req), antes = JSON.parse(JSON.stringify({ categorias: l.categorias, grupos: l.grupos }));
    const { it, mudouPreco } = aplicarNoItem(l, p.id, b);
    if (mudouPreco) guardarVersao({ ...l, ...antes }, `Antes da mudança de preço de ${it.nome} pela integração "${c.nome}"`, null);
    bd.atualizarLoja(db, l.id, { categorias: l.categorias });
    enviar(res, 200, itemDaApi(it));
  });
  // Vários itens de uma vez (ex.: reajuste feito no PDV). Tudo ou nada; uma só cópia no histórico do cardápio.
  rota('PATCH', '/api/v1/cardapio/itens', async (req, res) => {
    const { c, l } = apiLoja(req, 'cardapio.escrever'), b = await lerCorpo(req, 1024 * 1024);
    if (!Array.isArray(b.itens) || !b.itens.length || b.itens.length > 1000) R.falha('Envie "itens": [{"id" ou "codigo", ...}] com 1 a 1000 itens.');
    const antes = JSON.parse(JSON.stringify({ categorias: l.categorias, grupos: l.grupos }));
    const ignorar = b.ignorarNaoEncontrados === true, naoEncontrados = [];
    let precos = 0;
    const feitos = [];
    for (const x of b.itens) {
      const id = String(x.id || x.codigo || '');
      try { const r = aplicarNoItem(l, id, x); if (r.mudouPreco) precos++; feitos.push(itemDaApi(r.it)); }
      catch (e) { if (ignorar && e.status === 404) naoEncontrados.push(id); else throw e; }
    }
    if (precos) guardarVersao({ ...l, ...antes }, `Antes de ${precos} mudança(s) de preço pela integração "${c.nome}"`, null);
    bd.atualizarLoja(db, l.id, { categorias: l.categorias });
    enviar(res, 200, { atualizados: feitos.length, precos, naoEncontrados, itens: feitos });
  });

  // ---- Gerenciar a integração (painel do lojista e revenda) ----
  rota('GET', '/api/painel/integracoes', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    enviar(res, 200, {
      escopos: I.ESCOPOS, eventos: I.EVENTOS, base: baseApi(req) + '/api/v1',
      chaves: db.prepare('SELECT id, nome, prefixo, escopos, ips, criado, ultimo_uso, usos, revogada FROM chaves_api WHERE loja_id = ? ORDER BY id DESC').all(l.id),
      webhooks: db.prepare('SELECT id, url, eventos, ativo, criado FROM webhooks WHERE loja_id = ? AND ativo = 1 ORDER BY id').all(l.id),
      entregas: db.prepare('SELECT id, webhook_id, evento, situacao, tentativas, codigo, erro, criado, enviado FROM entregas WHERE loja_id = ? ORDER BY id DESC LIMIT 50').all(l.id) });
  });
  rota('POST', '/api/painel/integracoes/chaves', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url), r = integ.criarChave(l.id, await lerCorpo(req));
    log(`loja ${l.slug}: chave da API criada (${r.nome})`);
    enviar(res, 201, r);
  });
  rota('DELETE', '/api/painel/integracoes/chaves/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    const r = db.prepare('UPDATE chaves_api SET revogada = ? WHERE id = ? AND loja_id = ? AND revogada IS NULL').run(new Date().toISOString(), Number(p.id), l.id);
    if (!r.changes) R.falha('Chave não encontrada ou já revogada.', 404);
    enviar(res, 200, { ok: true });
  });
  rota('POST', '/api/painel/integracoes/webhooks', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    enviar(res, 201, await integ.salvarWebhook(l.id, await lerCorpo(req)));
  });
  rota('DELETE', '/api/painel/integracoes/webhooks/:id', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    db.prepare('UPDATE webhooks SET ativo = 0 WHERE id = ? AND loja_id = ?').run(Number(p.id), l.id);
    enviar(res, 200, { ok: true });
  });
  rota('POST', '/api/painel/integracoes/webhooks/:id/teste', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    const n = integ.enfileirar(l.id, 'teste', { loja: { id: l.id, slug: l.slug, nome: l.nome }, mensagem: 'Teste de webhook do 2Kclick' }, Number(p.id));
    if (!n) R.falha('Webhook não encontrado.', 404);
    enviar(res, 200, { ok: true });
  });
  rota('POST', '/api/painel/integracoes/entregas/:id/reenviar', async (req, res, p, url) => {
    const l = lojaDoPainel(req, url);
    const r = db.prepare("UPDATE entregas SET situacao = 'pendente', proxima = ?, tentativas = 0, erro = '' WHERE id = ? AND loja_id = ?").run(new Date().toISOString(), Number(p.id), l.id);
    if (!r.changes) R.falha('Entrega não encontrada.', 404);
    setImmediate(integ.processar);
    enviar(res, 200, { ok: true });
  });

  // Erros das telas (JavaScript no navegador): ficam no registro para correção.
  rota('POST', '/api/erros', async (req, res) => {
    const b = await lerCorpo(req), chave = ip(req), t = errosDaTela.get(chave) || { n: 0, inicio: Date.now() };
    if (Date.now() - t.inicio > 600000) { t.n = 0; t.inicio = Date.now(); }
    if (++t.n <= 20) {
      errosDaTela.set(chave, t);
      const u = usuarioDa(req);
      registrarErro('tela', R.texto(b.pagina, 200), R.texto(b.mensagem, 500), R.texto(b.detalhe, 4000), u ? u.email : '', u ? u.loja_id : null);
    }
    enviar(res, 200, { ok: true });
  });
  rota('GET', '/api/revenda/whatsapp', async (req, res) => {
    exigir(req, 'revenda');
    const cont = Object.fromEntries(db.prepare("SELECT situacao, COUNT(*) n FROM notificacoes WHERE criado > ? GROUP BY situacao").all(new Date(Date.now() - 7 * 864e5).toISOString()).map(x => [x.situacao, x.n]));
    enviar(res, 200, { ativo: wa.ativo, idioma: wa.idioma, modelos: wa.modelos, textos: whatsapp.MODELOS_META, ultimos7dias: cont });
  });
  rota('POST', '/api/revenda/whatsapp/teste', async (req, res) => {
    exigir(req, 'revenda');
    if (!wa.ativo) R.falha('A API oficial do WhatsApp ainda não está configurada no servidor. Veja docs/WHATSAPP.md.');
    const b = await lerCorpo(req), numero = whatsapp.numeroWa(b.numero);
    if (numero.length < 12) R.falha('Informe o número com DDD.');
    try {
      const id = await wa.enviar({ numero, modelo: wa.modelos.status, parametros: JSON.stringify(['Teste', '0', '2Kclick', 'mensagem de teste da K\'INFOR', baseDe(req)]) });
      enviar(res, 200, { ok: true, id });
    } catch (e) { R.falha('A Meta recusou o envio: ' + e.message + (e.codigo ? ` (código ${e.codigo})` : '')); }
  });
  rota('GET', '/api/revenda/erros', async (req, res, p, url) => {
    exigir(req, 'revenda');
    const todos = url.searchParams.get('todos') === '1';
    enviar(res, 200, db.prepare(`SELECT e.*, l.nome AS loja FROM erros e LEFT JOIN lojas l ON l.id = e.loja_id ${todos ? '' : 'WHERE e.resolvido = 0'} ORDER BY e.ultimo DESC LIMIT 300`).all());
  });
  rota('POST', '/api/revenda/erros/:id/resolvido', async (req, res, p) => {
    exigir(req, 'revenda');
    db.prepare('UPDATE erros SET resolvido = 1 WHERE id = ?').run(Number(p.id));
    enviar(res, 200, { ok: true });
  });

  // Backups (só a revenda).
  rota('GET', '/api/revenda/backups', async (req, res) => { exigir(req, 'revenda'); enviar(res, 200, { pasta: pastaBackup, horas: opcoes.horasBackup || [], backups: backup.listar(pastaBackup) }); });
  rota('POST', '/api/revenda/backups', async (req, res) => {
    const u = exigir(req, 'revenda');
    const b = backup.criarBackup(db, pastaBackup, 'manual');
    backup.limpar(pastaBackup, opcoes.manterBackups || 60);
    log(`backup manual por ${u.email}: ${b.nome}`);
    enviar(res, 201, b);
  });
  rota('GET', '/api/revenda/backups/:nome', async (req, res, p) => {
    exigir(req, 'revenda');
    if (!/^2kclick-[\w-]+\.db$/.test(p.nome)) R.falha('Arquivo de backup inválido.');
    const arq = path.join(pastaBackup, p.nome);
    if (!fs.existsSync(arq)) R.falha('Backup não encontrado.', 404);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${p.nome}"`, 'Cache-Control': 'no-store' });
    fs.createReadStream(arq).pipe(res);
  });

  // ---------- Arquivos das telas ----------
  const PAGINAS = { '/': 'web/index.html', '/entrar': 'web/entrar.html', '/revenda': 'web/revenda.html', '/painel': 'web/painel.html', '/qr': 'web/qr.html',
    '/index.html': 'web/index.html', '/entrar.html': 'web/entrar.html', '/revenda.html': 'web/revenda.html', '/painel.html': 'web/painel.html', '/qr.html': 'web/qr.html',
    '/manifest.webmanifest': 'web/manifest.webmanifest', '/sw.js': 'web/sw.js' };
  // Página da loja com título, descrição e imagem para a prévia do link (WhatsApp, Instagram, Facebook).
  const CSP = demo => `default-src 'self'; script-src 'self'${demo ? " 'unsafe-inline'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://viacep.com.br https://brasilapi.com.br https://publica.cnpj.ws; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`;
  const escHtml = t => String(t ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  function servirLoja(req, res, slug, mesa = null, totem = '') {
    const l = lojaPorSlug(slug);
    let html = fs.readFileSync(path.join(RAIZ, 'web', 'loja.html'), 'utf8');
    // Página aberta pelo QR da mesa: a vitrine sabe a loja e a mesa (o token continua sendo conferido no pedido).
    if (l) html = html.replace('</head>', `<meta name="kc-slug" content="${escHtml(l.slug)}">${totem ? `<meta name="kc-totem" content="${escHtml(totem)}">` : mesa ? `<meta name="kc-mesa" content="${escHtml(mesa.tipo)}:${escHtml(mesa.numero)}">` : `\n<link rel="manifest" href="/loja/${escHtml(l.slug)}/manifest.webmanifest">\n<link rel="apple-touch-icon" href="${escHtml(l.logo || '/assets/icone-192.png')}">\n<meta name="apple-mobile-web-app-title" content="${escHtml(String(l.nome).slice(0, 30))}"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">`}\n</head>`);
    if (l) {
      const base = baseDe(req), pub = R.lojaPublica(l);
      const desc = pub.bloqueada ? 'Loja temporariamente fora do ar.' : `Peça online${l.cidade ? ' em ' + l.cidade : ''}. ${pub.aberta ? 'Aberto agora' : 'Fechado agora'} · ${pub.horario}.${l.areas.length ? ' Entrega e retirada.' : ' Retirada na loja.'}`;
      // Link de um produto (compartilhado ou enviado pelo cliente): a prévia mostra a foto, o nome e o preço do produto.
      const idItem = new URL(req.url, 'http://x').searchParams.get('item') || '', it = !pub.bloqueada && idItem ? pub.categorias.flatMap(c => c.itens).find(i => i.id === idItem) : null;
      const precoIt = it ? (it.tamanhos && it.tamanhos.length ? 'a partir de ' + R.reais(Math.min(...it.tamanhos.map(t => t.preco))) : R.reais(it.preco || 0)) : '';
      const fotoIt = it ? (it.foto || (it.fotos || [])[0] || '') : '';
      const img = base + (fotoIt || l.logo || l.capa || '/assets/icone-512.png');
      const titulo = it ? `${it.nome} · ${l.nome}` : l.nome, descF = it ? `${precoIt}${it.desc ? ' · ' + it.desc : ''} · Peça online na ${l.nome}.` : desc;
      const urlOg = it ? `${base}/loja/${l.slug}?item=${encodeURIComponent(it.id)}` : `${base}/loja/${l.slug}`;
      const meta = [['og:type', it ? 'product' : 'website'], ['og:site_name', '2Kclick'], ['og:title', titulo], ['og:description', descF], ['og:image', img], ['og:url', urlOg], ['og:locale', 'pt_BR']]
        .map(([k, v]) => `<meta property="${k}" content="${escHtml(v)}">`).join('\n') +
        `\n<meta name="description" content="${escHtml(descF)}">\n<meta name="twitter:card" content="${it ? 'summary_large_image' : 'summary'}">\n<link rel="canonical" href="${escHtml(`${base}/loja/${l.slug}`)}">`;
      html = html.replace('<title>Peça online</title>', `<title>${escHtml(l.nome)} · Peça online</title>\n${meta}`).replace('content="#5b0fa0"', `content="${escHtml(l.cor1)}"`);
    }
    res.writeHead(l ? 200 : 404, { 'Content-Type': TIPOS['.html'], 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP(false) });
    res.end(req.method === 'HEAD' ? undefined : html);
    return true;
  }
  // Página da agenda (2Kagenda) com a prévia do link: nome da loja, "Agende online" e a logo.
  function servirAgenda(req, res, slug) {
    const l = lojaPorSlug(slug);
    let html = fs.readFileSync(path.join(RAIZ, 'web', 'agenda.html'), 'utf8');
    if (l) {
      const base = baseDe(req), img = base + (l.logo || l.capa || '/assets/icone-512.png'), desc = `Agende online na ${l.nome}${l.cidade ? ' · ' + l.cidade : ''}: escolha o serviço, o profissional e o horário.`;
      html = html.replace('</head>', `<meta name="kc-slug" content="${escHtml(l.slug)}">\n` + [['og:type', 'website'], ['og:site_name', '2Kagenda'], ['og:title', `${l.nome} · Agende online`], ['og:description', desc], ['og:image', img], ['og:url', `${base}/agenda/${l.slug}`]]
        .map(([k, v]) => `<meta property="${k}" content="${escHtml(v)}">`).join('\n') + `\n<meta name="description" content="${escHtml(desc)}">\n</head>`).replace('<title>Agende online</title>', `<title>${escHtml(l.nome)} · Agende online</title>`);
    }
    res.writeHead(l ? 200 : 404, { 'Content-Type': TIPOS['.html'], 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP(false) });
    res.end(req.method === 'HEAD' ? undefined : html);
    return true;
  }
  function servirArquivo(req, res, caminho) {
    // Documentação da API para o programador do sistema integrado.
    if (caminho === '/docs/api') {
      res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'none'" });
      fs.createReadStream(path.join(RAIZ, 'docs', 'API.md')).pipe(res);
      return true;
    }
    const foto = /^\/fotos\/(\d+)\/([A-Za-z0-9_-]+\.(jpg|png|webp))$/.exec(caminho);
    if (foto) {
      const arq = path.join(pastaFotos, foto[1], foto[2]);
      if (!fs.existsSync(arq)) return false;
      res.writeHead(200, { 'Content-Type': TIPOS['.' + (foto[3] === 'jpg' ? 'jpg' : foto[3])] || 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' });
      fs.createReadStream(arq).pipe(res);
      return true;
    }
    // Vídeo do produto, com pedaços (Range): o iPhone só toca vídeo assim.
    const vid = /^\/fotos\/(\d+)\/([A-Za-z0-9_-]+\.(mp4|webm))$/.exec(caminho);
    if (vid) {
      const arq = path.join(pastaFotos, vid[1], vid[2]);
      let st; try { st = fs.statSync(arq); } catch { return false; }
      const tipo = vid[3] === 'webm' ? 'video/webm' : 'video/mp4', faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      const cab = { 'Content-Type': tipo, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' };
      if (faixa) {
        let ini = faixa[1] === '' ? Math.max(0, st.size - Number(faixa[2])) : Number(faixa[1]), fim = faixa[1] !== '' && faixa[2] !== '' ? Number(faixa[2]) : st.size - 1;
        fim = Math.min(fim, st.size - 1);
        if (ini > fim || ini >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
        res.writeHead(206, { ...cab, 'Content-Range': `bytes ${ini}-${fim}/${st.size}`, 'Content-Length': fim - ini + 1 });
        if (req.method === 'HEAD') res.end(); else fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
        return true;
      }
      res.writeHead(200, { ...cab, 'Content-Length': st.size });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(arq).pipe(res);
      return true;
    }
    let rel = PAGINAS[caminho];
    // App da loja para instalar no celular (ícone na tela inicial abrindo direto a vitrine).
    const manLoja = /^\/loja\/([a-z0-9-]+)\/manifest\.webmanifest$/.exec(caminho), lm = manLoja && lojaPorSlug(manLoja[1]);
    if (lm) {
      const icones = [{ src: '/assets/icone-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }];
      if (lm.logo) icones.push({ src: lm.logo, sizes: 'any', type: lm.logo.endsWith('.png') ? 'image/png' : lm.logo.endsWith('.webp') ? 'image/webp' : 'image/jpeg', purpose: 'any' });
      res.writeHead(200, { 'Content-Type': TIPOS['.webmanifest'], 'Cache-Control': 'no-cache' });
      res.end(JSON.stringify({ name: lm.nome, short_name: lm.nome.slice(0, 12), description: `Peça online na ${lm.nome}`, lang: 'pt-BR', id: `/loja/${lm.slug}`, start_url: `/loja/${lm.slug}?app=1`, scope: `/loja/${lm.slug}`,
        display: 'standalone', background_color: '#ffffff', theme_color: lm.cor1, icons: icones }));
      return true;
    }
    const pagLoja = /^\/loja\/([a-z0-9-]+)\/?$/.exec(caminho);
    if (pagLoja && servirLoja(req, res, pagLoja[1])) return true;
    // QR Code da mesa/comanda: abre a vitrine da loja já no modo mesa (o token é conferido de novo no pedido).
    const pagAgenda = /^\/agenda\/([a-z0-9-]+)\/?$/.exec(caminho);
    if (pagAgenda) return servirAgenda(req, res, pagAgenda[1]);
    // Link do motoboy: página própria (o token é conferido em cada chamada).
    if (/^\/e\/[A-Za-z0-9_-]{10,40}\/?$/.test(caminho)) rel = 'web/entrega.html';
    const pagMesa = /^\/m\/([A-Za-z0-9_-]{10,40})\/?$/.exec(caminho);
    if (pagMesa) { const m = mesaDoToken(pagMesa[1]); if (m && m.ativa) return servirLoja(req, res, m.slug, m); }
    // Totem do balcão: abre a vitrine em tela cheia no modo autoatendimento.
    const pagTotem = /^\/totem\/([\w-]{16,40})\/?$/.exec(caminho);
    if (pagTotem) { const lt = lojaDoTotem(pagTotem[1]); if (lt) return servirLoja(req, res, lt.slug, null, pagTotem[1]); }
    if (!rel && caminho.startsWith('/assets/')) rel = 'web' + caminho;
    // As telas do build de teste usam caminhos relativos (GitHub Pages): as páginas servidas em
    // /loja/<slug>, /agenda/<slug>, /m/<token>, /totem/<token> e /e/<token> pedem assets/... a partir daqui.
    if (!rel && /^\/(loja|agenda|m|totem|e)\/assets\//.test(caminho)) rel = 'web' + caminho.slice(caminho.indexOf('/assets/'));
    if (!rel && (caminho === '/demo' || caminho.startsWith('/demo/'))) rel = caminho === '/demo' || caminho === '/demo/' ? 'demo/index.html' : caminho.slice(1);
    const arq = rel && path.normalize(path.join(RAIZ, rel));
    if (!arq || !arq.startsWith(path.join(RAIZ, 'web')) && !arq.startsWith(path.join(RAIZ, 'demo'))) return false;
    let st;
    try { st = fs.statSync(arq); } catch { return false; }
    if (!st.isFile()) return false;
    const demo = rel.startsWith('demo/');
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream',
      'Cache-Control': rel.endsWith('.html') ? 'no-cache' : 'public, max-age=3600',
      'Content-Security-Policy': CSP(demo)
    });
    fs.createReadStream(arq).pipe(res);
    return true;
  }

  // ---------- Atendimento ----------
  return async function atender(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    let url;
    try { url = new URL(req.url, 'http://local'); } catch { res.writeHead(400).end(); return; }
    const caminho = url.pathname;
    try {
      if (caminho.startsWith('/api/')) {
        for (const r of rotas) {
          const m = r.re.exec(caminho);
          if (m && r.metodo === req.method) {
            const params = Object.fromEntries(Object.entries(m.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]));
            await r.fn(req, res, params, url);
            return;
          }
        }
        R.falha('Endereço da API não encontrado.', 404);
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && servirArquivo(req, res, caminho)) return;
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Página não encontrada.');
    } catch (e) {
      const u = (() => { try { return usuarioDa(req); } catch { return null; } })();
      if (e instanceof R.ErroRegra) {
        // Engano de uso: a mensagem já diz como corrigir. Registra para a K'INFOR ver onde os usuários mais erram.
        if (![401, 404].includes(e.status)) registrarErro('uso', req.method + ' ' + caminho, e.message, '', u ? u.email : '', u ? u.loja_id : null);
        if (!res.headersSent) enviar(res, e.status, { erro: e.message, tipo: 'uso' });
        return;
      }
      const id = registrarErro('sistema', req.method + ' ' + caminho, e.message || String(e), e.stack || '', u ? u.email : '', u ? u.loja_id : null);
      log('ERRO E-' + id + ' ' + req.method + ' ' + caminho + ': ' + (e.stack || e));
      if (!res.headersSent) enviar(res, 500, { erro: `Erro interno do sistema (código E-${id}). Tente de novo; se continuar, copie este código e envie ao suporte K'INFOR.`, tipo: 'sistema', codigo: 'E-' + id });
    }
  };
}

function iniciar() {
  const porta = Number(process.env.PORTA || 3000);
  const arquivo = process.env.BANCO || path.join(RAIZ, 'dados', '2kclick.db');
  const db = bd.abrir(arquivo);
  db.prepare('DELETE FROM sessoes WHERE expira < ?').run(new Date().toISOString());
  const log = m => console.log(new Date().toISOString(), m);
  const pastaBackup = process.env.BACKUPS || path.join(path.dirname(path.resolve(arquivo)), 'backups');
  const horasBackup = (process.env.BACKUP_HORAS || '12,23').split(',').map(Number).filter(h => h >= 0 && h <= 23);
  const manterBackups = Number(process.env.BACKUP_MANTER || 60);
  const pastaFotos = process.env.FOTOS || path.join(path.dirname(path.resolve(arquivo)), 'fotos');
  const app = criarApp(db, { https: process.env.HTTPS === '1', confiarProxy: process.env.PROXY === '1', log, pastaBackup, horasBackup, manterBackups, pastaFotos,
    urlPublica: process.env.URL_PUBLICA ? process.env.URL_PUBLICA.replace(/\/$/, '') : '', integracaoLocal: process.env.INTEGRACAO_PERMITIR_LOCAL === '1',
    whatsapp: { token: process.env.WA_TOKEN, telefoneId: process.env.WA_TELEFONE_ID, api: process.env.WA_API, idioma: process.env.WA_IDIOMA,
      modeloStatus: process.env.WA_MODELO_STATUS, modeloEntrega: process.env.WA_MODELO_ENTREGA, modeloResumo: process.env.WA_MODELO_RESUMO },
    email: { chave: process.env.EMAIL_BREVO_CHAVE, de: process.env.EMAIL_DE, api: process.env.EMAIL_API }, apiTelegram: process.env.TELEGRAM_API });
  backup.agendar(db, pastaBackup, horasBackup, log, manterBackups);
  const srv = http.createServer(app);
  srv.listen(porta, process.env.HOST || '0.0.0.0', () => {
    log(`2Kclick no ar na porta ${porta} · banco ${arquivo}`);
    if (!db.prepare("SELECT 1 FROM usuarios WHERE papel = 'revenda'").get()) log('Nenhum usuário da revenda ainda. Crie com: node servidor/admin.js');
  });
  const parar = () => { srv.close(); db.close(); process.exit(0); };
  process.on('SIGINT', parar); process.on('SIGTERM', parar);
}

if (require.main === module) iniciar();
module.exports = { criarApp };
