// 2Kclick — painel da revenda K'INFOR: todas as lojas, status, cobrança e checagem de cadastro.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  KC.aparencia();
  let dados = KC.carregar();
  const app = $('#app');
  $('#marca').innerHTML = KC.marca('Painel da revenda');
  const gravar = () => KC.salvar(dados);
  const filtro = { texto: '', status: 'todas' };

  const STATUS = { implantacao: 'Em implantação', ativa: 'Ativa', suspensa: 'Suspensa', inadimplente: 'Inadimplente', cancelada: 'Cancelada' };
  const MODELOS = { Pizzaria: 'bella-massa', 'Açaiteria': 'acai-da-praia', 'Loja de roupas': 'moda-bela', Hamburgueria: 'chapa-k-burguer', Espetaria: 'espetinho-do-ze',
    Mercado: 'mercadinho-bom-preco', 'Distribuidora de bebidas': 'adega-gelada', Sorveteria: 'sorveteria-polar', Restaurante: 'sabor-da-casa' };
  const hoje = new Date().toISOString().slice(0, 10);
  const dataBR = d => d.split('-').reverse().join('/');

  // Checagem antes de publicar: o que o B2Food deixa passar e o cliente final sente.
  function problemas(l) {
    const p = [];
    if (String(l.whatsapp).replace(/\D/g, '').length < 10) p.push('WhatsApp incompleto: o cliente não consegue falar com a loja.');
    const itens = l.categorias.flatMap(c => c.itens);
    const semPreco = itens.filter(i => !i.tamanhos && !i.variacoes && !(i.preco > 0));
    if (semPreco.length) p.push(`${semPreco.length} item(ns) sem preço: ${semPreco.map(i => i.nome).join(', ')}.`);
    const semDesc = itens.filter(i => !i.desc);
    if (semDesc.length) p.push(`${semDesc.length} item(ns) sem descrição.`);
    if (l.categorias.some(c => !c.itens.length)) p.push('Há categoria sem itens.');
    if (l.plano !== 'vitrine' && !l.areas.length) p.push('Nenhuma área de entrega cadastrada.');
    if (l.vencimento < hoje && l.status === 'ativa') p.push(`Mensalidade vencida em ${dataBR(l.vencimento)}.`);
    return p;
  }

  function desenhar() {
    const ls = dados.lojas;
    const ativas = ls.filter(l => l.status === 'ativa');
    const mrr = ls.filter(l => ['ativa', 'implantacao'].includes(l.status)).reduce((s, l) => s + dados.planos[l.plano].mensal, 0);
    const pedidos = ls.reduce((s, l) => s + l.pedidos.filter(p => p.status !== 'cancelado').length, 0);
    const lista = ls.filter(l => (filtro.status === 'todas' || l.status === filtro.status) &&
      (l.nome + ' ' + l.segmento + ' ' + l.cidade + ' ' + l.id).toLowerCase().includes(filtro.texto.toLowerCase()));
    app.innerHTML = `
      <div class="linha"><div><h1 class="titulo">Lojas</h1><p class="sub">Todas as lojas dos clientes K'INFOR num só lugar, com status real e cobrança.</p></div>
        <span class="espaco"></span><button class="btn prim" id="nova">${icone('mais')} Nova loja</button></div>
      <div class="grade-kpi">
        <div class="kpi"><span>Lojas ativas</span><b>${ativas.length}</b></div>
        <div class="kpi"><span>Receita mensal</span><b>${brl(mrr)}</b></div>
        <div class="kpi"><span>Pedidos na plataforma</span><b>${pedidos}</b></div>
        <div class="kpi"><span>Inadimplentes</span><b>${ls.filter(l => l.status === 'inadimplente').length}</b></div>
      </div>
      <div class="linha" style="margin-bottom:12px">
        <input class="busca" id="busca" placeholder="Buscar por nome, segmento, cidade ou número" value="${esc(filtro.texto)}">
        <select class="busca" style="flex:none;width:auto" id="fStatus" aria-label="Filtrar por status">
          <option value="todas">Todos os status</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${filtro.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>
      <div class="lojas">${lista.map(linha).join('') || '<p class="sub">Nenhuma loja com esse filtro.</p>'}</div>
      ${KC.rodape()}`;
    const b = $('#busca');
    b.oninput = () => { filtro.texto = b.value; const pos = b.selectionStart; desenhar(); const n = $('#busca'); n.focus(); n.setSelectionRange(pos, pos); };
    $('#fStatus').onchange = e => { filtro.status = e.target.value; desenhar(); };
    $('#nova').onclick = novaLoja;
    $$('[data-acao]').forEach(el => el.onclick = () => acao(el.dataset.acao, +el.dataset.id));
  }

  function linha(l) {
    const p = problemas(l), plano = dados.planos[l.plano];
    const vencido = l.vencimento < hoje;
    return `<article class="loja-linha">
      <div class="logo" style="background:${esc(l.cor1)}">${esc(KC.iniciais(l.nome))}</div>
      <div><h3>${esc(l.nome)} <span class="sub" style="font-weight:500;font-size:12px">#${l.id}</span></h3>
        <div class="meta">${esc(l.segmento)} · ${esc(l.cidade)} · ${l.pedidos.length} pedidos</div>
        ${p.length ? `<details><summary class="meta" style="color:var(--aviso);cursor:pointer">${p.length} ponto(s) para corrigir</summary><ul class="problemas">${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '<div class="meta" style="color:var(--ok)">Cadastro completo</div>'}</div>
      <div class="col-oculta"><div class="meta">Plano</div><b>${esc(plano.nome)}</b> · ${brl(plano.mensal)}<div class="meta" style="${vencido ? 'color:var(--erro)' : ''}">vence ${dataBR(l.vencimento)}</div></div>
      <div class="col-oculta"><span class="etiqueta st-${l.status}">${STATUS[l.status]}</span><div class="meta" style="margin-top:6px">${l.aberta ? 'Aberta agora' : 'Fechada agora'}</div></div>
      <div class="acoes">
        <a class="btn peq" href="loja.html?loja=${l.slug}" target="_blank" rel="noopener">${icone('olho')} Ver loja</a>
        <a class="btn peq" href="painel.html?loja=${l.slug}">${icone('painel')} Painel</a>
        <button class="btn peq" data-acao="link" data-id="${l.id}">${icone('link')} Link e QR</button>
        <button class="btn peq" data-acao="status" data-id="${l.id}">${icone('lapis')} Status e plano</button>
      </div></article>`;
  }

  function acao(tipo, id) {
    const l = dados.lojas.find(x => x.id === id);
    if (tipo === 'link') {
      const url = new URL(`loja.html?loja=${l.slug}`, location.href).href;
      KC.janela(`<h2>Link de ${esc(l.nome)}</h2>
        <p class="sub">Na versão final o endereço fica <b>${esc(l.slug)}.kinfor.com.br</b> e o QR Code sai pronto para imprimir na mesa e no balcão.</p>
        <input class="busca" style="width:100%" readonly value="${esc(url)}"><p></p>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button><button class="btn prim" id="copiar">Copiar link</button></div>`, (j, fechar) => {
        $('input', j).select();
        $('#copiar', j).onclick = () => {
          (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { KC.aviso('Link copiado.'); fechar(); }, () => { $('input', j).select(); KC.aviso('Selecione e copie o link.'); });
        };
      });
    }
    if (tipo === 'status') {
      KC.janela(`<h2>${esc(l.nome)}</h2>
        <label class="campo">Status<select id="st">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === l.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <p class="sub" style="font-size:13px">Suspensa, Inadimplente ou Cancelada tira a loja do ar na hora. Na versão final isso vem do pagamento, pelo painel de chaves.</p>
        <label class="campo">Plano<select id="pl">${Object.entries(dados.planos).map(([k, v]) => `<option value="${k}" ${k === l.plano ? 'selected' : ''}>${v.nome} · ${brl(v.mensal)}</option>`).join('')}</select></label><br>
        <label class="campo">Vencimento<input type="date" id="venc" value="${esc(l.vencimento)}"></label><br>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="ok">Salvar</button></div>`, (j, fechar) => {
        $('#ok', j).onclick = () => {
          Object.assign(l, { status: $('#st', j).value, plano: $('#pl', j).value, vencimento: $('#venc', j).value || l.vencimento });
          gravar(); fechar(); desenhar(); KC.aviso('Loja atualizada.');
        };
      });
    }
  }

  function novaLoja() {
    KC.janela(`<h2>Nova loja</h2>
      <p class="sub">Escolha o segmento: a loja já nasce com um cardápio modelo para você só ajustar.</p>
      <label class="campo">Nome da loja<input id="nome" maxlength="50" placeholder="Ex.: Pizzaria do Bairro"></label><br>
      <label class="campo">Segmento<select id="seg">${Object.keys(MODELOS).map(s => `<option>${s}</option>`).join('')}</select></label><br>
      <label class="campo">WhatsApp da loja<input id="zap" inputmode="tel" placeholder="(85) 9 9999-9999"></label><br>
      <label class="campo">Cidade<input id="cidade" value="Fortaleza/CE"></label><br>
      <div class="linha"><label class="campo">Cor 1<input type="color" id="c1" value="#5b0fa0"></label><label class="campo">Cor 2<input type="color" id="c2" value="#ffb300"></label>
      <label class="campo" style="flex:1">Plano<select id="pl">${Object.entries(dados.planos).map(([k, v]) => `<option value="${k}" ${k === 'delivery' ? 'selected' : ''}>${v.nome} · ${brl(v.mensal)}</option>`).join('')}</select></label></div><br>
      <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="criar">Criar loja</button></div>`, (j, fechar) => {
      $('#criar', j).onclick = () => {
        const nome = $('#nome', j).value.trim(), zap = $('#zap', j).value.replace(/\D/g, '');
        if (nome.length < 3) { KC.aviso('Informe o nome da loja.'); return; }
        if (zap.length < 10) { KC.aviso('WhatsApp com DDD e número completo.'); return; }
        const base = dados.lojas.find(x => x.slug === MODELOS[$('#seg', j).value]) || dados.lojas[0];
        let slug = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        while (dados.lojas.some(x => x.slug === slug)) slug += '-1';
        const venc = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
        const nova = { ...KC.copia(base), id: Math.max(...dados.lojas.map(x => x.id)) + 1, slug, nome, segmento: $('#seg', j).value, cor1: $('#c1', j).value, cor2: $('#c2', j).value,
          status: 'implantacao', plano: $('#pl', j).value, vencimento: venc, whatsapp: zap, cidade: $('#cidade', j).value.trim(), aberta: true, pedidos: [], cupons: [] };
        dados.lojas.unshift(nova); gravar(); fechar(); desenhar();
        robo.falar(`Pronto! ${nome} criada com o cardápio modelo de ${nova.segmento}. Agora é só ajustar preços e fotos no Painel.`);
      };
    });
  }

  KC.aoMudar(novos => { dados = novos; if (!$('.fundo-janela')) desenhar(); });
  const robo = KC.mascote([
    'Bem-vindo ao painel da revenda! Aqui ficam todas as lojas dos clientes K\'INFOR.',
    'Veja os "pontos para corrigir": o sistema avisa WhatsApp incompleto e item sem preço antes do cliente reclamar.',
    'Mude uma loja para Inadimplente e abra a vitrine dela: ela sai do ar na hora.',
    'Use "Nova loja" para criar uma loja com cardápio modelo em menos de um minuto.'
  ]);
  desenhar();
})();
