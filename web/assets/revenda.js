// 2Kclick — painel da revenda K'INFOR: lojas, acessos, registro de erros, backups e segurança.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  KC.aparencia();
  const app = $('#app');
  $('#marca').innerHTML = KC.marca('Painel da revenda', 'revenda.html');
  const STATUS = { implantacao: 'Em implantação', ativa: 'Ativa', suspensa: 'Suspensa', inadimplente: 'Inadimplente', cancelada: 'Cancelada' };
  const NIVEL = { sistema: 'Falha do sistema', uso: 'Engano de uso', tela: 'Falha na tela' };
  let aba = location.hash.slice(1) || 'lojas', dados = null, eu = null;
  const filtro = { texto: '', status: 'todas' };
  const hoje = new Date().toISOString().slice(0, 10);
  const dataBR = d => d.split('-').reverse().join('/');
  const tamanho = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.ceil(b / 1024) + ' KB';
  const METRICA_TXT = { produtos: 'produtos', pedidosHoje: 'pedidos de hoje', faturamentoMes: 'faturamento do mês' };
  const valorUso = (chave, valor) => chave === 'faturamentoMes' ? brl(valor) : Number(valor || 0).toLocaleString('pt-BR');
  const planoTxt = v => `${v.nome} · ${brl(v.mensal)}${v.limites ? ` · até ${valorUso('produtos', v.limites.produtos)} produtos, ${valorUso('pedidosHoje', v.limites.pedidosDia)} pedidos/dia e ${brl(v.limites.faturamentoMes)}/mês` : ''}`;
  const seloAlerta = l => {
    if (!l.alertaUpgrade || !l.metricas) return '';
    const m = l.metricas[l.alertaUpgrade];
    return ` · <span style="color:${m.nivel === 'limite' ? 'var(--erro)' : 'var(--aviso)'};font-weight:700">${m.nivel === 'limite' ? 'limite atingido' : 'perto do limite'}: ${METRICA_TXT[l.alertaUpgrade]} ${m.percentual}%</span>`;
  };
  const metricasLojaHtml = l => l.metricas ? `<div class="barras">${Object.entries(l.metricas).map(([chave, m]) => {
    const cor = m.nivel === 'limite' ? 'var(--erro)' : m.nivel === 'atencao' ? 'var(--aviso)' : 'var(--ok)';
    return `<div class="barra"><span>${esc(METRICA_TXT[chave])}</span><span style="display:block;height:10px;border-radius:6px;background:#22002a;overflow:hidden"><i style="display:block;height:100%;width:${m.percentual}%;background:${cor}"></i></span><b>${valorUso(chave, m.uso)} de ${valorUso(chave, m.limite)} · ${m.percentual}%</b></div>`;
  }).join('')}</div>` : '';

  async function desenhar() {
    $$('#abas button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
    try { await ({ lojas: telaLojas, erros: telaErros, whatsapp: telaWhatsapp, backups: telaBackups, conta: telaConta }[aba] || telaLojas)(); }
    catch (e) { KC.mostrarErro(e); }
  }

  // ---------- Lojas ----------
  // Fixadas e recentes ficam guardadas neste aparelho (celular ou computador de quem faz o suporte).
  const guardado = (k, padrao) => { try { return JSON.parse(localStorage.getItem('2kclick.revenda.' + k)) || padrao; } catch { return padrao; } };
  const guardar = (k, v) => { try { localStorage.setItem('2kclick.revenda.' + k, JSON.stringify(v)); } catch { /* ignora */ } };
  let fixadas = guardado('fixadas', []), recentes = guardado('recentes', []);
  const usar = id => { recentes = [id, ...recentes.filter(x => x !== id)].slice(0, 8); guardar('recentes', recentes); };
  const FILTROS = [['todas', 'Todas'], ['fixadas', 'Fixadas'], ['recentes', 'Recentes'], ['ativa', 'Ativas'], ['implantacao', 'Em implantação'],
    ['corrigir', 'Para corrigir'], ['upgrade', 'Perto do limite'], ['inadimplente', 'Inadimplentes'], ['suspensa', 'Suspensas'], ['cancelada', 'Canceladas']];
  const quando = iso => { if (!iso) return 'sem pedidos'; const m = KC.minutos(iso); return m < 60 ? `último pedido há ${m} min` : m < 1440 ? `último pedido há ${Math.round(m / 60)} h` : `último pedido em ${KC.dataHora(iso).split(',')[0]}`; };

  async function telaLojas() {
    dados = await KC.api('GET', '/api/revenda/lojas');
    const ls = dados.lojas;
    const mrr = ls.filter(l => ['ativa', 'implantacao'].includes(l.status)).reduce((s, l) => s + dados.planos[l.plano].mensal, 0);
    const passa = (l, f) => f === 'todas' ? l.status !== 'cancelada' : f === 'fixadas' ? fixadas.includes(l.id) : f === 'recentes' ? recentes.includes(l.id)
      : f === 'corrigir' ? l.problemas.length > 0 : f === 'upgrade' ? !!l.alertaUpgrade : l.status === f;
    const texto = filtro.texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    let lista = ls.filter(l => passa(l, filtro.status) && (!texto || (l.nome + ' ' + l.segmento + ' ' + l.cidade + ' ' + l.id + ' ' + l.slug + ' ' + l.whatsapp).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(texto)));
    if (filtro.status === 'recentes') lista.sort((a, b) => recentes.indexOf(a.id) - recentes.indexOf(b.id));
    else lista.sort((a, b) => (fixadas.includes(b.id) - fixadas.includes(a.id)) || (b.pedidosHoje - a.pedidosHoje) || ((b.usoMaximo || 0) - (a.usoMaximo || 0)) || a.nome.localeCompare(b.nome));
    app.innerHTML = `
      <div class="linha"><div><h1 class="titulo">Lojas</h1><p class="sub" style="margin:0 0 14px">Toque na loja para ver as ações. Use a estrela para fixar no topo os clientes que você mais atende.</p></div>
        <span class="espaco"></span><button class="btn prim" id="nova">${icone('mais')} Nova loja</button></div>
      <div class="grade-kpi">
        <div class="kpi"><span>Lojas ativas</span><b>${ls.filter(l => l.status === 'ativa').length}</b></div>
        <div class="kpi"><span>Pedidos hoje</span><b>${ls.reduce((s, l) => s + l.pedidosHoje, 0)}</b></div>
        <div class="kpi"><span>Receita mensal</span><b>${brl(mrr)}</b></div>
        <div class="kpi"><span>Para corrigir</span><b>${ls.filter(l => l.problemas.length).length}</b></div>
        <div class="kpi"><span>Perto do limite</span><b>${ls.filter(l => l.alertaUpgrade).length}</b></div></div>
      <div class="busca-fixa">
        <input class="busca" id="busca" type="search" placeholder="Buscar loja por nome, número, cidade ou WhatsApp" value="${esc(filtro.texto)}" autocomplete="off">
        <div class="chips-filtro">${FILTROS.map(([k, n]) => { const q = ls.filter(l => passa(l, k)).length; return `<button class="chip-f ${filtro.status === k ? 'sel' : ''}" data-filtro="${k}">${n} <b>${q}</b></button>`; }).join('')}</div>
      </div>
      <div class="lojas-compacta">${lista.map(linha).join('') || '<p class="sub" style="padding:12px">Nenhuma loja com esse filtro.</p>'}</div>
      ${KC.propaganda('2kStore + 2KPDV + 2Kclick', 'Ofereça o pacote completo: retaguarda, caixa com NFC-e e TEF, e a loja online.')}
      ${KC.rodape()}`;
    const b = $('#busca');
    b.oninput = () => { filtro.texto = b.value; const pos = b.selectionStart; telaLojas().then(() => { const n = $('#busca'); n.focus(); n.setSelectionRange(pos, pos); }); };
    $$('[data-filtro]').forEach(c => c.onclick = () => { filtro.status = c.dataset.filtro; telaLojas(); });
    $('#nova').onclick = novaLoja;
    $$('[data-fixar]').forEach(el => el.onclick = e => {
      e.stopPropagation();
      const id = +el.dataset.fixar;
      fixadas = fixadas.includes(id) ? fixadas.filter(x => x !== id) : [id, ...fixadas]; guardar('fixadas', fixadas); telaLojas();
    });
    $$('[data-loja]').forEach(el => el.onclick = () => acoesLoja(+el.dataset.loja));
  }

  function linha(l) {
    const fix = fixadas.includes(l.id);
    return `<div class="loja-compacta" data-loja="${l.id}" role="button" tabindex="0">
      <button class="estrela ${fix ? 'on' : ''}" data-fixar="${l.id}" aria-label="${fix ? 'Desafixar' : 'Fixar no topo'}">${fix ? '★' : '☆'}</button>
      <div class="logo" style="background:${esc(l.cor1)}">${l.logo ? `<img src="${esc(l.logo)}" alt="">` : esc(KC.iniciais(l.nome))}</div>
      <div class="info"><b>${esc(l.nome)}</b> <span class="num">#${l.id}</span>
        <div class="meta">${l.pedidosHoje ? `<span style="color:var(--ok);font-weight:700">${l.pedidosHoje} pedido(s) hoje</span>` : esc(quando(l.ultimoPedido))} · ${l.aberta ? 'aberta' : 'fechada'}${l.problemas.length ? ` · <span style="color:var(--aviso)">${l.problemas.length} p/ corrigir</span>` : ''}</div>
        <div class="meta">${valorUso('produtos', l.produtos)} produtos · ${brl(l.faturamentoMes || 0)} no mês${seloAlerta(l)}</div></div>
      <span class="etiqueta st-${esc(l.status)}">${STATUS[l.status]}</span>
      <span class="seta" aria-hidden="true">›</span></div>`;
  }

  // Ações da loja em botões grandes e com nome (bom para usar no celular).
  function acoesLoja(id) {
    const l = dados.lojas.find(x => x.id === id);
    usar(id);
    const plano = dados.planos[l.plano], vencido = l.vencimento < hoje;
    const msg = `Olá! Aqui é o suporte K'INFOR do 2Kclick, sobre a loja ${l.nome}.`;
    const zapLoja = String(l.whatsapp).replace(/\D/g, '').length >= 10 ? '55' + String(l.whatsapp).replace(/\D/g, '') : '';
    const metricaAlerta = l.alertaUpgrade && l.metricas ? l.metricas[l.alertaUpgrade] : null;
    const msgUpgrade = metricaAlerta ? `Olá! A loja ${l.nome} no 2kclick está usando ${metricaAlerta.percentual}% do limite de ${METRICA_TXT[l.alertaUpgrade]} do plano ${plano.nome} (${valorUso(l.alertaUpgrade, metricaAlerta.uso)} de ${valorUso(l.alertaUpgrade, metricaAlerta.limite)}).` +
      (l.proximoPlano ? ` O próximo plano é o ${l.proximoPlano.nome}, com até ${valorUso('produtos', l.proximoPlano.limites.produtos)} produtos, ${valorUso('pedidosHoje', l.proximoPlano.limites.pedidosDia)} pedidos por dia e ${brl(l.proximoPlano.limites.faturamentoMes)} por mês. Quer que eu te passe os detalhes do upgrade?` : '') : '';
    KC.janela(`<div class="linha" style="flex-wrap:nowrap"><div class="logo-g" style="background:${esc(l.cor1)}">${l.logo ? `<img src="${esc(l.logo)}" alt="">` : esc(KC.iniciais(l.nome))}</div>
        <div style="min-width:0"><h2 style="margin:0">${esc(l.nome)}</h2><div class="sub" style="margin:2px 0 0;font-size:13px">#${l.id} · ${esc(l.segmento)} · ${esc(l.cidade)}</div></div></div>
      <div class="linha" style="margin:12px 0;gap:6px"><span class="etiqueta st-${esc(l.status)}">${STATUS[l.status]}</span><span class="etiqueta">${esc(plano.nome)} · ${brl(plano.mensal)}</span>
        <span class="etiqueta ${vencido ? 'st-cancelada' : ''}">vence ${dataBR(l.vencimento)}</span><span class="etiqueta">${l.pedidosHoje} hoje · ${l.pedidos} no total</span></div>
      ${l.problemas.length ? `<div class="cartao" style="border-color:#8a6d1f;padding:10px 12px;margin-bottom:12px"><b style="color:var(--aviso)">Para corrigir</b><ul class="problemas">${l.problemas.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${l.metricas ? `<div class="cartao" style="padding:12px;margin-bottom:12px;${l.alertaUpgrade ? 'border-color:var(--aviso)' : ''}"><b>Uso do plano ${esc(plano.nome)}</b>
        <p class="sub" style="font-size:13px;margin:4px 0 10px">${l.pedidos} pedidos no total · ${brl(l.faturamentoMes || 0)} de faturamento no mês.${l.alertaUpgrade ? ` Alerta: ${esc(METRICA_TXT[l.alertaUpgrade])} em ${l.metricas[l.alertaUpgrade].percentual}% do limite.` : ''}</p>
        ${metricasLojaHtml(l)}${l.proximoPlano ? `<p class="sub" style="font-size:13px;margin:10px 0 0">Próximo plano: <b>${esc(l.proximoPlano.nome)}</b> · ${brl(l.proximoPlano.mensal)}/mês · até ${valorUso('produtos', l.proximoPlano.limites.produtos)} produtos.</p>` : ''}</div>` : ''}
      <div class="acoes-grandes">
        <a class="acao-g" href="/loja/${esc(l.slug)}" target="_blank" rel="noopener">${icone('olho')}<span>Ver loja</span></a>
        <a class="acao-g" href="/painel?loja=${l.id}#pedidos">${icone('painel')}<span>Pedidos</span></a>
        <a class="acao-g" href="/painel?loja=${l.id}#cardapio">${icone('lapis')}<span>Cardápio</span></a>
        <a class="acao-g" href="/painel?loja=${l.id}#loja">${icone('loja')}<span>Dados da loja</span></a>
        <a class="acao-g" href="https://wa.me/${KC.esc(String(l.whatsapp).replace(/\D/g, '').length >= 10 ? '55' + String(l.whatsapp).replace(/\D/g, '') : '')}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${icone('zap')}<span>WhatsApp do lojista</span></a>
        ${l.alertaUpgrade && zapLoja ? `<a class="acao-g" href="https://wa.me/${zapLoja}?text=${encodeURIComponent(msgUpgrade)}" target="_blank" rel="noopener">${icone('zap')}<span>Oferecer upgrade</span></a>` : ''}
        <button class="acao-g" data-acao="link">${icone('link')}<span>Link e QR Code</span></button>
        <button class="acao-g" data-acao="acesso">${icone('chave')}<span>Acesso${l.acesso ? '' : ' (criar)'}</span></button>
        <button class="acao-g" data-acao="status">${icone('escudo')}<span>Status e plano</span></button>
        <button class="acao-g" data-acao="duplicar">${icone('loja')}<span>Duplicar loja (nova unidade)</span></button>
        <button class="acao-g" data-acao="copiar">${icone('painel')}<span>Copiar cardápio para outra loja</span></button>
      </div>
      <p class="sub" style="font-size:12px;margin:10px 0 0">${l.acesso ? 'Acesso do lojista: ' + esc(l.acesso) : 'Esta loja ainda não tem acesso do lojista.'}</p>
      <div class="linha" style="margin-top:10px"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button></div>`, (j, fechar) => {
      $$('[data-acao]', j).forEach(b => b.onclick = () => { fechar(); acao(b.dataset.acao, l.id); });
    });
  }

  function acao(tipo, id) {
    const l = dados.lojas.find(x => x.id === id);
    if (tipo === 'duplicar') { duplicarLoja(l); return; }
    if (tipo === 'copiar') { KC.tentar(copiarCardapio)(l); return; }
    if (tipo === 'link') {
      const url = location.origin + '/loja/' + l.slug;
      KC.janela(`<h2>Link de ${esc(l.nome)}</h2><p class="sub">Mande no WhatsApp do cliente, coloque na bio do Instagram e imprima em QR Code para a mesa e o balcão.</p>
        <input class="busca" style="width:100%" readonly value="${esc(url)}"><p></p>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><a class="btn" href="/qr?loja=${esc(l.slug)}" target="_blank" rel="noopener">Imprimir QR Code</a><button class="btn prim" id="copiar">Copiar link</button></div>`, (j, fechar) => {
        $('#copiar', j).onclick = async () => { if (await KC.copiar(url, 'Link copiado.')) fechar(); };
      });
    }
    if (tipo === 'acesso') {
      KC.janela(`<h2>Acesso do lojista · ${esc(l.nome)}</h2>
        <p class="sub">${l.acesso ? `Já existe o acesso <b>${esc(l.acesso)}</b>. Gerar de novo cria uma senha nova e desconecta os aparelhos.` : 'Crie o e-mail que o dono da loja vai usar para entrar no painel.'}</p>
        <label class="campo">E-mail do lojista<input id="email" type="email" value="${esc(l.acesso || '')}"></label><br>
        <label class="campo">Nome<input id="nome" maxlength="60" placeholder="Nome do responsável"></label><br>
        <div id="resultado"></div>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><button class="btn prim" id="gerar">${l.acesso ? 'Gerar senha nova' : 'Criar acesso'}</button></div>`, j => {
        $('#gerar', j).onclick = KC.tentar(async () => {
          const r = await KC.api('POST', `/api/revenda/lojas/${l.id}/acesso`, { email: $('#email', j).value, nome: $('#nome', j).value });
          const texto = `Acesso ao painel 2Kclick da ${l.nome}\nEndereço: ${location.origin}/entrar\nE-mail: ${r.email}\nSenha provisória: ${r.senha}\nTroque a senha em Conta depois de entrar.`;
          $('#resultado', j).innerHTML = `<div class="erro-caixa">${esc(texto)}</div><p class="sub" style="font-size:13px">A senha aparece só agora. Copie e envie ao lojista.</p>`;
          $('#gerar', j).textContent = 'Copiar dados de acesso';
          $('#gerar', j).onclick = () => KC.copiar(texto, 'Dados de acesso copiados.');
          telaLojas();
        });
      });
    }
    if (tipo === 'status') {
      KC.janela(`<h2>${esc(l.nome)}</h2>
        <label class="campo">Status<select id="st">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === l.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <p class="sub" style="font-size:13px">Suspensa, Inadimplente ou Cancelada tira a loja do ar na hora. Na etapa seguinte isso virá do pagamento, pelo painel de chaves.</p>
        <label class="campo">Plano<select id="pl">${Object.entries(dados.planos).map(([k, v]) => `<option value="${k}" ${k === l.plano ? 'selected' : ''}>${esc(planoTxt(v))}</option>`).join('')}</select></label><br>
        <label class="campo">Vencimento<input type="date" id="venc" value="${esc(l.vencimento)}"></label><br>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="ok">Salvar</button></div>`, (j, fechar) => {
        $('#ok', j).onclick = KC.tentar(async () => {
          await KC.api('PATCH', `/api/revenda/lojas/${l.id}`, { status: $('#st', j).value, plano: $('#pl', j).value, vencimento: $('#venc', j).value });
          fechar(); KC.aviso('Loja atualizada.'); telaLojas();
        });
      });
    }
  }

  // Duplicar: nova unidade com o mesmo cardápio, adicionais, fotos, cores, áreas, cupons e configuração.
  function duplicarLoja(l) {
    KC.janela(`<h2>Duplicar ${esc(l.nome)}</h2><p class="sub">Cria outra loja com o mesmo cardápio, adicionais, fotos, cores, áreas de entrega, cupons e configuração (Pix, horário, formas de pagamento). Ela nasce fechada e em implantação, para você revisar antes.</p>
      <label class="campo">Nome da nova loja<input id="dpNome" maxlength="60" value="${esc(l.nome)} - Unidade 2"></label><br>
      <label class="campo">WhatsApp da nova loja (com DDD)<input id="dpZap" inputmode="tel"></label><br>
      <label class="campo">Cidade<input id="dpCidade" maxlength="60" value="${esc(l.cidade)}"></label><br>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="dpOk">Duplicar loja</button></div>`, (j, fechar) => {
      $('#dpOk', j).onclick = KC.tentar(async () => {
        const r = await KC.api('POST', `/api/revenda/lojas/${l.id}/duplicar`, { nome: $('#dpNome', j).value, whatsapp: $('#dpZap', j).value, cidade: $('#dpCidade', j).value });
        fechar(); await telaLojas();
        robo.falar(`Loja duplicada em /loja/${r.slug}. Confira endereço, Pix e horário em Dados da loja, crie o acesso do lojista e abra a loja.`);
      });
    });
  }
  // Copiar desta loja para outra: tudo, uma categoria ou um produto (o produto vai para a categoria escolhida no destino).
  async function copiarCardapio(l) {
    const origem = await KC.api('GET', `/api/revenda/lojas/${l.id}/cardapio`);
    const outras = dados.lojas.filter(x => x.status !== 'cancelada' && x.id !== l.id).sort((a, b) => a.nome.localeCompare(b.nome));
    if (!outras.length) { KC.mostrarErro(new KC.ErroApi('Não há outra loja para receber o cardápio. Crie a loja antes (ou use Duplicar loja).', 400, 'uso')); return; }
    KC.janela(`<h2>Copiar cardápio de ${esc(l.nome)}</h2>
      <label class="campo">Para a loja<select id="cpPara">${outras.map(x => `<option value="${x.id}">${esc(x.nome)} #${x.id}</option>`).join('')}</select></label><br>
      <label class="campo">O que copiar<select id="cpTipo"><option value="tudo">O cardápio inteiro (todas as categorias)</option><option value="categoria">Uma categoria com os itens</option><option value="item">Um produto</option></select></label><br>
      <div id="cpEscolha"></div>
      <p class="sub" style="font-size:13px">Os adicionais usados vão junto (se a loja de destino já tiver um grupo igual, ele é reaproveitado). As fotos são copiadas. Nada é apagado no destino: o que vier entra no fim.</p>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="cpOk">Copiar</button></div>`, (j, fechar) => {
      let destino = null;
      const desenhar = async () => {
        const tipo = $('#cpTipo', j).value, para = +$('#cpPara', j).value;
        if (tipo === 'item' && (!destino || destino.id !== para)) destino = { id: para, cats: await KC.api('GET', `/api/revenda/lojas/${para}/cardapio`) };
        $('#cpEscolha', j).innerHTML = tipo === 'categoria' ? `<label class="campo">Categoria<select id="cpCat">${origem.map(c => `<option value="${esc(c.id)}">${esc(c.nome)} (${c.itens.length} itens)</option>`).join('')}</select></label><br>`
          : tipo === 'item' ? `<label class="campo">Produto<select id="cpItem">${origem.map(c => `<optgroup label="${esc(c.nome)}">${c.itens.map(i => `<option value="${esc(i.id)}">${esc(i.nome)}</option>`).join('')}</optgroup>`).join('')}</select></label><br>
            <label class="campo">Colocar na categoria (da loja de destino)<select id="cpDest">${destino.cats.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('') || '<option value="">A loja de destino não tem categoria</option>'}</select></label><br>` : '';
      };
      $('#cpTipo', j).onchange = KC.tentar(desenhar);
      $('#cpPara', j).onchange = KC.tentar(desenhar);
      $('#cpOk', j).onclick = KC.tentar(async () => {
        const tipo = $('#cpTipo', j).value, para = +$('#cpPara', j).value;
        const r = await KC.api('POST', '/api/revenda/copiar', { de: l.id, para, tipo, categoria: ($('#cpCat', j) || {}).value, item: ($('#cpItem', j) || {}).value, categoriaDestino: ($('#cpDest', j) || {}).value });
        fechar(); KC.aviso(`${r.copiados} item(ns) copiado(s) para ${dados.lojas.find(x => x.id === para).nome}.`);
      });
      desenhar();
    });
  }

  function novaLoja() {
    KC.janela(`<h2>Nova loja</h2><p class="sub">Escolha o segmento: a loja já nasce com um cardápio modelo para ajustar.</p>
      <label class="campo">Nome da loja<input id="nome" maxlength="60" placeholder="Ex.: Pizzaria do Bairro"></label><br>
      <label class="campo">Segmento<select id="seg">${dados.segmentos.map(s => `<option>${esc(s)}</option>`).join('')}</select></label><br>
      <label class="campo">WhatsApp da loja (com DDD)<input id="zap" inputmode="tel" placeholder="(85) 9 9999-9999"></label><br>
      <label class="campo">Cidade<input id="cidade" maxlength="60" value="Fortaleza/CE"></label><br>
      <div class="linha"><label class="campo">Cor 1<input type="color" id="c1" value="#5b0fa0"></label><label class="campo">Cor 2<input type="color" id="c2" value="#ffb300"></label>
      <label class="campo" style="flex:1">Plano<select id="pl">${Object.entries(dados.planos).map(([k, v]) => `<option value="${k}" ${k === 'delivery' ? 'selected' : ''}>${esc(planoTxt(v))}</option>`).join('')}</select></label></div><br>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="criar">Criar loja</button></div>`, (j, fechar) => {
      $('#criar', j).onclick = KC.tentar(async () => {
        const r = await KC.api('POST', '/api/revenda/lojas', { nome: $('#nome', j).value, segmento: $('#seg', j).value, whatsapp: $('#zap', j).value,
          cidade: $('#cidade', j).value, cor1: $('#c1', j).value, cor2: $('#c2', j).value, plano: $('#pl', j).value });
        fechar(); await telaLojas();
        robo.falar(`Loja criada em /loja/${r.slug}. Agora crie o acesso do lojista e ajuste o cardápio no Painel.`);
      });
    });
  }

  // ---------- Registro de erros ----------
  async function telaErros() {
    const todos = KC.param('todos') === '1';
    const erros = await KC.api('GET', '/api/revenda/erros' + (todos ? '?todos=1' : ''));
    const texto = e => `2Kclick · erro #${e.id} (${NIVEL[e.nivel]})\nQuando: ${KC.dataHora(e.primeiro)} até ${KC.dataHora(e.ultimo)} · ${e.vezes} vez(es)\nOnde: ${e.origem}\nLoja: ${e.loja || '-'} · Usuário: ${e.usuario || '-'}\nMensagem: ${e.mensagem}${e.detalhe ? '\nDetalhe:\n' + e.detalhe : ''}`;
    app.innerHTML = `<h1 class="titulo">Registro de erros</h1>
      <p class="sub"><b class="nivel-sistema">Falha do sistema</b> e <b class="nivel-tela">falha na tela</b> são para corrigir no programa: copie e mande para análise.
      <b class="nivel-uso">Engano de uso</b> mostra onde os usuários mais erram; a mensagem que eles viram já explica como corrigir.</p>
      <div class="linha" style="margin-bottom:12px"><button class="btn peq" id="copiarTudo">Copiar todos</button><a class="btn peq" href="${todos ? 'revenda.html#erros' : 'revenda.html?todos=1#erros'}">${todos ? 'Só os não resolvidos' : 'Ver também os resolvidos'}</a></div>
      ${erros.length ? `<div class="cartao" style="padding:0;overflow-x:auto"><table class="tabela"><thead><tr><th>Quando</th><th>Tipo</th><th>Mensagem</th><th>Vezes</th><th></th></tr></thead><tbody>
        ${erros.map(e => `<tr><td style="white-space:nowrap">${KC.dataHora(e.ultimo)}</td><td class="nivel-${esc(e.nivel)}" style="white-space:nowrap">${NIVEL[e.nivel]}</td>
          <td><b>${esc(e.mensagem)}</b><div class="sub" style="margin:2px 0 0;font-size:12px">${esc(e.origem)}${e.loja ? ' · ' + esc(e.loja) : ''}${e.usuario ? ' · ' + esc(e.usuario) : ''}</div>
          ${e.detalhe ? `<details><summary class="sub" style="font-size:12px;cursor:pointer">detalhe técnico</summary><div class="erro-caixa">${esc(e.detalhe)}</div></details>` : ''}</td>
          <td>${e.vezes}</td><td style="white-space:nowrap"><button class="btn peq" data-copiar="${e.id}">Copiar</button> ${e.resolvido ? '<span class="sub">resolvido</span>' : `<button class="btn peq" data-resolvido="${e.id}">Resolvido</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="cartao"><p class="sub" style="margin:0">Nenhum erro em aberto.</p></div>'}
      ${KC.rodape()}`;
    $$('[data-copiar]').forEach(b => b.onclick = () => KC.copiar(texto(erros.find(e => e.id === +b.dataset.copiar)), 'Erro copiado.'));
    $$('[data-resolvido]').forEach(b => b.onclick = KC.tentar(async () => { await KC.api('POST', `/api/revenda/erros/${b.dataset.resolvido}/resolvido`, {}); telaErros(); }));
    $('#copiarTudo').onclick = () => erros.length ? KC.copiar(erros.map(texto).join('\n\n---\n\n'), 'Erros copiados.') : KC.aviso('Não há erros para copiar.');
  }

  // ---------- WhatsApp ----------
  async function telaWhatsapp() {
    const r = await KC.api('GET', '/api/revenda/whatsapp');
    const c = r.ultimos7dias;
    app.innerHTML = `<h1 class="titulo">WhatsApp</h1>
      <p class="sub">${r.ativo ? '<b style="color:var(--ok)">API oficial do WhatsApp Business ligada.</b> Os avisos saem sozinhos para o cliente e para o motoboy.'
        : '<b style="color:var(--aviso)">Modo manual.</b> A API oficial ainda não está configurada no servidor: em cada pedido o painel mostra o botão com a mensagem pronta.'}</p>
      <div class="grade-kpi">
        <div class="kpi"><span>Enviados (7 dias)</span><b>${c.enviado || 0}</b></div>
        <div class="kpi"><span>Na fila</span><b>${c.pendente || 0}</b></div>
        <div class="kpi"><span>Manuais</span><b>${c.manual || 0}</b></div>
        <div class="kpi"><span>Não enviados</span><b>${c.falhou || 0}</b></div></div>
      <div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">Modelos para aprovar na Meta</h3>
        <p class="sub">Cadastre no WhatsApp Manager › Modelos de mensagem, categoria <b>Utilidade</b>, idioma <b>Português (BR)</b>, com estes nomes e textos. O passo a passo está em <code>docs/WHATSAPP.md</code>.</p>
        ${Object.entries(r.textos).map(([nome, texto]) => `<p style="margin:12px 0 4px"><b>${esc(nome)}</b> <button class="btn peq" data-copiarmod="${esc(nome)}">Copiar texto</button></p><div class="erro-caixa">${esc(texto)}</div>`).join('')}</div>
      <div class="cartao" style="max-width:520px"><h3 style="margin-top:0">Enviar mensagem de teste</h3>
        <label class="campo">Seu WhatsApp (com DDD)<input id="numTeste" inputmode="tel"></label><br>
        <button class="btn prim" id="testar" ${r.ativo ? '' : 'disabled'}>${icone('zap')} Enviar teste</button>
        ${r.ativo ? '' : '<p class="sub" style="font-size:13px">O teste fica disponível depois de configurar a API no servidor.</p>'}</div>
      ${KC.rodape()}`;
    $$('[data-copiarmod]').forEach(b => b.onclick = () => KC.copiar(r.textos[b.dataset.copiarmod], 'Texto do modelo copiado.'));
    $('#testar').onclick = KC.tentar(async () => { await KC.api('POST', '/api/revenda/whatsapp/teste', { numero: $('#numTeste').value }); KC.aviso('Mensagem de teste enviada. Confira o WhatsApp.'); });
  }

  // ---------- Backups ----------
  async function telaBackups() {
    const r = await KC.api('GET', '/api/revenda/backups');
    app.innerHTML = `<h1 class="titulo">Backups</h1>
      <p class="sub">Backup automático ${r.horas.length ? 'todos os dias às ' + r.horas.map(h => h + 'h').join(' e ') : '(desligado)'}. Ficam os últimos 60 (30 dias). Pasta no servidor: <code>${esc(r.pasta)}</code></p>
      <p><button class="btn prim" id="agora">${icone('escudo')} Fazer backup agora</button></p>
      <div class="cartao" style="padding:0;overflow-x:auto"><table class="tabela"><thead><tr><th>Arquivo</th><th>Data</th><th>Tamanho</th><th></th></tr></thead><tbody>
        ${r.backups.map(b => `<tr><td>${esc(b.nome)}</td><td>${KC.dataHora(b.data)}</td><td>${tamanho(b.tamanho)}</td><td><a class="btn peq" href="/api/revenda/backups/${encodeURIComponent(b.nome)}">Baixar</a></td></tr>`).join('') || '<tr><td colspan="4" class="sub">Nenhum backup ainda.</td></tr>'}
      </tbody></table></div>
      <p class="sub" style="font-size:13px;margin-top:12px">Guarde também uma cópia fora da VPS (computador da K'INFOR ou nuvem). Para restaurar: pare o serviço, troque o arquivo do banco pelo backup e inicie de novo.</p>
      ${KC.rodape()}`;
    $('#agora').onclick = KC.tentar(async () => { const b = await KC.api('POST', '/api/revenda/backups', {}); KC.aviso('Backup feito: ' + b.nome); telaBackups(); });
  }

  // ---------- Conta ----------
  async function telaConta() {
    app.innerHTML = `<h1 class="titulo">Conta e segurança</h1>
      <div class="cartao" style="max-width:520px"><p class="sub">Você entrou como <b>${esc(eu.email)}</b> (revenda).</p>
      <label class="campo">Senha atual<input type="password" id="atual" autocomplete="current-password"></label><br>
      <label class="campo">Nova senha (mínimo 8 caracteres)<input type="password" id="nova" autocomplete="new-password"></label><br>
      <label class="campo">Repita a nova senha<input type="password" id="nova2" autocomplete="new-password"></label><br>
      <div class="linha"><button class="btn prim" id="trocar">${icone('chave')} Trocar senha</button><span class="espaco"></span><button class="btn perigo" id="sair">${icone('sair')} Sair</button></div></div>
      <div class="cartao" style="max-width:520px;margin-top:16px"><h3 style="margin-top:0">${icone('escudo')} Proteções ativas</h3><ul style="margin:0;padding-left:18px;line-height:1.8">
        <li>Senhas guardadas com criptografia (scrypt), nunca em texto.</li><li>Bloqueio de 15 minutos após 8 tentativas de senha erradas.</li>
        <li>Preço dos pedidos sempre calculado no servidor.</li><li>Backup automático duas vezes por dia.</li><li>Registro de erros com código para o suporte.</li></ul></div>
      ${KC.rodape()}`;
    $('#trocar').onclick = KC.tentar(async () => {
      if ($('#nova').value !== $('#nova2').value) { KC.mostrarErro(new KC.ErroApi('As duas senhas novas não são iguais. Digite de novo.', 400, 'uso')); return; }
      await KC.api('POST', '/api/senha', { atual: $('#atual').value, nova: $('#nova').value });
      KC.aviso('Senha trocada.'); telaConta();
    });
    $('#sair').onclick = KC.tentar(async () => { await KC.api('POST', '/api/sair', {}); location.href = '/entrar'; });
  }

  window.addEventListener('hashchange', () => { aba = location.hash.slice(1) || 'lojas'; desenhar(); });
  $('#abas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (b) location.hash = b.dataset.aba; });
  let robo;
  (async () => {
    try { eu = (await KC.api('GET', '/api/eu')).usuario; } catch (e) { KC.mostrarErro(e); return; }
    if (eu.papel !== 'revenda') { location.href = 'painel.html'; return; }
    robo = KC.mascote(['Bem-vindo ao painel da revenda K\'INFOR!', 'Crie a loja, depois o acesso do lojista, e mande o link para o cliente.',
      'Em Erros você vê e copia tudo o que deu errado, com o código para corrigir.', 'Em Backups dá para fazer uma cópia do banco agora e baixar.']);
    desenhar();
  })();
})();
