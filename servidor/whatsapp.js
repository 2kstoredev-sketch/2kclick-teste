// 2Kclick — avisos pelo WhatsApp para o cliente final (status do pedido) e para o motoboy (nova entrega).
//
// Envio automático pela API oficial do WhatsApp Business (Cloud API da Meta), com modelos de mensagem aprovados
// (categoria "Utilidade"). Fora da janela de 24 horas a Meta só aceita modelos aprovados, por isso tudo sai por modelo.
// Sem a API configurada, o aviso fica como "manual": o painel mostra o botão que abre o WhatsApp com a mensagem pronta.
// Não usamos bibliotecas que imitam o WhatsApp Web: são contra as regras do WhatsApp e o número pode ser banido.
'use strict';
const R = require('./regras');

const FRASES = {
  novo: 'recebemos seu pedido e já vamos confirmar',
  preparo: 'pedido aceito e em preparo',
  saiu: 'saiu para entrega',
  pronto: 'está pronto para retirada',
  entregue: 'foi entregue. Obrigado pela preferência!',
  cancelado: 'foi recusado pela loja. Se precisar, fale com a loja pelo WhatsApp'
};

const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// Número no formato internacional, só dígitos (Brasil = 55).
function numeroWa(n) {
  const d = String(n || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) return '55' + d;
  return d;
}
const telefoneBR = n => { const d = String(n).replace(/\D/g, '').replace(/^55/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : n; };
// A Meta não aceita quebra de linha nem tabulação dentro das variáveis do modelo.
const variavel = v => String(v ?? '').replace(/[\r\n\t]+/g, ' · ').replace(/ {4,}/g, '   ').trim().slice(0, 900) || '-';
const linkManual = (numero, texto) => `https://wa.me/${numeroWa(numero)}?text=${encodeURIComponent(texto)}`;
const linkMapa = (endereco, bairro, cidade) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([endereco, bairro, cidade].filter(Boolean).join(', '));

const quando = (iso, fuso, comData) => new Date(iso).toLocaleString('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit', ...(comData ? { day: '2-digit', month: '2-digit' } : {}) }).replace(',', ' às');
// Pix da loja para o cliente pagar e mandar o comprovante (enquanto não há Pix com baixa automática).
const textoPix = (loja, p) => `Pague por Pix: chave ${p.tipo ? p.tipo + ' ' : ''}${p.chave} (${p.titular}${p.banco ? ' · ' + p.banco : ''}). Envie o comprovante para a loja no WhatsApp ${telefoneBR(loja.whatsapp)}`;
// Resumo do pedido: em partes curtas (variáveis do modelo da Meta) e em texto completo com quebras de linha (modo manual).
function resumoDoPedido(loja, ped) {
  const cfg = R.configDa(loja);
  const modo = ped.tipo === 'mesa' ? `${ped.mesa?.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${ped.mesa?.numero || ''} (pedido feito no QR Code)` : ped.tipo === 'entrega' ? `Entrega em ${[ped.endereco, ped.bairro].filter(Boolean).join(' - ')}` : `Retirar na loja${cfg.endereco ? ': ' + cfg.endereco : ''}`;
  const previsao = ped.agendado ? `agendado para ${quando(ped.agendado, cfg.fuso, true)}` : ped.previsao ? `até ${quando(ped.previsao, cfg.fuso)} (${Math.round((Date.parse(ped.previsao) - Date.parse(ped.criado)) / 60000)} min)` : '';
  const itens = ped.itens.map(i => `${i.qtd}x ${i.nome}${i.detalhe ? ' (' + i.detalhe + ')' : ''}`).join(' • ');
  const valores = [`Total ${brl(ped.total)}`, ped.taxa ? `taxa ${brl(ped.taxa)}` : '', ped.desconto ? `desconto ${brl(ped.desconto)}` : ''].filter(Boolean).join(', ');
  const pagamento = `${ped.pagamento} · ${valores}`;
  const mapa = ped.tipo === 'entrega' ? linkMapa(ped.endereco, ped.bairro, loja.cidade) : cfg.endereco ? linkMapa(cfg.endereco, '', loja.cidade) : '';
  const longo = [
    `*Pedido:* ${ped.numero}`, `*Modo:* ${ped.tipo === 'mesa' ? modo : ped.tipo === 'entrega' ? 'Entrega' : 'Retirar na loja'}`, `*Data:* ${quando(ped.criado, cfg.fuso, true)}`,
    previsao ? `*Previsão:* ${previsao}` : '',
    ped.tipo === 'entrega' ? `\n*Endereço para entrega:*\n📍 ${[ped.endereco, ped.bairro].filter(Boolean).join(' - ')}\n${mapa}` : cfg.endereco ? `\n*Endereço para retirada:*\n📍 ${cfg.endereco}\n${mapa}` : '',
    '\n*Itens:*', ...ped.itens.map(i => `✅ ${i.qtd}x ${i.nome}: ${brl(i.total)}${i.detalhe ? '\n      ' + i.detalhe.split(' · ').join('\n      ') : ''}`),
    ped.obs ? `\n*Observação:* ${ped.obs}` : '',
    `\n💳 *${ped.pagamento}*`, `Subtotal: ${brl(ped.subtotal)}`, ped.taxa ? `${ped.tipo === 'mesa' ? 'Taxa de serviço' : 'Taxa de entrega'}: ${brl(ped.taxa)}` : (ped.tipo === 'entrega' ? 'Taxa de entrega: grátis' : ''),
    ped.desconto ? `Desconto${ped.cupom ? ' (' + ped.cupom + ')' : ''}${ped.fidelidade ? ' (fidelidade)' : ''}: -${brl(ped.desconto)}` : '', `*Total: ${brl(ped.total)}*`
  ].filter(Boolean).join('\n');
  return { modo, previsao: previsao || '-', itens, pagamento, longo };
}

function criar(db, cfg = {}, ganchos = {}) {
  const log = ganchos.log || (() => {});
  const registrarErro = ganchos.registrarErro || (() => 0);
  const aoMudar = ganchos.aoMudar || (() => {});
  const ativo = !!(cfg.token && cfg.telefoneId);
  const api = (cfg.api || 'https://graph.facebook.com/v26.0').replace(/\/$/, '');
  const idioma = cfg.idioma || 'pt_BR';
  const modelos = { status: cfg.modeloStatus || 'pedido_status', entrega: cfg.modeloEntrega || 'entrega_motoboy', resumo: cfg.modeloResumo || 'pedido_resumo' };

  function enfileirar({ lojaId, pedidoId, para, numero, modelo, parametros, texto }) {
    const agora = new Date().toISOString();
    const n = numeroWa(numero);
    if (n.length < 12) return null; // número inválido: nem tenta
    const r = db.prepare(`INSERT INTO notificacoes (loja_id,pedido_id,para,numero,modelo,parametros,texto,situacao,proxima,criado)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(lojaId, pedidoId, para, n, modelo, JSON.stringify(parametros.map(variavel)), texto, ativo ? 'pendente' : 'manual', agora, agora);
    if (ativo) setImmediate(processar);
    return Number(r.lastInsertRowid);
  }

  // Aviso de status para o cliente final (só se ele aceitou receber).
  // "resumo": primeira mensagem do pedido, com tudo o que o cliente pediu (como o B2Food manda).
  function avisarCliente(loja, ped, status, base, entregador, opc = {}) {
    if (!ped.avisoWhatsapp || !FRASES[status]) return null;
    const pix = R.configDa(loja).pix;
    let frase = status === 'saiu' && entregador ? `saiu para entrega com ${entregador.nome}` : FRASES[status];
    // Pedido da mesa/comanda (autoatendimento): avisos próprios.
    if (ped.tipo === 'mesa') { const naMesa = R.configDa(loja).autoatendimento.entregaNaMesa, onde = ped.mesa ? `${ped.mesa.tipo} ${ped.mesa.numero}` : 'mesa';
      frase = { novo: `recebemos o pedido da ${onde}`, preparo: `pedido da ${onde} em preparo`, pronto: naMesa ? `está pronto e já vai para a ${onde}` : 'está pronto: retire no balcão', entregue: 'foi servido. Bom apetite!', cancelado: FRASES.cancelado }[status] || frase; }
    if (status === 'preparo' && String(ped.pagamento).startsWith('Pix') && pix.chave) frase += '. ' + textoPix(loja, pix);
    const acompanhar = `${base}/loja/${loja.slug}?pedido=${encodeURIComponent(ped.token)}`;
    if (opc.resumo) {
      const r = resumoDoPedido(loja, ped);
      const texto = `Olá, ${ped.cliente}! Seu pedido nº ${ped.numero} na *${loja.nome}*: ${frase}.\n\n${r.longo}\n\nAcompanhe aqui: ${acompanhar}`;
      return enfileirar({ lojaId: loja.id, pedidoId: ped.id, para: 'cliente', numero: ped.whatsapp, modelo: modelos.resumo,
        parametros: [ped.cliente, ped.numero, loja.nome, frase, r.modo, r.previsao, r.itens, r.pagamento, acompanhar], texto });
    }
    const texto = `Olá, ${ped.cliente}! Seu pedido nº ${ped.numero} na ${loja.nome}: ${frase}.\nAcompanhe aqui: ${acompanhar}`;
    return enfileirar({ lojaId: loja.id, pedidoId: ped.id, para: 'cliente', numero: ped.whatsapp, modelo: modelos.status,
      parametros: [ped.cliente, ped.numero, loja.nome, frase, acompanhar], texto });
  }

  // Aviso para o motoboy quando ele entra na rota do pedido: endereço, mapa, itens, valor e contato do cliente.
  function avisarEntregador(loja, ped, entregador, base = '') {
    const endereco = [ped.endereco, ped.bairro].filter(Boolean).join(' - ');
    const mapa = linkMapa(ped.endereco, ped.bairro, loja.cidade);
    // Link do motoboy: ele toca em "Iniciar entrega" e o cliente acompanha a moto ao vivo. No modelo oficial vai junto do mapa.
    const rastreio = base && ped.entregaToken ? `${base}/e/${ped.entregaToken}` : '';
    const itens = ped.itens.map(i => `${i.qtd}x ${i.nome}`).join(', ');
    const receber = `${brl(ped.total)} · ${ped.pagamento}`;
    const contato = telefoneBR(ped.whatsapp);
    const texto = `Nova entrega nº ${ped.numero} da ${loja.nome}\nCliente: ${ped.cliente} · ${contato}\nLigar: tel:+${numeroWa(ped.whatsapp)}\nWhatsApp do cliente: https://wa.me/${numeroWa(ped.whatsapp)}\n` +
      `Endereço: ${endereco}\nMapa: ${mapa}\nItens: ${itens}\nReceber: ${receber}` + (rastreio ? `\nIniciar a entrega (o cliente acompanha ao vivo): ${rastreio}` : '');
    return enfileirar({ lojaId: loja.id, pedidoId: ped.id, para: 'entregador', numero: entregador.whatsapp, modelo: modelos.entrega,
      parametros: [ped.numero, loja.nome, ped.cliente, `${contato} (WhatsApp: wa.me/${numeroWa(ped.whatsapp)})`, endereco, rastreio ? `${mapa} · Iniciar entrega: ${rastreio}` : mapa, itens, receber], texto });
  }

  async function enviar(n) {
    const corpo = { messaging_product: 'whatsapp', recipient_type: 'individual', to: n.numero, type: 'template',
      template: { name: n.modelo, language: { code: idioma }, components: [{ type: 'body', parameters: JSON.parse(n.parametros).map(text => ({ type: 'text', text })) }] } };
    const r = await fetch(`${api}/${cfg.telefoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo), signal: AbortSignal.timeout(15000) });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error((dados.error && dados.error.message) || `HTTP ${r.status}`);
      e.definitivo = r.status >= 400 && r.status < 500 && r.status !== 429; // número inválido, modelo não aprovado etc.
      e.codigo = dados.error && dados.error.code;
      throw e;
    }
    return (dados.messages && dados.messages[0] && dados.messages[0].id) || '';
  }

  // Se chegar aviso enquanto a fila está sendo enviada, roda de novo logo em seguida (não espera os 15 s).
  let rodando = false, denovo = false;
  async function processar() {
    if (!ativo) return;
    if (rodando) { denovo = true; return; }
    rodando = true; denovo = false;
    try {
      const fila = db.prepare("SELECT * FROM notificacoes WHERE situacao = 'pendente' AND proxima <= ? ORDER BY id LIMIT 20").all(new Date().toISOString());
      for (const n of fila) {
        try {
          const id = await enviar(n);
          db.prepare("UPDATE notificacoes SET situacao = 'enviado', enviado = ?, id_externo = ?, tentativas = tentativas + 1, erro = '' WHERE id = ?").run(new Date().toISOString(), id, n.id);
        } catch (e) {
          const t = n.tentativas + 1, fim = e.definitivo || t >= 4;
          db.prepare('UPDATE notificacoes SET situacao = ?, tentativas = ?, proxima = ?, erro = ? WHERE id = ?')
            .run(fim ? 'falhou' : 'pendente', t, new Date(Date.now() + 2 ** t * 60000).toISOString(), String(e.message).slice(0, 300), n.id);
          if (fim) {
            registrarErro('sistema', 'WhatsApp', `Aviso não enviado para ${n.para === 'cliente' ? 'o cliente' : 'o motoboy'}: ${e.message}`,
              `Código Meta: ${e.codigo || '-'} · modelo ${n.modelo} · número ${n.numero} · notificação ${n.id}`, '', n.loja_id);
            log(`WhatsApp falhou (notificação ${n.id}): ${e.message}`);
          }
        }
        aoMudar(n.loja_id, n.pedido_id);
      }
    } finally { rodando = false; if (denovo) setImmediate(processar); }
  }

  function iniciar() {
    if (!ativo) { log('WhatsApp: API oficial não configurada; avisos ficam no modo manual (botão no painel).'); return; }
    log(`WhatsApp: API oficial ligada (número ${cfg.telefoneId}, modelos ${modelos.status} e ${modelos.entrega}).`);
    setInterval(processar, 15000).unref();
    setImmediate(processar);
  }

  // Situação dos avisos de cada pedido, para o cartão do painel.
  function avisosDe(pedidoIds) {
    if (!pedidoIds.length) return {};
    const linhas = db.prepare(`SELECT id, pedido_id, para, numero, texto, situacao, erro, criado FROM notificacoes WHERE pedido_id IN (${pedidoIds.map(() => '?').join(',')}) ORDER BY id`).all(...pedidoIds);
    const porPedido = {};
    for (const l of linhas) (porPedido[l.pedido_id] = porPedido[l.pedido_id] || []).push({ id: l.id, para: l.para, situacao: l.situacao, erro: l.erro,
      criado: l.criado, link: linkManual(l.numero, l.texto) });
    return porPedido;
  }

  // Aviso que não é de pedido (agenda: confirmação, sinal, lembretes). Pela API oficial usa o modelo "agenda_aviso" (uma variável com o texto).
  const enfileirarLivre = ({ lojaId, numero, modelo, parametros, texto }) => enfileirar({ lojaId, pedidoId: null, para: 'cliente', numero, modelo: cfg.modeloAgenda || modelo, parametros, texto });
  return { ativo, modelos, idioma, api, avisarCliente, avisarEntregador, processar, iniciar, avisosDe, enviar, enfileirarLivre };
}

// Texto dos modelos para cadastrar e aprovar na Meta (WhatsApp Manager › Modelos de mensagem, categoria Utilidade, português do Brasil).
const MODELOS_META = {
  pedido_status: 'Olá, {{1}}! Seu pedido nº {{2}} na {{3}}: {{4}}. Acompanhe aqui: {{5}}',
  pedido_resumo: 'Olá, {{1}}! Seu pedido nº {{2}} na {{3}}: {{4}}. Modo: {{5}}. Previsão: {{6}}. Itens: {{7}}. Pagamento: {{8}}. Acompanhe aqui: {{9}}',
  entrega_motoboy: 'Nova entrega nº {{1}} da {{2}}. Cliente: {{3}}. Contato: {{4}}. Endereço: {{5}}. Mapa: {{6}}. Itens: {{7}}. Receber: {{8}}.'
};

module.exports = { criar, numeroWa, linkManual, linkMapa, FRASES, MODELOS_META, resumoDoPedido };
