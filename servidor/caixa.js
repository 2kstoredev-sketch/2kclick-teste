'use strict';
// Caixa do 2Kclick para quem usa o cardápio sem a 2kStore: abre com o fundo, lança sangrias e reforços e fecha com o que foi contado.
// O fechamento usa os mesmos modelos da 2kStore (web/assets/documentos.js): o servidor monta os dados, o painel imprime
// e o fechamento vai para os administradores (Telegram pelo robô da loja, e-mail pela K'INFOR quando configurado, WhatsApp pelo painel).
const FORMA = pag => String(pag || '').split(' (')[0] || 'Outro';
const NOMES_TIPO = { entrega: 'Delivery', retirada: 'Retirada', mesa: 'Mesa' };

function criar({ db, R, bd, log = () => {} }) {
  const linha = r => !r ? null : { id: r.id, numero: r.numero, abertoEm: r.aberto_em, abertoPor: r.aberto_por, fundo: r.fundo, fechadoEm: r.fechado_em, fechadoPor: r.fechado_por, declarado: JSON.parse(r.declarado || '{}'), obs: r.obs, aberto: !r.fechado_em };
  const aberto = lojaId => linha(db.prepare('SELECT * FROM caixas WHERE loja_id = ? AND fechado_em IS NULL ORDER BY id DESC LIMIT 1').get(lojaId));
  const porId = (lojaId, id) => linha(db.prepare('SELECT * FROM caixas WHERE loja_id = ? AND id = ?').get(lojaId, id));
  const movs = id => db.prepare('SELECT * FROM caixa_movs WHERE caixa_id = ? ORDER BY em').all(id);
  function abrir(l, fundo, usuario) {
    if (aberto(l.id)) R.falha('O caixa já está aberto. Feche o caixa atual antes de abrir outro.', 409);
    const f = R.inteiro(fundo ?? 0, 0, 10000000); if (f === null) R.falha('Fundo de caixa inválido.');
    const n = (db.prepare('SELECT COALESCE(MAX(numero), 0) n FROM caixas WHERE loja_id = ?').get(l.id).n) + 1;
    db.prepare('INSERT INTO caixas (loja_id, numero, aberto_em, aberto_por, fundo) VALUES (?,?,?,?,?)').run(l.id, n, new Date().toISOString(), String(usuario || '').slice(0, 60), f);
    return aberto(l.id);
  }
  function movimento(l, b, usuario) {
    const c = aberto(l.id) || R.falha('Abra o caixa primeiro.', 409);
    if (!['sangria', 'reforco'].includes(b.tipo)) R.falha('Tipo inválido.');
    const v = R.inteiro(b.valor, 1, 10000000); if (v === null) R.falha('Informe o valor.');
    const motivo = R.texto(b.motivo, 80); if (b.tipo === 'sangria' && motivo.length < 3) R.falha('Informe o motivo da sangria.');
    db.prepare('INSERT INTO caixa_movs (caixa_id, tipo, valor, forma, motivo, usuario, em) VALUES (?,?,?,?,?,?,?)').run(c.id, b.tipo, v, R.texto(b.forma, 40) || 'Dinheiro', motivo, String(usuario || '').slice(0, 60), new Date().toISOString());
    return c;
  }
  // Pedidos do caixa: os feitos enquanto ele esteve aberto (concluídos entram no total; cancelados ficam à parte).
  function pedidos(l, c) {
    const ate = c.fechadoEm || new Date(Date.now() + 1000).toISOString();
    return db.prepare('SELECT p.*, e.nome AS entregador FROM pedidos p LEFT JOIN entregadores e ON e.id = p.entregador_id WHERE p.loja_id = ? AND p.criado >= ? AND p.criado < ? ORDER BY p.criado').all(l.id, c.abertoEm, ate)
      .map(r => ({ ...bd.pedidoDeLinha(r), entregador: r.entregador || '' }));
  }
  // Mesmo formato de dados dos modelos de fechamento da 2kStore (documentos.js › fechamentoHtml).
  function dados(l, c) {
    const todos = pedidos(l, c), vs = todos.filter(p => p.status === 'entregue'), canc = todos.filter(p => p.status === 'cancelado'), andamento = todos.filter(p => !['entregue', 'cancelado'].includes(p.status));
    const ms = movs(c.id), soma = (lst, f) => lst.reduce((t, x) => t + (f(x) || 0), 0);
    const grupo = (lst, k, val) => { const m = new Map(); for (const x of lst) { const n = k(x) || '—', a = m.get(n) || { nome: n, q: 0, t: 0 }; a.q++; a.t += val(x); m.set(n, a); } return [...m.values()].sort((a, b) => b.t - a.t); };
    const bruto = soma(vs, p => p.subtotal), desc = soma(vs, p => p.desconto), entrega = soma(vs.filter(p => p.tipo === 'entrega'), p => p.taxa), servico = soma(vs.filter(p => p.tipo === 'mesa'), p => p.taxa);
    const sangria = soma(ms.filter(m => m.tipo === 'sangria'), m => m.valor), reforco = soma(ms.filter(m => m.tipo === 'reforco'), m => m.valor);
    const vf = grupo(vs, p => FORMA(p.pagamento), p => p.total).map(x => ({ forma: x.nome, q: x.q, total: x.t }));
    const formas = new Map(vf.map(f => [f.forma, f.total])); formas.set('Dinheiro', (formas.get('Dinheiro') || 0) + c.fundo + reforco - sangria);
    for (const k of Object.keys(c.declarado)) if (!formas.has(k)) formas.set(k, 0);
    const prods = new Map(); for (const p of vs) for (const i of p.itens) { const a = prods.get(i.nome) || { descricao: i.nome, qtd: 0, total: 0 }; a.qtd += i.qtd; a.total += i.total; prods.set(i.nome, a); }
    const modulo = p => p.tipo === 'mesa' ? (p.mesa && p.mesa.tipo === 'comanda' ? 'Comanda' : 'Mesa') : p.origem && p.origem !== 'cardapio' ? R.NOMES_ORIGEM[p.origem] || p.origem : NOMES_TIPO[p.tipo] || p.tipo;
    const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: R.configDa(l).fuso || 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
    const datas = vs.map(p => p.criado).sort(), atend = grupo(vs, modulo, p => p.total);
    return { caixa: c.numero, operador: c.abertoPor, turno: '1', abertura: c.abertoEm, fechamento: c.fechadoEm || '', fechadoPor: c.fechadoPor, terminal: 'Painel 2Kclick', observacoes: c.obs, sistema: '',
      resumo: { bruto, descontos: desc, acrescimos: [{ nome: 'Taxa de serviço', valor: servico }, { nome: 'Taxa de entrega', valor: entrega }], cancelados: soma(canc, p => p.total), devolucoes: 0, pagamentos: 0, recebimentos: 0, fundo: c.fundo, reforco, sangria, liquido: bruto - desc + entrega + servico },
      formas: [...formas].map(([forma, calculado]) => ({ forma, calculado, informado: c.fechadoEm ? (c.declarado[forma] ?? 0) : null })),
      movs: ms.map(m => ({ tipo: m.tipo, forma: m.forma, valor: m.valor, motivo: m.motivo, hora: hora(m.em), por: m.usuario })),
      vendaForma: vf, modulos: atend, atendimentos: atend.map(x => ({ tipo: x.nome, q: x.q, total: x.t, media: Math.round(x.t / x.q) })),
      entregadores: grupo(vs.filter(p => p.tipo === 'entrega' && p.entregador), p => p.entregador, p => p.taxa).map(x => ({ nome: x.nome, q: x.q, taxa: x.t })),
      garcons: servico ? [{ nome: 'Autoatendimento (QR)', contas: vs.filter(p => p.tipo === 'mesa').length, itens: soma(vs.filter(p => p.tipo === 'mesa'), p => p.itens.reduce((t, i) => t + i.qtd, 0)), produtos: soma(vs.filter(p => p.tipo === 'mesa'), p => p.subtotal), servico, couvert: 0 }] : [],
      vendedores: grupo(vs, p => p.usuario || 'Cardápio digital', p => p.total), produtos: [...prods.values()].sort((a, b) => b.total - a.total), categorias: [],
      cancelamentos: { vendas: canc.map(p => ({ numero: p.numero, total: p.total, motivo: p.motivo || '', por: p.usuario || '' })), itens: [] },
      descontos: vs.filter(p => p.desconto).map(p => ({ numero: p.numero, valor: p.desconto, por: p.cupom ? 'cupom ' + p.cupom : p.fidelidade ? 'fidelidade' : '' })),
      auditoria: [], andamento: andamento.length,
      canais: [['Restaurante', vs.filter(p => p.tipo === 'mesa' || ['balcao'].includes(p.origem))], ['Delivery', vs.filter(p => p.tipo === 'entrega')], ['Retirada', vs.filter(p => p.tipo === 'retirada' && p.origem !== 'balcao')]].map(([nome, l2]) => ({ nome, valor: soma(l2, p => p.total) })),
      aPrazo: 0, deliveryOnline: 0, deliveryEntrega: soma(vs.filter(p => p.tipo === 'entrega'), p => p.total), mesasAbertas: soma(andamento.filter(p => p.tipo === 'mesa'), p => p.total),
      estat: { vendas: vs.length, itens: soma(vs, p => p.itens.reduce((t, i) => t + i.qtd, 0)), ticket: vs.length ? Math.round((bruto - desc + entrega + servico) / vs.length) : 0, primeira: datas[0] || '', ultima: datas[datas.length - 1] || '', pessoas: 0 } };
  }
  function fechar(l, b, usuario) {
    const c = aberto(l.id) || R.falha('Não há caixa aberto.', 409);
    const decl = {}; for (const [k, v] of Object.entries(b.declarado || {})) { const n = R.inteiro(v, 0, 100000000); if (n === null) R.falha(`Valor informado de ${k} inválido.`); decl[R.texto(k, 40)] = n; }
    const andamento = pedidos(l, c).filter(p => !['entregue', 'cancelado'].includes(p.status)).length;
    if (andamento && !b.mesmoComPedidos) R.falha(`Há ${andamento} pedido(s) ainda em andamento. Conclua ou cancele, ou confirme para fechar mesmo assim.`, 409);
    db.prepare('UPDATE caixas SET fechado_em = ?, fechado_por = ?, declarado = ?, obs = ? WHERE id = ?').run(new Date().toISOString(), String(usuario || '').slice(0, 60), JSON.stringify(decl), R.texto(b.obs, 200), c.id);
    return porId(l.id, c.id);
  }
  const historico = lojaId => db.prepare('SELECT * FROM caixas WHERE loja_id = ? ORDER BY id DESC LIMIT 60').all(lojaId).map(linha);

  // ---- envio aos administradores ----
  const textoFech = (l, d) => { const R2 = d.resumo, rs = c => 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
    return `🧾 Fechamento de caixa ${d.caixa} · ${l.nome}\nOperador: ${d.operador} · aberto ${new Date(d.abertura).toLocaleString('pt-BR', { timeZone: R.configDa(l).fuso })}${d.fechamento ? ' · fechado ' + new Date(d.fechamento).toLocaleString('pt-BR', { timeZone: R.configDa(l).fuso }) : ''}\n\n`
      + `Produtos: ${rs(R2.bruto)}\n${R2.acrescimos.filter(a => a.valor).map(a => `${a.nome}: ${rs(a.valor)}\n`).join('')}Descontos: ${rs(R2.descontos)}\nCancelados: ${rs(R2.cancelados)}\nSangrias: ${rs(R2.sangria)}\nTotal líquido: ${rs(R2.liquido)}\n\n`
      + `Conferência\n${d.formas.filter(f => f.calculado || f.informado).map(f => `${f.forma}: sistema ${rs(f.calculado)} · informado ${rs(f.informado || 0)} · dif. ${rs((f.informado || 0) - f.calculado)}`).join('\n')}\n`
      + `Diferença total: ${rs(d.formas.reduce((t, f) => t + ((f.informado || 0) - f.calculado), 0))}\n\n2Kclick · K'INFOR (85) 98765-3651`; };
  async function enviar(l, c, html, { apiTelegram, email } = {}) {
    const cfg = R.configDa(l).caixa, d = dados(l, c), texto = textoFech(l, d), feitos = [], erros = [], arquivo = `fechamento-caixa-${c.numero}.html`;
    const pagina = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Fechamento de caixa ${c.numero}</title><body style="margin:0;background:#eee"><div style="background:#fff;width:fit-content;margin:10px auto;padding:10px">${html || ''}</div></body></html>`;
    if (cfg.enviar.telegram && cfg.telegramToken && cfg.telegramChats) {
      const base = `${apiTelegram || 'https://api.telegram.org'}/bot${cfg.telegramToken}`;
      for (const chat of cfg.telegramChats.split(/[\s,;]+/).filter(Boolean)) {
        try {
          const r = await fetch(`${base}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: texto }), signal: AbortSignal.timeout(20000) });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).description || 'HTTP ' + r.status);
          if (html) { const fd = new FormData(); fd.append('chat_id', chat); fd.append('document', new Blob([pagina], { type: 'text/html' }), arquivo);
            const x = await fetch(`${base}/sendDocument`, { method: 'POST', body: fd, signal: AbortSignal.timeout(30000) }); if (!x.ok) throw new Error((await x.json().catch(() => ({}))).description || 'HTTP ' + x.status); }
          if (!feitos.includes('telegram')) feitos.push('telegram');
        } catch (e) { erros.push('Telegram: ' + e.message); }
      }
    }
    if (cfg.enviar.email && cfg.emails) {
      if (!email || !email.chave) erros.push('E-mail: a K\'INFOR ainda não ligou o envio de e-mail nesta instalação.');
      else try {
        const r = await fetch((email.api || 'https://api.brevo.com') + '/v3/smtp/email', { method: 'POST', headers: { 'api-key': email.chave, 'Content-Type': 'application/json' }, body: JSON.stringify({
          sender: { email: email.de, name: l.nome }, to: cfg.emails.split(/[\s,;]+/).filter(Boolean).map(e => ({ email: e })), subject: `FECHAMENTO DE CAIXA ${c.numero} - ${l.nome}`,
          htmlContent: `<pre style="font:14px Arial;white-space:pre-wrap">${texto.replace(/[&<>]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[x]))}</pre><p style="font:12px Arial;color:#666">Este é um e-mail automático. Favor não responder.</p>`,
          ...(html ? { attachment: [{ name: arquivo, content: Buffer.from(pagina).toString('base64') }] } : {}) }), signal: AbortSignal.timeout(20000) });
        if (r.status >= 300) throw new Error((await r.json().catch(() => ({}))).message || 'HTTP ' + r.status);
        feitos.push('email');
      } catch (e) { erros.push('E-mail: ' + e.message); }
    }
    if (erros.length) log(`Caixa ${l.slug} #${c.numero}: ${erros.join(' · ')}`);
    return { enviados: feitos, erros, texto, zaps: cfg.enviar.whatsapp ? cfg.zaps.split(/[\s,;]+/).map(z => z.replace(/\D/g, '')).filter(Boolean) : [] };
  }
  return { aberto, porId, abrir, movimento, fechar, dados, historico, enviar, textoFech };
}
module.exports = { criar };
