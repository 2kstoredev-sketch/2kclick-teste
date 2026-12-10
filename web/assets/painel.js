// 2Kclick — painel do lojista ligado ao servidor: pedidos em tempo real, cardápio, loja, relatórios e conta.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  KC.aparencia();
  const app = $('#app');
  const lojaParam = KC.param('loja'); // a revenda entra informando a loja
  const q = lojaParam ? '?loja=' + encodeURIComponent(lojaParam) : '';
  let loja = null, pedidos = [], eu = null, entregadores = [], chamados = [];
  let aba = location.hash.slice(1) || 'pedidos';
  $('#marca').innerHTML = KC.marca('Painel do lojista', '/painel' + q);

  const COLUNAS = [{ id: 'novo', nome: 'Novos' }, { id: 'preparo', nome: 'Em preparo' }, { id: 'saida', nome: 'Pronto ou saiu' },
    { id: 'entregue', nome: 'Concluídos' }, { id: 'cancelado', nome: 'Recusados' }];
  const colunaDe = s => (s === 'pronto' || s === 'saiu') ? 'saida' : s;
  const proximo = p => ({ novo: ['preparo', 'Aceitar e preparar'], preparo: p.tipo === 'entrega' ? ['saiu', 'Saiu para entrega'] : p.tipo === 'mesa' ? ['pronto', 'Pronto'] : ['pronto', 'Pronto para retirar'],
    saiu: ['entregue', 'Concluir'], pronto: ['entregue', p.tipo === 'mesa' ? 'Servido' : 'Concluir'] }[p.status]);
  const nomeMesaP = p => p.mesa ? `${p.mesa.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${p.mesa.numero}` : 'Mesa';
  const STATUS_TXT = { novo: 'recebido', preparo: 'em preparo', saiu: 'saiu para entrega', pronto: 'pronto para retirar', entregue: 'concluído', cancelado: 'recusado' };
  const linkLoja = () => `/loja/${loja.slug}`;
  // PDV online: a própria vitrine em modo balcão (tamanhos, meio a meio e adicionais prontos), lançando direto no painel e no caixa.
  const linkBalcao = () => `/loja/${loja.slug}?balcao=1${lojaParam ? '&loja=' + encodeURIComponent(lojaParam) : ''}`;
  const ORIGEM_TXT = { balcao: 'Balcão', whatsapp: 'WhatsApp', telefone: 'Telefone', mesa: 'Mesa', totem: 'Totem', outro: 'Outro', cardapio: 'Cardápio digital' };

  // ---------- Topo ----------
  function cabecalho() {
    return `<div class="linha" style="margin-bottom:18px">
      <div><h1 class="titulo">${esc(loja.nome)}</h1><p class="sub" style="margin:0">${esc(loja.segmento)} · ${esc(loja.cidade)} · <span id="estadoLoja" class="etiqueta ${loja.aberta ? 'st-ativa' : 'st-cancelada'}">${loja.aberta ? 'Aberta' : 'Fechada'}</span>${loja.config.horarioAuto ? ` <span class="sub" style="margin:0;font-size:12px">horário automático · ${esc(loja.horarioHoje)}</span>` : ''}${loja.config.aceiteAuto ? ' <span class="etiqueta st-ativa" style="font-size:11px">aceite automático</span>' : ''}
        ${eu.papel === 'revenda' ? ' · <a href="revenda.html">voltar à revenda</a>' : ''}</p></div>
      <span class="espaco"></span>
      ${loja.aberta ? (loja.pausada ? `<button class="btn" id="fimPausa">${icone('relogio')} Pausada até ${KC.hora(loja.config.pausaAte)} · voltar agora</button>` : `<select class="btn" id="pausar" aria-label="Pausar pedidos"><option value="">Pausar pedidos…</option><option value="15">por 15 min</option><option value="30">por 30 min</option><option value="60">por 1 hora</option></select>`) : ''}
      <button class="btn" id="abrirFechar">${loja.aberta ? 'Fechar agora' : 'Abrir agora'}</button>
      <a class="btn prim" href="${linkLoja()}" target="_blank" rel="noopener">${icone('olho')} Ver minha loja</a>
    </div>
    ${loja.problemas && loja.problemas.length ? `<details class="cartao aviso-corrigir" style="border-color:#8a6d1f;margin-bottom:16px;padding:10px 14px" ${celular() ? '' : 'open'}><summary>${loja.problemas.length} ponto(s) para a loja funcionar bem</summary><ul class="problemas">${loja.problemas.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}`;
  }

  function desenhar() {
    if (!loja) return;
    $$('#abas button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
    // Aba Agenda: lojas de serviço (barbearia, salão, estética, studios) ou quem já ligou a agenda.
    const temAgenda = /barbearia|sal[aã]o|est[eé]tica|tatuagem|c[ií]lios|manicure|studio/i.test(loja.segmento || '') || !!(loja.config.agenda || {}).ativo;
    $('#abas [data-aba="agenda"]').hidden = !temAgenda;
    KC.painelCtx = { q, loja: () => loja, eu: () => eu, desenhar: () => desenhar(), aba: () => aba };
    const corpo = { visao: () => KC.telaVisao(), agenda: () => KC.telaAgenda(), pedidos: telaPedidos, cardapio: telaCardapio, loja: telaLoja, caixa: telaCaixa, relatorios: telaRelatorios, integracoes: telaIntegracoes, conta: telaConta }[aba] || telaPedidos;
    app.innerHTML = cabecalho() + corpo() + KC.rodape();
    $('#abrirFechar').onclick = KC.tentar(async () => {
      loja = await KC.api('PATCH', '/api/painel/loja' + q, { aberta: !loja.aberta });
      KC.aviso((loja.aberta ? 'Loja aberta para pedidos.' : 'Loja fechada. A vitrine avisa o cliente.') + (loja.config.horarioAuto ? ' Vale até a próxima virada do horário automático.' : '')); desenhar();
    });
    const pz = $('#pausar'), fp = $('#fimPausa');
    if (pz) pz.onchange = KC.tentar(async () => { if (!pz.value) return; loja = await KC.api('POST', '/api/painel/pausa' + q, { minutos: +pz.value }); KC.aviso(`Pedidos pausados até ${KC.hora(loja.config.pausaAte)}. A loja volta sozinha.`); desenhar(); });
    if (fp) fp.onclick = KC.tentar(async () => { loja = await KC.api('POST', '/api/painel/pausa' + q, { minutos: 0 }); KC.aviso('A loja voltou a receber pedidos.'); desenhar(); });
    ({ visao: () => KC.ligarVisao(), agenda: () => KC.ligarAgenda(), pedidos: ligarPedidos, cardapio: ligarCardapio, loja: ligarLoja, caixa: ligarCaixa, relatorios: ligarRelatorios, integracoes: ligarIntegracoes, conta: ligarConta })[aba]?.();
  }

  // ---------- Pedidos ----------
  // No celular as colunas viram abas: uma lista por vez, com botões grandes.
  const celular = () => matchMedia('(max-width: 760px)').matches;
  let colunaCel = null;
  // Chamados das mesas (QR Code): garçom e conta, com o botão Atender.
  const desde = iso => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'agora' : `há ${m} min`; };
  const nomeChamado = c => `${c.mesa.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${c.mesa.numero}`;
  function faixaChamados() {
    const abertos = chamados.filter(c => !c.atendido);
    if (!abertos.length) return '';
    const mudo = prefsSom().chamado === 'desligado';
    return `<div class="chamados-faixa"><h4 style="display:flex;align-items:center;gap:8px">🔔 Chamados das mesas (${abertos.length})<span class="espaco" style="flex:1"></span>
      <button type="button" class="btn peq" id="somFaixa" title="Som do chamado neste aparelho (escolha o som em Conta › Sons do painel)">${mudo ? '🔕 Sem som' : '🔔 Com som'}</button></h4>${abertos.map(c => `<div class="chamado-l novo"><b>${esc(nomeChamado(c))}</b>
      <span>${c.tipo === 'conta' ? `🧾 pediu a conta${c.pagamento ? ' · ' + esc(c.pagamento) : ''}${c.pessoas > 1 ? ` · dividir em ${c.pessoas}` : ''}${c.conta && c.conta.total ? ` · ${brl(c.conta.total)} pelo celular` : ''}` : '🙋 chamou o garçom'}${c.obs ? ' · ' + esc(c.obs) : ''}</span>
      <span class="sub">${desde(c.criado)}</span><span class="espaco"></span><button class="btn prim peq" data-atender="${c.id}">${icone('check')} Atender</button></div>`).join('')}</div>`;
  }
  function telaPedidos() {
    if (celular()) {
      const conta = id => pedidos.filter(p => colunaDe(p.status) === id).length;
      if (!colunaCel) colunaCel = conta('novo') ? 'novo' : conta('preparo') ? 'preparo' : conta('saida') ? 'saida' : 'novo';
      const ps = pedidos.filter(p => colunaDe(p.status) === colunaCel).slice(0, ['entregue', 'cancelado'].includes(colunaCel) ? 30 : 200);
      return `${faixaChamados()}${pedirAvisos()}<a class="btn prim" style="width:100%;justify-content:center;margin-bottom:10px" href="${linkBalcao()}" target="_blank" rel="noopener">${icone('mais')} Lançar pedido</a><div class="abas-pedidos" role="tablist">${COLUNAS.map(c => `<button role="tab" data-col="${c.id}" class="${c.id === colunaCel ? 'sel' : ''} ${c.id === 'novo' && conta('novo') ? 'tem-novo' : ''}">${c.nome}<b>${conta(c.id)}</b></button>`).join('')}</div>
        <div class="lista-pedidos">${ps.map(cartaoPedido).join('') || `<p class="sub" style="text-align:center;padding:24px 0">${colunaCel === 'novo' ? 'Nenhum pedido novo. Quando chegar, toca o aviso e aparece aqui.' : 'Nenhum pedido aqui.'}</p>`}</div>`;
    }
    return `${faixaChamados()}${pedirAvisos()}<div class="linha" style="margin-bottom:10px"><a class="btn prim" href="${linkBalcao()}" target="_blank" rel="noopener">${icone('mais')} Lançar pedido (balcão, WhatsApp, telefone)</a><p class="sub" style="margin:0">Os pedidos chegam aqui na hora, com aviso sonoro.</p><span class="espaco"></span>${LEGENDA}</div>
      <div class="quadro">${COLUNAS.map(c => {
        const ps = pedidos.filter(p => colunaDe(p.status) === c.id).slice(0, c.id === 'entregue' || c.id === 'cancelado' ? 15 : 100);
        return `<section class="coluna"><h3>${c.nome}<span>${pedidos.filter(p => colunaDe(p.status) === c.id).length}</span></h3>${ps.map(cartaoPedido).join('') || '<p class="sub" style="font-size:13px;margin:4px">Nenhum.</p>'}</section>`;
      }).join('')}</div>`;
  }
  // Tempo desde o pedido com as mesmas cores da tela de delivery do KStore: até 15 min cinza, 15 a 30 verde, 30 a 45 amarelo, acima de 45 vermelho.
  const ABERTOS = ['novo', 'preparo', 'saiu', 'pronto'];
  const faixa = m => m <= 15 ? 'f-ok' : m <= 30 ? 'f-atencao' : m <= 45 ? 'f-alerta' : 'f-atraso';
  const LEGENDA = '<span class="legenda-tempo"><i class="f-ok"></i>até 15 min<i class="f-atencao"></i>15 a 30<i class="f-alerta"></i>30 a 45<i class="f-atraso"></i>acima de 45<i class="f-agendado"></i>agendado</span>';
  // Agendado com mais de 1 hora pela frente: fica azul (como "Retirada" na legenda do KStore) até chegar perto da hora.
  const agendadoLonge = p => p.agendado && Date.parse(p.agendado) - Date.now() > 3600000;
  const classeTempo = p => !ABERTOS.includes(p.status) ? '' : agendadoLonge(p) ? 'f-agendado' : faixa(KC.minutos(p.criado));
  function tempoDoPedido(p) {
    const m = KC.minutos(p.criado);
    if (!ABERTOS.includes(p.status)) return `<span class="sub" style="margin:0">${KC.dataHora(p.criado)}</span>`;
    if (agendadoLonge(p)) return `<span class="tempo f-agendado">agendado ${KC.dataHora(p.agendado)}</span>`;
    const atraso = p.previsao ? Math.round((Date.now() - new Date(p.previsao)) / 60000) : 0;
    return `<span class="tempo ${faixa(m)}">${m < 120 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'}</span>
      ${p.previsao ? `<span class="sub prev ${atraso > 0 ? 'atrasado' : ''}" style="margin:0;font-size:12px">${atraso > 0 ? `atrasado ${atraso} min` : `previsão ${KC.hora(p.previsao)}`}</span>` : ''}`;
  }
  // A cada 30 s atualiza só os tempos, sem redesenhar a tela.
  setInterval(() => {
    if (aba !== 'pedidos') return;
    $$('[data-tempo]').forEach(el => {
      const p = pedidos.find(x => x.numero === +el.dataset.tempo);
      if (!p) return;
      el.innerHTML = tempoDoPedido(p);
      const art = el.closest('.pedido');
      ['f-ok', 'f-atencao', 'f-alerta', 'f-atraso', 'f-agendado'].forEach(c => art.classList.toggle(c, c === classeTempo(p)));
    });
  }, 30000);
  function cartaoPedido(p) {
    const prox = proximo(p);
    const msg = `Olá, ${p.cliente}! Seu pedido nº ${p.numero} está ${STATUS_TXT[p.status]}.`;
    return `<article class="pedido ${p.status === 'novo' ? 'novo' : ''} ${classeTempo(p)}">
      <div class="linha" style="justify-content:space-between"><b>#${p.numero} · ${esc(p.cliente)}</b><span class="linha tempo-linha" style="gap:6px" data-tempo="${p.numero}">${tempoDoPedido(p)}</span></div>
      <div class="sub" style="margin:2px 0 0">${p.tipo === 'entrega' ? 'Entrega · ' + esc(p.bairro) + '<br>' + esc(p.endereco) : p.tipo === 'mesa' ? '<b>' + esc(nomeMesaP(p)) + '</b> · pedido pelo QR Code' : 'Retirada'} · ${esc(p.pagamento)}</div>
      ${p.origem && p.origem !== 'cardapio' ? `<span class="etiqueta st-ativa" style="margin:2px 0;font-size:11px">${esc(ORIGEM_TXT[p.origem] || p.origem)}${p.origem === 'totem' ? ' · autoatendimento' : ' · lançado na loja'}</span>` : ''}
      ${p.revisar !== null && p.revisar !== undefined ? `<div class="alerta-revisar">⚠ Cliente marcado: ${esc(p.revisar)}. Confira antes de aceitar.</div>` : ''}
      ${p.agendado ? `<div class="etiqueta st-implantacao" style="margin:4px 0">${icone('relogio', 'mini-ic')} Agendado para ${KC.dataHora(p.agendado)}</div>` : ''}
      <ul>${p.itens.map(i => `<li>${i.qtd}× ${esc(i.nome)}${i.detalhe ? `<br><small>${esc(i.detalhe)}</small>` : ''}</li>`).join('')}</ul>
      ${p.obs ? `<div class="obs-pedido"><b>Obs.:</b> ${esc(p.obs)}</div>` : ''}
      ${p.cpf || p.fidelidade || p.nota ? `<div class="sub" style="margin:2px 0;font-size:12px">${[p.cpf ? 'CPF/CNPJ na nota: ' + esc(p.cpf) : '', p.fidelidade ? '★ desconto da fidelidade' : '', p.nota ? `avaliação ${'★'.repeat(p.nota)}${p.comentario ? ' · “' + esc(p.comentario) + '”' : ''}` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      ${p.tipo === 'entrega' && ['preparo', 'saiu'].includes(p.status) ? `<div class="linha" style="gap:6px;margin:4px 0">${p.entregador ? `<span class="sub" style="margin:0">Motoboy: <b style="color:#fff">${esc(p.entregador)}</b></span>` : ''}
        <button class="btn peq" data-motoboy="${p.numero}">${p.entregador ? 'Trocar' : 'Escolher motoboy'}</button><button class="btn peq" data-linkent="${p.numero}" title="Link para o motoboy iniciar a entrega e o cliente ver a moto ao vivo">${icone('link')} Link do motoboy</button></div>` : ''}
      ${avisosDoPedido(p)}
      <div class="rodape-p"><b>${brl(p.total)}</b>
        <span class="linha" style="gap:6px"><button class="btn peq" data-bloquear="${p.numero}" title="Bloquear este cliente (trote, calote)">⛔</button><button class="btn peq" data-imprimir="${p.numero}" title="Imprimir comanda">${icone('impressora')}</button>
        <a class="btn peq" title="Avisar o cliente no WhatsApp" href="https://wa.me/55${esc(p.whatsapp)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${icone('zap')}</a></span></div>
      ${p.status === 'cancelado' && p.motivo ? `<div class="sub" style="margin:4px 0 0;font-size:12px">Motivo: ${esc(p.motivo)}</div>` : ''}
      ${prox ? `<div class="linha" style="margin-top:8px;gap:6px"><button class="btn prim peq" data-avancar="${p.numero}">${prox[1]}</button>${['novo', 'preparo'].includes(p.status) ? `<button class="btn perigo peq" data-recusar="${p.numero}">${p.status === 'novo' ? 'Recusar' : 'Cancelar'}</button>` : ''}</div>` : ''}
    </article>`;
  }
  // Situação do último aviso de WhatsApp para o cliente e para o motoboy.
  const SIT = { enviado: ['✓', 'enviado', 'var(--ok)'], pendente: ['…', 'enviando', 'var(--suave)'], falhou: ['!', 'não enviado', 'var(--erro)'], manual: ['→', 'toque para enviar', 'var(--aviso)'] };
  function avisosDoPedido(p) {
    const ultimo = para => [...(p.avisos || [])].reverse().find(a => a.para === para);
    return ['cliente', 'entregador'].map(para => {
      const a = ultimo(para);
      if (!a) return '';
      const [simb, txt, cor] = SIT[a.situacao];
      const nome = para === 'cliente' ? 'Cliente' : 'Motoboy';
      return ['manual', 'falhou'].includes(a.situacao)
        ? `<a class="btn peq" style="margin:2px 6px 2px 0;border-color:${cor}" href="${esc(a.link)}" target="_blank" rel="noopener" title="${esc(a.erro || 'Abre o WhatsApp com a mensagem pronta')}">${icone('zap')} ${nome}: ${txt}</a>`
        : `<span class="sub" style="display:inline-block;margin:2px 10px 2px 0;font-size:12px;color:${cor}">${icone('zap', 'mini-ic')} ${nome} ${simb} ${txt}</span>`;
    }).join('');
  }
  async function mudarStatus(numero, status, entregador, motivo) {
    const p = await KC.api('POST', `/api/painel/pedidos/${numero}/status${q}`, { status, ...(entregador ? { entregador } : {}), ...(motivo ? { motivo } : {}) });
    atualizarPedido(p); desenhar();
    if (status === 'preparo' && Impressao.preferencias().quando === 'aceitar') imprimirPedido(p);
  }
  // Escolher o motoboy: ao sair para entrega ou para trocar depois. O motoboy recebe o aviso no WhatsApp.
  function escolherMotoboy(p, aoEscolher) {
    if (!entregadores.length) {
      KC.janela(`<h2>Nenhum motoboy cadastrado</h2><p>Cadastre os motoboys em <b>Minha loja</b> para avisá-los pelo WhatsApp com o endereço, o mapa e o contato do cliente.</p>
        <div class="linha"><span class="espaco"></span>${p.status === 'preparo' ? '<button class="btn" id="semMotoboy">Sair sem motoboy</button>' : ''}<a class="btn prim" href="#loja">Cadastrar motoboy</a></div>`, (j, fechar) => {
        const b = $('#semMotoboy', j); if (b) b.onclick = KC.tentar(async () => { await aoEscolher(null); fechar(); });
        $('a.btn', j).onclick = fechar;
      });
      return;
    }
    KC.janela(`<h2>Motoboy do pedido #${p.numero}</h2><p class="sub">${esc(p.bairro)} · ${esc(p.endereco)}</p>
      ${entregadores.map(e => `<label class="item-linha" style="grid-template-columns:auto 1fr;cursor:pointer"><input type="radio" name="ent" value="${e.id}" ${p.entregador === e.nome ? 'checked' : ''}><span><b>${esc(e.nome)}</b> <span class="sub">${esc(e.whatsapp)}</span></span></label>`).join('')}
      <p class="sub" style="font-size:13px">${loja.whatsappApi ? 'O motoboy recebe no WhatsApp o endereço, o link do mapa, os itens, o valor a receber e o contato do cliente.' : 'Depois de escolher, toque no botão "Motoboy" do pedido para mandar a mensagem pronta no WhatsApp.'}</p>
      <div class="linha"><span class="espaco"></span>${p.status === 'preparo' ? '<button class="btn" id="semMotoboy">Sair sem motoboy</button>' : '<button class="btn" data-fechar>Cancelar</button>'}<button class="btn prim" id="ok">Confirmar</button></div>`, (j, fechar) => {
      $('#ok', j).onclick = KC.tentar(async () => {
        const sel = $('input[name=ent]:checked', j);
        if (!sel) { KC.aviso('Escolha o motoboy.'); return; }
        await aoEscolher(+sel.value); fechar();
      });
      const b = $('#semMotoboy', j); if (b) b.onclick = KC.tentar(async () => { await aoEscolher(null); fechar(); });
    });
  }
  const imprimirPedido = p => { const pr = Impressao.preferencias(); Impressao.imprimir(Impressao.comanda(loja, p), pr.copias); };
  // Bloquear cliente: "bloquear" impede novos pedidos; "revisar" deixa pedir, mas nunca entra no aceite automático e aparece com aviso.
  const MOTIVOS_BLOQ = ['Pedido trote', 'Não pagou (calote)', 'Endereço falso', 'Cliente agressivo', 'Outro motivo'];
  function bloquearCliente(dados, aoSalvar) {
    KC.janela(`<h2>Bloquear cliente</h2>
      ${dados.whatsapp ? `<p><b>${esc(dados.nome || 'Cliente')}</b> · ${esc(dados.whatsapp)}</p>` : `<label class="campo">WhatsApp do cliente (com DDD)<input id="bqZap" inputmode="tel"></label><br><label class="campo">Nome (opcional)<input id="bqNome" maxlength="60"></label><br>`}
      <label class="item-linha" style="grid-template-columns:auto 1fr;cursor:pointer"><input type="radio" name="bqModo" value="bloquear" checked><span><b>Bloquear</b><br><span class="sub">Não consegue mais fazer pedido nesta loja. Ele vê só "fale com a loja pelo WhatsApp".</span></span></label>
      <label class="item-linha" style="grid-template-columns:auto 1fr;cursor:pointer"><input type="radio" name="bqModo" value="revisar"><span><b>Só revisar</b><br><span class="sub">Pode pedir, mas o pedido nunca é aceito automático e chega com aviso para conferir.</span></span></label>
      <label class="campo">Motivo<select id="bqMotivo">${MOTIVOS_BLOQ.map(m => `<option>${m}</option>`).join('')}</select></label><br>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn perigo" id="bqOk">Salvar</button></div>`, (j, fechar) => {
      $('#bqOk', j).onclick = KC.tentar(async () => {
        loja = await KC.api('POST', '/api/painel/bloqueios' + q, { whatsapp: dados.whatsapp || $('#bqZap', j).value, nome: dados.nome || ($('#bqNome', j) || {}).value || '',
          motivo: $('#bqMotivo', j).value, modo: $('input[name=bqModo]:checked', j).value });
        fechar(); KC.aviso('Cliente salvo na lista. Veja em Minha loja › Clientes bloqueados.');
        if (aoSalvar) await aoSalvar();
      });
    });
  }
  function ligarPedidos() {
    const sf = $('#somFaixa');
    if (sf) sf.onclick = () => { const p = prefsSom(), mudo = p.chamado === 'desligado';
      guardarSom({ chamado: mudo ? (p.ultimoChamado || 'campainha') : 'desligado', ultimoChamado: mudo ? p.ultimoChamado : p.chamado });
      KC.aviso(mudo ? 'Som do chamado ligado neste aparelho.' : 'Chamado sem som neste aparelho. O aviso continua na tela.'); if (mudo) somChamado(); desenhar(); };
    $$('[data-atender]').forEach(b => b.onclick = KC.tentar(async () => {
      b.disabled = true;
      try { await KC.api('POST', `/api/painel/chamados/${b.dataset.atender}/atender${q}`); } catch (e) { if (e.status !== 409) throw e; }
      const c = chamados.find(x => x.id === +b.dataset.atender); if (c) c.atendido = new Date().toISOString();
      KC.aviso('Chamado atendido. O cliente vê na tela da mesa.'); desenhar();
    }));
    $$('[data-bloquear]').forEach(b => b.onclick = () => {
      const p = pedidos.find(x => x.numero === +b.dataset.bloquear);
      bloquearCliente({ whatsapp: p.whatsapp, nome: p.cliente }, async () => { pedidos = await KC.api('GET', '/api/painel/pedidos' + q); desenhar(); });
    });
    $$('[data-imprimir]').forEach(b => b.onclick = () => imprimirPedido(pedidos.find(x => x.numero === +b.dataset.imprimir)));
    $$('[data-col]').forEach(b => b.onclick = () => { colunaCel = b.dataset.col; desenhar(); });
    $$('[data-avancar]').forEach(b => b.onclick = KC.tentar(async () => {
      const p = pedidos.find(x => x.numero === +b.dataset.avancar), novo = proximo(p)[0];
      if (novo === 'saiu' && !p.entregador) { escolherMotoboy(p, ent => mudarStatus(p.numero, 'saiu', ent)); return; }
      b.disabled = true;
      await mudarStatus(p.numero, novo);
    }));
    $$('[data-linkent]').forEach(b => b.onclick = KC.tentar(async () => {
      const p = pedidos.find(x => x.numero === +b.dataset.linkent), r = await KC.api('POST', `/api/painel/pedidos/${p.numero}/link-entrega${q}`, {});
      KC.janela(`<h2>Link do motoboy · pedido #${p.numero}</h2><p class="sub">O motoboy abre no celular, toca em <b>Iniciar entrega</b> e o cliente passa a ver a moto chegando. Com o WhatsApp oficial ligado, o link já vai junto da mensagem da entrega.</p>
        <input class="busca" id="lkEnt" readonly value="${esc(r.link)}" style="width:100%">
        <div class="linha" style="margin-top:12px;gap:8px"><button class="btn" id="lkNovo" title="Use se o link foi parar com a pessoa errada">Gerar outro link</button><span class="espaco"></span><button class="btn" id="lkCopiar">Copiar</button>
        <a class="btn prim" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Entrega nº ${p.numero} · ${p.cliente}\n${p.endereco || ''} · ${p.bairro || ''}\nIniciar a entrega: ${r.link}`)}">${icone('zap')} Enviar no WhatsApp</a></div>`, (j, fechar) => {
        $('#lkCopiar', j).onclick = () => KC.copiar(r.link, 'Link copiado.');
        $('#lkNovo', j).onclick = KC.tentar(async () => { const n = await KC.api('POST', `/api/painel/pedidos/${p.numero}/link-entrega${q}`, { novo: true }); $('#lkEnt', j).value = n.link; r.link = n.link; KC.aviso('Link novo gerado. O antigo parou de funcionar.'); });
      });
    }));
    $$('[data-motoboy]').forEach(b => b.onclick = () => {
      const p = pedidos.find(x => x.numero === +b.dataset.motoboy);
      escolherMotoboy(p, async ent => {
        if (!ent) return;
        atualizarPedido(await KC.api('POST', `/api/painel/pedidos/${p.numero}/entregador${q}`, { entregador: ent }));
        KC.aviso('Motoboy definido.'); desenhar();
      });
    });
    $$('[data-recusar]').forEach(b => b.onclick = () => {
      const numero = +b.dataset.recusar, aceito = pedidos.find(x => x.numero === numero).status !== 'novo';
      KC.janela(`<h2>${aceito ? 'Cancelar' : 'Recusar'} o pedido #${numero}?</h2><p>O cliente vê o aviso na tela de acompanhamento e no WhatsApp. Isso não pode ser desfeito.</p>
        <label class="campo">Motivo (sai no fechamento do caixa)<select id="motivo">${MOTIVOS.map(m => `<option>${m}</option>`).join('')}</select></label><br>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn perigo" id="sim">Sim, ${aceito ? 'cancelar' : 'recusar'}</button></div>`, (j, fechar) => {
        $('#sim', j).onclick = KC.tentar(async () => { await mudarStatus(numero, 'cancelado', null, $('#motivo', j).value); fechar(); });
      });
    });
  }
  const MOTIVOS = ['Item em falta', 'Sem motoboy no momento', 'Fora da área de entrega', 'Loja fechando', 'Cliente pediu para cancelar', 'Pedido duplicado ou de teste', 'Pagamento não confirmado', 'Outro motivo'];
  function atualizarPedido(p) {
    const i = pedidos.findIndex(x => x.numero === p.numero);
    if (i >= 0) pedidos[i] = p; else pedidos.unshift(p);
  }

  // Aviso sonoro (sem arquivo de áudio). Navegadores só liberam som depois de um clique na página.
  // Cada aparelho escolhe o som do pedido novo e o do chamado da mesa (ou sem som), o volume e se o chamado repete até alguém atender.
  let audio;
  const SONS = [['bip', 'Bip'], ['campainha', 'Campainha'], ['sino', 'Sino'], ['dingdong', 'Ding-dong'], ['alerta', 'Alerta forte'], ['desligado', 'Sem som']];
  const CH_SONS = '2kclick.sons';
  function prefsSom() {
    let p = {}; try { p = JSON.parse(localStorage.getItem(CH_SONS) || '{}'); } catch { p = {}; }
    const ok = v => SONS.some(x => x[0] === v);
    return { pedido: ok(p.pedido) ? p.pedido : 'bip', chamado: ok(p.chamado) ? p.chamado : 'campainha', volume: Number.isFinite(p.volume) ? Math.max(5, Math.min(100, p.volume)) : 80, repetir: p.repetir !== false,
      ultimoChamado: ok(p.ultimoChamado) && p.ultimoChamado !== 'desligado' ? p.ultimoChamado : 'campainha' };
  }
  const guardarSom = p => { try { localStorage.setItem(CH_SONS, JSON.stringify({ ...prefsSom(), ...p })); } catch { /* sem armazenamento */ } };
  function tocarSom(nome, volume = prefsSom().volume) {
    if (!nome || nome === 'desligado') return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const agora = audio.currentTime, vol = .32 * volume / 100;
      const nota = (freq, ini, dur, tipo = 'sine', ganho = 1) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = tipo; o.frequency.value = freq;
        g.gain.setValueAtTime(.0001, agora + ini); g.gain.exponentialRampToValueAtTime(vol * ganho, agora + ini + .01); g.gain.exponentialRampToValueAtTime(.0001, agora + ini + dur);
        o.connect(g); g.connect(audio.destination); o.start(agora + ini); o.stop(agora + ini + dur + .02);
      };
      if (nome === 'bip') [0, .18, .36].forEach(t => nota(880, t, .15));
      if (nome === 'campainha') [0, .7].forEach(b => { for (let k = 0; k < 14; k++) nota(k % 2 ? 1318 : 1046, b + k * .035, .06, 'triangle', .9); });
      if (nome === 'sino') [[1047, 0], [1319, .22], [1568, .44]].forEach(([f, t]) => { nota(f, t, 1.3); nota(f * 2.01, t, .6, 'sine', .25); });
      if (nome === 'dingdong') { nota(659, 0, 1.1, 'triangle'); nota(1318, 0, .5, 'sine', .2); nota(523, .5, 1.4, 'triangle'); nota(1046, .5, .6, 'sine', .2); }
      if (nome === 'alerta') for (let k = 0; k < 6; k++) nota(k % 2 ? 988 : 740, k * .13, .11, 'square', .55);
    } catch { /* sem áudio */ }
  }
  const bip = () => tocarSom(prefsSom().pedido);
  const somChamado = () => tocarSom(prefsSom().chamado);
  // Chamado sem atender: toca de novo a cada 30 s (se o aparelho quiser).
  setInterval(() => { if (prefsSom().repetir && chamados.some(c => !c.atendido && Date.now() - Date.parse(c.criado) > 25000)) somChamado(); }, 30000);
  document.addEventListener('click', () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* ignora */ } }, { once: true });

  // ---------- Cardápio ----------
  const miniatura = i => i.foto ? `<img src="${esc(i.foto)}" alt="" loading="lazy">` : icone(i.icone);
  function telaCardapio() {
    const usoGrupo = g => loja.categorias.reduce((s, c) => s + c.itens.filter(i => (i.grupos || []).includes(g)).length, 0);
    return `<div class="linha" style="margin-bottom:12px"><input class="busca" id="buscaItem" style="flex:1;min-width:200px" placeholder="Procurar item para pausar, mudar preço ou editar (ex.: pepperoni)" value="${esc(buscaCardapio)}"></div>
      <div class="linha" style="margin-bottom:12px"><p class="sub" style="margin:0">Mude preço, pause ou esconda um item: a vitrine muda na hora. Em <b>Editar</b> ficam foto, tamanhos e adicionais.</p>
      <span class="espaco"></span><button class="btn peq" id="reajuste">${icone('lapis')} Reajustar preços</button><button class="btn peq" id="historico">${icone('relogio')} Histórico</button><button class="btn peq" id="grupos">${icone('painel')} Adicionais (${Object.keys(loja.grupos).length})</button>
      <button class="btn peq" id="novaCat">${icone('mais')} Nova categoria</button><button class="btn peq prim" id="novoItem">${icone('mais')} Novo item</button></div>
      ${loja.ultimoReajuste ? `<div class="cartao aviso-notif"><span>Último reajuste: <b>${esc(loja.ultimoReajuste.descricao)}</b> · ${loja.ultimoReajuste.qtd} preço(s) em ${KC.dataHora(loja.ultimoReajuste.criado)}</span><button class="btn peq" id="desfazerReajuste">Desfazer reajuste</button></div>` : ''}
      ${loja.categorias.map((c, ci) => `<div class="cat-bloco"><h3>${esc(c.nome)} <span class="sub" style="margin:0;font-weight:500">${c.itens.length} itens</span>
          <span class="espaco"></span>
          <button class="btn peq mover" data-movcat="${esc(c.id)}" data-dir="-1" ${ci ? '' : 'disabled'} aria-label="Subir categoria">↑</button>
          <button class="btn peq mover" data-movcat="${esc(c.id)}" data-dir="1" ${ci < loja.categorias.length - 1 ? '' : 'disabled'} aria-label="Descer categoria">↓</button>
          <button class="btn peq" data-rencat="${esc(c.id)}">Renomear</button><button class="btn peq" data-dupcat="${esc(c.id)}" title="Cria uma cópia da categoria com todos os itens, para só renomear">Duplicar</button>${c.itens.length ? '' : `<button class="btn peq perigo" data-delcat="${esc(c.id)}">Excluir</button>`}</h3>
        ${c.itens.map((i, ii) => `<div class="item-linha ${i.indisponivel || i.oculto ? 'off' : ''}">
          <div class="mini" style="background:${esc(loja.cor1)}">${miniatura(i)}</div>
          <div><b>${esc(i.nome)}</b>${!(i.preco > 0) && !i.tamanhos ? ' <span class="etiqueta st-suspensa">sem preço</span>' : ''}<div class="sub" style="margin:0;font-size:12px">${esc(i.desc || 'Sem descrição')}${i.tamanhos ? ` · ${i.tamanhos.length} tamanhos` : ''}${i.grupos ? ` · ${i.grupos.length} grupo(s) de adicionais` : ''}${i.fotos && i.fotos.length > 1 ? ` · ${i.fotos.length} fotos` : ''}${i.variacoes ? ` · ${i.variacoes.cores.length} cores, ${Object.values(i.variacoes.estoque).reduce((a, b) => a + b, 0)} em estoque` : ''}</div></div>
          <div>${i.tamanhos ? `<span class="sub" style="font-size:12px">a partir de ${brl(Math.min(...i.tamanhos.map(t => t.preco)))}</span>` : `<input aria-label="Preço de ${esc(i.nome)}" data-preco="${esc(c.id)}|${esc(i.id)}" value="${(i.preco / 100).toFixed(2).replace('.', ',')}">`}</div>
          <div class="linha" style="gap:8px">
            <label class="chave"><input type="checkbox" data-campo="indisponivel" data-ref="${esc(c.id)}|${esc(i.id)}" data-inverso="1" ${i.indisponivel ? '' : 'checked'}>Disponível</label>
            <label class="chave"><input type="checkbox" data-campo="oculto" data-ref="${esc(c.id)}|${esc(i.id)}" data-inverso="1" ${i.oculto ? '' : 'checked'}>Visível</label>
            <label class="chave"><input type="checkbox" data-campo="destaque" data-ref="${esc(c.id)}|${esc(i.id)}" ${i.destaque ? 'checked' : ''}>Destaque</label>
            <button class="btn peq mover" data-movitem="${esc(c.id)}|${esc(i.id)}" data-dir="-1" ${ii ? '' : 'disabled'} aria-label="Subir item">↑</button>
            <button class="btn peq mover" data-movitem="${esc(c.id)}|${esc(i.id)}" data-dir="1" ${ii < c.itens.length - 1 ? '' : 'disabled'} aria-label="Descer item">↓</button>
            <button class="btn peq prim" data-editar="${esc(c.id)}|${esc(i.id)}">${icone('lapis')} Editar</button>
            <button class="btn peq" data-dupitem="${esc(c.id)}|${esc(i.id)}" title="Duplicar este item (depois é só renomear e mudar o preço)">⧉</button>
            <button class="btn peq ${i.pausaAte && Date.parse(i.pausaAte) > Date.now() ? 'prim' : ''}" data-pausaitem="${esc(c.id)}|${esc(i.id)}" title="${i.pausaAte && Date.parse(i.pausaAte) > Date.now() ? 'Pausa programada até ' + esc(new Date(i.pausaAte).toLocaleString('pt-BR')) : 'Programar uma pausa: o item some da vitrine e volta sozinho'}">⏸</button>
            <button class="btn peq" data-link="${esc(i.id)}" title="Copiar o link deste produto">${icone('link')}</button>
          </div></div>`).join('') || '<p class="sub">Nenhum item nesta categoria.</p>'}</div>`).join('')}
      ${Object.keys(loja.grupos).length ? `<p class="sub" style="font-size:13px">Grupos de adicionais: ${Object.entries(loja.grupos).map(([g, G]) => `${esc(G.nome)} (${usoGrupo(g)} itens)`).join(' · ')}</p>` : ''}`;
  }
  async function salvarItem(ref, campos) {
    const [c, i] = ref.split('|');
    const it = await KC.api('PATCH', `/api/painel/itens/${encodeURIComponent(c)}/${encodeURIComponent(i)}${q}`, campos);
    const cat = loja.categorias.find(x => x.id === c);
    cat.itens[cat.itens.findIndex(x => x.id === i)] = it;
  }
  const recarregarLoja = async () => { loja = await KC.api('GET', '/api/painel/loja' + q); desenhar(); };

  // Janela de edição do item: foto, nome, descrição, categoria, preço ou tamanhos, grupos de adicionais.
  function editarItem(catId, item) {
    const novo = !item;
    const v = item && item.variacoes;
    const st = { fotos: item ? (item.fotos || (item.foto ? [item.foto] : [])).slice() : [], tamanhos: item && item.tamanhos ? item.tamanhos.map(t => ({ ...t })) : [], grupos: item ? [...(item.grupos || [])] : [],
      video: item && item.video || '', grade: v ? { cores: v.cores.slice(), tamanhos: v.tamanhos.slice(), estoque: { ...v.estoque }, fotoDaCor: { ...(v.fotoDaCor || {}) } } : null };
    const reais = c => (c / 100).toFixed(2).replace('.', ',');
    KC.janela(`<h2>${novo ? 'Novo item' : 'Editar item'}</h2>
      <h3 style="margin:0 0 6px;font-size:15px">Fotos <span class="sub" style="font-weight:500;font-size:12px">(até 10; a primeira é a capa. Mostre frente, costas, detalhes, cores…)</span></h3>
      <div class="galeria-editor" id="previa"></div>
      <p style="margin:8px 0 14px"><button class="btn peq" id="trocarFoto">${icone('mais')} Adicionar fotos</button></p>
      <h3 style="margin:0 0 6px;font-size:15px">Vídeo <span class="sub" style="font-weight:500;font-size:12px">(opcional: até 30 s e 25 MB, MP4 ou MOV do celular. Roda sozinho, sem som, na janela do produto)</span></h3>
      <div id="blocoVideo"></div>
      <label class="campo">Nome<input id="nome" maxlength="60" value="${esc(item ? item.nome : '')}"></label><br>
      <label class="campo">Descrição (o que vem no item)<input id="desc" maxlength="200" value="${esc(item ? item.desc || '' : '')}"></label><br>
      <label class="campo">Código no PDV ou ERP (opcional: vai junto no pedido para a integração)<input id="codigo" maxlength="40" value="${esc(item ? item.codigo || '' : '')}"></label><br>
      <label class="campo">Categoria<select id="cat">${loja.categorias.map(c => `<option value="${esc(c.id)}" ${c.id === catId ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label><br>
      <div id="blocoPreco"></div>
      <div class="linha" style="margin-top:10px"><label class="campo" style="flex:1">Preço "De" riscado (R$, opcional)<input id="precoDe" inputmode="decimal" placeholder="Ex.: 45,90" value="${item && item.precoDe ? reais(item.precoDe) : ''}"></label>
        <label class="campo" style="flex:1">Serve quantas pessoas (opcional)<input id="serve" inputmode="numeric" maxlength="2" placeholder="Ex.: 2" value="${item && item.serve ? item.serve : ''}"></label></div>
      <p class="sub" style="font-size:12px;margin:4px 0 8px">Com o preço "De", a vitrine mostra <s>R$ 45,90</s> por R$ 39,90 e a % de desconto. Selos que aparecem no produto:</p>
      <div class="selos-ed">${[['novidade', 'Novidade'], ['recomendado', 'Recomendado'], ['promocao', 'Promoção'], ['gelada', '🧊 Bebida gelada'], ['picante', '🌶️ Picante'], ['vegano', '🌱 Vegano']]
        .map(([k, n]) => `<label class="chave"><input type="checkbox" data-selo="${k}" ${item && (item.selos || []).includes(k) ? 'checked' : ''}>${n}</label>`).join('')}</div>
      <label class="chave" style="margin:16px 0 4px;font-size:14px;color:#fff"><input type="checkbox" id="usaGrade" ${st.grade ? 'checked' : ''}>Produto com grade de cor e tamanho, com estoque (roupas, calçados)</label>
      <div id="blocoGrade"></div>
      <div id="blocoTamanhos"><h3 style="margin:16px 0 6px;font-size:15px">Tamanhos <span class="sub" style="font-weight:500;font-size:12px">(opcional: P/M/G, 300 ml/500 ml… cada um com seu preço)</span></h3>
      <div id="tamanhos"></div><button class="btn peq" id="addTam">${icone('mais')} Adicionar tamanho</button></div>
      <h3 style="margin:16px 0 6px;font-size:15px">Adicionais e escolhas</h3>
      <div id="gruposItem"></div>
      <div class="linha" style="margin-top:16px">${novo ? '' : '<button class="btn perigo" id="excluir">Excluir item</button>'}<span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="salvar">${icone('check')} Salvar</button></div>`, (j, fechar) => {
      const desenharPartes = () => {
        $('#previa', j).innerHTML = st.fotos.map((f, n) => `<div class="mini-foto"><img src="${esc(f)}" alt="Foto ${n + 1}">${n ? '' : '<span class="capa-tag">Capa</span>'}
          <div class="mini-acoes"><button type="button" class="btn peq" data-fmov="${n}" data-dir="-1" ${n ? '' : 'disabled'} aria-label="Mover para a esquerda">←</button><button type="button" class="btn peq" data-fmov="${n}" data-dir="1" ${n < st.fotos.length - 1 ? '' : 'disabled'} aria-label="Mover para a direita">→</button><button type="button" class="btn peq perigo" data-ftira="${n}" aria-label="Remover foto">×</button></div></div>`).join('')
          || `<div class="foto-previa" style="background:${esc(loja.cor1)}">${icone(item ? item.icone : 'prato')}</div>`;
        $('#trocarFoto', j).disabled = st.fotos.length >= 10;
        $('#blocoVideo', j).innerHTML = st.video ? `<div class="video-ed"><video src="${esc(st.video)}" muted loop playsinline autoplay></video><button type="button" class="btn peq perigo" id="tirarVideo">Tirar o vídeo</button></div>`
          : `<p style="margin:0 0 14px"><button type="button" class="btn peq" id="enviarVideo">${icone('mais')} Enviar vídeo</button> <span class="sub" id="videoProg" style="font-size:13px"></span></p>`;
        $('#blocoTamanhos', j).hidden = !!st.grade;
        const G = st.grade;
        $('#blocoGrade', j).innerHTML = !G ? '' : `<div class="linha" style="margin-top:8px"><label class="campo" style="flex:1">Cores (separe por vírgula)<input id="gCores" value="${esc(G.cores.join(', '))}" placeholder="Preto, Branco, Azul"></label>
          <label class="campo" style="flex:1">Tamanhos (separe por vírgula)<input id="gTams" value="${esc(G.tamanhos.join(', '))}" placeholder="P, M, G, GG ou 36, 37, 38"></label></div>
          ${G.cores.length && G.tamanhos.length ? `<p class="sub" style="font-size:13px;margin:10px 0 6px">Estoque de cada combinação (0 = esgotado) e foto de cada cor:</p>
          <div style="overflow-x:auto"><table class="tabela grade-tab"><thead><tr><th>Cor</th>${G.tamanhos.map(t => `<th>${esc(t)}</th>`).join('')}<th>Foto da cor</th></tr></thead><tbody>
          ${G.cores.map(c => `<tr><td><b>${esc(c)}</b></td>${G.tamanhos.map(t => `<td><input class="busca" inputmode="numeric" data-est="${esc(c + '|' + t)}" value="${G.estoque[c + '|' + t] ?? 0}"></td>`).join('')}
            <td><select class="busca" data-fcor="${esc(c)}"><option value="">—</option>${st.fotos.map((f, n) => `<option value="${esc(f)}" ${G.fotoDaCor[c] === f ? 'selected' : ''}>Foto ${n + 1}</option>`).join('')}</select></td></tr>`).join('')}
          </tbody></table></div>` : ''}`;
        $('#blocoPreco', j).innerHTML = st.tamanhos.length && !st.grade ? '<p class="sub" style="font-size:13px;margin:0">O preço vem dos tamanhos abaixo.</p>'
          : `<label class="campo">Preço (R$)<input id="preco" inputmode="decimal" placeholder="0,00" value="${item && item.preco ? reais(item.preco) : ''}"></label>`;
        $('#tamanhos', j).innerHTML = st.tamanhos.map((t, n) => `<div class="tam-linha"><input class="busca" data-tnome="${n}" maxlength="40" placeholder="Ex.: Média" value="${esc(t.nome)}">
          <input class="busca" data-tpreco="${n}" inputmode="decimal" placeholder="Preço" value="${t.preco ? reais(t.preco) : ''}"><button class="btn peq perigo" data-ttira="${n}" aria-label="Remover tamanho">×</button></div>`).join('');
        const gs = Object.entries(loja.grupos);
        $('#gruposItem', j).innerHTML = gs.length ? gs.map(([g, G]) => `<label class="item-linha" style="grid-template-columns:auto 1fr;cursor:pointer;margin-bottom:6px"><input type="checkbox" data-grupo="${esc(g)}" ${st.grupos.includes(g) ? 'checked' : ''}>
          <span><b>${esc(G.nome)}</b> <span class="sub" style="font-size:12px">${G.min ? `obrigatório, escolher ${G.min === G.max ? G.min : G.min + ' a ' + G.max}` : `opcional, até ${G.max}`} · ${G.opcoes.length} opções</span></span></label>`).join('')
          : '<p class="sub" style="font-size:13px">Nenhum grupo de adicionais ainda. Crie em "Adicionais" (ex.: sabores da pizza, borda, complementos do açaí).</p>';
      };
      // Guarda o que foi digitado nos tamanhos antes de redesenhar.
      const separar = v => [...new Set(v.split(',').map(x => x.trim()).filter(Boolean))];
      j.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.est) st.grade.estoque[t.dataset.est] = Math.max(0, parseInt(t.value, 10) || 0);
        if (t.dataset.tnome) st.tamanhos[+t.dataset.tnome].nome = t.value;
        if (t.dataset.tpreco) st.tamanhos[+t.dataset.tpreco].preco = KC.reais(t.value || '0') || 0;
      });
      j.addEventListener('change', e => {
        const t = e.target;
        if (t.id === 'usaGrade') { st.grade = t.checked ? { cores: [], tamanhos: [], estoque: {}, fotoDaCor: {} } : null; desenharPartes(); return; }
        if (t.id === 'gCores' || t.id === 'gTams') { st.grade[t.id === 'gCores' ? 'cores' : 'tamanhos'] = separar(t.value); desenharPartes(); return; }
        if (t.dataset.fcor !== undefined) { if (t.value) st.grade.fotoDaCor[t.dataset.fcor] = t.value; else delete st.grade.fotoDaCor[t.dataset.fcor]; return; }
        const g = e.target.dataset.grupo;
        if (g) st.grupos = e.target.checked ? [...st.grupos, g] : st.grupos.filter(x => x !== g);
      });
      j.addEventListener('click', e => {
        const b = e.target.closest('[data-ttira],[data-ftira],[data-fmov]');
        if (!b) return;
        if (b.dataset.ttira) st.tamanhos.splice(+b.dataset.ttira, 1);
        if (b.dataset.ftira) {
          const f = st.fotos.splice(+b.dataset.ftira, 1)[0];
          if (st.grade) Object.keys(st.grade.fotoDaCor).forEach(c => { if (st.grade.fotoDaCor[c] === f) delete st.grade.fotoDaCor[c]; });
        }
        if (b.dataset.fmov) { const n = +b.dataset.fmov, m = n + (+b.dataset.dir); [st.fotos[n], st.fotos[m]] = [st.fotos[m], st.fotos[n]]; }
        desenharPartes();
      });
      $('#addTam', j).onclick = () => { st.tamanhos.push({ nome: '', preco: 0 }); desenharPartes(); $$('[data-tnome]', j).pop().focus(); };
      // Vídeo: vai direto como arquivo (sem converter); o servidor confere o tipo e o tamanho.
      j.addEventListener('click', KC.tentar(async e => {
        if (e.target.closest('#tirarVideo')) { st.video = ''; desenharPartes(); return; }
        if (!e.target.closest('#enviarVideo')) return;
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'video/mp4,video/quicktime,video/webm,video/*';
        inp.onchange = KC.tentar(async () => {
          const f = inp.files[0]; if (!f) return;
          if (f.size > 25 * 1024 * 1024) { KC.mostrarErro(new KC.ErroApi('O vídeo passou de 25 MB. Corte para até 30 segundos ou grave em qualidade menor.', 413, 'uso')); return; }
          const pg = $('#videoProg', j); if (pg) pg.textContent = 'Enviando o vídeo…';
          const r = await fetch('/api/painel/videos' + q, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': f.type && f.type.startsWith('video/') ? f.type : 'video/mp4' }, body: f });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) { if (pg) pg.textContent = ''; throw new KC.ErroApi(d.erro || 'Não foi possível enviar o vídeo.', r.status, d.tipo || 'uso'); }
          st.video = d.url; desenharPartes(); KC.aviso('Vídeo enviado. Salve o item para aparecer na vitrine.');
        });
        inp.click();
      }));
      $('#trocarFoto', j).onclick = KC.tentar(async () => {
        const novas = await KC.enviarFotos(q, 10 - st.fotos.length);
        st.fotos = [...st.fotos, ...novas].slice(0, 10); desenharPartes();
      });
      const ex = $('#excluir', j);
      if (ex) ex.onclick = () => KC.janela(`<h2>Excluir "${esc(item.nome)}"?</h2><p>O item sai do cardápio. Isso não pode ser desfeito.</p>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn perigo" id="sim">Sim, excluir</button></div>`, (j2, fechar2) => {
        $('#sim', j2).onclick = KC.tentar(async () => {
          await KC.api('DELETE', `/api/painel/itens/${encodeURIComponent(catId)}/${encodeURIComponent(item.id)}${q}`);
          fechar2(); fechar(); await recarregarLoja(); KC.aviso('Item excluído.');
        });
      });
      $('#salvar', j).onclick = KC.tentar(async () => {
        const precoCampo = $('#preco', j);
        if (st.grade) { // pega cores e tamanhos digitados mesmo sem sair do campo
          const gc = $('#gCores', j), gt = $('#gTams', j);
          if (gc) st.grade.cores = separar(gc.value);
          if (gt) st.grade.tamanhos = separar(gt.value);
        }
        const corpo = { nome: $('#nome', j).value, desc: $('#desc', j).value, codigo: $('#codigo', j).value, categoria: $('#cat', j).value, fotos: st.fotos, video: st.video,
          tamanhos: st.grade ? [] : st.tamanhos, grupos: st.grupos, grade: st.grade, preco: precoCampo ? KC.reais(precoCampo.value || '') : undefined,
          precoDe: $('#precoDe', j).value.trim() ? KC.reais($('#precoDe', j).value) || -1 : 0, serve: parseInt($('#serve', j).value, 10) || 0,
          selos: $$('[data-selo]', j).filter(x => x.checked).map(x => x.dataset.selo) };
        if (precoCampo && !(corpo.preco > 0) && (st.grade || !st.tamanhos.length)) { KC.mostrarErro(new KC.ErroApi('Informe o preço do item (ex.: 12,90) ou cadastre tamanhos com preço.', 400, 'uso')); return; }
        let cat = catId, id = item && item.id;
        if (novo) {
          const base = corpo.preco > 0 ? corpo.preco : Math.max(1, ...corpo.tamanhos.map(t => t.preco || 0));
          const criado = await KC.api('POST', '/api/painel/itens' + q, { categoria: corpo.categoria, nome: corpo.nome, desc: corpo.desc, preco: base });
          cat = corpo.categoria; id = criado.id;
        }
        await KC.api('PUT', `/api/painel/itens/${encodeURIComponent(cat)}/${encodeURIComponent(id)}${q}`, corpo);
        fechar(); await recarregarLoja(); KC.aviso(novo ? 'Item criado e já aparece na vitrine.' : 'Item salvo.');
      });
      desenharPartes();
    });
  }

  // Reajuste de preços em massa: soma/subtrai R$ ou %, em produtos (com tamanhos) e adicionais, com prévia antes de aplicar.
  function janelaReajuste() {
    const gs = Object.entries(loja.grupos);
    KC.janela(`<h2>Reajustar preços</h2><p class="sub">Muda vários preços de uma vez. Veja a prévia antes de aplicar. Antes de aplicar, o sistema guarda uma cópia do cardápio em <b>Histórico</b>: se algo sair errado, é só restaurar.</p>
      <div class="linha"><label class="campo" style="flex:1">Tipo<select id="rjTipo"><option value="valor">Somar ou tirar R$</option><option value="pct">Percentual (%)</option></select></label>
        <label class="campo" style="flex:1"><span id="rjRot">Valor (R$) · use - para baixar</span><input id="rjValor" inputmode="decimal" placeholder="2,00"></label></div><br>
      <div class="linha" style="gap:6px 16px"><label class="chave"><input type="checkbox" id="rjProd" checked>Produtos (e tamanhos)</label><label class="chave"><input type="checkbox" id="rjAdic">Adicionais e opcionais</label>
        <label class="chave"><input type="checkbox" id="rjGratis">Mexer também nas opções grátis</label></div><br>
      <label class="campo">Arredondar<select id="rjArred"><option value="">Não arredondar</option><option value="90">Para cima, terminando em ,90</option><option value="99">Para cima, terminando em ,99</option><option value="00">Para cima, valor redondo (,00)</option></select></label>
      <details style="margin:12px 0" open><summary class="sub" style="cursor:pointer">Categorias (${loja.categorias.length})</summary><div class="linha" style="gap:4px 14px;margin-top:6px">
        <label class="chave"><input type="checkbox" id="rjTodasCat" checked><b>Todas</b></label>${loja.categorias.map(c => `<label class="chave"><input type="checkbox" data-rjcat="${esc(c.id)}" checked>${esc(c.nome)}</label>`).join('')}</div></details>
      ${gs.length ? `<details style="margin:0 0 12px"><summary class="sub" style="cursor:pointer">Grupos de adicionais (${gs.length})</summary><div class="linha" style="gap:4px 14px;margin-top:6px">
        ${gs.map(([g, G]) => `<label class="chave"><input type="checkbox" data-rjgrp="${esc(g)}" checked>${esc(G.nome)}</label>`).join('')}</div></details>` : ''}
      <div id="rjPrevia"></div>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn" id="rjVer">Ver prévia</button><button class="btn prim" id="rjAplicar" disabled>Aplicar reajuste</button></div>`, (j, fechar) => {
      const corpo = aplicar => {
        const tipo = $('#rjTipo', j).value, v = $('#rjValor', j).value.trim();
        const num = tipo === 'pct' ? parseFloat(v.replace(',', '.')) : (v.startsWith('-') ? -1 : 1) * (KC.reais(v.replace('-', '')) || 0);
        return { tipo, valor: num, produtos: $('#rjProd', j).checked, adicionais: $('#rjAdic', j).checked, gratis: $('#rjGratis', j).checked, arredondar: $('#rjArred', j).value,
          categorias: $$('[data-rjcat]', j).filter(i => i.checked).map(i => i.dataset.rjcat), grupos: $$('[data-rjgrp]', j).filter(i => i.checked).map(i => i.dataset.rjgrp), aplicar };
      };
      const mudou = () => { $('#rjAplicar', j).disabled = true; $('#rjPrevia', j).innerHTML = ''; };
      j.addEventListener('input', mudou); j.addEventListener('change', e => {
        if (e.target.id === 'rjTodasCat') $$('[data-rjcat]', j).forEach(i => { i.checked = e.target.checked; });
        if (e.target.id === 'rjTipo') { $('#rjRot', j).textContent = e.target.value === 'pct' ? 'Percentual (%) · use - para baixar' : 'Valor (R$) · use - para baixar'; $('#rjValor', j).placeholder = e.target.value === 'pct' ? '10' : '2,00'; }
        mudou();
      });
      $('#rjVer', j).onclick = KC.tentar(async () => {
        const c = corpo(false);
        if (!c.categorias.length && c.produtos) { KC.mostrarErro(new KC.ErroApi('Marque pelo menos uma categoria.', 400, 'uso')); return; }
        const r = await KC.api('POST', '/api/painel/reajuste' + q, c);
        $('#rjPrevia', j).innerHTML = `<div class="cartao" style="padding:10px;margin-bottom:12px"><b>${r.total} preço(s) vão mudar</b> · ${esc(r.descricao)}
          <div style="max-height:260px;overflow:auto;margin-top:8px"><table class="tabela"><thead><tr><th>Item</th><th>Antes</th><th>Depois</th></tr></thead><tbody>
          ${r.mudancas.map(m => `<tr><td>${esc(m.nome)}<br><small class="sub">${esc(m.onde)}</small></td><td style="white-space:nowrap">${brl(m.antes)}</td><td style="white-space:nowrap"><b>${brl(m.depois)}</b></td></tr>`).join('')}</tbody></table></div>
          ${r.total > r.mudancas.length ? `<p class="sub">Mostrando ${r.mudancas.length} de ${r.total}.</p>` : ''}</div>`;
        $('#rjAplicar', j).disabled = false;
      });
      $('#rjAplicar', j).onclick = KC.tentar(async () => {
        const r = await KC.api('POST', '/api/painel/reajuste' + q, corpo(true));
        loja = r.loja; fechar(); desenhar(); KC.aviso(`Reajuste aplicado em ${r.aplicados} preço(s). A vitrine já mostra os preços novos.`);
      });
    });
  }

  // Histórico do cardápio: cópias guardadas antes de cada mudança grande (reajuste, exclusão, cópia de outra loja, restauração)
  // e as salvas pelo lojista. Restaurar mostra antes o que muda, e o estado atual também vira uma versão (dá para voltar de novo).
  async function janelaHistorico() {
    const vs = await KC.api('GET', '/api/painel/versoes' + q);
    KC.janela(`<h2>${icone('relogio')} Histórico do cardápio</h2>
      <p class="sub">O sistema guarda uma cópia sozinho antes de reajuste de preços, exclusão de item, categoria ou adicional, cópia vinda de outra loja e restauração. Você também pode salvar uma cópia antes de mexer. Ficam as 60 mais recentes.</p>
      <div class="linha" style="flex-wrap:nowrap;gap:8px;margin-bottom:12px"><input class="busca" id="hsMotivo" style="flex:1;min-width:0" maxlength="120" placeholder="Descrição (ex.: antes de mudar as pizzas)"><button class="btn prim" id="hsSalvar">Salvar cópia agora</button></div>
      <div style="max-height:52vh;overflow:auto">${vs.map(v => `<div class="item-linha" style="grid-template-columns:1fr auto"><span><b>${KC.dataHora(v.criado)}</b> · ${v.itens} itens<br><span class="sub" style="font-size:13px">${esc(v.motivo)}${v.usuario ? ' · ' + esc(v.usuario) : ''}</span></span>
        <button class="btn peq" data-versao="${v.id}">Ver e restaurar</button></div>`).join('') || '<p class="sub">Nenhuma cópia ainda. Toque em "Salvar cópia agora" antes de mexer em muita coisa.</p>'}</div>
      <div class="linha" style="margin-top:12px"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button></div>`, (j, fechar) => {
      $('#hsSalvar', j).onclick = KC.tentar(async () => { await KC.api('POST', '/api/painel/versoes' + q, { motivo: $('#hsMotivo', j).value }); fechar(); KC.aviso('Cópia do cardápio salva no histórico.'); janelaHistorico(); });
      $$('[data-versao]', j).forEach(b => b.onclick = KC.tentar(async () => {
        const v = vs.find(x => x.id === +b.dataset.versao), d = await KC.api('GET', `/api/painel/versoes/${v.id}/diferencas${q}`);
        const nada = !d.precos.length && !d.voltam.length && !d.saem.length && d.categorias.versao === d.categorias.atual;
        KC.janela(`<h2>Restaurar a versão de ${KC.dataHora(v.criado)}?</h2><p class="sub">${esc(v.motivo)}</p>
          ${nada ? '<p>Essa versão tem os mesmos itens e preços do cardápio de agora (pode haver diferença só em textos, fotos ou ordem).</p>' : ''}
          ${d.precos.length ? `<h4 style="margin:10px 0 4px">${d.precos.length} preço(s) voltam</h4><div style="max-height:220px;overflow:auto"><table class="tabela"><thead><tr><th>Item</th><th>Agora</th><th>Volta para</th></tr></thead><tbody>
            ${d.precos.slice(0, 200).map(x => `<tr><td>${esc(x.nome)}</td><td style="white-space:nowrap">${brl(x.agora)}</td><td style="white-space:nowrap"><b>${brl(x.volta)}</b></td></tr>`).join('')}</tbody></table></div>` : ''}
          ${d.voltam.length ? `<p><b>${d.voltam.length} item(ns) voltam</b> (foram excluídos depois): ${d.voltam.slice(0, 20).map(esc).join(', ')}${d.voltam.length > 20 ? '…' : ''}</p>` : ''}
          ${d.saem.length ? `<p style="color:var(--aviso)"><b>${d.saem.length} item(ns) saem</b> (foram criados depois dessa versão): ${d.saem.slice(0, 20).map(esc).join(', ')}${d.saem.length > 20 ? '…' : ''}</p>` : ''}
          ${d.categorias.versao !== d.categorias.atual ? `<p>Categorias: ${d.categorias.atual} agora, ${d.categorias.versao} nessa versão.</p>` : ''}
          <p class="sub" style="font-size:13px">O cardápio de agora também fica guardado no histórico antes de restaurar, então dá para voltar de novo.</p>
          <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn perigo" id="hsRestaurar">Restaurar esta versão</button></div>`, (j2, fechar2) => {
          $('#hsRestaurar', j2).onclick = KC.tentar(async () => {
            loja = await KC.api('POST', `/api/painel/versoes/${v.id}/restaurar${q}`, {});
            fechar2(); fechar(); desenhar(); KC.aviso('Cardápio restaurado. A vitrine já mostra essa versão.');
          });
        });
      }));
    });
  }

  // Grupos de adicionais (sabores, borda, complementos, ponto da carne…), usados por vários itens.
  function gestorGrupos() {
    KC.janela(`<h2>Adicionais e escolhas</h2><p class="sub">Um grupo vale para vários itens. Ex.: "Escolha os sabores" (obrigatório, até 2), "Borda recheada" (opcional, até 1).</p>
      <div id="listaGrupos"></div><p></p>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><button class="btn prim" id="novoGrupo">${icone('mais')} Novo grupo</button></div>`, (j, fechar) => {
      const lista = () => {
        const gs = Object.entries(loja.grupos);
        $('#listaGrupos', j).innerHTML = gs.map(([g, G]) => `<div class="item-linha" style="grid-template-columns:1fr auto auto"><span><b>${esc(G.nome)}</b><br><span class="sub" style="font-size:12px">${G.min ? 'obrigatório' : 'opcional'}, ${G.min}–${G.max} escolhas · ${G.opcoes.map(o => esc(o.nome)).slice(0, 4).join(', ')}${G.opcoes.length > 4 ? '…' : ''}</span></span>
          <button class="btn peq" data-edg="${esc(g)}">Editar</button><button class="btn peq perigo" data-delg="${esc(g)}">Excluir</button></div>`).join('') || '<p class="sub">Nenhum grupo ainda.</p>';
        $$('[data-edg]', j).forEach(b => b.onclick = () => editarGrupo(b.dataset.edg, lista));
        $$('[data-delg]', j).forEach(b => b.onclick = KC.tentar(async () => {
          await KC.api('DELETE', `/api/painel/grupos/${encodeURIComponent(b.dataset.delg)}${q}`);
          loja = await KC.api('GET', '/api/painel/loja' + q); lista(); desenhar(); KC.aviso('Grupo excluído e retirado dos itens.');
        }));
      };
      $('#novoGrupo', j).onclick = () => editarGrupo(null, lista);
      lista();
    });
  }
  function editarGrupo(id, aoSalvar) {
    const G = id ? loja.grupos[id] : { nome: '', min: 0, max: 1, opcoes: [{ nome: '', preco: 0 }] };
    const st = { opcoes: G.opcoes.map(o => ({ ...o })) };
    KC.janela(`<h2>${id ? 'Editar grupo' : 'Novo grupo'}</h2>
      <label class="campo">Nome do grupo<input id="gnome" maxlength="50" placeholder="Ex.: Escolha os sabores" value="${esc(G.nome)}"></label><br>
      <div class="linha"><label class="campo" style="flex:1">Mínimo de escolhas (0 = opcional)<input id="gmin" inputmode="numeric" value="${G.min}"></label>
        <label class="campo" style="flex:1">Máximo de escolhas<input id="gmax" inputmode="numeric" value="${G.max}"></label></div>
      <label class="chave" style="margin-top:12px"><input type="checkbox" id="gfracao" ${G.fracao ? 'checked' : ''}>Sabores de pizza (meio a meio: mostra ½ Calabresa + ½ Frango)</label>
      <label class="campo" style="margin-top:6px">Preço dos sabores<select id="gcobranca"><option value="soma">Soma dos sabores</option><option value="maior" ${G.cobranca === 'maior' ? 'selected' : ''}>Vale o sabor mais caro</option><option value="media" ${G.cobranca === 'media' ? 'selected' : ''}>Média dos sabores</option></select></label>
      <h3 style="margin:14px 0 6px;font-size:15px">Opções <span class="sub" style="font-weight:500;font-size:12px">(preço 0 = grátis)</span></h3>
      <div id="opcoes"></div><button class="btn peq" id="addOp">${icone('mais')} Adicionar opção</button>
      <div class="linha" style="margin-top:16px"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="gsalvar">${icone('check')} Salvar grupo</button></div>`, (j, fechar) => {
      const desenharOps = () => {
        $('#opcoes', j).innerHTML = st.opcoes.map((o, n) => `<div class="op-ed"><div class="tam-linha"><input class="busca" data-onome="${n}" maxlength="50" placeholder="Ex.: Calabresa" value="${esc(o.nome)}">
          <input class="busca" data-opreco="${n}" inputmode="decimal" placeholder="0,00" value="${(o.preco / 100).toFixed(2).replace('.', ',')}"><button class="btn peq perigo" data-otira="${n}" aria-label="Remover opção">×</button></div>
          <input class="busca op-desc-ed" data-odesc="${n}" maxlength="120" placeholder="Ingredientes ou detalhe (opcional): molho, mussarela, calabresa…" value="${esc(o.desc || '')}"></div>`).join('');
      };
      j.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.onome) st.opcoes[+t.dataset.onome].nome = t.value;
        if (t.dataset.opreco) st.opcoes[+t.dataset.opreco].preco = KC.reais(t.value || '0') || 0;
        if (t.dataset.odesc) st.opcoes[+t.dataset.odesc].desc = t.value;
      });
      j.addEventListener('click', e => { const b = e.target.closest('[data-otira]'); if (b) { st.opcoes.splice(+b.dataset.otira, 1); desenharOps(); } });
      $('#addOp', j).onclick = () => { st.opcoes.push({ nome: '', preco: 0 }); desenharOps(); $$('[data-onome]', j).pop().focus(); };
      $('#gsalvar', j).onclick = KC.tentar(async () => {
        const corpo = { nome: $('#gnome', j).value, min: parseInt($('#gmin', j).value, 10), max: parseInt($('#gmax', j).value, 10), opcoes: st.opcoes.filter(o => o.nome.trim()),
          fracao: $('#gfracao', j).checked, cobranca: $('#gcobranca', j).value };
        await KC.api(id ? 'PUT' : 'POST', `/api/painel/grupos${id ? '/' + encodeURIComponent(id) : ''}${q}`, corpo);
        loja = await KC.api('GET', '/api/painel/loja' + q);
        fechar(); aoSalvar(); desenhar(); KC.aviso('Grupo salvo.');
      });
      desenharOps();
    });
  }

  // Busca no cardápio: esconde os itens que não batem, sem redesenhar a tela.
  let buscaCardapio = '';
  const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function filtrarCardapio() {
    const b = semAcento(buscaCardapio.trim());
    $$('.cat-bloco').forEach(bl => {
      let algum = false;
      $$('.item-linha', bl).forEach(li => { const ok = !b || semAcento(li.querySelector('b').textContent + ' ' + li.textContent).includes(b); li.hidden = !ok; algum = algum || ok; });
      bl.hidden = !!b && !algum;
    });
  }
  function ligarCardapio() {
    const bi = $('#buscaItem');
    bi.oninput = () => { buscaCardapio = bi.value; filtrarCardapio(); };
    filtrarCardapio();
    $$('[data-preco]').forEach(inp => inp.onchange = KC.tentar(async () => {
      const v = KC.reais(inp.value);
      if (!(v >= 0)) { KC.mostrarErro(new KC.ErroApi('Preço inválido. Digite assim: 12,90', 400, 'uso')); return; }
      await salvarItem(inp.dataset.preco, { preco: v }); KC.aviso('Preço atualizado na vitrine.'); desenhar();
    }));
    $$('[data-campo]').forEach(c => c.onchange = KC.tentar(async () => {
      await salvarItem(c.dataset.ref, { [c.dataset.campo]: c.dataset.inverso ? !c.checked : c.checked }); desenhar();
    }));
    $$('[data-pausaitem]').forEach(b => b.onclick = () => {
      const [c, i] = b.dataset.pausaitem.split('|'), it = loja.categorias.find(x => x.id === c).itens.find(x => x.id === i);
      const loc = iso => { if (!iso) return ''; const d = new Date(iso), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
      KC.janela(`<div class="corpo"><h2>Pausa programada</h2><p class="sub">${esc(it.nome)} fica indisponível na vitrine só nesse período e <b>volta sozinho</b> no fim. Deixe o começo vazio para pausar já.</p>
        <label class="campo-l">Começa<input type="datetime-local" id="pzDe" value="${loc(it.pausaDe)}"></label>
        <label class="campo-l">Volta em<input type="datetime-local" id="pzAte" value="${loc(it.pausaAte)}"></label>
        <div class="linha" style="margin-top:12px"><button class="btn prim" id="pzSalvar">Programar</button>${it.pausaAte ? '<button class="btn perigo" id="pzTirar">Tirar a pausa</button>' : ''}<button class="btn" id="pzFechar">Fechar</button></div></div>`, (j, fechar) => {
        $('#pzFechar', j).onclick = fechar;
        $('#pzSalvar', j).onclick = KC.tentar(async () => {
          if (!$('#pzAte', j).value) { KC.aviso('Diga quando o item volta.'); return; }
          await salvarItem(b.dataset.pausaitem, { pausaDe: $('#pzDe', j).value ? new Date($('#pzDe', j).value).toISOString() : null, pausaAte: new Date($('#pzAte', j).value).toISOString() }); fechar(); KC.aviso('Pausa programada.'); desenhar();
        });
        const t = $('#pzTirar', j); if (t) t.onclick = KC.tentar(async () => { await salvarItem(b.dataset.pausaitem, { pausaAte: null }); fechar(); KC.aviso('Pausa removida.'); desenhar(); });
      });
    });
    $$('[data-link]').forEach(b => b.onclick = () => KC.copiar(location.origin + linkLoja() + '?item=' + encodeURIComponent(b.dataset.link), 'Link do produto copiado. Cole no WhatsApp ou no Instagram.'));
    $$('[data-editar]').forEach(b => b.onclick = () => {
      const [c, i] = b.dataset.editar.split('|');
      editarItem(c, loja.categorias.find(x => x.id === c).itens.find(x => x.id === i));
    });
    $$('[data-movitem]').forEach(b => b.onclick = KC.tentar(async () => {
      const [c, i] = b.dataset.movitem.split('|');
      loja.categorias = await KC.api('POST', `/api/painel/itens/${encodeURIComponent(c)}/${encodeURIComponent(i)}/mover${q}`, { direcao: +b.dataset.dir });
      desenhar();
    }));
    $$('[data-movcat]').forEach(b => b.onclick = KC.tentar(async () => {
      loja.categorias = await KC.api('POST', `/api/painel/categorias/${encodeURIComponent(b.dataset.movcat)}/mover${q}`, { direcao: +b.dataset.dir });
      desenhar();
    }));
    $$('[data-rencat]').forEach(b => b.onclick = () => {
      const c = loja.categorias.find(x => x.id === b.dataset.rencat);
      KC.janela(`<h2>Renomear categoria</h2><label class="campo">Nome<input id="nome" maxlength="40" value="${esc(c.nome)}"></label><br>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="salvar">Salvar</button></div>`, (j, fechar) => {
        $('#salvar', j).onclick = KC.tentar(async () => {
          c.nome = (await KC.api('PATCH', `/api/painel/categorias/${encodeURIComponent(c.id)}${q}`, { nome: $('#nome', j).value })).nome;
          fechar(); desenhar();
        });
      });
    });
    $$('[data-delcat]').forEach(b => b.onclick = KC.tentar(async () => {
      await KC.api('DELETE', `/api/painel/categorias/${encodeURIComponent(b.dataset.delcat)}${q}`);
      loja.categorias = loja.categorias.filter(c => c.id !== b.dataset.delcat); desenhar(); KC.aviso('Categoria excluída.');
    }));
    $('#grupos').onclick = gestorGrupos;
    $('#reajuste').onclick = janelaReajuste;
    $('#historico').onclick = KC.tentar(janelaHistorico);
    const dr = $('#desfazerReajuste');
    if (dr) dr.onclick = () => KC.janela(`<h2>Desfazer o reajuste?</h2><p>Os preços voltam a ser os de antes de "${esc(loja.ultimoReajuste.descricao)}".</p>
      <p class="sub">Atenção: o cardápio inteiro volta ao que era naquela hora. Mudanças feitas no cardápio depois do reajuste também são desfeitas.</p>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn perigo" id="sim">Desfazer reajuste</button></div>`, (j, fechar) => {
      $('#sim', j).onclick = KC.tentar(async () => { loja = await KC.api('POST', '/api/painel/reajuste/desfazer' + q, {}); fechar(); KC.aviso('Reajuste desfeito: os preços voltaram.'); desenhar(); });
    });
    $$('[data-dupcat]').forEach(b => b.onclick = KC.tentar(async () => {
      const nova = await KC.api('POST', `/api/painel/categorias/${encodeURIComponent(b.dataset.dupcat)}/duplicar${q}`, {});
      await recarregarLoja(); KC.aviso(`Categoria duplicada como "${nova.nome}". Toque em Renomear para dar o nome certo.`);
    }));
    $$('[data-dupitem]').forEach(b => b.onclick = KC.tentar(async () => {
      const [c, i] = b.dataset.dupitem.split('|');
      const r = await KC.api('POST', `/api/painel/itens/${encodeURIComponent(c)}/${encodeURIComponent(i)}/duplicar${q}`, {});
      await recarregarLoja();
      editarItem(r.categoria, loja.categorias.find(x => x.id === r.categoria).itens.find(x => x.id === r.item.id));
      KC.aviso('Item duplicado. Mude o nome e o que precisar e salve.');
    }));
    $('#novaCat').onclick = () => KC.janela(`<h2>Nova categoria</h2><label class="campo">Nome<input id="nome" maxlength="40" placeholder="Ex.: Sobremesas"></label><br>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="salvar">Salvar</button></div>`, (j, fechar) => {
      $('#salvar', j).onclick = KC.tentar(async () => {
        const cat = await KC.api('POST', '/api/painel/categorias' + q, { nome: $('#nome', j).value });
        loja.categorias.push(cat); fechar(); desenhar(); KC.aviso('Categoria criada. Agora adicione os itens.');
      });
    });
    $('#novoItem').onclick = () => {
      if (!loja.categorias.length) { KC.mostrarErro(new KC.ErroApi('Crie uma categoria antes de cadastrar itens.', 400, 'uso')); return; }
      editarItem(loja.categorias[0].id, null);
    };
  }

  // ---------- Minha loja ----------
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0]; // segunda primeiro
  function cartaoConfig() {
    const c = loja.config;
    const f = { cnpj: '', razaoSocial: '', nomeFantasia: '', ie: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', ...(c.fiscal || {}) };
    const hora = (d, n, k) => `<input type="time" class="busca" aria-label="${DIAS[d]}, ${n + 1}º turno, ${k === 'ini' ? 'abre' : 'fecha'}" data-dia="${d}" data-turno="${n}" data-k="${k}" value="${esc(((c.semana[d] || [])[n] || {})[k] || '')}">`;
    return `<div class="cartao" style="margin-bottom:16px" id="cartaoConfig"><h3 style="margin-top:0">${icone('relogio')} Pedidos, pagamento e horário</h3>
      <div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-bottom:0">
        <div>
          <label class="chave chave-grande"><input type="checkbox" id="cfgAceite" ${c.aceiteAuto ? 'checked' : ''}>Aceitar pedidos automaticamente</label>
          <p class="sub" style="font-size:13px;margin:4px 0 12px">O pedido já entra em <b>Em preparo</b>, o cliente recebe o aviso e a comanda sai sozinha se a impressão estiver em "quando o pedido chegar" ou "quando eu aceitar".</p>
          <div class="linha"><label class="campo" style="flex:1">Tempo de entrega (min)<input id="cfgTempoEnt" inputmode="numeric" value="${c.tempoEntrega}"></label>
            <label class="campo" style="flex:1">Tempo de retirada (min)<input id="cfgTempoRet" inputmode="numeric" value="${c.tempoRetirada}"></label></div>
          <p class="sub" style="font-size:13px;margin:4px 0 12px">Com esse tempo o sistema mostra a previsão para o cliente e marca no painel o pedido atrasado.</p>
          <div class="linha"><label class="campo" style="flex:1">Último pedido de entrega (min antes de fechar)<input id="cfgUltEnt" inputmode="numeric" value="${(c.ultimoPedido || {}).entrega || 0}"></label>
            <label class="campo" style="flex:1">Último pedido de retirada (min antes de fechar)<input id="cfgUltRet" inputmode="numeric" value="${(c.ultimoPedido || {}).retirada || 0}"></label></div>
          <p class="sub" style="font-size:13px;margin:4px 0 12px">Ex.: a loja fecha à meia-noite, entrega 20 e retirada 10 → a vitrine mostra "entrega até 23:40, retirada até 23:50" e não aceita depois disso. Vale com o horário automático. 0 = até fechar.</p>
          <h4 style="margin:0 0 6px">Formas de pagamento aceitas</h4>
          <div class="linha" style="gap:6px 14px">${loja.formas.map(f => `<label class="chave"><input type="checkbox" data-forma="${esc(f)}" ${c.pagamentos.includes(f) ? 'checked' : ''}>${esc(f)}</label>`).join('')}</div>
        </div>
        <div>
          <label class="chave chave-grande"><input type="checkbox" id="cfgHorarioAuto" ${c.horarioAuto ? 'checked' : ''}>Abrir e fechar sozinha no horário</label>
          <p class="sub" style="font-size:13px;margin:4px 0 8px">Até 2 turnos por dia (ex.: almoço e noite). Dia sem horário = fechado. Turno que passa da meia-noite: 18:00 às 02:00. O botão "Fechar agora" continua valendo até a próxima virada.</p>
          <div style="overflow-x:auto"><table class="tabela tabela-horario"><thead><tr><th>Dia</th><th colspan="2">1º turno</th><th colspan="2">2º turno</th></tr></thead><tbody>
            ${ORDEM_DIAS.map(d => `<tr><td><b>${DIAS[d].slice(0, 3)}</b></td><td>${hora(d, 0, 'ini')}</td><td>${hora(d, 0, 'fim')}</td><td>${hora(d, 1, 'ini')}</td><td>${hora(d, 1, 'fim')}</td></tr>`).join('')}
          </tbody></table></div>
          <p style="margin:8px 0 0"><button class="btn peq" id="copiarSegunda">Copiar o horário de segunda para todos os dias</button> <button class="btn peq" id="limparHorario">Limpar</button></p>
        </div>
      </div>
      <div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin:16px 0 0">
        <div>
          <h4 style="margin:0 0 6px">Dados da loja (CNPJ busca a ficha completa)</h4>
          <div class="linha"><label class="campo" style="flex:1">CNPJ da loja<input id="cfgCnpj" inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00" value="${esc(f.cnpj)}"></label>
            <label class="campo" style="flex:1">Inscrição estadual<input id="cfgIe" maxlength="20" value="${esc(f.ie)}"></label></div><br>
          <div class="linha"><label class="campo" style="flex:1">Razão social<input id="cfgRazao" maxlength="120" value="${esc(f.razaoSocial)}"></label>
            <label class="campo" style="flex:1">Nome fantasia<input id="cfgFantasia" maxlength="120" value="${esc(f.nomeFantasia)}"></label></div><br>
          <div class="linha"><label class="campo" style="flex:0 0 130px">CEP<input id="cfgCep" inputmode="numeric" maxlength="9" placeholder="00000-000" value="${esc(f.cep)}"></label>
            <label class="campo" style="flex:1">Logradouro<input id="cfgLogradouro" maxlength="120" value="${esc(f.logradouro)}"></label>
            <label class="campo" style="flex:0 0 90px">Número<input id="cfgNumero" maxlength="12" value="${esc(f.numero)}"></label></div><br>
          <div class="linha"><label class="campo" style="flex:1">Complemento<input id="cfgComplemento" maxlength="60" value="${esc(f.complemento)}"></label>
            <label class="campo" style="flex:1">Bairro<input id="cfgBairro" maxlength="60" value="${esc(f.bairro)}"></label></div><br>
          <div class="linha"><label class="campo" style="flex:1">Cidade<input id="cfgCidade" maxlength="60" value="${esc(f.cidade)}"></label>
            <label class="campo" style="flex:0 0 70px">UF<input id="cfgUf" maxlength="2" style="text-transform:uppercase" value="${esc(f.uf)}"></label></div>
          <p class="sub" id="fiscalStatus" style="font-size:13px;margin:6px 0 12px">Ao sair do CNPJ, o sistema busca razão social, fantasia, endereço e inscrição estadual. Ao sair do CEP, busca o endereço. O que você já digitou nunca é apagado; sem internet, preencha à mão.</p>
          <h4 style="margin:0 0 6px">Endereço da loja e Pix</h4>
          <label class="campo">Endereço da loja (aparece para quem vai retirar, com o mapa)<input id="cfgEndereco" maxlength="160" placeholder="Av. Doutor Theberge, 1118 - Álvaro Weyne" value="${esc(c.endereco)}"></label><br>
          <div class="linha"><label class="campo" style="flex:0 0 150px">Tipo da chave Pix<select id="cfgPixTipo"><option value="">Sem Pix</option>${loja.tiposPix.map(t => `<option ${c.pix.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="campo" style="flex:1">Chave Pix<input id="cfgPixChave" maxlength="100" value="${esc(c.pix.chave)}"></label></div><br>
          <div class="linha"><label class="campo" style="flex:1">Titular (nome que aparece no banco)<input id="cfgPixTitular" maxlength="80" value="${esc(c.pix.titular)}"></label>
            <label class="campo" style="flex:1">Banco<input id="cfgPixBanco" maxlength="60" placeholder="Ex.: PagSeguro" value="${esc(c.pix.banco)}"></label></div>
          <p class="sub" style="font-size:13px;margin:6px 0 0">Quem paga por Pix vê a chave com o botão Copiar e recebe no WhatsApp o pedido para mandar o comprovante.</p>
        </div>
        <div>
          <h4 style="margin:0 0 6px">Vendas</h4>
          <label class="campo">Frete grátis a partir de (R$ em produtos · 0 = não tem)<input id="cfgFrete" inputmode="decimal" value="${(c.freteGratisAcima / 100).toFixed(2).replace('.', ',')}"></label><br>
          <label class="chave chave-grande"><input type="checkbox" id="cfgAgenda" ${c.agendamento ? 'checked' : ''}>Aceitar pedido agendado (encomendas)</label>
          <div class="linha" style="margin-top:6px"><label class="campo" style="flex:1">Antecedência mínima (min)<input id="cfgAntecedencia" inputmode="numeric" value="${c.antecedencia}"></label>
            <label class="campo" style="flex:1">Agendar até quantos dias<input id="cfgDiasAgenda" inputmode="numeric" value="${c.diasAgenda}"></label></div><br>
          <label class="chave chave-grande"><input type="checkbox" id="cfgFid" ${c.fidelidade.ativo ? 'checked' : ''}>Programa de fidelidade</label>
          <label class="campo" style="margin-top:6px">Como o cliente junta<select id="cfgFidModo"><option value="pedidos">Por pedidos (cartão de selos)</option><option value="pontos" ${c.fidelidade.modo === 'pontos' ? 'selected' : ''}>Por pontos (conforme o valor gasto)</option></select></label>
          <div class="linha fid-pedidos" style="margin-top:6px" ${c.fidelidade.modo === 'pontos' ? 'hidden' : ''}><label class="campo" style="flex:1">A cada quantos pedidos concluídos<input id="cfgFidPedidos" inputmode="numeric" value="${c.fidelidade.pedidos}"></label></div>
          <div class="linha fid-pontos" style="margin-top:6px" ${c.fidelidade.modo === 'pontos' ? '' : 'hidden'}><label class="campo" style="flex:1">1 ponto a cada (R$ em produtos)<input id="cfgFidCada" inputmode="decimal" value="${((c.fidelidade.cada || 1000) / 100).toFixed(2).replace('.', ',')}"></label>
            <label class="campo" style="flex:1">Pontos para ganhar o prêmio<input id="cfgFidMeta" inputmode="numeric" value="${c.fidelidade.meta || 100}"></label></div>
          <label class="campo" style="margin-top:6px">Desconto do prêmio (%)<input id="cfgFidPct" inputmode="numeric" value="${c.fidelidade.pct}"></label>
          <label class="chave chave-grande" style="margin-top:12px"><input type="checkbox" id="cfgCash" ${c.cashback.ativo ? 'checked' : ''}>Cashback (o cliente ganha saldo para o próximo pedido)</label>
          <div class="linha" style="margin-top:6px"><label class="campo" style="flex:1">Devolve (% do pedido)<input id="cfgCashPct" inputmode="numeric" value="${c.cashback.pct}"></label><label class="campo" style="flex:1">Pode usar até (% dos produtos)<input id="cfgCashMax" inputmode="numeric" value="${c.cashback.maxUso}"></label></div>
          <p class="sub" style="font-size:13px;margin:4px 0 10px">O saldo entra quando o pedido é concluído (sem contar a taxa de entrega) e o cliente usa na sacola, pelo WhatsApp. Pedido cancelado devolve o saldo.</p>
          <p class="sub" style="font-size:13px;margin:6px 0 10px">Sem cadastro: conta pelo WhatsApp do cliente. Ele vê no topo da vitrine, no perfil e na sacola quanto já juntou e quanto falta; o desconto entra sozinho no pedido do prêmio.</p>
          <label class="campo">Instagram da loja (aparece na tela da mesa)<input id="cfgInsta" maxlength="40" placeholder="@minhaloja" value="${esc(c.instagram ? '@' + c.instagram : '')}"></label><br>
          <label class="campo">Link para avaliar a loja no Google (aparece para quem deu 4 ou 5 estrelas)<input id="cfgGoogle" maxlength="300" placeholder="https://g.page/r/..." value="${esc(c.linkGoogle)}"></label>
          <h4 style="margin:16px 0 6px">Vitrine</h4>
          <div class="modelos-vis">${[['lista', 'Lista', 'Foto ao lado do nome, bom para cardápio com descrição'], ['grade', 'Grade de fotos', 'Fotos grandes em 2 colunas, coração e nota'], ['mercado', 'Mercado', 'Busca, categorias em bolinhas e 3 produtos por linha (distribuidora, conveniência)'], ['classico', 'Clássico', 'Só texto, sem foto: nome, ingredientes e preço (pizzaria, esfiharia, lanchonete)']].map(([v, n, d]) => `<label class="modelo-vis ${((c.vitrine || {}).layout || 'lista') === v ? 'sel' : ''}"><input type="radio" name="cfgLayout" value="${v}" ${((c.vitrine || {}).layout || 'lista') === v ? 'checked' : ''} style="position:absolute;opacity:0">
            <span class="mv-tela" style="--mv-f:#f3f3f6;--mv-t:#fff;--mv-c:#e2e3ea;--mv-s:#cfd0da;--mv-a:${esc(loja.cor1)}"><span class="mv-top"><i></i><i></i></span><span class="mv-corpo" style="grid-template-columns:${v === 'lista' || v === 'classico' ? '1fr' : v === 'grade' ? '1fr 1fr' : '1fr 1fr 1fr'}"${v === 'classico' ? ' data-cl' : ''}><i></i><i></i><i></i>${v === 'lista' || v === 'classico' ? '' : '<i></i><i></i><i></i>'}</span></span><b>${n}</b><small>${d}</small></label>`).join('')}</div>
          <label class="chave chave-grande"><input type="checkbox" id="cfgBanner" ${((c.vitrine || {}).banner || {}).ativo ? 'checked' : ''}>Faixa de promoção no topo da vitrine</label>
          <div class="linha" style="margin-top:6px"><label class="campo" style="flex:1">Título<input id="cfgBanTit" maxlength="40" placeholder="Desconto de 20%" value="${esc(((c.vitrine || {}).banner || {}).titulo || '')}"></label>
            <label class="campo" style="flex:1.4">Texto menor<input id="cfgBanSub" maxlength="70" placeholder="Só hoje na pizza calabresa" value="${esc(((c.vitrine || {}).banner || {}).subtitulo || '')}"></label></div>
          <label class="campo">Ao tocar, abre<select id="cfgBanAlvo"><option value="">O cardápio</option>${loja.categorias.map(ct => `<option value="cat:${esc(ct.id)}" ${((c.vitrine || {}).banner || {}).alvo === 'cat:' + ct.id ? 'selected' : ''}>Categoria: ${esc(ct.nome)}</option>${ct.itens.map(it => `<option value="item:${esc(it.id)}" ${((c.vitrine || {}).banner || {}).alvo === 'item:' + it.id ? 'selected' : ''}>&nbsp;&nbsp;Produto: ${esc(it.nome)}</option>`).join('')}`).join('')}</select></label>
          <label class="campo" style="margin-top:10px">Faixa de aviso fina no topo (opcional)<input id="cfgAviso" maxlength="90" placeholder="Ex.: Entrega grátis hoje · Pix na entrega ou retirada" value="${esc((c.vitrine || {}).aviso || '')}"></label>
          <label class="chave" style="margin-top:8px"><input type="checkbox" id="cfgMaisPed" ${(c.vitrine || {}).maisPedidos !== false ? 'checked' : ''}>Mostrar “🔥 Mais pedidos” (montado sozinho pelas vendas dos últimos 30 dias)</label>
          <label class="chave"><input type="checkbox" id="cfgAvalPub" ${(c.vitrine || {}).avaliacoes !== false ? 'checked' : ''}>Mostrar a nota da loja e as avaliações dos clientes na vitrine</label>
          <label class="chave"><input type="checkbox" id="cfgZapFlut" ${(c.vitrine || {}).zap !== false ? 'checked' : ''}>Botão “Dúvidas?” do WhatsApp sempre à vista</label>
          <label class="chave"><input type="checkbox" id="cfgRobo" ${(c.vitrine || {}).robo !== false ? 'checked' : ''}>K'zinho na vitrine: o robô que dá dicas e ajuda o cliente a achar produtos e fazer o pedido</label>
          <p class="sub" style="font-size:13px;margin:6px 0 0">Link com cupom: mande <b>…/loja/${esc(loja.slug)}?cupom=CODIGO</b> e o desconto já entra sozinho para o cliente.</p>
        </div>
      </div>
      <p style="margin:14px 0 0"><button class="btn prim" id="salvarCfg">${icone('check')} Salvar pedidos, pagamento e horário</button></p></div>`;
  }
  function telaLoja() {
    const l = loja;
    return `${cartaoConfig()}<div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
      <div class="cartao"><h3 style="margin-top:0">Funcionamento</h3>
        <label class="campo">Horário escrito na vitrine${l.config.horarioAuto ? ' (com o horário automático ligado, a vitrine mostra o horário de hoje)' : ''}<input id="horario" maxlength="60" value="${esc(l.horario)}"></label><br>
        <label class="campo">Pedido mínimo (R$)<input id="minimo" inputmode="decimal" value="${(l.pedidoMinimo / 100).toFixed(2).replace('.', ',')}"></label><br>
        <label class="campo">WhatsApp da loja (com DDD)<input id="zapLoja" inputmode="tel" value="${esc(l.whatsapp)}"></label></div>
      <div class="cartao"><h3 style="margin-top:0">Cores da loja</h3>
        <div class="linha"><label class="campo">Cor 1<input type="color" id="cor1" value="${esc(l.cor1)}"></label><label class="campo">Cor 2<input type="color" id="cor2" value="${esc(l.cor2)}"></label></div>
        <div style="margin-top:12px;border-radius:12px;overflow:hidden;background:#fff;color:#1d1d24">
          <div id="previa" style="height:46px;background:linear-gradient(135deg,${esc(l.cor1)},${esc(l.cor2)})"></div><div style="padding:10px;font-weight:700">${esc(l.nome)}</div></div></div>
    </div>
    <p><button class="btn prim" id="salvarLoja">${icone('check')} Salvar funcionamento e cores</button></p>
    <div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:16px">
      <div class="cartao"><h3 style="margin-top:0">Logo e capa da vitrine</h3>
        <div class="linha"><div class="foto-previa" style="width:84px;height:84px;border-radius:50%;background:${esc(l.cor1)}">${l.logo ? `<img src="${esc(l.logo)}" alt="">` : `<b style="font-size:24px">${esc(KC.iniciais(l.nome))}</b>`}</div>
          <div><button class="btn peq" id="enviarLogo">${l.logo ? 'Trocar logo' : 'Enviar logo'}</button> ${l.logo ? '<button class="btn peq perigo" id="tirarLogo">Remover</button>' : ''}</div></div>
        <div class="foto-previa" style="width:100%;height:90px;margin-top:12px;background:linear-gradient(135deg,${esc(l.cor1)},${esc(l.cor2)})">${l.capa ? `<img src="${esc(l.capa)}" alt="">` : ''}</div>
        <p style="margin:8px 0 0"><button class="btn peq" id="enviarCapa">${l.capa ? 'Trocar capa' : 'Enviar capa (foto deitada)'}</button> ${l.capa ? '<button class="btn peq perigo" id="tirarCapa">Remover</button>' : ''}</p></div>
      <div class="cartao"><h3 style="margin-top:0">QR Code para mesa e balcão</h3>
        <p class="sub">Imprima e cole na mesa, no balcão, na vitrine e na sacola de entrega. O cliente aponta a câmera e cai direto na sua loja.</p>
        <a class="btn prim" href="qr.html?loja=${esc(l.slug)}" target="_blank" rel="noopener">Imprimir QR Code</a>
        <button class="btn" id="copiarLinkLoja">${icone('link')} Copiar link da loja</button></div>
    </div>
    ${cartaoMesas(l)}
    ${cartaoTotem(l)}
    <div class="cartao" style="margin:16px 0"><h3 style="margin-top:0">Áreas de entrega</h3>
      ${l.areas.map((a, n) => `<div class="item-linha" style="grid-template-columns:1fr 120px 110px auto"><b>${esc(a.bairro)}</b>
        <input aria-label="Taxa ${esc(a.bairro)}" data-taxa="${n}" value="${(a.taxa / 100).toFixed(2).replace('.', ',')}">
        <span class="sub" style="margin:0">${esc(a.tempo)}</span><button class="btn peq perigo" data-tirar="${n}">Remover</button></div>`).join('') || '<p class="sub">Nenhuma área: a loja só aceita retirada.</p>'}
      <div class="linha" style="margin-top:8px"><input class="busca" id="novoBairro" maxlength="50" placeholder="Novo bairro"><input class="busca" style="max-width:130px;flex:none" id="novaTaxa" placeholder="Taxa (R$)"><input class="busca" style="max-width:130px;flex:none" id="novoTempo" placeholder="30–45 min"><button class="btn" id="addBairro">${icone('mais')} Adicionar</button></div></div>
    ${cartaoRaio(l)}
    ${cartaoFeriados(l)}
    <div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">${icone('zap')} WhatsApp e motoboys</h3>
      <p class="sub">${l.whatsappApi ? '<b style="color:var(--ok)">Avisos automáticos ligados</b> (API oficial do WhatsApp Business): o cliente recebe cada mudança de status e o motoboy recebe a entrega com endereço, mapa e contato do cliente.'
        : '<b style="color:var(--aviso)">Avisos no modo manual</b>: em cada pedido aparece o botão do WhatsApp com a mensagem pronta para o cliente e para o motoboy. Para ligar o envio automático, fale com a K\'INFOR.'}</p>
      ${entregadores.map(e => `<div class="item-linha" style="grid-template-columns:1fr auto 150px auto"><b>${esc(e.nome)}</b><span class="sub" style="margin:0">${esc(e.whatsapp)}</span>
        <input aria-label="Valor por entrega de ${esc(e.nome)}" data-valorent="${e.id}" placeholder="R$ por entrega" title="Quanto a loja paga por entrega. Vazio = taxa de entrega do pedido" value="${e.valorEntrega != null ? (e.valorEntrega / 100).toFixed(2).replace('.', ',') : ''}">
        <button class="btn peq perigo" data-tirarent="${e.id}">Remover</button></div>`).join('') || '<p class="sub">Nenhum motoboy cadastrado.</p>'}
      ${entregadores.length ? '<p class="sub" style="font-size:12px;margin:4px 0 0">"R$ por entrega" é o que a loja paga ao motoboy em cada entrega. Deixe vazio para pagar a taxa de entrega de cada pedido.</p>' : ''}
      <div class="linha" style="margin-top:8px"><input class="busca" id="entNome" maxlength="50" placeholder="Nome do motoboy"><input class="busca" style="max-width:200px;flex:none" id="entZap" inputmode="tel" placeholder="WhatsApp com DDD"><button class="btn" id="addEnt">${icone('mais')} Adicionar motoboy</button></div></div>
    <div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">⛔ Clientes bloqueados</h3>
      ${l.config.bloqueados.length ? l.config.bloqueados.map(b => `<div class="item-linha" style="grid-template-columns:1fr auto auto"><span><b>${esc(b.nome || 'Cliente')}</b> · ${esc(b.whatsapp)}<br><span class="sub" style="font-size:12px">${b.modo === 'bloquear' ? 'Bloqueado' : 'Só revisar'} · ${esc(b.motivo)} · ${KC.dataHora(b.criado)}</span></span>
        <a class="btn peq" target="_blank" rel="noopener" href="https://wa.me/55${esc(b.whatsapp)}">${icone('zap')}</a><button class="btn peq" data-desbloq="${esc(b.whatsapp)}">Desbloquear</button></div>`).join('')
        : '<p class="sub">Nenhum cliente bloqueado. Para bloquear, toque em ⛔ no pedido ou adicione pelo número.</p>'}
      <p style="margin:8px 0 0"><button class="btn peq" id="addBloq">${icone('mais')} Bloquear pelo número</button></p></div>
    <div class="cartao"><h3 style="margin-top:0">Cupons</h3>
      ${l.cupons.length ? l.cupons.map((c, n) => `<span class="etiqueta st-ativa" style="margin:0 6px 6px 0">${esc(c.codigo)} · ${c.tipo === 'pct' ? c.valor + '% de desconto' : c.tipo === 'valor' ? brl(c.valor) + ' de desconto' : 'frete grátis'}${c.minimo ? ' · pedido a partir de ' + brl(c.minimo) : ''}${c.validade ? ' · até ' + c.validade.split('-').reverse().join('/') : ''} <button class="btn peq" style="padding:0 6px" data-tirarcupom="${n}" aria-label="Remover cupom">×</button></span>`).join('') : '<p class="sub">Nenhum cupom.</p>'}
      <div class="linha" style="margin-top:10px"><input class="busca" id="cupomCod" maxlength="20" placeholder="CÓDIGO"><select class="busca" style="flex:none;width:auto" id="cupomTipo"><option value="pct">% de desconto</option><option value="valor">R$ de desconto</option><option value="frete">Frete grátis</option></select><input class="busca" style="max-width:110px;flex:none" id="cupomPct" placeholder="% ou R$"><input class="busca" style="max-width:150px;flex:none" id="cupomMin" inputmode="decimal" placeholder="Pedido mínimo R$"><label class="campo" style="flex-direction:row;align-items:center;gap:6px;flex:none">Válido até <input type="date" id="cupomVal"></label><button class="btn" id="addCupom">${icone('mais')} Criar cupom</button></div></div>`;
  }
  // ---------- Mesas e comandas: autoatendimento pelo QR Code ----------
  let mesas = null;
  function cartaoMesas(l) {
    const a = { ativo: false, taxaServico: false, taxaPct: 10, entregaNaMesa: true, zapObrigatorio: false, aceiteAuto: true, ...((l.config || {}).autoatendimento || {}) };
    return `<div class="cartao" style="margin:16px 0" id="cartaoMesas"><h3 style="margin-top:0">Mesas e comandas: o cliente pede pelo QR Code</h3>
      <p class="sub">Cada mesa (ou comanda) tem o seu QR Code. O cliente aponta a câmera, escolhe e pede sem garçom: o pedido entra direto na conta da mesa ou da comanda e vai para a produção. Ele não vê nada do sistema nem da rede da loja; o QR só serve para pedir naquela mesa ou comanda. Se um QR vazar, gere outro e o antigo para de valer.</p>
      <div class="linha" style="flex-wrap:wrap;gap:14px">
        <label class="opcao-l"><input type="checkbox" id="aaAtivo" ${a.ativo ? 'checked' : ''}> Ligar o pedido pela mesa e pela comanda</label>
        <label class="opcao-l"><input type="checkbox" id="aaChamar" ${a.chamar !== false ? 'checked' : ''}> 🔔 Chamar garçom e pedir a conta pelo celular (toca aqui em Pedidos)</label>
        <label class="opcao-l"><input type="checkbox" id="aaAceite" ${a.aceiteAuto ? 'checked' : ''}> Pedido já vai para a produção (sem aceitar um por um)</label>
        <label class="opcao-l"><input type="checkbox" id="aaMesa" ${a.entregaNaMesa ? 'checked' : ''}> Levamos o pedido até o cliente (desmarcado: cliente retira no balcão)</label>
        <label class="opcao-l"><input type="checkbox" id="aaZap" ${a.zapObrigatorio ? 'checked' : ''}> Pedir o WhatsApp do cliente (para os avisos)</label>
        <label class="opcao-l"><input type="checkbox" id="aaTaxa" ${a.taxaServico ? 'checked' : ''}> Cobrar taxa de serviço no autoatendimento</label>
        <label class="campo" style="flex:0 0 120px">Taxa (%)<input id="aaPct" inputmode="numeric" maxlength="2" value="${a.taxaPct}"></label>
        <button class="btn prim" id="aaSalvar">${icone('check')} Salvar</button></div>
      ${['mesa', 'comanda'].map(t => `<div class="bloco-mesas"><h4>${t === 'mesa' ? '🍽 Mesas' : '🎫 Comandas'}</h4>
        <p class="sub" style="font-size:13px;margin:0 0 8px">${t === 'mesa' ? 'Placa com o QR fixa na mesa: quem senta ali pede pela mesa.' : 'Cartão com o QR que o cliente leva com ele (bar, balada, praça de alimentação, self-service): o pedido vai para a comanda dele.'}</p>
        <div class="linha" style="flex-wrap:wrap;gap:8px"><input class="busca" data-msde="${t}" inputmode="numeric" placeholder="De (ex.: 1)" style="max-width:110px;flex:none"><input class="busca" data-msate="${t}" inputmode="numeric" placeholder="Até (ex.: ${t === 'mesa' ? 20 : 100})" style="max-width:110px;flex:none">
          <button class="btn" data-mscriar="${t}">Criar ${t === 'mesa' ? 'mesas' : 'comandas'}</button>
          <a class="btn" target="_blank" rel="noopener" href="qr.html?loja=${esc(l.slug)}&mesas=${t}${lojaParam ? '&painel=' + encodeURIComponent(lojaParam) : ''}">${icone('impressora')} Imprimir QR das ${t === 'mesa' ? 'mesas' : 'comandas'}</a></div>
        <div data-mslista="${t}" class="sub" style="margin-top:10px">Carregando…</div></div>`).join('')}
      </div>`;
  }
  function desenharMesas() {
    if (!$('#cartaoMesas') || !mesas) return;
    ['mesa', 'comanda'].forEach(t => { const el = $(`[data-mslista="${t}"]`), lista = mesas.filter(m => m.tipo === t);
    el.innerHTML = lista.length ? `<div class="chips-mesa">${lista.map(m => `<span class="chip-mesa ${m.ativa ? '' : 'off'}"><b>${m.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${esc(m.numero)}</b>
      <a href="qr.html?loja=${esc(loja.slug)}&mesas=${m.id}${lojaParam ? '&painel=' + encodeURIComponent(lojaParam) : ''}" target="_blank" rel="noopener" title="Imprimir o QR desta ${m.tipo}">QR</a>
      <button type="button" data-msqr="${m.id}" title="Gerar outro QR (o antigo para de valer)">↻</button><button type="button" data-msativa="${m.id}" title="${m.ativa ? 'Desligar' : 'Ligar'} esta ${m.tipo}">${m.ativa ? '⏸' : '▶'}</button><button type="button" data-msdel="${m.id}" title="Excluir">✕</button></span>`).join('')}</div>`
      : `Nenhuma ${t} ainda. Informe de qual a qual número e clique em “Criar ${t === 'mesa' ? 'mesas' : 'comandas'}”.`; });
  }
  function ligarMesas() {
    if (!$('#cartaoMesas')) return;
    (mesas ? Promise.resolve(mesas) : KC.api('GET', '/api/painel/mesas' + q)).then(l => { mesas = l; desenharMesas(); }).catch(KC.mostrarErro);
    $('#aaSalvar').onclick = KC.tentar(() => salvarLoja({ config: { autoatendimento: { ativo: $('#aaAtivo').checked, chamar: $('#aaChamar').checked, aceiteAuto: $('#aaAceite').checked, entregaNaMesa: $('#aaMesa').checked, zapObrigatorio: $('#aaZap').checked, taxaServico: $('#aaTaxa').checked, taxaPct: parseInt($('#aaPct').value || '0', 10) } } }, 'Autoatendimento na mesa salvo.'));
    $$('[data-mscriar]').forEach(b => b.onclick = KC.tentar(async () => { const t = b.dataset.mscriar, de = $(`[data-msde="${t}"]`).value, ate = $(`[data-msate="${t}"]`).value;
      const r = await KC.api('POST', '/api/painel/mesas' + q, { tipo: t, de: parseInt(de, 10), ate: parseInt(ate || de, 10) }); mesas = r.mesas; desenharMesas();
      KC.aviso(r.criadas ? `${r.criadas} ${t === 'mesa' ? 'mesa(s)' : 'comanda(s)'} criada(s), cada uma com o seu QR.` : 'Esses números já existiam.'); }));
    $('#cartaoMesas').onclick = KC.tentar(async e => { if (!e.target.closest('.chips-mesa')) return; const b = e.target.closest('button'); if (!b) return; const m = mesas.find(x => x.id === +(b.dataset.msqr || b.dataset.msativa || b.dataset.msdel));
      if (b.dataset.msqr && confirm(`Gerar outro QR para ${m.tipo} ${m.numero}? O QR impresso hoje para de funcionar: imprima e troque o da mesa.`)) mesas = await KC.api('POST', `/api/painel/mesas/${m.id}/novo-qr` + q);
      if (b.dataset.msativa) mesas = await KC.api('PATCH', `/api/painel/mesas/${m.id}` + q, { ativa: !m.ativa });
      if (b.dataset.msdel && confirm(`Excluir ${m.tipo} ${m.numero}? O QR dela para de funcionar.`)) mesas = await KC.api('DELETE', `/api/painel/mesas/${m.id}` + q);
      desenharMesas(); });
  }
  // ---------- Totem de autoatendimento no balcão ----------
  function cartaoTotem(l) {
    const t = { ativo: false, token: '', pin: '', descanso: 60, consumo: true, sugestao: true, pix: true, caixa: true, imprimir: false, aceiteAuto: false, mensagem: '', ...((l.config || {}).totem || {}) };
    const temPix = !!((l.config || {}).pix || {}).chave, link = t.token ? location.origin + '/totem/' + t.token : '';
    return `<div class="cartao" style="margin:16px 0" id="cartaoTotem"><h3 style="margin-top:0">🖥️ Totem de autoatendimento</h3>
      <p class="sub">Um tablet ou totem com navegador no balcão: o cliente vê o cardápio com fotos, monta o pedido, informa o nome, paga no Pix pela tela ou escolhe pagar no caixa e recebe a senha. O pedido chega aqui em Pedidos como <b>Totem</b>. Sem nada para instalar: abra o link do totem no aparelho em tela cheia.</p>
      <div class="linha" style="flex-wrap:wrap;gap:14px">
        <label class="opcao-l"><input type="checkbox" id="ttAtivo" ${t.ativo ? 'checked' : ''}> Ligar o totem</label>
        <label class="opcao-l"><input type="checkbox" id="ttConsumo" ${t.consumo ? 'checked' : ''}> Perguntar “comer aqui ou levar”</label>
        <label class="opcao-l"><input type="checkbox" id="ttSugestao" ${t.sugestao ? 'checked' : ''}> Sugerir acompanhamento antes de fechar (bebida, sobremesa…)</label>
        <label class="opcao-l"><input type="checkbox" id="ttPix" ${t.pix ? 'checked' : ''}> Pagar no Pix pela tela (QR Code com o valor)${temPix ? '' : ' <small style="color:#b45309">· cadastre a chave Pix em Minha loja</small>'}</label>
        <label class="opcao-l"><input type="checkbox" id="ttCaixa" ${t.caixa ? 'checked' : ''}> Pagar no caixa (cartão ou dinheiro)</label>
        <label class="opcao-l"><input type="checkbox" id="ttImprimir" ${t.imprimir ? 'checked' : ''}> Imprimir a senha no totem</label>
        <label class="opcao-l"><input type="checkbox" id="ttAceite" ${t.aceiteAuto ? 'checked' : ''}> Pedido já vai para a produção (sem aceitar um por um)</label></div>
      <div class="linha" style="flex-wrap:wrap;gap:10px;margin-top:10px">
        <label class="campo" style="flex:0 0 170px">Voltar ao início após (seg.)<input id="ttDescanso" inputmode="numeric" maxlength="3" value="${t.descanso}"></label>
        <label class="campo" style="flex:0 0 170px">PIN para sair (4 a 8 números)<input id="ttPin" inputmode="numeric" maxlength="8" value="${esc(t.pin)}" autocomplete="off"></label>
        <label class="campo" style="flex:1 1 240px">Frase da tela inicial<input id="ttMsg" maxlength="80" value="${esc(t.mensagem)}" placeholder="Ex.: Peça aqui e pague sem fila"></label>
        <button class="btn prim" id="ttSalvar">${icone('check')} Salvar</button></div>
      ${link && t.ativo ? `<div class="linha" style="flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center"><code class="link-totem" style="word-break:break-all;background:#00000033;border:1px solid #ffffff22;color:inherit;padding:6px 10px;border-radius:8px">${esc(link)}</code>
        <button class="btn" id="ttCopiar">Copiar link</button><a class="btn" target="_blank" rel="noopener" href="${esc(link)}">Abrir o totem</a><button class="btn" id="ttNovo" title="O link antigo para de funcionar">↻ Gerar outro link</button></div>
        <p class="sub" style="font-size:13px;margin-top:8px">No totem: abra o link no Chrome e deixe em tela cheia (no Windows, atalho do Chrome com <code>--kiosk --kiosk-printing</code> para imprimir a senha direto). Para sair, toque 5 vezes no canto de baixo à esquerda da tela e digite o PIN.</p>` : ''}
      </div>`;
  }
  function ligarTotem() {
    if (!$('#ttSalvar')) return;
    const dados = extra => ({ config: { totem: { ativo: $('#ttAtivo').checked, consumo: $('#ttConsumo').checked, sugestao: $('#ttSugestao').checked, pix: $('#ttPix').checked, caixa: $('#ttCaixa').checked,
      imprimir: $('#ttImprimir').checked, aceiteAuto: $('#ttAceite').checked, descanso: parseInt($('#ttDescanso').value, 10) || 60, pin: $('#ttPin').value.trim(), mensagem: $('#ttMsg').value.trim(), ...extra } } });
    $('#ttSalvar').onclick = KC.tentar(() => salvarLoja(dados(), $('#ttAtivo').checked ? 'Totem salvo. Abra o link do totem no aparelho do balcão.' : 'Totem salvo.'));
    if ($('#ttCopiar')) $('#ttCopiar').onclick = () => KC.copiar($('.link-totem').textContent, 'Link do totem copiado.');
    if ($('#ttNovo')) $('#ttNovo').onclick = KC.tentar(async () => { if (confirm('Gerar outro link para o totem? O link de hoje para de funcionar: abra o novo no aparelho.')) await salvarLoja(dados({ novoLink: true }), 'Link novo do totem gerado.'); });
  }
  const salvarCfg = (cfg, msg) => salvarLoja({ config: cfg }, msg);
  // ---- Entrega por raio (km) ----
  function cartaoRaio(l) {
    const e = l.config.entregaRaio || { ativo: false, faixas: [], maxKm: 10 }, v = n => (n === null || n === undefined ? '' : String(n));
    return `<div class="cartao" style="margin:16px 0"><h3 style="margin-top:0">📍 Entrega por raio (km)</h3>
      <p class="sub">Em vez de bairros, o cliente toca em "Usar minha localização" e a taxa sai da faixa de distância em linha reta até a loja. Funciona junto com os bairros: se o cliente escolher um bairro da lista, vale o bairro.</p>
      <label class="chave"><input type="checkbox" id="raioAtivo" ${e.ativo ? 'checked' : ''}> Ligar entrega por raio</label>
      <div class="linha" style="margin-top:8px"><input class="busca" style="max-width:150px" id="raioLat" placeholder="Latitude" value="${v(e.lat)}"><input class="busca" style="max-width:150px" id="raioLng" placeholder="Longitude" value="${v(e.lng)}">
        <button class="btn" id="raioAqui" type="button">Usar a localização desta tela</button></div>
      <p class="sub" style="margin:4px 0 8px">Abra o painel no computador ou no celular que está na loja e toque no botão, ou copie a latitude e a longitude do Google Maps (clique com o botão direito no ponto da loja).</p>
      <div class="linha"><label class="campo-l" style="max-width:150px">Entrega até (km)<input id="raioMax" inputmode="decimal" value="${v(e.maxKm).replace('.', ',')}"></label>
        <label class="campo-l" style="max-width:200px">Tempo mostrado<input id="raioTempo" maxlength="30" value="${esc(e.tempo || '')}"></label></div>
      <h4 style="margin:10px 0 4px">Faixas</h4>
      ${(e.faixas || []).map((f, n) => `<div class="item-linha" style="grid-template-columns:1fr 130px auto"><span>Até <b>${String(f.ate).replace('.', ',')} km</b></span><input aria-label="Taxa até ${f.ate} km" data-raiotaxa="${n}" value="${(f.taxa / 100).toFixed(2).replace('.', ',')}"><button class="btn peq perigo" data-raiotirar="${n}" type="button">Remover</button></div>`).join('') || '<p class="sub">Nenhuma faixa.</p>'}
      <div class="linha" style="margin-top:8px"><input class="busca" style="max-width:130px" id="faixaAte" placeholder="Até (km)"><input class="busca" style="max-width:130px" id="faixaTaxa" placeholder="Taxa (R$)"><button class="btn" id="faixaAdd" type="button">Adicionar faixa</button></div>
      <div class="linha" style="margin-top:12px"><button class="btn prim" id="raioSalvar" type="button">Salvar entrega por raio</button></div></div>`;
  }
  function ligarRaio() {
    const lerFaixas = () => (loja.config.entregaRaio.faixas || []).map(f => ({ ...f }));
    const montar = faixas => ({ ativo: $('#raioAtivo').checked, lat: $('#raioLat').value.replace(',', '.'), lng: $('#raioLng').value.replace(',', '.'), maxKm: +($('#raioMax').value || '0').replace(',', '.'), tempo: $('#raioTempo').value, faixas });
    $('#raioAqui').onclick = () => { if (!navigator.geolocation) { KC.aviso('Este aparelho não informa a localização. Digite a latitude e a longitude.'); return; }
      navigator.geolocation.getCurrentPosition(p => { $('#raioLat').value = p.coords.latitude.toFixed(6); $('#raioLng').value = p.coords.longitude.toFixed(6); KC.aviso('Localização marcada. Toque em Salvar.'); }, () => KC.aviso('Não consegui a localização. Permita no navegador ou digite a latitude e a longitude.'), { enableHighAccuracy: true, timeout: 12000 }); };
    $('#faixaAdd').onclick = KC.tentar(async () => { const ate = +($('#faixaAte').value || '0').replace(',', '.'), taxa = KC.reais($('#faixaTaxa').value || '0'); if (!(ate > 0)) { KC.aviso('Diga até quantos km vale a faixa.'); return; } if (!(taxa >= 0)) { KC.aviso('Taxa inválida.'); return; }
      await salvarCfg({ entregaRaio: montar([...lerFaixas(), { ate, taxa }]) }, 'Faixa adicionada.'); });
    $$('[data-raiotirar]').forEach(b => b.onclick = KC.tentar(async () => salvarCfg({ entregaRaio: montar(lerFaixas().filter((f, n) => n !== +b.dataset.raiotirar)) }, 'Faixa removida.')));
    $$('[data-raiotaxa]').forEach(i => i.onchange = KC.tentar(async () => { const fx = lerFaixas(); fx[+i.dataset.raiotaxa].taxa = KC.reais(i.value); await salvarCfg({ entregaRaio: montar(fx) }, 'Taxa atualizada.'); }));
    $('#raioSalvar').onclick = KC.tentar(async () => salvarCfg({ entregaRaio: montar(lerFaixas()) }, 'Entrega por raio salva.'));
  }
  // ---- Feriados e dias especiais ----
  function cartaoFeriados(l) {
    const fs = l.config.feriados || [], br = d => d.split('-').reverse().join('/');
    return `<div class="cartao" style="margin:16px 0"><h3 style="margin-top:0">🎄 Feriados e dias especiais</h3>
      <p class="sub">Nessas datas o horário da semana não vale: a loja fica fechada o dia todo ou abre no horário que você escolher. Precisa do <b>horário automático</b> ligado.</p>
      ${fs.map((f, n) => `<div class="item-linha" style="grid-template-columns:110px 1fr 1fr auto"><b>${br(f.data)}</b><span>${esc(f.nome || '')}</span><span class="sub" style="margin:0">${f.fechado ? 'Fechado' : f.turnos.map(t => `${t.ini} às ${t.fim}`).join(' e ')}</span><button class="btn peq perigo" data-ferirar="${n}" type="button">Remover</button></div>`).join('') || '<p class="sub">Nenhum feriado cadastrado.</p>'}
      <div class="linha" style="margin-top:8px"><input class="busca" style="max-width:160px" type="date" id="ferData"><input class="busca" style="max-width:180px" id="ferNome" maxlength="40" placeholder="Nome (ex.: Natal)">
        <label class="chave"><input type="checkbox" id="ferFechado" checked> Fechado</label>
        <input class="busca" style="max-width:100px" type="time" id="ferIni" value="18:00" disabled><input class="busca" style="max-width:100px" type="time" id="ferFim" value="23:00" disabled>
        <button class="btn" id="ferAdd" type="button">Adicionar</button></div></div>`;
  }
  function ligarFeriados() {
    const fs = () => (loja.config.feriados || []).map(f => ({ ...f }));
    $('#ferFechado').onchange = () => { $('#ferIni').disabled = $('#ferFim').disabled = $('#ferFechado').checked; };
    $('#ferAdd').onclick = KC.tentar(async () => { if (!$('#ferData').value) { KC.aviso('Escolha a data.'); return; }
      const fechado = $('#ferFechado').checked;
      await salvarCfg({ feriados: [...fs(), { data: $('#ferData').value, nome: $('#ferNome').value, fechado, turnos: fechado ? [] : [{ ini: $('#ferIni').value, fim: $('#ferFim').value }] }] }, 'Feriado adicionado.'); });
    $$('[data-ferirar]').forEach(b => b.onclick = KC.tentar(async () => salvarCfg({ feriados: fs().filter((f, n) => n !== +b.dataset.ferirar) }, 'Feriado removido.')));
  }
  async function salvarLoja(campos, msg) {
    loja = await KC.api('PATCH', '/api/painel/loja' + q, campos);
    if (msg) KC.aviso(msg.replace('{estado}', loja.aberta ? 'aberta' : 'fechada'));
    desenhar();
  }
  function ligarConfig() {
    const valor = (d, n, k) => $(`[data-dia="${d}"][data-turno="${n}"][data-k="${k}"]`).value;
    const semana = () => DIAS.map((_, d) => [0, 1].map(n => ({ ini: valor(d, n, 'ini'), fim: valor(d, n, 'fim') })).filter(t => t.ini || t.fim));
    $('#copiarSegunda').onclick = () => {
      [0, 2, 3, 4, 5, 6].forEach(d => [0, 1].forEach(n => ['ini', 'fim'].forEach(k => { $(`[data-dia="${d}"][data-turno="${n}"][data-k="${k}"]`).value = valor(1, n, k); })));
      KC.aviso('Horário de segunda copiado. Ajuste os dias diferentes e salve.');
    };
    $('#limparHorario').onclick = () => { $$('[data-dia]').forEach(i => { i.value = ''; }); };
    // Consultas cadastrais do perfil da loja (padrão da casa): CNPJ preenche a ficha completa
    // (+ IE pela CNPJ.ws) e o CEP preenche o endereço. Nunca sobrescreve o que já foi digitado;
    // DV inválido nem é consultado; fonte fora do ar = segue manual.
    const fiscalStatus = msg => { const s = $('#fiscalStatus'); if (s) s.textContent = msg; };
    const comporEnderecoRetirada = () => {
      const end = $('#cfgEndereco');
      if (!end || end.value.trim()) return;
      const partes = [[$('#cfgLogradouro').value, $('#cfgNumero').value].filter(v => v.trim()).join(', '), $('#cfgBairro').value].filter(v => v.trim());
      if (partes.length) end.value = partes.join(' - ');
    };
    let cnpjConsultado = '';
    const buscarCnpj = async () => {
      const bruto = $('#cfgCnpj').value, cnpj = KC.digitos(bruto);
      if (!cnpj || cnpj === cnpjConsultado) return;
      if (cnpj.length !== 14) { fiscalStatus('CNPJ incompleto: são 14 dígitos. A busca é feita quando o CNPJ está completo.'); return; }
      if (!KC.documentoValido(cnpj)) { fiscalStatus('CNPJ com dígitos inválidos. Confira o número — ele não foi consultado.'); return; }
      cnpjConsultado = cnpj;
      fiscalStatus('Buscando os dados do CNPJ…');
      try {
        const d = await KC.consultarCnpj(cnpj);
        const n = KC.preencherVazios({ cfgRazao: d.razaoSocial, cfgFantasia: d.nomeFantasia, cfgCep: d.cep, cfgLogradouro: d.logradouro,
          cfgNumero: d.numero, cfgComplemento: d.complemento, cfgBairro: d.bairro, cfgCidade: d.cidade, cfgUf: d.uf });
        comporEnderecoRetirada();
        fiscalStatus(n ? 'Dados do CNPJ preenchidos. Confira e salve.' : 'CNPJ encontrado, mas os campos já estavam preenchidos — nada foi alterado.');
        const ie = await KC.consultarIe(cnpj, $('#cfgUf').value.trim().toUpperCase() || d.uf);
        if (ie && !$('#cfgIe').value.trim()) { $('#cfgIe').value = ie; fiscalStatus('Ficha completa preenchida, com a inscrição estadual. Confira e salve.'); }
      } catch (e) { cnpjConsultado = ''; fiscalStatus(e.message + ' O cadastro continua manual.'); }
    };
    let cepConsultado = '';
    const buscarCep = async () => {
      const cep = KC.digitos($('#cfgCep').value);
      if (!cep || cep === cepConsultado) return;
      if (cep.length !== 8) { fiscalStatus('CEP incompleto: são 8 dígitos.'); return; }
      cepConsultado = cep;
      fiscalStatus('Buscando o endereço do CEP…');
      try {
        const d = await KC.consultarCep(cep);
        const n = KC.preencherVazios({ cfgLogradouro: d.logradouro, cfgBairro: d.bairro, cfgCidade: d.cidade, cfgUf: d.uf });
        comporEnderecoRetirada();
        fiscalStatus(n ? 'Endereço do CEP preenchido. Confira e salve.' : 'CEP encontrado, mas o endereço já estava preenchido — nada foi alterado.');
      } catch (e) { cepConsultado = ''; fiscalStatus(e.message); }
    };
    $('#cfgCnpj').addEventListener('change', buscarCnpj);
    $('#cfgCep').addEventListener('change', buscarCep);
    $('#salvarCfg').onclick = KC.tentar(async () => {
      const cnpjDigitado = KC.digitos($('#cfgCnpj').value);
      if (cnpjDigitado && !KC.documentoValido(cnpjDigitado)) { KC.aviso('CNPJ com dígitos inválidos. Confira o número ou apague o CNPJ para salvar.', 5000); $('#cfgCnpj').focus(); return; }
      const fiscal = { cnpj: cnpjDigitado, razaoSocial: $('#cfgRazao').value, nomeFantasia: $('#cfgFantasia').value, ie: $('#cfgIe').value,
        cep: KC.digitos($('#cfgCep').value), logradouro: $('#cfgLogradouro').value, numero: $('#cfgNumero').value, complemento: $('#cfgComplemento').value,
        bairro: $('#cfgBairro').value, cidade: $('#cfgCidade').value, uf: $('#cfgUf').value.trim().toUpperCase() };
      const config = { aceiteAuto: $('#cfgAceite').checked, horarioAuto: $('#cfgHorarioAuto').checked,
        tempoEntrega: parseInt($('#cfgTempoEnt').value, 10), tempoRetirada: parseInt($('#cfgTempoRet').value, 10),
        ultimoPedido: { entrega: parseInt($('#cfgUltEnt').value, 10) || 0, retirada: parseInt($('#cfgUltRet').value, 10) || 0 },
        pagamentos: $$('[data-forma]').filter(i => i.checked).map(i => i.dataset.forma), semana: semana(), fiscal,
        endereco: $('#cfgEndereco').value, pix: { tipo: $('#cfgPixTipo').value, chave: $('#cfgPixChave').value, titular: $('#cfgPixTitular').value, banco: $('#cfgPixBanco').value },
        freteGratisAcima: KC.reais($('#cfgFrete').value || '0') || 0, agendamento: $('#cfgAgenda').checked,
        antecedencia: parseInt($('#cfgAntecedencia').value, 10), diasAgenda: parseInt($('#cfgDiasAgenda').value, 10),
        cashback: { ativo: $('#cfgCash').checked, pct: parseInt($('#cfgCashPct').value, 10), maxUso: parseInt($('#cfgCashMax').value, 10) },
        fidelidade: { ativo: $('#cfgFid').checked, modo: $('#cfgFidModo').value, pedidos: parseInt($('#cfgFidPedidos').value, 10), pct: parseInt($('#cfgFidPct').value, 10),
          cada: KC.reais($('#cfgFidCada').value || '0') || 0, meta: parseInt($('#cfgFidMeta').value, 10) }, linkGoogle: $('#cfgGoogle').value.trim(), instagram: $('#cfgInsta').value.trim(),
        vitrine: { layout: ($('[name=cfgLayout]:checked') || {}).value || 'lista', banner: { ativo: $('#cfgBanner').checked, titulo: $('#cfgBanTit').value.trim(), subtitulo: $('#cfgBanSub').value.trim(), alvo: $('#cfgBanAlvo').value },
          aviso: $('#cfgAviso').value.trim(), maisPedidos: $('#cfgMaisPed').checked, avaliacoes: $('#cfgAvalPub').checked, zap: $('#cfgZapFlut').checked, robo: $('#cfgRobo').checked } };
      await salvarLoja({ config }, config.horarioAuto ? `Salvo. Com o horário automático a loja está ${'{estado}'} agora.` : 'Pedidos, pagamento e horário salvos.');
    });
  }
  function ligarLoja() {
    ligarConfig();
    const fm = $('#cfgFidModo'); if (fm) fm.onchange = () => { $('.fid-pedidos').hidden = fm.value === 'pontos'; $('.fid-pontos').hidden = fm.value !== 'pontos'; };
    $$('[name=cfgLayout]').forEach(r => r.onchange = () => $$('[name=cfgLayout]').forEach(x => x.closest('.modelo-vis').classList.toggle('sel', x.checked)));
    $('#addBloq').onclick = () => bloquearCliente({}, async () => desenhar());
    $$('[data-desbloq]').forEach(b => b.onclick = KC.tentar(async () => { loja = await KC.api('DELETE', `/api/painel/bloqueios/${encodeURIComponent(b.dataset.desbloq)}${q}`); KC.aviso('Cliente desbloqueado.'); desenhar(); }));
    const imagemLoja = campo => KC.tentar(async () => { const url = await KC.enviarFoto(q); await salvarLoja({ [campo]: url }, 'Imagem salva na vitrine.'); });
    $('#enviarLogo').onclick = imagemLoja('logo');
    $('#enviarCapa').onclick = imagemLoja('capa');
    if ($('#tirarLogo')) $('#tirarLogo').onclick = KC.tentar(() => salvarLoja({ logo: '' }, 'Logo removida.'));
    if ($('#tirarCapa')) $('#tirarCapa').onclick = KC.tentar(() => salvarLoja({ capa: '' }, 'Capa removida.'));
    $('#copiarLinkLoja').onclick = () => KC.copiar(location.origin + linkLoja(), 'Link da loja copiado.');
    ligarMesas(); ligarTotem(); ligarRaio(); ligarFeriados();
    ['cor1', 'cor2'].forEach(id => $('#' + id).oninput = () => { $('#previa').style.background = `linear-gradient(135deg,${$('#cor1').value},${$('#cor2').value})`; });
    $('#salvarLoja').onclick = KC.tentar(async () => {
      const minimo = KC.reais($('#minimo').value || '0');
      await salvarLoja({ horario: $('#horario').value, pedidoMinimo: minimo >= 0 ? minimo : -1, whatsapp: $('#zapLoja').value, cor1: $('#cor1').value, cor2: $('#cor2').value }, 'Dados da loja salvos.');
    });
    $$('[data-taxa]').forEach(i => i.onchange = KC.tentar(async () => {
      const areas = loja.areas.map((a, n) => n === +i.dataset.taxa ? { ...a, taxa: KC.reais(i.value) } : a);
      await salvarLoja({ areas }, 'Taxa atualizada.');
    }));
    $$('[data-tirar]').forEach(b => b.onclick = KC.tentar(async () => salvarLoja({ areas: loja.areas.filter((a, n) => n !== +b.dataset.tirar) }, 'Área removida.')));
    $('#addBairro').onclick = KC.tentar(async () => {
      const taxa = KC.reais($('#novaTaxa').value || '0');
      await salvarLoja({ areas: [...loja.areas, { bairro: $('#novoBairro').value, taxa: taxa >= 0 ? taxa : null, tempo: $('#novoTempo').value }] }, 'Área adicionada.');
    });
    $('#addEnt').onclick = KC.tentar(async () => {
      entregadores.push(await KC.api('POST', '/api/painel/entregadores' + q, { nome: $('#entNome').value, whatsapp: $('#entZap').value }));
      KC.aviso('Motoboy cadastrado.'); desenhar();
    });
    $$('[data-valorent]').forEach(i => i.onchange = KC.tentar(async () => {
      const v = i.value.trim() === '' ? null : KC.reais(i.value);
      const e = await KC.api('PATCH', `/api/painel/entregadores/${i.dataset.valorent}${q}`, { valorEntrega: v });
      entregadores = entregadores.map(x => x.id === e.id ? e : x); KC.aviso('Valor por entrega salvo.');
    }));
    $$('[data-tirarent]').forEach(b => b.onclick = KC.tentar(async () => {
      await KC.api('DELETE', `/api/painel/entregadores/${b.dataset.tirarent}${q}`);
      entregadores = entregadores.filter(e => e.id !== +b.dataset.tirarent); desenhar();
    }));
    $$('[data-tirarcupom]').forEach(b => b.onclick = KC.tentar(async () => salvarLoja({ cupons: loja.cupons.filter((c, n) => n !== +b.dataset.tirarcupom) }, 'Cupom removido.')));
    $('#addCupom').onclick = KC.tentar(async () => {
      const tipo = $('#cupomTipo').value;
      const v = $('#cupomPct').value, min = KC.reais($('#cupomMin').value || '0') || 0;
      await salvarLoja({ cupons: [...loja.cupons, { codigo: $('#cupomCod').value, tipo, valor: tipo === 'valor' ? KC.reais(v || '0') : parseInt(v, 10), ...(min ? { minimo: min } : {}), ...($('#cupomVal').value ? { validade: $('#cupomVal').value } : {}) }] }, 'Cupom criado.');
    });
  }

  // ---------- Caixa da loja: abrir, sangria/reforço, fechar com conferência (mesmos modelos da 2kStore) ----------
  const cxApi = (m, cam, corpo) => KC.api(m, '/api/painel/caixa' + cam + q, corpo);
  const dhBR = iso => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const lojaDocCx = () => ({ nome: loja.nome, razao: loja.nome, logo: loja.logo || '', fone: loja.whatsapp || '', endereco: (loja.config || {}).endereco || '' });
  function docFechamento(d, cfg, modelo) {
    if (typeof DOC !== 'undefined') { DOC.loja = lojaDocCx; DOC.prefs = () => ({ fechamento: cfg.modelo, fechSecoes: cfg.secoes, logoLoja: true }); DOC.sistema = () => '2Kclick ' + KC.VERSAO; }
    const r = documentoImpressao('fechamento', { ...d, sistema: '2Kclick ' + KC.VERSAO }, modelo || cfg.modelo, { largura: 72, secoes: secoesFechamento({ fechSecoes: cfg.secoes }) });
    return `<style>${r.css}${r.modelo.startsWith('a4') ? '@page{size:A4;margin:8mm}' : ''}</style>${r.html}`;
  }
  async function imprimirFech(d, cfg, perguntando) {
    if (perguntando && cfg.imprimir === 'nao') return; if (perguntando && cfg.imprimir === 'perguntar' && !confirm('Imprimir o fechamento do caixa?')) return;
    Impressao.imprimir(docFechamento(d, cfg), perguntando ? cfg.copias || 1 : 1);
  }
  async function enviarFech(c, d, cfg) {
    const r = await cxApi('POST', `/${c.id}/enviar`, { html: docFechamento(d, cfg) });
    const msgs = [r.enviados.length ? 'Enviado por ' + r.enviados.map(x => x === 'email' ? 'e-mail' : 'Telegram').join(' e ') + '.' : '', ...r.erros];
    if (r.zaps.length) KC.janela(`<h2>Enviar pelo WhatsApp</h2><p>Toque em cada administrador para abrir o WhatsApp com o fechamento já escrito.</p>
      <div class="linha" style="flex-wrap:wrap;gap:8px">${r.zaps.map(z => `<a class="btn prim" target="_blank" rel="noopener" href="https://wa.me/${z.length <= 11 ? '55' + z : z}?text=${encodeURIComponent(r.texto)}">${icone('zap')} ${esc(z)}</a>`).join('')}</div>
      ${msgs.filter(Boolean).length ? `<p class="sub">${msgs.filter(Boolean).map(esc).join('<br>')}</p>` : ''}<div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button></div>`);
    else if (msgs.filter(Boolean).length) KC.aviso(msgs.filter(Boolean).join(' '));
  }
  let estCx = null;
  async function ligarSessaoCaixa() {
    const alvo = $('#cxSessao'); if (!alvo) return;
    try { estCx = await cxApi('GET', ''); } catch (e) { KC.mostrarErro(e); return; }
    const s = estCx, cfg = s.config, a = s.aberto, d = s.dados, R = d && d.resumo;
    const secs = typeof SECOES_FECHAMENTO !== 'undefined' ? SECOES_FECHAMENTO.filter(([k]) => !['categorias', 'auditoria', 'vendedores'].includes(k)) : [], secOn = typeof secoesFechamento === 'function' ? secoesFechamento({ fechSecoes: cfg.secoes }) : {};
    alvo.innerHTML = `<div class="cartao" style="margin-bottom:16px">${a ? `<div class="linha" style="flex-wrap:wrap"><h3 style="margin:0">Caixa nº ${a.numero} aberto</h3><span class="etiqueta st-ativa">aberto</span><span class="sub" style="margin:0">desde ${dhBR(a.abertoEm)}${a.abertoPor ? ' · ' + esc(a.abertoPor) : ''} · fundo ${brl(a.fundo)}</span></div>
        ${cfg.cego ? '<p class="sub">Caixa cego: os valores ficam escondidos para o operador e o fechamento vai para os administradores.</p>' : `<div class="grade-kpi" style="margin:12px 0">
          <div class="kpi"><span>Vendido (concluídos)</span><b>${brl(R.liquido)}</b></div><div class="kpi"><span>Pedidos</span><b>${d.estat.vendas}</b></div>
          <div class="kpi"><span>Em andamento</span><b>${d.andamento}</b></div><div class="kpi"><span>Dinheiro na gaveta</span><b>${brl((d.formas.find(f => f.forma === 'Dinheiro') || {}).calculado || 0)}</b></div></div>`}
        <div class="linha" style="flex-wrap:wrap;gap:8px"><button class="btn" id="cxSangria">Sangria</button><button class="btn" id="cxReforco">Reforço</button>${cfg.cego ? '' : `<button class="btn" id="cxParcial">${icone('impressora')} Conferência parcial</button>`}<span class="espaco"></span><button class="btn prim" id="cxFechar">${icone('check')} Fechar caixa</button></div>`
      : `<div class="linha" style="flex-wrap:wrap;gap:10px"><h3 style="margin:0">Caixa fechado</h3><span class="sub" style="margin:0">Abra o caixa no começo do expediente: os pedidos concluídos enquanto ele estiver aberto entram no fechamento.</span></div>
        <div class="linha" style="margin-top:10px;gap:8px"><label class="campo" style="max-width:180px">Fundo de caixa (troco)<input id="cxFundo" inputmode="decimal" placeholder="0,00"></label><button class="btn prim" id="cxAbrir" style="align-self:end">Abrir caixa</button></div>`}</div>
      ${s.historico.length ? `<div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">Fechamentos anteriores</h3><table class="tabela tabela-caixa"><thead><tr><th>Caixa</th><th>Aberto</th><th>Fechado</th><th>Operador</th><th></th></tr></thead><tbody>
        ${s.historico.slice(0, 15).map(c => `<tr><td>nº ${c.numero}</td><td>${dhBR(c.abertoEm)}</td><td>${dhBR(c.fechadoEm)}</td><td>${esc(c.fechadoPor || c.abertoPor)}</td><td><button class="btn peq" data-cxver="${c.id}">Ver</button> <button class="btn peq" data-cximp="${c.id}">${icone('impressora')}</button> <button class="btn peq" data-cxenv="${c.id}">Enviar</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      <details class="cartao" style="margin-bottom:16px"><summary style="cursor:pointer"><b>Configurar o fechamento de caixa</b> <span class="sub">modelo, o que sai, impressão, caixa cego e para quem enviar</span></summary><div style="margin-top:12px">
        <div class="linha" style="flex-wrap:wrap;gap:10px"><label class="campo" style="flex:2;min-width:240px">Modelo<select id="cfModelo">${typeof MODELOS_DOC !== 'undefined' ? MODELOS_DOC.fechamento.lista.map(([v, r]) => `<option value="${v}" ${v === cfg.modelo ? 'selected' : ''}>${esc(r)}</option>`).join('') : ''}</select></label>
          <label class="campo" style="flex:1;min-width:160px">Ao fechar<select id="cfImp">${[['auto', 'Imprimir sempre'], ['perguntar', 'Perguntar'], ['nao', 'Não imprimir']].map(([v, r]) => `<option value="${v}" ${v === cfg.imprimir ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
          <label class="campo" style="flex:0 0 90px">Vias<select id="cfCop">${[1, 2, 3].map(n => `<option ${n === cfg.copias ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button class="btn" id="cfAmostra" style="align-self:end">Ver amostra</button></div><br>
        <label class="chave"><input type="checkbox" id="cfCego" ${cfg.cego ? 'checked' : ''}><b>Caixa cego</b>: o operador não vê os valores do sistema nem a diferença; nada é impresso e o fechamento vai só para os administradores.</label><br>
        <p class="sub" style="margin:10px 0 4px"><b>O que sai no fechamento</b></p><div class="linha" style="flex-wrap:wrap;gap:6px 16px">${secs.map(([k, r]) => `<label class="chave"><input type="checkbox" data-cfsec="${k}" ${secOn[k] ? 'checked' : ''}>${esc(r)}</label>`).join('')}</div>
        <p class="sub" style="margin:14px 0 4px"><b>Enviar o fechamento para os administradores</b></p>
        <div class="linha" style="flex-wrap:wrap;gap:6px 16px"><label class="chave"><input type="checkbox" data-cfenv="whatsapp" ${cfg.enviar.whatsapp ? 'checked' : ''}>WhatsApp (abre com o texto pronto para cada número)</label>
          <label class="chave"><input type="checkbox" data-cfenv="telegram" ${cfg.enviar.telegram ? 'checked' : ''}>Telegram (automático, com o arquivo)</label>
          <label class="chave"><input type="checkbox" data-cfenv="email" ${cfg.enviar.email ? 'checked' : ''} ${s.emailLigado ? '' : 'disabled'}>E-mail (automático, com o arquivo)${s.emailLigado ? '' : ' <span class="sub">· peça à K\'INFOR para ligar</span>'}</label></div>
        <div class="linha" style="flex-wrap:wrap;gap:10px;margin-top:8px"><label class="campo" style="flex:1;min-width:220px">WhatsApp dos administradores<input id="cfZaps" value="${esc(cfg.zaps)}" placeholder="85999990000, 85988880000"></label>
          <label class="campo" style="flex:1;min-width:220px">E-mails dos administradores<input id="cfEmails" value="${esc(cfg.emails)}" placeholder="dono@loja.com, gerente@loja.com"></label></div>
        <div class="linha" style="flex-wrap:wrap;gap:10px;margin-top:8px"><label class="campo" style="flex:2;min-width:260px">Robô do Telegram (token do @BotFather)<input id="cfTgTok" value="${esc(cfg.telegramToken)}" placeholder="123456:ABC..." autocomplete="off"></label>
          <label class="campo" style="flex:1;min-width:180px">Chats do Telegram (IDs)<input id="cfTgChats" value="${esc(cfg.telegramChats)}" placeholder="12345678, -100987..."></label></div><br>
        <button class="btn prim" id="cfSalvar">${icone('check')} Salvar</button></div></details>`;
    const cfgTela = () => ({ modelo: $('#cfModelo').value, imprimir: $('#cfImp').value, copias: +$('#cfCop').value, cego: $('#cfCego').checked, secoes: Object.fromEntries($$('[data-cfsec]').map(x => [x.dataset.cfsec, x.checked])),
      enviar: Object.fromEntries($$('[data-cfenv]').map(x => [x.dataset.cfenv, x.checked])), zaps: $('#cfZaps').value, emails: $('#cfEmails').value, telegramToken: $('#cfTgTok').value.trim(), telegramChats: $('#cfTgChats').value });
    $('#cfSalvar').onclick = KC.tentar(async () => { await salvarLoja({ config: { caixa: cfgTela() } }, 'Fechamento de caixa configurado.'); });
    $('#cfAmostra').onclick = () => { const am = amostrasDoc().fechamento; KC.janela(`<h2>Amostra do fechamento</h2><div id="cfPrev" style="background:#fff;color:#000;padding:10px;overflow:auto;max-height:65vh;width:fit-content;margin:auto"></div><div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button></div>`, j => { $('#cfPrev', j).attachShadow({ mode: 'open' }).innerHTML = docFechamento(am, cfgTela()); }); };
    const ver = async id => { const r = await cxApi('GET', '/' + id); KC.janela(`<h2>Fechamento do caixa nº ${r.caixa.numero}</h2><div id="cfVer" style="background:#fff;color:#000;padding:10px;overflow:auto;max-height:65vh;width:fit-content;margin:auto"></div><div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><button class="btn prim" id="cfImpV">${icone('impressora')} Imprimir</button></div>`, j => { $('#cfVer', j).attachShadow({ mode: 'open' }).innerHTML = docFechamento(r.dados, cfg); $('#cfImpV', j).onclick = () => imprimirFech(r.dados, cfg); }); };
    $$('[data-cxver]').forEach(b => b.onclick = KC.tentar(() => ver(b.dataset.cxver)));
    $$('[data-cximp]').forEach(b => b.onclick = KC.tentar(async () => { const r = await cxApi('GET', '/' + b.dataset.cximp); imprimirFech(r.dados, cfg); }));
    $$('[data-cxenv]').forEach(b => b.onclick = KC.tentar(async () => { const r = await cxApi('GET', '/' + b.dataset.cxenv); await enviarFech(r.caixa, r.dados, cfg); }));
    if (!a) { $('#cxAbrir').onclick = KC.tentar(async () => { await cxApi('POST', '/abrir', { fundo: KC.reais($('#cxFundo').value || '0') }); KC.aviso('Caixa aberto.'); ligarSessaoCaixa(); }); return; }
    const mov = tipo => KC.janela(`<h2>${tipo === 'sangria' ? 'Sangria (retirada)' : 'Reforço (entrada de troco)'}</h2><label class="campo">Valor<input id="mvV" inputmode="decimal" placeholder="0,00"></label><br><label class="campo">Motivo<input id="mvM" maxlength="80" placeholder="${tipo === 'sangria' ? 'Ex.: depósito, pagamento de fornecedor' : 'Ex.: troco'}"></label>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn prim" id="mvOk">Lançar</button></div>`, (j, fechar) => { $('#mvV', j).focus();
      $('#mvOk', j).onclick = KC.tentar(async () => { await cxApi('POST', '/movimento', { tipo, valor: KC.reais($('#mvV', j).value || '0'), motivo: $('#mvM', j).value }); fechar(); KC.aviso(tipo === 'sangria' ? 'Sangria lançada.' : 'Reforço lançado.'); ligarSessaoCaixa(); }); });
    $('#cxSangria').onclick = () => mov('sangria'); $('#cxReforco').onclick = () => mov('reforco');
    if ($('#cxParcial')) $('#cxParcial').onclick = () => imprimirFech(d, cfg);
    $('#cxFechar').onclick = () => {
      const formas = [...new Set([...s.formas, 'Dinheiro', ...d.formas.map(f => f.forma)])];
      KC.janela(`<h2>Fechar o caixa nº ${a.numero}</h2><p class="sub">${cfg.cego ? 'Conte e informe quanto há de cada forma de pagamento (deixe em branco o que não tiver).' : 'Informe quanto há de cada forma. A diferença aparece ao lado.'}</p>
        <table class="tabela tabela-caixa"><thead><tr><th>Forma</th>${cfg.cego ? '' : '<th>Sistema</th>'}<th>Informado</th>${cfg.cego ? '' : '<th>Diferença</th>'}</tr></thead><tbody>
        ${formas.map((f, n) => { const calc = (d.formas.find(x => x.forma === f) || {}).calculado || 0; return `<tr><td>${esc(f)}</td>${cfg.cego ? '' : `<td>${brl(calc)}</td>`}<td><input data-dcl="${n}" inputmode="decimal" placeholder="0,00" style="max-width:120px"></td>${cfg.cego ? '' : `<td data-dif="${n}" data-calc="${calc}">—</td>`}</tr>`; }).join('')}</tbody></table>
        <label class="campo">Observações<input id="fcObs" maxlength="200"></label>${d.andamento ? `<p class="erro-caixa">${d.andamento} pedido(s) ainda em andamento: eles não entram neste fechamento.</p>` : ''}
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn prim" id="fcOk">${icone('check')} Fechar caixa</button></div>`, (j, fechar) => {
        $$('[data-dcl]', j).forEach(i => i.oninput = () => { const td = $(`[data-dif="${i.dataset.dcl}"]`, j); if (td) td.textContent = i.value ? brl(KC.reais(i.value) - Number(td.dataset.calc)) : '—'; });
        $('#fcOk', j).onclick = KC.tentar(async () => {
          const declarado = Object.fromEntries(formas.map((f, n) => [f, KC.reais($(`[data-dcl="${n}"]`, j).value || '0')]));
          const r = await cxApi('POST', '/fechar', { declarado, obs: $('#fcObs', j).value, mesmoComPedidos: true }); fechar(); KC.aviso(`Caixa nº ${r.caixa.numero} fechado.`);
          if (!cfg.cego) await imprimirFech(r.dados, cfg, true);
          if (cfg.cego || cfg.enviar.whatsapp || cfg.enviar.telegram || cfg.enviar.email) await enviarFech(r.caixa, r.dados, cfg).catch(KC.mostrarErro);
          ligarSessaoCaixa();
        });
      });
    };
  }

  // ---------- Caixa do dia e acerto dos motoboys ----------
  const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let diaCaixa = null;
  const periodoDe = dia => { const [a, m, d] = dia.split('-').map(Number), ini = new Date(a, m - 1, d); return { de: ini.toISOString(), ate: new Date(a, m - 1, d + 1).toISOString() }; };
  const pct = n => String(n).replace('.', ',') + '%';
  function telaCaixa() {
    const cego = ((loja.config || {}).caixa || {}).cego;
    return `<div id="cxSessao"><p class="sub">Carregando o caixa…</p></div>` + (cego ? '<p class="sub">Caixa cego: o movimento do dia fica só com os administradores (no fechamento enviado a eles).</p>' : `<h2 style="margin:22px 0 10px">Movimento do dia</h2>` + telaCaixaDia());
  }
  function telaCaixaDia() {
    diaCaixa = diaCaixa || hojeLocal();
    return `<div class="linha" style="margin-bottom:12px"><label class="campo" style="flex-direction:row;align-items:center;gap:8px">Dia <input type="date" id="diaCaixa" value="${diaCaixa}"></label>
      <span class="espaco"></span><button class="btn peq" id="atualizarCaixa">Atualizar</button><button class="btn peq prim" id="imprimirFechamento" disabled>${icone('impressora')} Imprimir fechamento</button></div><div id="caixa"><p class="sub">Carregando o caixa…</p></div>`;
  }
  async function ligarCaixa() {
    ligarSessaoCaixa();
    if (!$('#diaCaixa')) return;
    $('#diaCaixa').onchange = e => { diaCaixa = e.target.value || hojeLocal(); desenhar(); };
    $('#atualizarCaixa').onclick = () => desenhar();
    const per = periodoDe(diaCaixa);
    let c;
    try { c = await KC.api('GET', `/api/painel/acerto${q ? q + '&' : '?'}de=${encodeURIComponent(per.de)}&ate=${encodeURIComponent(per.ate)}`); }
    catch (e) { KC.mostrarErro(e); return; }
    const alvo = $('#caixa');
    if (!alvo) return;
    const dataBR = diaCaixa.split('-').reverse().join('/');
    const formas = Object.entries(c.formasConcluidos).sort((a, b) => b[1].total - a[1].total);
    const F = c.fechamento, E = F.estatisticas;
    alvo.innerHTML = `<div class="grade-kpi">
        <div class="kpi"><span>Recebido (concluídos)</span><b>${brl(c.totalConcluidos)}</b></div>
        <div class="kpi"><span>Pedidos concluídos</span><b>${c.qtdConcluidos}</b></div>
        <div class="kpi"><span>Em andamento</span><b>${c.qtdAndamento} · ${brl(c.totalTodos - c.totalConcluidos)}</b></div>
        <div class="kpi"><span>Taxas de entrega</span><b>${brl(c.taxas)}</b></div></div>
      <div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">Por forma de pagamento (pedidos concluídos em ${dataBR})</h3>
        ${formas.length ? `<table class="tabela tabela-caixa"><thead><tr><th>Forma</th><th>Pedidos</th><th>Total</th></tr></thead><tbody>${formas.map(([f, v]) => `<tr><td>${esc(f)}</td><td>${v.qtd}</td><td><b>${brl(v.total)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nenhum pedido concluído neste dia.</p>'}
        ${formas.length ? `<table class="tabela tabela-caixa" style="margin-top:10px"><tbody>
          <tr><td>Produtos</td><td><b>${brl(F.subtotal)}</b></td></tr><tr><td>Taxas de entrega</td><td><b>${brl(F.taxas)}</b></td></tr>
          <tr><td>Descontos (cupons)</td><td><b>− ${brl(F.descontos)}</b></td></tr><tr><td><b>Total recebido</b></td><td><b>${brl(c.totalConcluidos)}</b></td></tr></tbody></table>` : ''}</div>
      <div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div class="cartao"><h3 style="margin-top:0">Estatísticas do dia</h3>
          <table class="tabela tabela-caixa"><tbody>
            <tr><td>Pedidos recebidos</td><td><b>${E.recebidos}</b></td></tr>
            <tr><td>Efetivados (concluídos)</td><td><b>${E.efetivados}</b> <span class="sub">${pct(E.pctEfetivados)}</span></td></tr>
            <tr><td>Cancelados ou recusados</td><td><b>${E.cancelados}</b> <span class="sub">${pct(E.pctCancelados)}</span></td></tr>
            <tr><td>Ainda em andamento</td><td><b>${E.andamento}</b></td></tr>
            <tr><td>Ticket médio</td><td><b>${brl(E.ticketMedio)}</b></td></tr>
            <tr><td>Entregas · retiradas</td><td><b>${E.entregas} · ${E.retiradas}</b></td></tr></tbody></table></div>
        <div class="cartao"><h3 style="margin-top:0">Por origem do pedido</h3>
          ${Object.keys(F.porOrigem || {}).length ? `<table class="tabela tabela-caixa"><thead><tr><th>Origem</th><th>Pedidos</th><th>Total</th></tr></thead><tbody>${Object.entries(F.porOrigem).sort((a, b) => b[1].total - a[1].total).map(([o, v]) => `<tr><td>${esc(ORIGEM_TXT[o] || o)}</td><td>${v.qtd}</td><td><b>${brl(v.total)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nenhum pedido concluído.</p>'}</div>
        <div class="cartao"><h3 style="margin-top:0">Cancelamentos</h3>
          ${F.cancelados.qtd ? `<p class="sub" style="margin-top:0">${F.cancelados.qtd} pedido(s) · ${brl(F.cancelados.total)} que não entraram no caixa</p>
          <table class="tabela tabela-caixa"><thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Motivo</th></tr></thead><tbody>
            ${F.cancelados.lista.map(x => `<tr><td>#${x.numero}</td><td>${esc(x.cliente)}</td><td>${brl(x.total)}</td><td>${esc(x.motivo || '—')}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nenhum pedido cancelado neste dia.</p>'}</div></div>
      <div class="cartao" style="margin:16px 0"><h3 style="margin-top:0">Produtos vendidos (concluídos)</h3>
        ${F.produtos.length ? `<table class="tabela tabela-caixa"><thead><tr><th>Produto</th><th>Qtd.</th><th>Total</th></tr></thead><tbody>
          ${F.produtos.map(x => `<tr><td>${esc(x.nome)}</td><td>${x.qtd}</td><td><b>${brl(x.total)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="sub">Nenhum produto vendido neste dia.</p>'}</div>
      <h3>Acerto dos motoboys</h3>
      ${c.motoboys.length ? c.motoboys.map(m => `<div class="cartao" style="margin-bottom:12px">
        <div class="linha"><b style="font-size:16px">${esc(m.nome)}</b><span class="sub" style="margin:0">${m.qtdEntregues} entregue(s)${m.emRota ? ` · ${m.emRota} em rota` : ''}${m.acertados ? ` · ${m.acertados} já acertada(s)` : ''}</span><span class="espaco"></span>
          <button class="btn peq" data-imprimiracerto="${m.id}">${icone('impressora')} Imprimir</button>
          ${m.pendentes ? `<button class="btn peq prim" data-fecharacerto="${m.id}">${icone('check')} Fechar acerto</button>` : '<span class="etiqueta st-ativa">Acertado</span>'}</div>
        <div class="grade-kpi" style="margin:12px 0 8px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
          <div class="cartao" style="padding:10px"><span class="sub" style="font-size:12px">Dinheiro a devolver</span><br><b style="font-size:20px">${brl(m.dinheiroAReceber)}</b>${m.trocoLevado ? `<br><span class="sub" style="font-size:12px">levou ${brl(m.trocoLevado)} de troco</span>` : ''}</div>
          <div class="cartao" style="padding:10px"><span class="sub" style="font-size:12px">A pagar ao motoboy</span><br><b style="font-size:20px">${brl(m.repasse)}</b><br><span class="sub" style="font-size:12px">${m.valorEntrega != null ? brl(m.valorEntrega) + ' por entrega' : 'soma das taxas de entrega'}</span></div></div>
        <details><summary class="sub" style="cursor:pointer">Ver entregas</summary><table class="tabela tabela-caixa"><thead><tr><th>Pedido</th><th>Bairro</th><th>Pagamento</th><th>Total</th><th>Situação</th></tr></thead><tbody>
          ${m.entregas.map(e => `<tr><td>#${e.numero}</td><td>${esc(e.bairro)}</td><td>${esc(e.pagamento)}</td><td>${brl(e.total)}</td><td>${e.status === 'entregue' ? (e.acerto ? 'acertado' : 'entregue') : 'em rota'}</td></tr>`).join('')}</tbody></table></details>
      </div>`).join('') : '<p class="sub">Nenhuma entrega com motoboy neste dia.</p>'}
      ${c.semMotoboy ? `<p class="sub">${c.semMotoboy} entrega(s) sem motoboy definido.</p>` : ''}
      <p class="sub" style="font-size:13px">Quanto pagar a cada motoboy por entrega fica em Minha loja › WhatsApp e motoboys. Sem valor definido, o sistema usa a taxa de entrega de cada pedido.</p>
      ${KC.propaganda('Caixa completo com NFC-e e TEF', 'Com o 2KPDV da K\'INFOR o pedido do 2Kclick cai no caixa, imprime por setor e emite a nota.')}`;
    const bf = $('#imprimirFechamento');
    if (bf) { bf.disabled = false; bf.onclick = () => Impressao.imprimir(Impressao.fechamento(loja, c, dataBR), 1); }
    $$('[data-imprimiracerto]').forEach(b => b.onclick = () => {
      const m = c.motoboys.find(x => x.id === +b.dataset.imprimiracerto);
      Impressao.imprimir(Impressao.acerto(loja, m, dataBR), 1);
    });
    $$('[data-fecharacerto]').forEach(b => b.onclick = () => {
      const m = c.motoboys.find(x => x.id === +b.dataset.fecharacerto);
      KC.janela(`<h2>Fechar acerto de ${esc(m.nome)}?</h2>
        <p>${m.pendentes} entrega(s) concluída(s) ficam como acertadas.</p>
        <p>Receber do motoboy: <b>${brl(m.dinheiroAReceber)}</b> em dinheiro.<br>Pagar ao motoboy: <b>${brl(m.repasse)}</b>.</p>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn prim" id="sim">Fechar acerto</button></div>`, (j, fechar) => {
        $('#sim', j).onclick = KC.tentar(async () => {
          await KC.api('POST', '/api/painel/acerto' + q, { entregador: m.id, de: per.de, ate: per.ate });
          fechar(); KC.aviso('Acerto fechado.'); desenhar();
        });
      });
    });
  }

  // ---------- Relatórios ----------
  // Período (de/até, dias do aparelho), busca e três visões: resumo, pedidos e clientes.
  const diaMenos = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const rel = { de: diaMenos(29), ate: hojeLocal(), busca: '', vista: 'resumo', dados: null };
  const SIT_TXT = { novo: 'Novo', preparo: 'Em preparo', saiu: 'Saiu', pronto: 'Pronto', entregue: 'Concluído', cancelado: 'Cancelado' };
  function telaRelatorios() {
    const atalho = (n, txt) => `<button class="btn peq" data-atalho="${n}">${txt}</button>`;
    return `<div class="cartao filtro-rel" style="margin-bottom:14px">
      <div class="linha" style="gap:8px">
        <label class="campo" style="flex-direction:row;align-items:center;gap:6px">De <input type="date" id="relDe" value="${rel.de}"></label>
        <label class="campo" style="flex-direction:row;align-items:center;gap:6px">até <input type="date" id="relAte" value="${rel.ate}"></label>
        ${atalho(0, 'Hoje')}${atalho(6, '7 dias')}${atalho(29, '30 dias')}${atalho('mes', 'Este mês')}
      </div>
      <div class="linha" style="gap:8px;margin-top:10px">
        <input class="busca" id="relBusca" style="flex:1;min-width:180px" placeholder="Buscar: nº do pedido, cliente, telefone, bairro ou produto" value="${esc(rel.busca)}">
        <button class="btn prim" id="relBuscar">${icone('busca')} Buscar</button>
      </div></div>
      <div class="seg-painel" role="tablist">${[['resumo', 'Resumo'], ['pedidos', 'Pedidos'], ['clientes', 'Pedidos por cliente'], ['engajamento', 'Curtidas e comentários']].map(([v, t]) => `<button role="tab" data-vista="${v}" class="${rel.vista === v ? 'sel' : ''}">${t}</button>`).join('')}
        <span class="espaco"></span><button class="btn peq" id="relCsv" disabled>${icone('baixar')} Baixar planilha (CSV)</button><button class="btn peq" id="relPdf" disabled>${icone('baixar')} Baixar PDF</button></div>
      <div id="rel"><p class="sub">Carregando o relatório…</p></div>
      ${KC.propaganda()}
      ${KC.propaganda('Suporte K\'INFOR todos os dias', 'Dúvida no 2Kclick? Chame no WhatsApp (85) 98765-3651, das 7h às 23h40. Mensalidade: financeiro (85) 98590-9766.')}`;
  }
  const barras = obj => { const arr = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 8), max = arr.length ? arr[0][1] : 1;
    return arr.length ? `<div class="barras">${arr.map(([n, v]) => `<div class="barra"><span>${esc(n)}</span><i style="width:${Math.max(4, v / max * 100)}%"></i><b>${brl(v)}</b></div>`).join('')}</div>` : '<p class="sub">Sem vendas no período.</p>'; };
  function vistaResumo(d) {
    const r = d.resumo;
    return `<div class="grade-kpi">
        <div class="kpi"><span>Pedidos</span><b>${r.qtd}</b></div>
        <div class="kpi"><span>Faturamento</span><b>${brl(r.faturamento)}</b></div>
        <div class="kpi"><span>Ticket médio</span><b>${brl(r.ticketMedio)}</b></div>
        <div class="kpi"><span>Cancelados</span><b>${r.cancelados}</b></div>
        <div class="kpi"><span>Nota dos clientes</span><b>${r.notaMedia ? String(r.notaMedia).replace('.', ',') + ' ★' : '—'}</b>${r.qtdNotas ? `<small>${r.qtdNotas} avaliação(ões)</small>` : ''}</div></div>
      <div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="cartao"><h3 style="margin-top:0">Por forma de pagamento</h3>${barras(r.porForma)}</div>
        <div class="cartao"><h3 style="margin-top:0">Produtos que mais vendem</h3>${barras(r.porItem)}</div>
        <div class="cartao"><h3 style="margin-top:0">Por bairro</h3>${barras(r.porBairro)}</div>
        <div class="cartao"><h3 style="margin-top:0">Clientes que mais compram</h3>${barras(Object.fromEntries(d.clientes.slice(0, 8).map(c => [c.nome, c.total])))}</div></div>
      <div class="cartao" style="margin-top:16px"><h3 style="margin-top:0">Avaliações dos clientes</h3>
        ${d.avaliacoes.length ? d.avaliacoes.slice(0, 30).map(a => `<div class="item-linha" style="grid-template-columns:auto 1fr auto"><b style="color:#ffd200">${'★'.repeat(a.nota)}${'☆'.repeat(5 - a.nota)}</b><span>${esc(a.cliente)} · pedido #${a.numero}${a.notaEntrega ? ` · entrega ${'★'.repeat(a.notaEntrega)}` : ''}${a.comentario ? `<br><span class="sub">“${esc(a.comentario)}”</span>` : ''}
          <br><span class="sub resp-aval" data-resptxt="${a.numero}">${a.resposta ? `<b>Sua resposta:</b> ${esc(a.resposta)}` : ''}</span></span><span class="sub" style="text-align:right">${KC.dataHora(a.avaliado)}<br><button type="button" class="btn peq" data-resp="${a.numero}" data-atual="${esc(a.resposta || '')}">${a.resposta ? 'Editar resposta' : 'Responder'}</button></span></div>`).join('')
          : '<p class="sub">Nenhuma avaliação no período. O cliente avalia na tela de acompanhamento depois que o pedido é concluído.</p>'}</div>`;
  }
  // Resposta pública da loja a uma avaliação (aparece na vitrine embaixo do comentário).
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-resp]'); if (!b) return;
    KC.janela(`<h2>Responder avaliação do pedido #${esc(b.dataset.resp)}</h2><p class="sub">A resposta aparece na vitrine, embaixo do comentário do cliente. Deixe em branco para apagar.</p>
      <label class="campo">Resposta<textarea id="respTxt" rows="4" maxlength="300" placeholder="Obrigado pela avaliação! …">${esc(b.dataset.atual)}</textarea></label>
      <div class="linha" style="margin-top:12px"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="respOk">${icone('check')} Publicar</button></div>`, (j, fechar) => {
      $('#respOk', j).onclick = KC.tentar(async () => {
        const r = await KC.api('POST', `/api/painel/avaliacoes/${encodeURIComponent(b.dataset.resp)}/resposta${q}`, { texto: $('#respTxt', j).value });
        b.dataset.atual = r.resposta; b.textContent = r.resposta ? 'Editar resposta' : 'Responder';
        const t = $(`[data-resptxt="${CSS.escape(b.dataset.resp)}"]`); if (t) t.innerHTML = r.resposta ? `<b>Sua resposta:</b> ${esc(r.resposta)}` : '';
        fechar(); KC.aviso(r.resposta ? 'Resposta publicada na vitrine.' : 'Resposta apagada.');
      });
    });
  });
  function vistaPedidos(d) {
    if (!d.pedidos.length) return '<p class="sub">Nenhum pedido encontrado no período.</p>';
    return `<p class="sub">${d.total} pedido(s)${d.total > d.pedidos.length ? `, mostrando os ${d.pedidos.length} mais recentes` : ''}. Toque no pedido para ver e imprimir de novo.</p>
      <div style="overflow-x:auto"><table class="tabela tabela-rel"><thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Tipo</th><th>Pagamento</th><th>Total</th><th>Situação</th></tr></thead><tbody>
      ${d.pedidos.map(p => `<tr data-verped="${p.numero}" class="${p.status === 'cancelado' ? 'off' : ''}"><td><b>#${p.numero}</b></td><td>${KC.dataHora(p.criado)}</td><td>${esc(p.cliente)}</td><td>${p.tipo === 'entrega' ? 'Entrega · ' + esc(p.bairro) : 'Retirada'}</td>
        <td>${esc(p.pagamento)}</td><td><b>${brl(p.total)}</b></td><td>${SIT_TXT[p.status] || esc(p.status)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function vistaClientes(d) {
    if (!d.clientes.length) return '<p class="sub">Nenhum cliente no período.</p>';
    return `<p class="sub">${d.clientes.length} cliente(s) no período, de quem mais comprou para quem menos comprou. Use para mandar uma promoção a quem compra sempre ou a quem sumiu.</p>
      <div style="overflow-x:auto"><table class="tabela tabela-rel"><thead><tr><th>Cliente</th><th>WhatsApp</th><th>Pedidos</th><th>Total</th><th>Ticket médio</th><th>Último pedido</th><th></th></tr></thead><tbody>
      ${d.clientes.map(c => `<tr><td><b>${esc(c.nome)}</b></td><td>${esc(c.whatsapp)}</td><td>${c.qtd}</td><td><b>${brl(c.total)}</b></td><td>${brl(Math.round(c.total / c.qtd))}</td><td>${KC.dataHora(c.ultimo)}</td>
        <td><a class="btn peq" target="_blank" rel="noopener" href="https://wa.me/55${esc(c.whatsapp)}?text=${encodeURIComponent(`Olá, ${c.nome.split(' ')[0]}! Aqui é da ${loja.nome}. `)}">${icone('zap')} Chamar</a></td></tr>`).join('')}</tbody></table></div>`;
  }
  // Curtidas, salvos, compartilhamentos, envios para amigos e comentários de cada produto, e a moderação dos comentários.
  function vistaEngajamento(e) {
    if (!e) return '<p class="sub">Carregando curtidas e comentários…</p>';
    const t = e.totais, cfg = e.config, n = v => v ? String(v) : '–';
    const kpi = (r, v, s) => `<div class="kpi"><span>${r}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
    const canais = Object.entries(e.canais).map(([k, v]) => `${({ whatsapp: 'WhatsApp', sistema: 'Compartilhar do celular', copiar: 'Link copiado', link: 'Link', outro: 'Outro' })[k] || k}: ${v}`).join(' · ');
    const top = e.itens.filter(i => i.vistos || i.curtidas || i.curtidasTotal || i.salvos || i.compartilhados || i.enviados || i.comentarios || i.pedidos);
    return `<div class="cartao" style="margin-bottom:14px"><div class="linha" style="gap:16px;flex-wrap:wrap">
        <label class="chave"><input type="checkbox" data-soc="ativo" ${cfg.ativo ? 'checked' : ''}> Curtir, salvar, enviar e compartilhar na vitrine</label>
        <label class="chave"><input type="checkbox" data-soc="comentarios" ${cfg.comentarios ? 'checked' : ''} ${cfg.ativo ? '' : 'disabled'}> Comentários</label>
        <label class="chave"><input type="checkbox" data-soc="moderar" ${cfg.moderar ? 'checked' : ''} ${cfg.ativo && cfg.comentarios ? '' : 'disabled'}> Aprovar o comentário antes de aparecer</label></div>
        <p class="sub" style="margin:8px 0 0">O cliente curte, comenta, salva para depois, envia para um amigo no WhatsApp ou compartilha o link do produto, sem precisar de cadastro. Links e telefones nos comentários são recusados.</p></div>
      <div class="grade-kpi">${kpi('Visualizações', t.vistos, 'produtos abertos')}${kpi('Curtidas', t.curtidas, 'no período')}${kpi('Salvos', t.salvos, 'guardados para depois')}${kpi('Compartilhados', t.compartilhados + t.enviados, canais)}${kpi('Comentários', t.comentarios, t.pendentes ? `<b style="color:#e0a400">${t.pendentes} para aprovar</b>` : '')}</div>
      <div class="cartao" style="margin-top:14px"><h3 style="margin-top:0">Produtos de que os clientes mais gostam</h3>
        ${top.length ? `<div class="eng-item cab"><span></span><span>Produto</span><span class="n">Vistos</span><span class="n">Curtidas</span><span class="n opc">Salvos</span><span class="n opc">Compart.</span><span class="n opc">Coment.</span><span class="n">Pedidos</span><span class="n opc">Conversão</span></div>
        ${top.slice(0, 60).map(i => `<div class="eng-item">${i.foto ? `<img src="${esc(i.foto)}" alt="" loading="lazy">` : '<span class="sem-foto"></span>'}<span><b>${esc(i.nome)}</b><br><span class="sub">${esc(i.categoria)}${i.curtidasTotal > i.curtidas ? ` · ${i.curtidasTotal} curtidas no total` : ''}</span></span>
          <span class="n">${n(i.vistos)}</span><span class="n">${n(i.curtidas)}</span><span class="n opc">${n(i.salvos)}</span><span class="n opc">${n(i.compartilhados + i.enviados)}</span><span class="n opc">${n(i.comentarios)}</span><span class="n">${n(i.pedidos)}</span><span class="n opc">${i.conversao === null ? '–' : pct(i.conversao)}</span></div>`).join('')}
        <p class="sub">Conversão = pedidos com o produto ÷ vezes que ele foi aberto. Muita curtida e pouca venda pode pedir ajuste de preço, foto ou promoção.</p>`
        : '<p class="sub">Ainda não há curtidas, visualizações ou compartilhamentos no período. Divulgue o link da loja e dos produtos.</p>'}</div>
      <div class="cartao" style="margin-top:14px"><h3 style="margin-top:0">Comentários</h3>
        ${e.comentarios.length ? e.comentarios.map(c => `<div class="eng-com ${c.situacao}"><div><b>${esc(c.nome)}</b> em <b>${esc(c.itemNome)}</b> · <span class="sub">${KC.dataHora(c.criado)}${c.situacao === 'pendente' ? ' · <b style="color:#e0a400">aguardando aprovação</b>' : c.situacao === 'oculto' ? ' · oculto' : ''}</span><br>“${esc(c.texto)}”
            ${c.resposta ? `<div class="sub" style="margin-top:4px">Sua resposta: ${esc(c.resposta)}</div>` : ''}</div>
          <div class="acoes">${c.situacao !== 'publicado' ? `<button class="btn peq prim" data-com="${c.id}" data-acao="publicado">${c.situacao === 'pendente' ? 'Aprovar' : 'Mostrar'}</button>` : `<button class="btn peq" data-com="${c.id}" data-acao="oculto">Ocultar</button>`}<button class="btn peq" data-com="${c.id}" data-acao="responder">${c.resposta ? 'Editar resposta' : 'Responder'}</button></div></div>`).join('')
          : '<p class="sub">Nenhum comentário ainda.</p>'}</div>`;
  }
  // Relatório em PDF (gerado no navegador): resumo do período, formas de pagamento, mais vendidos, bairros e pedidos.
  function baixarPdf(d) {
    const rs = v => 'R$ ' + (v / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.'), r = d.resumo || {};
    const fat = Object.values(r.porForma || {}).reduce((a, c) => a + c, 0);
    const ord = o => Object.entries(o || {}).sort((a, b) => b[1] - a[1]);
    const dia = x => x.split('-').reverse().join('/');
    const validos = d.pedidos.filter(p => p.status !== 'cancelado');
    const blocos = [
      { titulo: 'Resumo do período', larguras: [3, 2], alinhaDireita: [1], linhas: [['Pedidos no período', String(d.total)], ['Pedidos válidos (sem cancelados)', String(validos.length)], ['Faturamento', rs(fat)], ['Ticket médio', rs(r.ticketMedio || 0)], ['Nota média', r.notaMedia ? String(r.notaMedia).replace('.', ',') : '—']] },
      { titulo: 'Formas de pagamento', larguras: [3, 2], alinhaDireita: [1], cabecalho: ['Forma', 'Total'], linhas: ord(r.porForma).map(([k, v]) => [k, rs(v)]) },
      { titulo: 'Mais vendidos (R$)', larguras: [3, 2], alinhaDireita: [1], cabecalho: ['Item', 'Total'], linhas: ord(r.porItem).slice(0, 15).map(([k, v]) => [k, rs(v)]) },
      { titulo: 'Por bairro / retirada', larguras: [3, 2], alinhaDireita: [1], cabecalho: ['Bairro', 'Total'], linhas: ord(r.porBairro).slice(0, 15).map(([k, v]) => [k, rs(v)]) }];
    if (rel.vista === 'clientes') blocos.push({ titulo: 'Clientes', larguras: [4, 3, 1, 2], alinhaDireita: [2, 3], cabecalho: ['Cliente', 'WhatsApp', 'Pedidos', 'Total'], linhas: d.clientes.slice(0, 300).map(c => [c.nome, c.whatsapp, String(c.qtd), rs(c.total)]) });
    else blocos.push({ titulo: 'Pedidos', larguras: [1, 3, 4, 2, 2, 2], alinhaDireita: [4, 5], cabecalho: ['Nº', 'Data', 'Cliente', 'Tipo', 'Situação', 'Total'], linhas: d.pedidos.slice(0, 600).map(p => [String(p.numero), KC.dataHora(p.criado), p.cliente, p.tipo, SIT_TXT[p.status] || p.status, rs(p.total)]) });
    const blob = KC.pdf({ titulo: loja.nome + ' — Relatório', subtitulo: `Período: ${dia(rel.de)} a ${dia(rel.ate)}${rel.busca ? ' · busca: ' + rel.busca : ''}`, blocos, rodape: "2Kclick · K'INFOR" });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${loja.slug}-relatorio-${rel.de}-a-${rel.ate}.pdf`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // Planilha simples (abre no Excel): separador ";" e acentos preservados.
  function baixarCsv(d) {
    // Texto que começa com = + - @ vira fórmula no Excel: entra com apóstrofo na frente (proteção contra injeção).
    const cel = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }, rs = v => (v / 100).toFixed(2).replace('.', ',');
    const linhas = rel.vista === 'clientes'
      ? [['Cliente', 'WhatsApp', 'Pedidos', 'Total', 'Último pedido'], ...d.clientes.map(c => [c.nome, c.whatsapp, c.qtd, rs(c.total), KC.dataHora(c.ultimo)])]
      : [['Pedido', 'Data', 'Cliente', 'WhatsApp', 'Tipo', 'Bairro', 'Pagamento', 'Produtos', 'Taxa', 'Desconto', 'Total', 'Situação', 'Motivo'],
        ...d.pedidos.map(p => [p.numero, KC.dataHora(p.criado), p.cliente, p.whatsapp, p.tipo, p.bairro, p.pagamento, rs(p.subtotal), rs(p.taxa), rs(p.desconto), rs(p.total), SIT_TXT[p.status] || p.status, p.motivo])];
    const blob = new Blob(['﻿' + linhas.map(l => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${loja.slug}-${rel.vista === 'clientes' ? 'clientes' : 'pedidos'}-${rel.de}-a-${rel.ate}.csv`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function ligarRelatorios() {
    const recarregar = () => { rel.de = $('#relDe').value || rel.de; rel.ate = $('#relAte').value || rel.ate; rel.busca = $('#relBusca').value.trim(); rel.dados = null; rel.social = null; desenhar(); };
    $('#relBuscar').onclick = recarregar;
    $('#relBusca').onkeydown = e => { if (e.key === 'Enter') recarregar(); };
    $('#relDe').onchange = $('#relAte').onchange = recarregar;
    $$('[data-atalho]').forEach(b => b.onclick = () => {
      const n = b.dataset.atalho;
      $('#relAte').value = hojeLocal();
      $('#relDe').value = n === 'mes' ? hojeLocal().slice(0, 8) + '01' : diaMenos(+n);
      recarregar();
    });
    $$('[data-vista]').forEach(b => b.onclick = () => { rel.vista = b.dataset.vista; desenhar(); });
    if (rel.de > rel.ate) { $('#rel').innerHTML = ''; KC.mostrarErro(new KC.ErroApi('A data inicial está depois da data final. Troque as datas.', 400, 'uso')); return; }
    if (!rel.dados) {
      const de = periodoDe(rel.de).de, ate = periodoDe(rel.ate).ate;
      try { rel.dados = await KC.api('GET', `/api/painel/relatorio${q ? q + '&' : '?'}de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}&busca=${encodeURIComponent(rel.busca)}`); }
      catch (e) { const a = $('#rel'); if (a) a.innerHTML = ''; KC.mostrarErro(e); return; }
    }
    const alvo = $('#rel');
    if (!alvo || aba !== 'relatorios') return;
    const d = rel.dados;
    if (rel.vista === 'engajamento') {
      if (!rel.social) { alvo.innerHTML = vistaEngajamento(null); const de = periodoDe(rel.de).de, ate = periodoDe(rel.ate).ate;
        try { rel.social = await KC.api('GET', `/api/painel/social${q ? q + '&' : '?'}de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`); } catch (e) { alvo.innerHTML = ''; KC.mostrarErro(e); return; } }
      if (aba !== 'relatorios' || rel.vista !== 'engajamento' || !$('#rel')) return;
      $('#rel').innerHTML = vistaEngajamento(rel.social); $('#relCsv').disabled = true; ligarEngajamento(); return;
    }
    alvo.innerHTML = ({ resumo: vistaResumo, pedidos: vistaPedidos, clientes: vistaClientes })[rel.vista](d);
    const csv = $('#relCsv'); csv.disabled = rel.vista === 'resumo'; csv.title = rel.vista === 'resumo' ? 'Escolha Pedidos ou Pedidos por cliente para baixar' : ''; csv.onclick = () => baixarCsv(d);
    const pdfBt = $('#relPdf'); if (pdfBt) { pdfBt.disabled = false; pdfBt.onclick = () => baixarPdf(d); }
    $$('[data-verped]', alvo).forEach(tr => tr.onclick = () => verPedido(d.pedidos.find(x => x.numero === +tr.dataset.verped)));
  }
  function ligarEngajamento() {
    const recarregar = () => { rel.social = null; desenhar(); };
    $$('[data-soc]').forEach(c => c.onchange = KC.tentar(async () => {
      const atual = { ...rel.social.config, [c.dataset.soc]: c.checked };
      await KC.api('PATCH', '/api/painel/loja' + q, { config: { social: atual } });
      KC.aviso('Configuração salva. A vitrine já mostra a mudança.'); recarregar();
    }));
    $$('[data-com]').forEach(b => b.onclick = KC.tentar(async () => {
      const id = b.dataset.com, c = rel.social.comentarios.find(x => String(x.id) === id);
      if (b.dataset.acao === 'responder') {
        KC.janela(`<h2>Responder ${esc(c.nome)}</h2><p class="sub">“${esc(c.texto)}”</p><label class="campo">Sua resposta (aparece embaixo do comentário, com o nome da loja)<textarea id="resp" rows="3" maxlength="280">${esc(c.resposta)}</textarea></label>
          <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="okResp">Salvar resposta</button></div>`, (j, fechar) => {
          $('#okResp', j).onclick = KC.tentar(async () => { await KC.api('PATCH', `/api/painel/comentarios/${id}${q}`, { resposta: $('#resp', j).value.trim() }); fechar(); KC.aviso('Resposta salva.'); recarregar(); });
        });
        return;
      }
      await KC.api('PATCH', `/api/painel/comentarios/${id}${q}`, { situacao: b.dataset.acao });
      KC.aviso(b.dataset.acao === 'oculto' ? 'Comentário ocultado da vitrine.' : 'Comentário publicado na vitrine.'); recarregar();
    }));
  }
  function verPedido(p) {
    KC.janela(`<h2>Pedido #${p.numero}</h2><p class="sub">${KC.dataHora(p.criado)} · ${SIT_TXT[p.status] || ''}${p.motivo ? ' · motivo: ' + esc(p.motivo) : ''}</p>
      <p><b>${esc(p.cliente)}</b> · ${esc(p.whatsapp)}<br>${p.tipo === 'entrega' ? `Entrega: ${esc(p.endereco)} · ${esc(p.bairro)}${p.entregador ? ' · motoboy ' + esc(p.entregador) : ''}` : 'Retirada na loja'}</p>
      <ul>${p.itens.map(i => `<li>${i.qtd}× ${esc(i.nome)} · ${brl(i.total)}${i.detalhe ? `<br><small class="sub">${esc(i.detalhe)}</small>` : ''}</li>`).join('')}</ul>
      <p>Produtos ${brl(p.subtotal)} · Taxa ${brl(p.taxa)}${p.desconto ? ' · Desconto ' + brl(p.desconto) : ''}<br><b>Total ${brl(p.total)}</b> · ${esc(p.pagamento)}</p>
      <div class="linha"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/55${esc(p.whatsapp)}">${icone('zap')} Cliente</a><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><button class="btn prim" id="reimprimir">${icone('impressora')} Imprimir de novo</button></div>`, (j, fechar) => {
      $('#reimprimir', j).onclick = () => { imprimirPedido(p); fechar(); };
    });
  }

  // ---------- Integrações (API para PDV, ERP e outros sistemas) ----------
  function telaIntegracoes() {
    return `<p class="sub">Para o PDV ou o sistema da loja receber os pedidos sozinho (como o B2Food faz com o KStore). Crie uma chave para o sistema e, se ele aceitar, um webhook para ser avisado na hora.
      Documentação para o programador: <a href="/docs/api" target="_blank" rel="noopener">${location.origin}/docs/api</a></p>
      <div id="integ"><p class="sub">Carregando…</p></div>`;
  }
  const SIT_ENT = { pendente: ['enviando', 'var(--suave)'], enviado: ['entregue', 'var(--ok)'], falhou: ['falhou', 'var(--erro)'] };
  async function ligarIntegracoes() {
    let d;
    try { d = await KC.api('GET', '/api/painel/integracoes' + q); } catch (e) { KC.mostrarErro(e); return; }
    const alvo = $('#integ');
    if (!alvo || aba !== 'integracoes') return;
    const ativas = d.chaves.filter(c => !c.revogada);
    alvo.innerHTML = `<div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">${icone('chave')} Chaves da API</h3>
        <p class="sub" style="margin-top:0">Endereço da API: <b>${esc(d.base)}</b> · a chave vai no cabeçalho <code>Authorization: Bearer kc_...</code></p>
        ${ativas.map(c => `<div class="item-linha" style="grid-template-columns:1fr auto"><span><b>${esc(c.nome)}</b> · <code>${esc(c.prefixo)}…</code><br>
          <span class="sub" style="font-size:12px">${c.escopos.split(',').map(e => esc(d.escopos[e] || e)).join(' · ')}${c.ips ? ' · só os IPs ' + esc(c.ips) : ''}<br>
          ${c.ultimo_uso ? `último uso ${KC.dataHora(c.ultimo_uso)} · ${c.usos} chamada(s)` : 'ainda não usada'}</span></span>
          <button class="btn peq perigo" data-revogar="${c.id}">Revogar</button></div>`).join('') || '<p class="sub">Nenhuma chave ativa.</p>'}
        <details style="margin-top:10px"><summary class="btn peq">${icone('mais')} Nova chave</summary><div style="margin-top:10px">
          <label class="campo">Nome (para saber de quem é)<input id="chNome" maxlength="60" placeholder="Ex.: KStore do caixa"></label><br>
          <div class="linha" style="gap:6px 14px">${Object.entries(d.escopos).map(([k, v]) => `<label class="chave"><input type="checkbox" data-escopo="${k}" ${k !== 'cardapio.escrever' ? 'checked' : ''}>${esc(v)}</label>`).join('')}</div><br>
          <label class="campo">IPs permitidos (opcional, separados por vírgula: só esses IPs conseguem usar a chave)<input id="chIps" placeholder="Ex.: 177.10.20.30"></label><br>
          <button class="btn prim" id="chCriar">Criar chave</button></div></details></div>
      <div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">Webhooks (aviso na hora)</h3>
        <p class="sub" style="margin-top:0">O 2Kclick chama o endereço do sistema a cada evento, com assinatura HMAC para ele conferir que veio do 2Kclick. Só HTTPS. Se falhar, tenta de novo até 6 vezes.</p>
        ${d.webhooks.map(w => `<div class="item-linha" style="grid-template-columns:1fr auto auto"><span><b>${esc(w.url)}</b><br><span class="sub" style="font-size:12px">${w.eventos.split(',').map(e => esc(d.eventos[e] || e)).join(' · ')}</span></span>
          <button class="btn peq" data-testarwh="${w.id}">Testar</button><button class="btn peq perigo" data-tirarwh="${w.id}">Remover</button></div>`).join('') || '<p class="sub">Nenhum webhook.</p>'}
        <details style="margin-top:10px"><summary class="btn peq">${icone('mais')} Novo webhook</summary><div style="margin-top:10px">
          <label class="campo">Endereço (https://...)<input id="whUrl" placeholder="https://sistema.com.br/2kclick/webhook"></label><br>
          <div class="linha" style="gap:6px 14px">${Object.entries(d.eventos).map(([k, v]) => `<label class="chave"><input type="checkbox" data-evento="${k}" checked>${esc(v)}</label>`).join('')}</div><br>
          <button class="btn prim" id="whCriar">Salvar webhook</button></div></details></div>
      <div class="cartao"><h3 style="margin-top:0">Últimos avisos enviados</h3>
        ${d.entregas.length ? `<div style="overflow-x:auto"><table class="tabela tabela-rel"><thead><tr><th>Quando</th><th>Evento</th><th>Situação</th><th>Resposta</th><th></th></tr></thead><tbody>
          ${d.entregas.map(e => `<tr><td>${KC.dataHora(e.criado)}</td><td>${esc(e.evento)}</td><td style="color:${SIT_ENT[e.situacao][1]}">${SIT_ENT[e.situacao][0]}${e.tentativas > 1 ? ` (${e.tentativas} tentativas)` : ''}</td>
            <td>${e.codigo ? 'HTTP ' + e.codigo : ''}${e.erro ? ' · ' + esc(e.erro) : ''}</td><td>${e.situacao === 'falhou' ? `<button class="btn peq" data-reenviar="${e.id}">Reenviar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="sub">Nenhum aviso enviado ainda.</p>'}</div>`;
    const mostrarSegredo = (titulo, texto, valor) => KC.janela(`<h2>${titulo}</h2><p>${texto}</p><div class="erro-caixa" id="segredo">${esc(valor)}</div>
      <p class="sub" style="font-size:13px">Aparece só agora: copie e guarde no sistema que vai usar. Se perder, crie outra e revogue esta.</p>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><button class="btn prim" id="copiarSeg">Copiar</button></div>`, j => {
      $('#copiarSeg', j).onclick = () => KC.copiar(valor, 'Copiado.');
    });
    $('#chCriar').onclick = KC.tentar(async () => {
      const r = await KC.api('POST', '/api/painel/integracoes/chaves' + q, { nome: $('#chNome').value, ips: $('#chIps').value, escopos: $$('[data-escopo]').filter(i => i.checked).map(i => i.dataset.escopo) });
      await ligarIntegracoes(); mostrarSegredo('Chave criada', `Chave "${esc(r.nome)}" para colocar no sistema integrado:`, r.chave);
    });
    $('#whCriar').onclick = KC.tentar(async () => {
      const r = await KC.api('POST', '/api/painel/integracoes/webhooks' + q, { url: $('#whUrl').value, eventos: $$('[data-evento]').filter(i => i.checked).map(i => i.dataset.evento) });
      await ligarIntegracoes(); mostrarSegredo('Webhook salvo', 'Segredo para o sistema conferir a assinatura (cabeçalho X-2Kclick-Assinatura):', r.segredo);
    });
    $$('[data-revogar]').forEach(b => b.onclick = () => KC.janela(`<h2>Revogar a chave?</h2><p>O sistema que usa esta chave para de receber os pedidos na hora. Não dá para desfazer (crie outra se precisar).</p>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn perigo" id="sim">Revogar</button></div>`, (j, fechar) => {
      $('#sim', j).onclick = KC.tentar(async () => { await KC.api('DELETE', `/api/painel/integracoes/chaves/${b.dataset.revogar}${q}`); fechar(); KC.aviso('Chave revogada.'); ligarIntegracoes(); });
    }));
    $$('[data-tirarwh]').forEach(b => b.onclick = KC.tentar(async () => { await KC.api('DELETE', `/api/painel/integracoes/webhooks/${b.dataset.tirarwh}${q}`); KC.aviso('Webhook removido.'); ligarIntegracoes(); }));
    $$('[data-testarwh]').forEach(b => b.onclick = KC.tentar(async () => { await KC.api('POST', `/api/painel/integracoes/webhooks/${b.dataset.testarwh}/teste${q}`, {}); KC.aviso('Teste enviado. Veja o resultado em "Últimos avisos" em alguns segundos.'); setTimeout(ligarIntegracoes, 3000); }));
    $$('[data-reenviar]').forEach(b => b.onclick = KC.tentar(async () => { await KC.api('POST', `/api/painel/integracoes/entregas/${b.dataset.reenviar}/reenviar${q}`, {}); KC.aviso('Reenviando.'); setTimeout(ligarIntegracoes, 2000); }));
  }

  // ---------- Conta e segurança ----------
  function telaConta() {
    return `<div class="cartao" style="max-width:520px"><h3 style="margin-top:0">${icone('escudo')} Segurança da conta</h3>
      <p class="sub">Você entrou como <b>${esc(eu.email)}</b>.</p>
      <label class="campo">Senha atual<input type="password" id="atual" autocomplete="current-password"></label><br>
      <label class="campo">Nova senha (mínimo 8 caracteres)<input type="password" id="nova" autocomplete="new-password"></label><br>
      <label class="campo">Repita a nova senha<input type="password" id="nova2" autocomplete="new-password"></label><br>
      <div class="linha"><button class="btn prim" id="trocar">${icone('chave')} Trocar senha</button><span class="espaco"></span><button class="btn perigo" id="sair">${icone('sair')} Sair</button></div>
      <p class="sub" style="font-size:13px;margin-top:12px">Ao trocar a senha, os outros aparelhos conectados saem da conta.</p></div>
      <div class="cartao" style="max-width:520px;margin-top:16px"><h3 style="margin-top:0">${icone('impressora')} Impressão da comanda (80 mm)</h3>
        <label class="campo">Imprimir automaticamente<select id="impQuando"><option value="nao">Não, só quando eu tocar em imprimir</option><option value="chegar">Quando o pedido chegar</option><option value="aceitar">Quando eu aceitar o pedido</option></select></label><br>
        <div class="linha"><label class="campo" style="flex:1">Cópias<select id="impCopias"><option>1</option><option>2</option><option>3</option></select></label>
          <label class="campo" style="flex:1">Tamanho da letra<select id="impFonte"><option value="normal">Normal</option><option value="grande">Grande (cozinha)</option></select></label></div><br>
        <label class="chave"><input type="checkbox" id="impAdicionais">Imprimir os adicionais e escolhas de cada item (tamanho, sabores, complementos)</label><br>
        <label class="chave"><input type="checkbox" id="impAgrupar">Impressão agrupada: junta numa linha só os itens iguais do pedido</label><br>
        <label class="campo">Modelo do cupom<select id="impModelo"><option value="atual">Atual do 2Kclick</option>${typeof MODELOS_DOC !== 'undefined' ? MODELOS_DOC.cupom.lista.map(([v, r]) => `<option value="${v}">${esc(r)}</option>`).join('') : ''}</select></label><br>
        <div class="linha"><label class="campo" style="flex:1">Largura do papel<select id="impLarg"><option value="80">80 mm</option><option value="58">58 mm</option></select></label>
          <label class="chave" style="flex:1;align-self:end"><input type="checkbox" id="impLogo">Logo da loja no topo</label></div><br>
        <label class="chave"><input type="checkbox" id="impCozinha">Imprimir também a via da cozinha (sem preço)</label>
        <label class="campo">Modelo da via da cozinha<select id="impModCoz">${typeof MODELOS_DOC !== 'undefined' ? MODELOS_DOC.producao.lista.map(([v, r]) => `<option value="${v}">${esc(r)}</option>`).join('') : ''}</select></label><br>
        <button class="btn" id="impTeste">${icone('impressora')} Imprimir comanda de teste</button>
        <p class="sub" style="font-size:13px;margin:10px 0 0">Vale para este aparelho. Para imprimir sem a janela de confirmação, a K'INFOR configura o Chrome do computador do balcão no modo de impressão automática.</p></div>
      </div>${telaSons()}${telaAparencia()}<div class="cartao" style="max-width:520px;margin-top:16px">
      <p style="margin-top:0"><button class="btn peq" id="tAnim">Animações: ${document.documentElement.dataset.animacoes === 'on' ? 'ligadas' : 'desligadas'}</button>
      <button class="btn peq" id="tMasc">Robô: ${document.documentElement.dataset.mascote === 'on' ? 'visível' : 'escondido'}</button></p></div>`;
  }
  // Aparência: o lojista escolhe o modelo do painel (cores, menu, botões e densidade). Muda na hora e vale para a loja toda.
  const CORES_MV = { kclaro: ['#F6F4FB', '#171344', '#ffffff', '#D9D1F2', '#7028D9'], espacial: ['#080810', '#0b0920', '#171344', '#7028D9', '#A855F7'], mosaico: ['#2a0032', '#1f0026', '#3a0f47', '#9a62b3', '#009490'], grafite: ['#101317', '#0b0d10', '#1a1e24', '#56606e', '#2f6fed'], oceano: ['#071a2f', '#05121f', '#0e2a47', '#3b78b8', '#0e7bd6'], claro: ['#f4f5f9', '#ffffff', '#e9eaf1', '#b9bdd0', '#5b0fa0'] };
  function telaAparencia() {
    const v = KC.visual(), cor = v.tema, [f, t, c, sv, a] = CORES_MV[cor];
    const prev = (k, o) => { const tema = k === 'tema' ? o : cor, [ff, tt, cc, ss, aa] = CORES_MV[tema], lat = (k === 'layout' ? o : v.layout) === 'lateral', r = { padrao: '4px', redondos: '9px', retos: '1px' }[k === 'botoes' ? o : v.botoes];
      return `<span class="mv-tela ${lat ? 'lat' : ''}" style="--mv-f:${ff};--mv-t:${tt};--mv-c:${cc};--mv-s:${ss};--mv-a:${aa};--mv-r:${r}"><span class="mv-top"><i></i><i></i><i></i></span><span class="mv-corpo"><i></i><i></i><i></i><i></i><i></i><i></i></span></span>`; };
    return `<div class="cartao" style="margin-top:16px"><h3 style="margin-top:0">${icone('olho')} Aparência do painel</h3><p class="sub">Escolha o modelo que fica melhor para você. Muda na hora e vale para todos os aparelhos da loja.</p>
      ${Object.entries(KC.VISUAL).map(([k, ops]) => `<h4 style="margin:14px 0 8px">${{ tema: 'Cores', layout: 'Menu', botoes: 'Botões', densidade: 'Tamanho' }[k]}</h4>
        <div class="modelos-vis">${ops.map(([o, nome, desc]) => `<button type="button" class="modelo-vis ${v[k] === o ? 'sel' : ''}" data-vis="${k}" data-op="${o}" aria-pressed="${v[k] === o}">${prev(k, o)}<b>${esc(nome)}</b><small>${esc(desc)}</small></button>`).join('')}</div>`).join('')}</div>`;
  }
  function telaSons() {
    const p = prefsSom(), sel = (id, v) => `<select id="${id}">${SONS.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    return `<div class="cartao" style="max-width:520px;margin-top:16px" id="cartaoSons"><h3 style="margin-top:0">🔔 Sons do painel</h3>
      <p class="sub" style="margin-top:0">Vale para este aparelho: o computador do caixa pode tocar e o tablet da cozinha ficar em silêncio, por exemplo.</p>
      <div class="linha"><label class="campo" style="flex:1">Pedido novo${sel('somPedido', p.pedido)}</label><button class="btn peq" data-testar="somPedido" style="align-self:end">▶ Testar</button></div><br>
      <div class="linha"><label class="campo" style="flex:1">Chamado da mesa (garçom e conta)${sel('somChamado', p.chamado)}</label><button class="btn peq" data-testar="somChamado" style="align-self:end">▶ Testar</button></div><br>
      <label class="campo">Volume <span class="sub" id="somVolTxt">${p.volume}%</span><input type="range" id="somVol" min="5" max="100" step="5" value="${p.volume}"></label><br>
      <label class="chave"><input type="checkbox" id="somRepetir" ${p.repetir ? 'checked' : ''}>Tocar de novo a cada 30 segundos enquanto o chamado não for atendido</label>
      <p class="sub" style="font-size:13px;margin:10px 0 0">Com "Sem som", o aviso continua na tela (faixa amarela e o robô), só não toca.</p></div>`;
  }
  function ligarSons() {
    if (!$('#cartaoSons')) return;
    const salvar = () => { guardarSom({ pedido: $('#somPedido').value, chamado: $('#somChamado').value, volume: +$('#somVol').value, repetir: $('#somRepetir').checked }); $('#somVolTxt').textContent = $('#somVol').value + '%'; };
    ['#somPedido', '#somChamado', '#somRepetir'].forEach(id => $(id).onchange = () => { salvar(); KC.aviso('Som salvo neste aparelho.'); if (id !== '#somRepetir') tocarSom($(id).value); });
    $('#somVol').oninput = salvar; $('#somVol').onchange = () => tocarSom($('#somChamado').value);
    $$('[data-testar]').forEach(b => b.onclick = () => { const v = $('#' + b.dataset.testar).value; if (v === 'desligado') KC.aviso('Está em "Sem som": não vai tocar.'); else tocarSom(v); });
  }
  function ligarConta() {
    ligarSons();
    $('#trocar').onclick = KC.tentar(async () => {
      if ($('#nova').value !== $('#nova2').value) { KC.mostrarErro(new KC.ErroApi('As duas senhas novas não são iguais. Digite de novo.', 400, 'uso')); return; }
      await KC.api('POST', '/api/senha', { atual: $('#atual').value, nova: $('#nova').value });
      KC.aviso('Senha trocada.'); desenhar();
    });
    $('#sair').onclick = KC.tentar(async () => { await KC.api('POST', '/api/sair', {}); location.href = '/entrar'; });
    const pr = Impressao.preferencias();
    $('#impQuando').value = pr.quando; $('#impCopias').value = String(pr.copias); $('#impFonte').value = pr.fonte;
    $('#impAdicionais').checked = pr.adicionais; $('#impAgrupar').checked = pr.agrupar; $('#impModelo').value = pr.modelo; $('#impLarg').value = String(pr.largura); $('#impLogo').checked = pr.logo; $('#impCozinha').checked = pr.cozinha; $('#impModCoz').value = pr.modeloCozinha;
    ['#impQuando', '#impCopias', '#impFonte', '#impAdicionais', '#impAgrupar', '#impModelo', '#impLarg', '#impLogo', '#impCozinha', '#impModCoz'].forEach(id => $(id).onchange = () => {
      Impressao.guardar({ quando: $('#impQuando').value, copias: +$('#impCopias').value, fonte: $('#impFonte').value, adicionais: $('#impAdicionais').checked, agrupar: $('#impAgrupar').checked,
        modelo: $('#impModelo').value, largura: +$('#impLarg').value, logo: $('#impLogo').checked, cozinha: $('#impCozinha').checked, modeloCozinha: $('#impModCoz').value });
      KC.aviso('Preferência de impressão salva neste aparelho.');
    });
    $('#impTeste').onclick = () => Impressao.imprimir(Impressao.comanda(loja, { numero: 0, criado: new Date().toISOString(), tipo: 'entrega', cliente: 'Cliente de teste', whatsapp: '85999999999',
      endereco: 'Rua de Teste, 100', bairro: 'Centro', itens: [{ qtd: 1, nome: 'Item de teste', total: 1000, detalhe: 'Grande · Bacon · Obs.: sem cebola' }, { qtd: 1, nome: 'Item de teste', total: 1000, detalhe: 'Grande · Bacon · Obs.: sem cebola' }], subtotal: 2000, taxa: 500, desconto: 0, total: 2500, previsao: new Date(Date.now() + 45 * 60000).toISOString(), pagamento: 'Dinheiro (troco para R$ 50)' }, 'TESTE DE IMPRESSÃO'), +$('#impCopias').value);
    $$('[data-vis]').forEach(b => b.onclick = KC.tentar(async () => {
      const novo = KC.visual({ [b.dataset.vis]: b.dataset.op }); desenhar();
      try { loja = await KC.api('PATCH', '/api/painel/loja' + q, { config: { visualPainel: novo } }); } catch (e) { KC.mostrarErro(e); }
    }));
    $('#tAnim').onclick = () => { KC.alternar('animacoes'); desenhar(); };
    $('#tMasc').onclick = () => { KC.alternar('mascote'); desenhar(); };
  }

  // ---------- Aviso do Windows (ou do celular) com o painel minimizado ----------
  // Como o "Novo Pedido Pendente!" do B2Food: notificação do sistema e o título da aba piscando até alguém olhar.
  const tituloBase = () => `${loja.nome} · Painel 2Kclick`;
  let piscar = null, naoVistos = 0;
  const podeNotificar = () => 'Notification' in window && window.isSecureContext;
  function avisoForaDaTela(p) {
    if (!document.hidden) return;
    naoVistos++;
    try {
      if (podeNotificar() && Notification.permission === 'granted') {
        const n = new Notification(`Pedido novo #${p.numero} · ${loja.nome}`, { body: `${p.cliente} · ${brl(p.total)} · ${p.tipo === 'entrega' ? 'Entrega' : p.tipo === 'mesa' ? nomeMesaP(p) : 'Retirada'}${p.status === 'preparo' ? ' · aceito automaticamente' : ''}`,
          icon: '/assets/icone-192.png', tag: 'pedido-' + p.numero, requireInteraction: true });
        n.onclick = () => { window.focus(); n.close(); };
      }
    } catch { /* navegador sem notificação */ }
    if (!piscar) { let v = false; piscar = setInterval(() => { document.title = (v = !v) ? `(${naoVistos}) Pedido novo!` : tituloBase(); }, 1000); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && piscar) { clearInterval(piscar); piscar = null; naoVistos = 0; document.title = tituloBase(); } });
  const pedirAvisos = () => podeNotificar() && Notification.permission === 'default'
    ? `<div class="cartao aviso-notif"><span>${icone('zap')} Ative o aviso do Windows para saber do pedido novo mesmo com o painel minimizado.</span><button class="btn peq prim" id="ativarNotif">Ativar aviso</button></div>` : '';
  document.addEventListener('click', e => {
    if (!e.target.closest('#ativarNotif')) return;
    Notification.requestPermission().then(r => { KC.aviso(r === 'granted' ? 'Aviso do Windows ligado neste aparelho.' : 'O navegador bloqueou o aviso. Libere em Configurações do site › Notificações.'); desenhar(); });
  });

  // ---------- Tempo real ----------
  let robo;
  function conectar() {
    const fonte = new EventSource('/api/painel/eventos' + q);
    fonte.addEventListener('pedido', ev => {
      const p = JSON.parse(ev.data);
      atualizarPedido(p); bip(); avisoForaDaTela(p);
      const auto = p.status === 'preparo';
      if (celular()) colunaCel = auto ? 'preparo' : 'novo';
      const quando = Impressao.preferencias().quando;
      if (quando === 'chegar' || (auto && quando === 'aceitar')) setTimeout(() => imprimirPedido(p), 300);
      robo.falar(auto ? `Pedido novo aceito automaticamente! #${p.numero}, ${brl(p.total)}. Já está em preparo.` : `Pedido novo! #${p.numero}, ${brl(p.total)}. Toque em "Aceitar e preparar".`);
      if (aba === 'pedidos' && !$('.fundo-janela')) desenhar();
    });
    // Loja abriu ou fechou pelo horário automático.
    fonte.addEventListener('loja', ev => {
      const d = JSON.parse(ev.data);
      loja.aberta = d.aberta;
      if ('pausaAte' in d) { loja.config.pausaAte = d.pausaAte; loja.pausada = !!d.pausaAte && Date.parse(d.pausaAte) > Date.now(); if (!d.pausaAte) { robo.falar('A pausa terminou. A loja voltou a receber pedidos.'); if (!$('.fundo-janela')) desenhar(); return; } }
      robo.falar(loja.aberta ? 'A loja abriu no horário e já recebe pedidos.' : 'A loja fechou no horário. A vitrine avisa quando abre de novo.');
      if (aba === 'pedidos' && !$('.fundo-janela')) { desenhar(); return; }
      const e = $('#estadoLoja'), b = $('#abrirFechar');
      if (e) { e.textContent = loja.aberta ? 'Aberta' : 'Fechada'; e.className = 'etiqueta ' + (loja.aberta ? 'st-ativa' : 'st-cancelada'); }
      if (b) b.textContent = loja.aberta ? 'Fechar agora' : 'Abrir agora';
    });
    fonte.addEventListener('chamado', ev => {
      const c = JSON.parse(ev.data); chamados = [...chamados.filter(x => x.id !== c.id), c];
      somChamado();
      const txt = c.tipo === 'conta' ? `${nomeChamado(c)} pediu a conta${c.pagamento ? ' (' + c.pagamento + ')' : ''}!` : `${nomeChamado(c)} está chamando o garçom!`;
      robo.falar('🔔 ' + txt);
      if (aba === 'pedidos' && !$('.fundo-janela')) desenhar(); else KC.aviso('🔔 ' + txt + ' Veja em Pedidos.', 9000);
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') { try { new Notification('🔔 ' + txt, { tag: 'chamado-' + c.id }); } catch { /* ignora */ } }
    });
    fonte.addEventListener('chamadoAtendido', ev => { const d = JSON.parse(ev.data), c = chamados.find(x => x.id === d.id); if (c && !c.atendido) { c.atendido = new Date().toISOString(); if (aba === 'pedidos' && !$('.fundo-janela')) desenhar(); } });
    fonte.addEventListener('avaliacao', ev => { const d = JSON.parse(ev.data); robo.falar(`Um cliente avaliou o pedido com ${'★'.repeat(d.nota)}. Veja em Relatórios.`); });
    fonte.addEventListener('agenda', ev => { const d = JSON.parse(ev.data);
      if (d.tipo === 'novo' && d.cliente) robo.falar(`Novo agendamento nº ${d.numero}: ${d.cliente}${d.profissional ? ' com ' + d.profissional : ''}.`);
      if (d.tipo === 'cancelado') robo.falar(`${d.cliente} cancelou o agendamento nº ${d.numero}.`);
      if (aba === 'agenda' && !$('.fundo-janela')) KC.recarregarAgenda?.(); });
    fonte.addEventListener('social', ev => { const d = JSON.parse(ev.data); if (d.tipo !== 'comentario') return;
      robo.falar(d.situacao === 'pendente' ? `${d.nome} comentou em ${d.itemNome}. Aprove em Relatórios › Curtidas e comentários.` : `${d.nome} comentou em ${d.itemNome}.`);
      if (aba === 'relatorios' && rel.vista === 'engajamento' && !$('.fundo-janela')) { rel.social = null; desenhar(); } });
    fonte.addEventListener('status', ev => { atualizarPedido(JSON.parse(ev.data)); if (!$('.fundo-janela')) desenhar(); });
    // Situação de um aviso de WhatsApp mudou (enviado ou falhou): busca de novo, sem pressa.
    let espera;
    fonte.addEventListener('aviso', () => { clearTimeout(espera); espera = setTimeout(async () => { try { pedidos = await KC.api('GET', '/api/painel/pedidos' + q); if (aba === 'pedidos' && !$('.fundo-janela')) desenhar(); } catch { /* próxima */ } }, 800); });
    // Ao reconectar (queda de internet), busca de novo para não perder nada.
    fonte.addEventListener('open', async () => { try { pedidos = await KC.api('GET', '/api/painel/pedidos' + q); if (!$('.fundo-janela')) desenhar(); } catch { /* tenta na próxima */ } });
  }

  // Ao trocar de aba, Minha loja e Cardápio buscam a loja de novo (outro aparelho pode ter mudado algo).
  window.addEventListener('hashchange', () => {
    aba = location.hash.slice(1) || 'pedidos';
    if (!loja) return; // ainda carregando: a primeira tela já sai na aba nova
    if (aba === 'relatorios') { rel.dados = null; rel.social = null; }
    if (aba === 'loja' || aba === 'cardapio') { recarregarLoja().catch(KC.mostrarErro); return; }
    desenhar();
  });
  let eraCelular = celular();
  window.addEventListener('resize', () => { if (celular() !== eraCelular && loja && !$('.fundo-janela')) { eraCelular = celular(); desenhar(); } });
  $('#abas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (b) location.hash = b.dataset.aba; });

  (async () => {
    try {
      eu = (await KC.api('GET', '/api/eu')).usuario;
      if (eu.papel === 'revenda' && !lojaParam) { location.href = '/revenda'; return; }
      [loja, pedidos, entregadores] = await Promise.all([KC.api('GET', '/api/painel/loja' + q), KC.api('GET', '/api/painel/pedidos' + q), KC.api('GET', '/api/painel/entregadores' + q)]);
    } catch (e) { app.innerHTML = `<p class="sub">Não foi possível abrir o painel.</p>`; KC.mostrarErro(e); return; }
    if (loja.config.visualPainel && !lojaParam) KC.visual(loja.config.visualPainel); // o visual escolhido pelo lojista vale em qualquer aparelho // o visual escolhido pelo lojista vale em qualquer aparelho
    document.title = tituloBase();
    robo = KC.mascote([`Oi! Este é o painel da ${loja.nome}. Os pedidos novos piscam em amarelo e tocam um aviso.`,
      'Acabou um ingrediente? Em Cardápio, desligue "Disponível" e o item sai da venda na hora.',
      'Em Minha loja você muda as cores, as taxas por bairro e cria cupons.',
      'Dúvida? O suporte K\'INFOR atende todos os dias, das 7h às 23h40.']);
    KC.api('GET', '/api/painel/chamados' + q).then(c => { chamados = c; if (aba === 'pedidos' && !$('.fundo-janela')) desenhar(); }).catch(() => {});
    desenhar(); conectar();
  })();
})();
