// 2Kclick — painel do lojista: pedidos em quadro, cardápio, dados da loja e relatórios.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  KC.aparencia();
  let dados = KC.carregar();
  const slug = KC.param('loja') || dados.lojas[0].slug;
  const loja = () => dados.lojas.find(l => l.slug === slug) || dados.lojas[0];
  const app = $('#app');
  let aba = location.hash.slice(1) || 'pedidos';
  $('#marca').innerHTML = KC.marca('Painel do lojista');
  const gravar = () => KC.salvar(dados);

  const COLUNAS = [
    { id: 'novo', nome: 'Novos' }, { id: 'preparo', nome: 'Em preparo' }, { id: 'saida', nome: 'Pronto ou saiu' },
    { id: 'entregue', nome: 'Concluídos' }, { id: 'cancelado', nome: 'Cancelados' }];
  const colunaDe = s => (s === 'pronto' || s === 'saiu') ? 'saida' : s;
  const proximo = p => ({ novo: ['preparo', 'Aceitar e preparar'], preparo: p.tipo === 'entrega' ? ['saiu', 'Saiu para entrega'] : ['pronto', 'Pronto para retirar'],
    saiu: ['entregue', 'Concluir'], pronto: ['entregue', 'Concluir'] }[p.status]);
  const STATUS_TXT = { novo: 'recebido', preparo: 'em preparo', saiu: 'saiu para entrega', pronto: 'pronto para retirar', entregue: 'concluído', cancelado: 'cancelado' };

  // ---------- Topo ----------
  function cabecalho() {
    const l = loja();
    return `<div class="linha" style="margin-bottom:18px">
      <div><h1 class="titulo">${esc(l.nome)}</h1><p class="sub" style="margin:0">${esc(l.segmento)} · ${esc(l.cidade)} · <span class="etiqueta ${l.aberta ? 'st-ativa' : 'st-cancelada'}">${l.aberta ? 'Aberta' : 'Fechada'}</span></p></div>
      <span class="espaco"></span>
      <button class="btn" id="abrirFechar">${l.aberta ? 'Fechar agora' : 'Abrir agora'}</button>
      <a class="btn prim" href="loja.html?loja=${slug}" target="_blank" rel="noopener">${icone('olho')} Ver minha loja</a>
    </div>`;
  }

  function desenhar() {
    $$('#abas button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
    const corpo = { pedidos, cardapio, loja: minhaLoja, relatorios }[aba]();
    app.innerHTML = cabecalho() + corpo + KC.rodape();
    $('#abrirFechar').onclick = () => { const l = loja(); l.aberta = !l.aberta; gravar(); KC.aviso(l.aberta ? 'Loja aberta para pedidos.' : 'Loja fechada. A vitrine avisa o cliente.'); desenhar(); };
    ({ pedidos: ligarPedidos, cardapio: ligarCardapio, loja: ligarLoja, relatorios: () => {} })[aba]();
  }

  // ---------- Pedidos ----------
  function pedidos() {
    const l = loja();
    const lista = [...l.pedidos].sort((a, b) => b.criado.localeCompare(a.criado));
    return `<div class="linha" style="margin-bottom:12px"><p class="sub" style="margin:0">Pedidos do cardápio chegam aqui na hora, com aviso sonoro. Na versão final, iFood e 99Food entram no mesmo quadro.</p>
      <span class="espaco"></span><button class="btn peq" id="simular">${icone('mais')} Simular pedido</button></div>
      <div class="quadro">${COLUNAS.map(c => {
        const ps = lista.filter(p => colunaDe(p.status) === c.id);
        return `<section class="coluna"><h3>${c.nome}<span>${ps.length}</span></h3>${ps.map(cartaoPedido).join('') || '<p class="sub" style="font-size:13px;margin:4px">Nenhum.</p>'}</section>`;
      }).join('')}</div>`;
  }
  function cartaoPedido(p) {
    const prox = proximo(p);
    const msg = `Olá, ${p.cliente}! Seu pedido nº ${p.numero} está ${STATUS_TXT[p.status]}.`;
    return `<article class="pedido ${p.status === 'novo' ? 'novo' : ''}">
      <div class="linha" style="justify-content:space-between"><b>#${p.numero} · ${esc(p.cliente)}</b><span class="sub" style="margin:0">${KC.minutos(p.criado)} min</span></div>
      <div class="sub" style="margin:2px 0 0">${p.tipo === 'entrega' ? 'Entrega · ' + esc(p.bairro || '') : 'Retirada'} · ${esc(p.pagamento)}</div>
      <ul>${p.itens.map(i => `<li>${i.qtd}× ${esc(i.nome)}${i.detalhe ? `<br><small>${esc(i.detalhe)}</small>` : ''}</li>`).join('')}</ul>
      <div class="rodape-p"><b>${brl(p.total)}</b>
        <a class="btn peq" title="Avisar o cliente no WhatsApp" href="https://wa.me/55${esc(p.whatsapp)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${icone('zap')}</a></div>
      ${prox || p.status === 'novo' ? `<div class="linha" style="margin-top:8px;gap:6px">${prox ? `<button class="btn prim peq" data-avancar="${p.numero}">${prox[1]}</button>` : ''}${p.status === 'novo' ? `<button class="btn perigo peq" data-cancelar="${p.numero}">Recusar</button>` : ''}</div>` : ''}
    </article>`;
  }
  function ligarPedidos() {
    $$('[data-avancar]').forEach(b => b.onclick = () => {
      const p = loja().pedidos.find(x => x.numero === +b.dataset.avancar);
      p.status = proximo(p)[0]; gravar(); desenhar();
    });
    // Janela própria em vez do confirm() do navegador.
    $$('[data-cancelar]').forEach(b => b.onclick = () => {
      const numero = +b.dataset.cancelar;
      KC.janela(`<h2>Recusar o pedido #${numero}?</h2><p>O cliente vê o aviso na tela de acompanhamento. Isso não pode ser desfeito.</p>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Voltar</button><button class="btn perigo" id="sim">Sim, recusar</button></div>`, (j, fechar) => {
        $('#sim', j).onclick = () => { loja().pedidos.find(x => x.numero === numero).status = 'cancelado'; gravar(); fechar(); desenhar(); };
      });
    });
    $('#simular').onclick = simularPedido;
  }

  function simularPedido() {
    const l = loja();
    const itens = l.categorias.flatMap(c => c.itens).filter(i => !i.indisponivel && !i.oculto && !i.variacoes && i.preco > 0);
    if (!itens.length) { KC.aviso('Cadastre itens com preço para simular.'); return; }
    const it = itens[Math.floor(Math.random() * itens.length)];
    const area = l.areas[Math.floor(Math.random() * l.areas.length)];
    const nomes = ['Ana', 'Bruno', 'Camila', 'Diego', 'Elisa', 'Fábio', 'Gabi', 'Henrique'];
    const qtd = 1 + Math.floor(Math.random() * 2);
    const preco = it.tamanhos ? it.tamanhos[0].preco : it.preco;
    const sub = preco * qtd, taxa = area ? area.taxa : 0;
    const numero = Math.max(100, ...l.pedidos.map(p => p.numero)) + 1;
    l.pedidos.push({ numero, criado: KC.agora(), status: 'novo', cliente: nomes[numero % nomes.length], whatsapp: '85999990000', tipo: area ? 'entrega' : 'retirada',
      bairro: area ? area.bairro : '', endereco: 'Endereço de teste', pagamento: 'Pix', itens: [{ nome: it.nome, qtd, total: sub, detalhe: it.tamanhos ? it.tamanhos[0].nome : '' }],
      subtotal: sub, taxa, desconto: 0, total: sub + taxa });
    gravar(); bip(); desenhar();
    robo.falar(`Pedido novo! #${numero}, ${brl(sub + taxa)}. Toque em "Aceitar e preparar".`);
  }

  // Aviso sonoro de pedido novo (sem arquivo de áudio).
  let audio;
  function bip() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, .18].forEach(t => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; g.gain.setValueAtTime(.18, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .15);
        o.connect(g); g.connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .16);
      });
    } catch (e) { /* sem áudio */ }
  }

  // ---------- Cardápio ----------
  function cardapio() {
    const l = loja();
    return `<div class="linha" style="margin-bottom:12px"><p class="sub" style="margin:0">Mude preço, esconda ou pause um item: a vitrine muda na hora. Na versão final o cardápio sai do cadastro de produtos da 2kStore.</p>
      <span class="espaco"></span><button class="btn peq prim" id="novoItem">${icone('mais')} Novo item</button></div>
      ${l.categorias.map(c => `<div class="cat-bloco"><h3>${esc(c.nome)} <span class="sub" style="margin:0;font-weight:500">${c.itens.length} itens</span></h3>
        ${c.itens.map(i => `<div class="item-linha ${i.indisponivel || i.oculto ? 'off' : ''}">
          <div class="mini" style="background:${esc(l.cor1)}">${icone(i.icone)}</div>
          <div><b>${esc(i.nome)}</b>${!i.preco && !i.tamanhos ? ' <span class="etiqueta st-suspensa">sem preço</span>' : ''}<div class="sub" style="margin:0;font-size:12px">${esc(i.desc || 'Sem descrição')}${i.tamanhos ? ` · ${i.tamanhos.length} tamanhos` : ''}${i.variacoes ? ` · ${i.variacoes.cores.length} cores, ${Object.values(i.variacoes.estoque).reduce((a, b) => a + b, 0)} em estoque` : ''}</div></div>
          <div>${i.tamanhos ? `<span class="sub" style="font-size:12px">a partir de ${brl(Math.min(...i.tamanhos.map(t => t.preco)))}</span>` : `<input aria-label="Preço de ${esc(i.nome)}" data-preco="${c.id}|${i.id}" value="${(i.preco / 100).toFixed(2).replace('.', ',')}">`}</div>
          <div class="linha" style="gap:10px">
            <label class="chave"><input type="checkbox" data-disp="${c.id}|${i.id}" ${i.indisponivel ? '' : 'checked'}>Disponível</label>
            <label class="chave"><input type="checkbox" data-vis="${c.id}|${i.id}" ${i.oculto ? '' : 'checked'}>Visível</label>
            <label class="chave"><input type="checkbox" data-dest="${c.id}|${i.id}" ${i.destaque ? 'checked' : ''}>Destaque</label>
            <button class="btn peq" data-link="${i.id}" title="Copiar o link deste produto">${icone('link')}</button>
          </div></div>`).join('')}</div>`).join('')}`;
  }
  const item = ref => { const [c, i] = ref.split('|'); return loja().categorias.find(x => x.id === c).itens.find(x => x.id === i); };
  function ligarCardapio() {
    $$('[data-preco]').forEach(inp => inp.onchange = () => {
      const v = Math.round(parseFloat(inp.value.replace(/\./g, '').replace(',', '.')) * 100);
      if (!(v >= 0)) { KC.aviso('Preço inválido. Use o formato 12,90.'); return; }
      item(inp.dataset.preco).preco = v; gravar(); KC.aviso('Preço atualizado na vitrine.'); desenhar();
    });
    $$('[data-disp]').forEach(c => c.onchange = () => { item(c.dataset.disp).indisponivel = !c.checked; gravar(); desenhar(); });
    $$('[data-vis]').forEach(c => c.onchange = () => { item(c.dataset.vis).oculto = !c.checked; gravar(); desenhar(); });
    $$('[data-dest]').forEach(c => c.onchange = () => { item(c.dataset.dest).destaque = c.checked; gravar(); desenhar(); });
    $$('[data-link]').forEach(b => b.onclick = () => {
      const url = new URL(`loja.html?loja=${slug}&item=${b.dataset.link}`, location.href).href;
      copiar(url, 'Link do produto copiado. Cole no WhatsApp ou no Instagram.');
    });
    $('#novoItem').onclick = () => {
      const l = loja();
      KC.janela(`<h2>Novo item</h2>
        <label class="campo">Categoria<select id="cat">${l.categorias.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label><br>
        <label class="campo">Nome<input id="nome" maxlength="60"></label><br>
        <label class="campo">Descrição<input id="desc" maxlength="140"></label><br>
        <label class="campo">Preço (R$)<input id="preco" inputmode="decimal" placeholder="0,00"></label><br>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="salvar">Salvar</button></div>`, (j, fechar) => {
        $('#salvar', j).onclick = () => {
          const nome = $('#nome', j).value.trim(), preco = Math.round(parseFloat(($('#preco', j).value || '').replace(',', '.')) * 100);
          if (nome.length < 2) { KC.aviso('Dê um nome ao item.'); return; }
          if (!(preco > 0)) { KC.aviso('Informe o preço.'); return; }
          const cat = l.categorias.find(c => c.id === $('#cat', j).value);
          cat.itens.push({ id: 'n' + Date.now(), nome, desc: $('#desc', j).value.trim(), preco, icone: cat.itens[0] ? cat.itens[0].icone : 'prato' });
          gravar(); fechar(); desenhar(); KC.aviso('Item criado e já aparece na vitrine.');
        };
      });
    };
  }
  function copiar(texto, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject()).then(() => KC.aviso(msg), () => {
      KC.janela(`<h2>Copie o link</h2><input class="busca" style="width:100%" readonly value="${esc(texto)}"><p></p><div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button></div>`, j => $('input', j).select());
    });
  }

  // ---------- Minha loja ----------
  function minhaLoja() {
    const l = loja();
    return `<div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
      <div class="cartao"><h3 style="margin-top:0">Funcionamento</h3>
        <label class="campo">Horário<input id="horario" value="${esc(l.horario)}"></label><br>
        <label class="campo">Pedido mínimo (R$)<input id="minimo" inputmode="decimal" value="${(l.pedidoMinimo / 100).toFixed(2).replace('.', ',')}"></label><br>
        <label class="campo">WhatsApp da loja<input id="zapLoja" inputmode="tel" value="${esc(l.whatsapp)}"></label></div>
      <div class="cartao"><h3 style="margin-top:0">Cores da loja</h3>
        <div class="linha"><label class="campo">Cor 1<input type="color" id="cor1" value="${esc(l.cor1)}"></label><label class="campo">Cor 2<input type="color" id="cor2" value="${esc(l.cor2)}"></label></div>
        <div id="previa" style="margin-top:12px;border-radius:12px;overflow:hidden;background:#fff;color:#1d1d24">
          <div style="height:46px;background:linear-gradient(135deg,${esc(l.cor1)},${esc(l.cor2)})"></div><div style="padding:10px;font-weight:700">${esc(l.nome)}</div></div></div>
    </div>
    <div class="cartao" style="margin-bottom:16px"><h3 style="margin-top:0">Áreas de entrega</h3>
      ${l.areas.map((a, n) => `<div class="item-linha" style="grid-template-columns:1fr 120px 120px auto"><b>${esc(a.bairro)}</b>
        <input aria-label="Taxa ${esc(a.bairro)}" data-taxa="${n}" value="${(a.taxa / 100).toFixed(2).replace('.', ',')}">
        <span class="sub" style="margin:0">${esc(a.tempo)}</span><button class="btn peq perigo" data-tirar="${n}">Remover</button></div>`).join('')}
      <div class="linha" style="margin-top:8px"><input class="busca" id="novoBairro" placeholder="Novo bairro"><input class="busca" style="max-width:140px;flex:none" id="novaTaxa" placeholder="Taxa (R$)"><button class="btn" id="addBairro">${icone('mais')} Adicionar</button></div>
      <p class="sub" style="margin:10px 0 0;font-size:13px">Na versão final também dá para desenhar a área no mapa ou cobrar por distância em km.</p></div>
    <div class="cartao"><h3 style="margin-top:0">Cupons</h3>
      ${l.cupons.length ? l.cupons.map(c => `<span class="etiqueta st-ativa" style="margin-right:6px">${esc(c.codigo)} · ${c.tipo === 'pct' ? c.valor + '% de desconto' : 'frete grátis'}</span>`).join('') : '<p class="sub">Nenhum cupom.</p>'}
      <div class="linha" style="margin-top:10px"><input class="busca" id="cupomCod" placeholder="CÓDIGO"><input class="busca" style="max-width:120px;flex:none" id="cupomPct" placeholder="% desc."><button class="btn" id="addCupom">${icone('mais')} Criar cupom</button></div></div>
    <p style="margin-top:16px"><button class="btn prim" id="salvarLoja">${icone('check')} Salvar alterações</button></p>`;
  }
  function ligarLoja() {
    const l = loja();
    const reais = v => Math.round(parseFloat(String(v).replace(/\./g, '').replace(',', '.')) * 100);
    ['cor1', 'cor2'].forEach(id => $('#' + id).oninput = () => {
      $('#previa div').style.background = `linear-gradient(135deg,${$('#cor1').value},${$('#cor2').value})`;
    });
    $$('[data-taxa]').forEach(i => i.onchange = () => { const v = reais(i.value); if (v >= 0) { l.areas[+i.dataset.taxa].taxa = v; gravar(); KC.aviso('Taxa atualizada.'); } });
    $$('[data-tirar]').forEach(b => b.onclick = () => { l.areas.splice(+b.dataset.tirar, 1); gravar(); desenhar(); });
    $('#addBairro').onclick = () => {
      const b = $('#novoBairro').value.trim(), t = reais($('#novaTaxa').value || '0');
      if (b.length < 2 || !(t >= 0)) { KC.aviso('Informe o bairro e a taxa.'); return; }
      l.areas.push({ bairro: b, taxa: t, tempo: '30–45 min' }); gravar(); desenhar();
    };
    $('#addCupom').onclick = () => {
      const c = $('#cupomCod').value.trim().toUpperCase().replace(/\s/g, ''), p = parseInt($('#cupomPct').value, 10);
      if (c.length < 3 || !(p > 0 && p <= 90)) { KC.aviso('Use um código com 3 letras ou mais e desconto de 1% a 90%.'); return; }
      l.cupons.push({ codigo: c, tipo: 'pct', valor: p }); gravar(); desenhar(); KC.aviso(`Cupom ${c} criado.`);
    };
    $('#salvarLoja').onclick = () => {
      const zap = $('#zapLoja').value.replace(/\D/g, '');
      if (zap.length < 10) { KC.aviso('WhatsApp incompleto: use DDD + número.'); robo.falar('O WhatsApp precisa do DDD e do número completo, senão o cliente não consegue falar com a loja.'); return; }
      Object.assign(l, { horario: $('#horario').value.trim(), pedidoMinimo: reais($('#minimo').value || '0') || 0, whatsapp: zap, cor1: $('#cor1').value, cor2: $('#cor2').value });
      gravar(); KC.aviso('Dados da loja salvos.'); desenhar();
    };
  }

  // ---------- Relatórios ----------
  function relatorios() {
    const l = loja();
    const validos = l.pedidos.filter(p => p.status !== 'cancelado');
    const fat = validos.reduce((s, p) => s + p.total, 0);
    const porPag = {}, porItem = {};
    validos.forEach(p => {
      const k = p.pagamento.split(' (')[0]; porPag[k] = (porPag[k] || 0) + p.total;
      p.itens.forEach(i => { porItem[i.nome] = (porItem[i.nome] || 0) + i.total; });
    });
    const barras = obj => { const arr = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 5), max = arr.length ? arr[0][1] : 1;
      return arr.length ? `<div class="barras">${arr.map(([n, v]) => `<div class="barra"><span>${esc(n)}</span><i style="width:${Math.max(4, v / max * 100)}%"></i><b>${brl(v)}</b></div>`).join('')}</div>` : '<p class="sub">Sem vendas ainda.</p>'; };
    return `<div class="grade-kpi">
      <div class="kpi"><span>Pedidos</span><b>${validos.length}</b></div>
      <div class="kpi"><span>Faturamento</span><b>${brl(fat)}</b></div>
      <div class="kpi"><span>Ticket médio</span><b>${brl(validos.length ? Math.round(fat / validos.length) : 0)}</b></div>
      <div class="kpi"><span>Cancelados</span><b>${l.pedidos.length - validos.length}</b></div></div>
      <div class="grade-kpi" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="cartao"><h3 style="margin-top:0">Por forma de pagamento</h3>${barras(porPag)}</div>
        <div class="cartao"><h3 style="margin-top:0">Produtos que mais vendem</h3>${barras(porItem)}</div></div>
      <p class="sub">Na versão final: por dia e hora, por canal (cardápio, iFood, 99Food), tempo de preparo e entrega, desempenho por motoboy e exportação em PDF e Excel.</p>`;
  }

  // ---------- Inicialização ----------
  $('#abas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (!b) return; aba = b.dataset.aba; history.replaceState(null, '', '#' + aba); desenhar(); });
  window.addEventListener('hashchange', () => { const a = location.hash.slice(1); if (['pedidos', 'cardapio', 'loja', 'relatorios'].includes(a)) { aba = a; desenhar(); } });
  let novosAntes = loja().pedidos.filter(p => p.status === 'novo').length;
  KC.aoMudar(novos => {
    dados = novos;
    const n = loja().pedidos.filter(p => p.status === 'novo').length;
    if (n > novosAntes) { bip(); robo.falar('Chegou pedido novo pelo cardápio!'); }
    novosAntes = n;
    if (!$('.fundo-janela')) desenhar();
  });
  const robo = KC.mascote([
    `Oi! Este é o painel da ${loja().nome}. Os pedidos novos piscam em amarelo.`,
    'Abra "Ver minha loja" em outra aba, faça um pedido e veja ele chegar aqui.',
    'Acabou um ingrediente? Em Cardápio, desligue "Disponível" e o item some da venda.',
    'Em Minha loja você muda as cores, as taxas por bairro e cria cupons.'
  ]);
  desenhar();
})();
