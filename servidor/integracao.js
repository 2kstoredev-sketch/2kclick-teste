// 2Kclick — API de integração v1 (PDV, ERP, sistemas de entrega).
//
// Segurança:
// - Chave por loja ("kc_..."), mostrada uma vez; no banco fica só o hash SHA-256. Pode ser revogada.
// - Permissões por chave (escopos) e lista opcional de IPs permitidos. Limite de chamadas por chave.
// - Webhooks só em HTTPS, assinados com HMAC-SHA256 (carimbo de tempo + corpo), sem seguir redirecionamento,
//   e nunca para endereços internos (localhost, rede privada, metadados da nuvem): evita SSRF.
'use strict';
const crypto = require('node:crypto');
const dns = require('node:dns').promises;
const net = require('node:net');
const R = require('./regras');
const seg = require('./seguranca');

const ESCOPOS = {
  'pedidos.ler': 'Ler pedidos e eventos',
  'pedidos.status': 'Confirmar recebimento e mudar o status dos pedidos',
  'cardapio.ler': 'Ler o cardápio',
  'cardapio.escrever': 'Mudar disponibilidade e preço dos itens'
};
const EVENTOS = { 'pedido.criado': 'Pedido novo', 'pedido.status': 'Mudança de status', 'pedido.cancelado': 'Pedido recusado ou cancelado',
  'pedido.atualizado': 'Motoboy definido ou trocado', 'pedido.avaliado': 'Cliente avaliou o pedido' };
const hash = t => crypto.createHash('sha256').update(String(t)).digest('hex');

// ---------- Proteção contra SSRF ----------
function ipInterno(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return ipInterno(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('ff');
}
// Confere a URL do webhook: HTTPS e host que resolve só para IP público.
async function urlSegura(texto, permitirLocal = false) {
  let u;
  try { u = new URL(String(texto)); } catch { R.falha('Endereço do webhook inválido. Use https://seu-sistema.com.br/caminho'); }
  if (u.username || u.password) R.falha('O endereço do webhook não pode ter usuário e senha. Use a assinatura para conferir.');
  if (permitirLocal) { if (!['http:', 'https:'].includes(u.protocol)) R.falha('Use http ou https.'); return u; }
  if (u.protocol !== 'https:') R.falha('O webhook precisa usar HTTPS (https://...).');
  if (u.port && !['443', '8443'].includes(u.port)) R.falha('Use a porta 443 (padrão do HTTPS) ou 8443.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  let ips;
  try { ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(x => x.address); } catch { R.falha(`O endereço ${host} não foi encontrado (DNS). Confira o domínio.`); }
  if (!ips.length || ips.some(ipInterno)) R.falha('O webhook não pode apontar para endereço interno ou de rede privada.');
  return u;
}

// ---------- Pedido no formato da API ----------
function pagamentoDe(texto, total) {
  const forma = String(texto).split(' (')[0];
  const m = /troco para R\$\s*([\d.,]+)/i.exec(texto);
  const trocoPara = m ? R.centavosDe(m[1]) : 0;
  return { forma, texto, trocoPara, troco: trocoPara > total ? trocoPara - total : 0 };
}
function pedidoApi(row, loja, base) {
  const itens = JSON.parse(row.itens);
  return {
    numero: row.numero, seq: row.seq, criado: row.criado, status: row.status, tipo: row.tipo, origem: row.origem || 'cardapio', agendado: row.agendado || null, previsao: row.previsao || null,
    cliente: { nome: row.cliente, whatsapp: row.whatsapp, documento: row.cpf || null },
    mesa: row.mesa_tipo ? { tipo: row.mesa_tipo, numero: row.mesa_numero } : null, taxaServico: row.tipo === 'mesa' ? row.taxa : 0,
    entrega: row.tipo === 'entrega' ? { endereco: row.endereco, bairro: row.bairro, cidade: loja.cidade, entregador: row.entregador || null } : null,
    itens: itens.map(i => ({ itemId: i.id, codigo: i.codigo || null, nome: i.nome, quantidade: i.qtd, unitario: i.unit ?? Math.round(i.total / i.qtd), total: i.total,
      tamanho: i.tamanho ?? null, cor: i.cor ?? null, tamanhoGrade: i.tamanhoGrade ?? null, observacao: i.obs || null, opcoes: i.opcoes || [], detalhe: i.detalhe || '' })),
    valores: { produtos: row.subtotal, taxaEntrega: row.taxa, desconto: row.desconto, total: row.total, cupom: row.cupom || null, fidelidade: !!row.fidelidade },
    pagamento: pagamentoDe(row.pagamento, row.total),
    observacao: row.obs || null, motivoCancelamento: row.motivo || null,
    integracao: { codigoExterno: row.codigo_externo || null, confirmado: row.integrado || null },
    avaliacao: row.nota ? { nota: row.nota, comentario: row.comentario || null } : null,
    acompanhamento: `${base}/loja/${loja.slug}?pedido=${encodeURIComponent(row.token)}`
  };
}

function criar(db, cfg = {}, ganchos = {}) {
  const log = ganchos.log || (() => {});
  const registrarErro = ganchos.registrarErro || (() => 0);
  const permitirLocal = !!cfg.permitirLocal;

  // ---------- Chaves ----------
  function criarChave(lojaId, b) {
    const nome = R.texto(b.nome, 60);
    if (nome.length < 2) R.falha('Dê um nome à chave (ex.: KStore do caixa, ERP da loja).');
    const escopos = [...new Set(Array.isArray(b.escopos) ? b.escopos : [])].filter(e => ESCOPOS[e]);
    if (!escopos.length) R.falha('Marque pelo menos uma permissão para a chave.');
    const ips = String(b.ips || '').split(/[\s,;]+/).filter(Boolean);
    ips.forEach(ip => { if (!net.isIP(ip)) R.falha(`IP inválido na lista: ${ip}`); });
    if (db.prepare('SELECT COUNT(*) n FROM chaves_api WHERE loja_id = ? AND revogada IS NULL').get(lojaId).n >= 10) R.falha('A loja já tem 10 chaves ativas. Revogue alguma antes.');
    const chave = 'kc_' + seg.token(32);
    const id = Number(db.prepare('INSERT INTO chaves_api (loja_id, nome, prefixo, hash, escopos, ips, criado) VALUES (?,?,?,?,?,?,?)')
      .run(lojaId, nome, chave.slice(0, 10), hash(chave), escopos.join(','), ips.join(','), new Date().toISOString()).lastInsertRowid);
    return { id, nome, chave, escopos, ips };
  }
  // Confere a chave do cabeçalho Authorization: Bearer kc_... e a permissão pedida.
  function autenticar(req, ipDe, escopo) {
    const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!t.startsWith('kc_')) R.falha('Envie a chave da API no cabeçalho Authorization: Bearer kc_...', 401);
    const c = db.prepare('SELECT * FROM chaves_api WHERE hash = ?').get(hash(t));
    if (!c || c.revogada) R.falha('Chave da API inválida ou revogada.', 401);
    const ip = ipDe(req);
    if (c.ips && !c.ips.split(',').includes(ip.replace(/^::ffff:/, ''))) R.falha(`Este IP (${ip}) não está liberado para esta chave.`, 403);
    if (escopo && !c.escopos.split(',').includes(escopo)) R.falha(`A chave não tem a permissão "${escopo}".`, 403);
    if (seg.excedeu('api|' + c.id, cfg.limitePorMinuto || 120, 60000)) R.falha('Limite de 120 chamadas por minuto atingido. Espere um pouco (use os eventos com cursor em vez de buscar tudo).', 429);
    db.prepare('UPDATE chaves_api SET ultimo_uso = ?, usos = usos + 1 WHERE id = ?').run(new Date().toISOString(), c.id);
    return c;
  }

  // ---------- Webhooks ----------
  async function salvarWebhook(lojaId, b) {
    const u = await urlSegura(b.url, permitirLocal);
    const eventos = [...new Set(Array.isArray(b.eventos) ? b.eventos : [])].filter(e => EVENTOS[e]);
    if (!eventos.length) R.falha('Marque pelo menos um evento para o webhook.');
    if (db.prepare('SELECT COUNT(*) n FROM webhooks WHERE loja_id = ? AND ativo = 1').get(lojaId).n >= 3) R.falha('A loja já tem 3 webhooks ativos. Remova algum antes.');
    const segredo = 'whsec_' + seg.token(24);
    const id = Number(db.prepare('INSERT INTO webhooks (loja_id, url, segredo, eventos, ativo, criado) VALUES (?,?,?,?,1,?)')
      .run(lojaId, u.toString(), segredo, eventos.join(','), new Date().toISOString()).lastInsertRowid);
    return { id, url: u.toString(), eventos, segredo };
  }
  function enfileirar(lojaId, evento, dados, soWebhook) {
    const ws = db.prepare('SELECT * FROM webhooks WHERE loja_id = ? AND ativo = 1').all(lojaId).filter(w => soWebhook ? w.id === soWebhook : w.eventos.split(',').includes(evento));
    const agora = new Date().toISOString();
    for (const w of ws) {
      const r = db.prepare("INSERT INTO entregas (webhook_id, loja_id, evento, corpo, situacao, proxima, criado) VALUES (?,?,?,?, 'pendente', ?, ?)")
        .run(w.id, lojaId, evento, '', agora, agora);
      const id = Number(r.lastInsertRowid);
      db.prepare('UPDATE entregas SET corpo = ? WHERE id = ?').run(JSON.stringify({ id: 'ent_' + id, evento, criado: agora, ...dados }), id);
    }
    if (ws.length) setImmediate(processar);
    return ws.length;
  }
  const assinatura = (segredo, ts, corpo) => 'v1=' + crypto.createHmac('sha256', segredo).update(`${ts}.${corpo}`).digest('hex');
  async function entregar(e, w) {
    await urlSegura(w.url, permitirLocal); // confere de novo na hora (o DNS pode ter mudado)
    const ts = Math.floor(Date.now() / 1000);
    const r = await fetch(w.url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'User-Agent': '2Kclick-Webhook/1', 'X-2Kclick-Evento': e.evento, 'X-2Kclick-Entrega': 'ent_' + e.id,
        'X-2Kclick-Timestamp': String(ts), 'X-2Kclick-Assinatura': assinatura(w.segredo, ts, e.corpo) }, body: e.corpo });
    await r.arrayBuffer().catch(() => null);
    if (r.status < 200 || r.status >= 300) { const x = new Error(`O sistema respondeu HTTP ${r.status}`); x.codigo = r.status; throw x; }
    return r.status;
  }
  let rodando = false;
  async function processar() {
    if (rodando) return;
    rodando = true;
    try {
      const fila = db.prepare("SELECT e.*, w.url, w.segredo, w.ativo FROM entregas e JOIN webhooks w ON w.id = e.webhook_id WHERE e.situacao = 'pendente' AND e.proxima <= ? ORDER BY e.id LIMIT 20").all(new Date().toISOString());
      for (const e of fila) {
        if (!e.ativo) { db.prepare("UPDATE entregas SET situacao = 'falhou', erro = 'Webhook removido' WHERE id = ?").run(e.id); continue; }
        try {
          const codigo = await entregar(e, e);
          db.prepare("UPDATE entregas SET situacao = 'enviado', codigo = ?, tentativas = tentativas + 1, enviado = ?, erro = '' WHERE id = ?").run(codigo, new Date().toISOString(), e.id);
        } catch (x) {
          const t = e.tentativas + 1, fim = t >= 6 || x.status === 400;
          db.prepare('UPDATE entregas SET situacao = ?, tentativas = ?, codigo = ?, proxima = ?, erro = ? WHERE id = ?')
            .run(fim ? 'falhou' : 'pendente', t, x.codigo || null, new Date(Date.now() + 2 ** (t - 1) * 60000).toISOString(), String(x.message).slice(0, 300), e.id);
          if (fim) registrarErro('sistema', 'Webhook de integração', `Webhook não entregue (${e.evento}): ${x.message}`, `Entrega ent_${e.id} · ${e.url} · ${t} tentativa(s)`, '', e.loja_id);
        }
      }
    } finally { rodando = false; }
  }
  function iniciar() { setInterval(processar, 10000).unref(); }

  return { criarChave, autenticar, salvarWebhook, enfileirar, processar, iniciar, assinatura };
}

module.exports = { criar, ESCOPOS, EVENTOS, pedidoApi, urlSegura, ipInterno, pagamentoDe };
