// 2Kclick — impressão térmica 80 mm (comanda do pedido e acerto do motoboy).
// Usa a impressão do navegador. Para sair sem a janela de confirmação, o computador do balcão abre o painel
// no Chrome com a opção --kiosk-printing (a K'INFOR configura na instalação).
'use strict';
const Impressao = (() => {
  const { esc, brl } = KC;
  const PREF = '2kclick.impressao';
  // modelo: 'atual' (o de sempre do 2Kclick) ou um dos modelos de cupom da 2kStore; cozinha: via sem preço para a produção.
  const PADRAO = { quando: 'nao', copias: 1, fonte: 'normal', adicionais: true, agrupar: false, modelo: 'atual', cozinha: false, modeloCozinha: 'grande', largura: 80, logo: true };
  const preferencias = () => { try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(PREF) || '{}') }; } catch { return { ...PADRAO }; } };
  const guardar = p => { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* ignora */ } };
  const dataHora = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fone = n => { const d = String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d; };
  const linha = (a, b) => `<div class="cp-l"><span>${a}</span><span>${b}</span></div>`;
  function trocoDe(p) {
    const m = /troco para R\$\s*([\d.,]+)/i.exec(p.pagamento || '');
    if (!m) return 0;
    const v = Math.round(parseFloat(m[1].replace(/\./g, '').replace(',', '.')) * 100);
    return v > p.total ? v - p.total : 0;
  }

  // Sem os adicionais, fica só a observação do cliente (ela é importante para a cozinha).
  const soObs = d => (String(d || '').split(' · ').find(x => x.startsWith('Obs.:')) || '');
  // Impressão agrupada: itens iguais (mesmo nome e mesmas escolhas) viram uma linha só.
  function agrupar(itens) {
    const m = new Map();
    itens.forEach(i => { const k = i.nome + '|' + (i.detalhe || ''); const a = m.get(k); if (a) { a.qtd += i.qtd; a.total += i.total; } else m.set(k, { ...i }); });
    return [...m.values()];
  }
  // Pedido do 2Kclick no formato de venda dos modelos da 2kStore (js/documentos.js).
  const lojaDoc = loja => ({ nome: loja.nome, razao: loja.nome, logo: loja.logo || '', fone: loja.whatsapp ? fone(loja.whatsapp) : '', endereco: (loja.config || {}).endereco || '', cidade: loja.cidade || '' });
  const vendaDe = (p, pr) => ({ numero: p.numero, data: p.criado, operador: '', vendedor: '', clienteNome: p.cliente, clienteDoc: p.cpf || '', obs: p.obs || '', desconto: p.desconto, total: p.total, troco: trocoDe(p),
    taxaEntrega: p.taxa || 0, taxaNome: p.tipo === 'mesa' ? 'Taxa de serviço' : 'Taxa de entrega', local: p.tipo === 'mesa' ? ((p.mesa?.tipo === 'comanda' ? 'COMANDA ' : 'MESA ') + (p.mesa?.numero || '')) : p.tipo === 'entrega' ? '' : 'RETIRADA NA LOJA', canal: p.tipo === 'entrega' ? 'delivery' : 'balcao', pagamentos: [{ forma: p.pagamento, valor: p.total }],
    entrega: p.tipo === 'entrega' ? { endereco: p.endereco, bairro: p.bairro, nome: p.cliente, tel1: fone(p.whatsapp), taxa: p.taxa, origem: '2Kclick', pedidoExterno: String(p.numero) } : null,
    itens: (pr.agrupar ? agrupar(p.itens) : p.itens).map(i => ({ codigo: i.codigo || '', descricao: i.nome, qtd: i.qtd, preco: Math.round(i.total / (i.qtd || 1)), sub: pr.adicionais ? String(i.detalhe || '').split(' · ').filter(x => x && !x.startsWith('Obs.:')) : [], obs: (soObs(i.detalhe) || '').replace(/^Obs\.:\s*/, '') })) });
  const ticketDe = p => ({ numero: p.numero, origem: p.tipo === 'entrega' ? 'ENTREGA' : p.tipo === 'mesa' ? ((p.mesa?.tipo === 'comanda' ? 'COMANDA ' : 'MESA ') + (p.mesa?.numero || '')) : 'RETIRADA', setor: 'COZINHA', cliente: p.cliente, atendente: '2Kclick', em: p.criado,
    itens: p.itens.map(i => ({ qtd: i.qtd, descricao: i.nome, sub: String(i.detalhe || '').split(' · ').filter(x => x && !x.startsWith('Obs.:')), obs: (soObs(i.detalhe) || '').replace(/^Obs\.:\s*/, '') })) });
  function ligarDocs(loja, pr) { if (typeof DOC === 'undefined') return false; DOC.loja = () => lojaDoc(loja); DOC.prefs = () => ({ cupom: pr.modelo, producao: pr.modeloCozinha, logoCupom: pr.logo, logoLoja: pr.logo, cupCodigo: false, cupAgrupar: false }); return true; }
  function comanda(loja, p, via, pr = preferencias()) {
    const larg = Number(pr.largura) === 58 ? 50 : 72, docs = (pr.modelo !== 'atual' || pr.cozinha) && ligarDocs(loja, pr);
    const cozinha = pr.cozinha && docs ? `<div class="cp-corte"></div>${producaoHtml(ticketDe(p), pr.modeloCozinha)}` : '';
    const estilo = docs ? `<style>${CSS_DOCUMENTOS}.cupom.m-${pr.modelo},.producao{width:${larg}mm}</style>` : '';
    if (pr.modelo !== 'atual' && docs) return estilo + cupomHtml(vendaDe(p, pr), { modelo: pr.modelo, rodape: via || '' }) + cozinha;
    return estilo + comandaAtual(loja, p, via, pr) + cozinha;
  }
  function comandaAtual(loja, p, via, pr) {
    const troco = trocoDe(p);
    const itens = (pr.agrupar ? agrupar(p.itens) : p.itens).map(i => ({ ...i, detalhe: pr.adicionais ? i.detalhe : soObs(i.detalhe) }));
    return `<div class="cupom ${pr.fonte === 'grande' ? 'cp-grande' : ''}">
      <div class="cp-c cp-g">${esc(loja.nome)}</div>
      ${via ? `<div class="cp-c">${esc(via)}</div>` : ''}
      <div class="cp-sep"></div>
      <div class="cp-c cp-gg">PEDIDO #${p.numero}</div>
      <div class="cp-c">${dataHora(p.criado)}</div>
      ${p.previsao ? `<div class="cp-c"><b>Previsão: ${new Date(p.previsao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b></div>` : ''}
      <div class="cp-c cp-inv">${p.tipo === 'entrega' ? 'ENTREGA' : p.tipo === 'mesa' ? esc(((p.mesa?.tipo === 'comanda' ? 'COMANDA ' : 'MESA ') + (p.mesa?.numero || '')).trim()) : 'RETIRADA NA LOJA'}</div>
      ${p.origem && p.origem !== 'cardapio' ? `<div class="cp-c">Origem: ${esc({ balcao: 'Balcão', whatsapp: 'WhatsApp', telefone: 'Telefone', mesa: 'Mesa', totem: 'Totem', outro: 'Outro' }[p.origem] || p.origem)}</div>` : ''}
      ${p.agendado ? `<div class="cp-c cp-inv">AGENDADO: ${new Date(p.agendado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>` : ''}
      <div class="cp-sep"></div>
      <div><b>Cliente:</b> ${esc(p.cliente)}</div>
      <div><b>Fone:</b> ${esc(fone(p.whatsapp))}</div>
      ${p.tipo === 'entrega' ? `<div><b>Endereço:</b> ${esc(p.endereco)}</div><div><b>Bairro:</b> ${esc(p.bairro)}</div>${p.entregador ? `<div><b>Motoboy:</b> ${esc(p.entregador)}</div>` : ''}` : ''}
      <div class="cp-sep"></div>
      ${itens.map(i => `<div class="cp-item">${linha(`<b>${i.qtd}x ${esc(i.nome)}</b>`, brl(i.total))}${i.detalhe ? `<div class="cp-det">${esc(i.detalhe)}</div>` : ''}</div>`).join('')}
      ${p.obs ? `<div class="cp-sep"></div><div><b>OBS.:</b> ${esc(p.obs)}</div>` : ''}
      <div class="cp-sep"></div>
      ${linha('Produtos', brl(p.subtotal))}
      ${p.tipo === 'entrega' ? linha('Taxa de entrega', brl(p.taxa)) : p.tipo === 'mesa' && p.taxa ? linha('Taxa de serviço', brl(p.taxa)) : ''}
      ${p.desconto ? linha(`Desconto${p.cupom ? ' (' + esc(p.cupom) + ')' : ''}${p.fidelidade ? ' (fidelidade)' : ''}`, '- ' + brl(p.desconto)) : ''}
      <div class="cp-g">${linha('TOTAL', brl(p.total))}</div>
      <div><b>Pagamento:</b> ${esc(p.pagamento)}</div>
      ${troco ? `<div class="cp-inv">LEVAR TROCO: ${brl(troco)}</div>` : ''}
      ${p.cpf ? `<div><b>CPF/CNPJ na nota:</b> ${esc(p.cpf)}</div>` : ''}
      <div class="cp-sep"></div>
      <div class="cp-c cp-p">Pedido pelo cardápio digital 2Kclick ${esc(KC.VERSAO)}<br>K'INFOR Sistema PDV · ${esc(KC.SUPORTE.telefone)} · www.kinfor.com.br</div>
    </div>`;
  }

  function acerto(loja, m, periodo) {
    return `<div class="cupom">
      <div class="cp-c cp-g">${esc(loja.nome)}</div>
      <div class="cp-c cp-gg">ACERTO DO MOTOBOY</div>
      <div class="cp-c">${esc(m.nome)} · ${esc(periodo)}</div>
      <div class="cp-sep"></div>
      ${m.entregas.filter(e => e.status === 'entregue').map(e => `${linha(`#${e.numero} ${esc(e.bairro)}`, brl(e.total))}<div class="cp-det">${esc(e.pagamento)}${e.acerto ? ' · já acertado' : ''}</div>`).join('')}
      <div class="cp-sep"></div>
      ${linha('Entregas concluídas', m.qtdEntregues)}
      ${m.emRota ? linha('Ainda em rota', m.emRota) : ''}
      ${linha('Dinheiro a devolver', brl(m.dinheiroAReceber))}
      ${m.trocoLevado ? linha('(troco que levou)', brl(m.trocoLevado)) : ''}
      <div class="cp-g">${linha('A pagar ao motoboy', brl(m.repasse))}</div>
      <div class="cp-p">${m.valorEntrega != null ? `${brl(m.valorEntrega)} por entrega` : 'Soma das taxas de entrega'}</div>
      <div class="cp-sep"></div>
      <br><div class="cp-c">______________________________</div><div class="cp-c">Assinatura do motoboy</div>
      <div class="cp-sep"></div>
      <div class="cp-c cp-p">2Kclick · K'INFOR ${esc(KC.SUPORTE.telefone)}</div>
    </div>`;
  }

  // Fechamento de caixa do dia (como o do B2Food): formas, valores, produtos, cancelamentos e estatísticas.
  const pct = n => String(n).replace('.', ',') + '%';
  function fechamento(loja, c, periodo) {
    const F = c.fechamento, E = F.estatisticas;
    const formas = Object.entries(c.formasConcluidos).sort((a, b) => b[1].total - a[1].total);
    return `<div class="cupom">
      <div class="cp-c cp-g">${esc(loja.nome)}</div>
      <div class="cp-c cp-gg">FECHAMENTO DE CAIXA</div>
      <div class="cp-c">${esc(periodo)} · impresso ${dataHora(new Date().toISOString())}</div>
      <div class="cp-sep"></div>
      <div class="cp-c"><b>FORMAS DE PAGAMENTO</b></div>
      ${formas.map(([f, v]) => linha(`${esc(f)} (${v.qtd})`, brl(v.total))).join('') || '<div>Nenhum pedido concluído</div>'}
      <div class="cp-sep"></div>
      <div class="cp-c"><b>VALORES</b></div>
      ${linha('Produtos', brl(F.subtotal))}${linha('Taxas de entrega', brl(F.taxas))}${linha('Descontos', '- ' + brl(F.descontos))}
      <div class="cp-g">${linha('TOTAL', brl(c.totalConcluidos))}</div>
      <div class="cp-sep"></div>
      <div class="cp-c"><b>PRODUTOS</b></div>
      ${F.produtos.map(x => linha(`${x.qtd}x ${esc(x.nome)}`, brl(x.total))).join('') || '<div>Nenhum</div>'}
      <div class="cp-sep"></div>
      <div class="cp-c"><b>POR ORIGEM</b></div>
      ${Object.entries(F.porOrigem || {}).map(([o, v]) => linha(`${esc({ cardapio: 'Cardápio digital', balcao: 'Balcão', whatsapp: 'WhatsApp', telefone: 'Telefone', mesa: 'Mesa', totem: 'Totem', outro: 'Outro' }[o] || o)} (${v.qtd})`, brl(v.total))).join('') || '<div>Nenhum</div>'}
      <div class="cp-sep"></div>
      <div class="cp-c"><b>CANCELAMENTOS</b></div>
      ${F.cancelados.lista.map(x => `${linha(`#${x.numero} ${esc(x.cliente)}`, brl(x.total))}${x.motivo ? `<div class="cp-det">${esc(x.motivo)}</div>` : ''}`).join('') || '<div>Nenhum</div>'}
      ${linha('Total cancelado', `${F.cancelados.qtd} · ${brl(F.cancelados.total)}`)}
      <div class="cp-sep"></div>
      <div class="cp-c"><b>ESTATÍSTICAS</b></div>
      ${linha('Pedidos recebidos', E.recebidos)}${linha('Efetivados', `${E.efetivados} (${pct(E.pctEfetivados)})`)}${linha('Cancelados', `${E.cancelados} (${pct(E.pctCancelados)})`)}
      ${E.andamento ? linha('Em andamento', E.andamento) : ''}${linha('Ticket médio', brl(E.ticketMedio))}${linha('Entregas / retiradas', `${E.entregas} / ${E.retiradas}`)}
      <div class="cp-sep"></div>
      <br><div class="cp-c">______________________________</div><div class="cp-c">Conferido por</div>
      <div class="cp-sep"></div>
      <div class="cp-c cp-p">2Kclick · cardápio digital K'INFOR<br>PDV, NFC-e e TEF: 2KPDV · ${esc(KC.SUPORTE.telefone)}</div>
    </div>`;
  }

  // Monta a área de impressão e chama a impressão do navegador.
  function imprimir(html, copias = 1) {
    let area = document.getElementById('area-impressao');
    if (!area) { area = document.createElement('div'); area.id = 'area-impressao'; document.body.append(area); }
    area.innerHTML = Array.from({ length: Math.max(1, Math.min(3, copias)) }, () => html).join('<div class="cp-corte"></div>');
    document.body.classList.add('imprimindo');
    const fim = () => { document.body.classList.remove('imprimindo'); window.removeEventListener('afterprint', fim); };
    window.addEventListener('afterprint', fim);
    setTimeout(() => { window.print(); setTimeout(fim, 1000); }, 50);
  }

  return { preferencias, guardar, comanda, acerto, fechamento, imprimir, trocoDe, agrupar };
})();
