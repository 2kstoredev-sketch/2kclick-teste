// 2Kclick — curtir, salvar, comentar, enviar e compartilhar produtos da vitrine, e o painel de engajamento do lojista.
// O cliente não faz cadastro: o aparelho dele ganha um código aleatório (guardado no navegador) que identifica a curtida e o salvo.
// Comentário pede só o nome; link e telefone são recusados (proteção contra propaganda e golpe); a loja pode exigir aprovação.
'use strict';
const R = require('./regras');

const CLIENTE = /^[A-Za-z0-9_-]{16,40}$/;
const EVENTOS = ['visto', 'compartilhado', 'enviado'];
const CANAIS = ['whatsapp', 'sistema', 'copiar', 'link', ''];
const SITUACOES = ['publicado', 'oculto', 'pendente'];
// Link, e-mail ou número de telefone no comentário.
const PROIBIDO = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|br|me|ly|io|app|site|link|xyz)\b|@[a-z0-9_.]{3,}|(\d[\s().-]*){8,})/i;

function criar(db) {
  const agora = () => new Date().toISOString();
  const cliente = c => CLIENTE.test(String(c || '')) ? String(c) : R.falha('Atualize a página e tente de novo.');
  const itens = l => l.categorias.flatMap(c => c.itens.map(i => ({ ...i, categoria: c.nome })));
  const itemDa = (l, id) => itens(l).find(i => i.id === String(id || '') && !i.oculto) || R.falha('Produto não encontrado.', 404);
  const cfg = l => R.configDa(l).social;
  const exigirAtivo = l => { if (!cfg(l).ativo) R.falha('Curtidas e comentários estão desligados nesta loja.', 403); };

  // Totais por produto para a vitrine (e o que este aparelho já curtiu ou salvou).
  function contagens(l, clienteId) {
    const r = {}, ponto = id => (r[id] ??= { curtidas: 0, comentarios: 0, curtiu: false, salvou: false });
    for (const x of db.prepare("SELECT item_id, COUNT(*) n FROM reacoes WHERE loja_id = ? AND tipo = 'curtida' GROUP BY item_id").all(l.id)) ponto(x.item_id).curtidas = x.n;
    for (const x of db.prepare("SELECT item_id, COUNT(*) n FROM comentarios WHERE loja_id = ? AND situacao = 'publicado' GROUP BY item_id").all(l.id)) ponto(x.item_id).comentarios = x.n;
    // Nota de cada produto: média das avaliações dos pedidos (do último ano) em que ele estava.
    const notas = {}, desde = new Date(Date.now() - 365 * 864e5).toISOString();
    for (const r of db.prepare("SELECT itens, nota FROM pedidos WHERE loja_id = ? AND nota IS NOT NULL AND criado > ?").all(l.id, desde))
      for (const id of new Set(JSON.parse(r.itens).map(i => i.id))) { const n = notas[id] ??= { s: 0, q: 0 }; n.s += r.nota; n.q++; }
    for (const [id, n] of Object.entries(notas)) Object.assign(ponto(id), { nota: Math.round(n.s / n.q * 10) / 10, notas: n.q });
    if (CLIENTE.test(String(clienteId || ''))) for (const x of db.prepare('SELECT item_id, tipo FROM reacoes WHERE loja_id = ? AND cliente = ?').all(l.id, clienteId)) ponto(x.item_id)[x.tipo === 'curtida' ? 'curtiu' : 'salvou'] = true;
    return r;
  }
  function reagir(l, itemId, b, tipo) {
    exigirAtivo(l); const it = itemDa(l, itemId), c = cliente(b.cliente);
    if (b.valor === false) db.prepare('DELETE FROM reacoes WHERE loja_id = ? AND item_id = ? AND cliente = ? AND tipo = ?').run(l.id, it.id, c, tipo);
    else db.prepare('INSERT OR IGNORE INTO reacoes (loja_id, item_id, cliente, tipo, criado) VALUES (?,?,?,?,?)').run(l.id, it.id, c, tipo, agora());
    const n = db.prepare('SELECT COUNT(*) n FROM reacoes WHERE loja_id = ? AND item_id = ? AND tipo = ?').get(l.id, it.id, tipo).n;
    return { item: it.id, total: n, marcado: b.valor !== false };
  }
  // Visualização, compartilhamento e envio para amigo: contados por dia (não guardam quem foi).
  function evento(l, itemId, b) {
    const it = itemDa(l, itemId), tipo = EVENTOS.includes(b.tipo) ? b.tipo : R.falha('Evento inválido.'), canal = CANAIS.includes(b.canal || '') ? b.canal || '' : '';
    db.prepare(`INSERT INTO item_eventos (loja_id, item_id, tipo, canal, dia, qtd) VALUES (?,?,?,?,?,1)
      ON CONFLICT (loja_id, item_id, tipo, canal, dia) DO UPDATE SET qtd = qtd + 1`).run(l.id, it.id, tipo, canal, R.hojeNoFuso(R.configDa(l).fuso));
    return { ok: true };
  }
  const comentarioPublico = x => ({ id: x.id, nome: x.nome, texto: x.texto, criado: x.criado, resposta: x.resposta || '', respondido: x.respondido || null });
  function comentarios(l, itemId, clienteId) {
    const it = itemDa(l, itemId);
    const pub = db.prepare("SELECT * FROM comentarios WHERE loja_id = ? AND item_id = ? AND situacao = 'publicado' ORDER BY id DESC LIMIT 100").all(l.id, it.id).map(comentarioPublico);
    const meus = CLIENTE.test(String(clienteId || '')) ? db.prepare("SELECT * FROM comentarios WHERE loja_id = ? AND item_id = ? AND cliente = ? AND situacao = 'pendente' ORDER BY id DESC LIMIT 5").all(l.id, it.id, clienteId).map(x => ({ ...comentarioPublico(x), pendente: true })) : [];
    return { comentarios: [...meus, ...pub] };
  }
  function comentar(l, itemId, b) {
    exigirAtivo(l); if (!cfg(l).comentarios) R.falha('Os comentários estão desligados nesta loja.', 403);
    const it = itemDa(l, itemId), c = cliente(b.cliente), nome = R.texto(b.nome, 40), texto = R.texto(b.texto, 280);
    if (nome.length < 2) R.falha('Escreva seu nome (pode ser só o primeiro).');
    if (texto.length < 2) R.falha('Escreva o comentário.');
    if (PROIBIDO.test(texto) || PROIBIDO.test(nome)) R.falha('O comentário não pode ter link, e-mail, @perfil ou número de telefone. Para falar com a loja, use o WhatsApp.');
    const umaHora = new Date(Date.now() - 3600e3).toISOString();
    if (db.prepare('SELECT COUNT(*) n FROM comentarios WHERE loja_id = ? AND cliente = ? AND criado > ?').get(l.id, c, umaHora).n >= 5) R.falha('Você já comentou bastante na última hora. Tente mais tarde.', 429);
    const situacao = cfg(l).moderar ? 'pendente' : 'publicado';
    const id = Number(db.prepare('INSERT INTO comentarios (loja_id, item_id, cliente, nome, texto, situacao, criado) VALUES (?,?,?,?,?,?,?)').run(l.id, it.id, c, nome, texto, situacao, agora()).lastInsertRowid);
    return { situacao, item: it.id, itemNome: it.nome, comentario: { ...comentarioPublico(db.prepare('SELECT * FROM comentarios WHERE id = ?').get(id)), pendente: situacao === 'pendente' } };
  }
  // Painel do lojista: ranking por produto no período e os comentários para responder, ocultar ou aprovar.
  function painel(l, de, ate) {
    const fuso = R.configDa(l).fuso, dia = t => new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(new Date(t));
    const dDe = dia(de), dAte = dia(Date.parse(ate) - 1), mapa = new Map();
    for (const it of itens(l)) mapa.set(it.id, { id: it.id, nome: it.nome, categoria: it.categoria, foto: it.foto || (it.fotos || [])[0] || '', vistos: 0, curtidas: 0, curtidasTotal: 0, salvos: 0, compartilhados: 0, enviados: 0, comentarios: 0, pedidos: 0, vendidos: 0 });
    const ponto = id => mapa.get(id);
    for (const x of db.prepare('SELECT item_id, tipo, SUM(qtd) n FROM item_eventos WHERE loja_id = ? AND dia >= ? AND dia <= ? GROUP BY item_id, tipo').all(l.id, dDe, dAte)) { const p = ponto(x.item_id); if (p) p[{ visto: 'vistos', compartilhado: 'compartilhados', enviado: 'enviados' }[x.tipo]] = x.n; }
    const canais = {}; for (const x of db.prepare("SELECT canal, SUM(qtd) n FROM item_eventos WHERE loja_id = ? AND tipo IN ('compartilhado','enviado') AND dia >= ? AND dia <= ? GROUP BY canal").all(l.id, dDe, dAte)) canais[x.canal || 'outro'] = x.n;
    for (const x of db.prepare('SELECT item_id, tipo, COUNT(*) n, SUM(criado >= ? AND criado < ?) p FROM reacoes WHERE loja_id = ? GROUP BY item_id, tipo').all(de, ate, l.id)) { const p = ponto(x.item_id); if (!p) continue; if (x.tipo === 'curtida') { p.curtidasTotal = x.n; p.curtidas = x.p || 0; } else p.salvos = x.n; }
    for (const x of db.prepare("SELECT item_id, COUNT(*) n FROM comentarios WHERE loja_id = ? AND situacao <> 'oculto' AND criado >= ? AND criado < ? GROUP BY item_id").all(l.id, de, ate)) { const p = ponto(x.item_id); if (p) p.comentarios = x.n; }
    for (const r of db.prepare("SELECT itens FROM pedidos WHERE loja_id = ? AND status <> 'cancelado' AND criado >= ? AND criado < ?").all(l.id, de, ate)) {
      const vistos = new Set(); for (const i of JSON.parse(r.itens)) { const p = ponto(i.id); if (!p) continue; p.vendidos += i.qtd || 0; if (!vistos.has(i.id)) { vistos.add(i.id); p.pedidos++; } }
    }
    const lista = [...mapa.values()].map(p => ({ ...p, conversao: p.vistos ? Math.round(p.pedidos / p.vistos * 1000) / 10 : null }))
      .sort((a, b) => (b.curtidas + b.compartilhados + b.enviados + b.comentarios + b.salvos) - (a.curtidas + a.compartilhados + a.enviados + a.comentarios + a.salvos) || b.vistos - a.vistos);
    const soma = k => lista.reduce((s, p) => s + p[k], 0);
    const coments = db.prepare('SELECT * FROM comentarios WHERE loja_id = ? ORDER BY (situacao = \'pendente\') DESC, id DESC LIMIT 200').all(l.id).map(x => ({ ...comentarioPublico(x), situacao: x.situacao, item: x.item_id, itemNome: ponto(x.item_id)?.nome || '(produto removido)' }));
    return { de, ate, config: cfg(l), totais: { vistos: soma('vistos'), curtidas: soma('curtidas'), salvos: soma('salvos'), compartilhados: soma('compartilhados'), enviados: soma('enviados'), comentarios: soma('comentarios'), pendentes: coments.filter(c => c.situacao === 'pendente').length }, canais, itens: lista, comentarios: coments };
  }
  function moderar(l, id, b) {
    const x = db.prepare('SELECT * FROM comentarios WHERE id = ? AND loja_id = ?').get(Number(id), l.id) || R.falha('Comentário não encontrado.', 404);
    const situacao = 'situacao' in b ? (SITUACOES.includes(b.situacao) && b.situacao !== 'pendente' ? b.situacao : R.falha('Situação inválida.')) : x.situacao;
    const resposta = 'resposta' in b ? R.texto(b.resposta, 280) : x.resposta;
    db.prepare('UPDATE comentarios SET situacao = ?, resposta = ?, respondido = ? WHERE id = ?').run(situacao, resposta, resposta && resposta !== x.resposta ? agora() : x.respondido, x.id);
    return { ...comentarioPublico(db.prepare('SELECT * FROM comentarios WHERE id = ?').get(x.id)), situacao };
  }
  return { contagens, reagir, evento, comentarios, comentar, painel, moderar };
}
module.exports = { criar, PROIBIDO };
