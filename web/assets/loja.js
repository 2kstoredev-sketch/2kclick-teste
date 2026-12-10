// 2Kclick — loja do cliente final ligada ao servidor: vitrine, item, sacola, finalização e acompanhamento.
// O preço mostrado aqui é só uma prévia; o valor que vale é o calculado pelo servidor.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  const meta = n => document.querySelector(`meta[name="${n}"]`)?.content || '';
  const slug = (location.pathname.match(/^\/loja\/([a-z0-9-]+)/) || [])[1] || meta('kc-slug');
  // Autoatendimento: aberta pelo QR Code da mesa/comanda (/m/<token>). O pedido vai para a conta da mesa, sem endereço.
  const MESA_TOKEN = (location.pathname.match(/^\/m\/([A-Za-z0-9_-]+)/) || [])[1] || '';
  const MESA = MESA_TOKEN && meta('kc-mesa') ? { tipo: meta('kc-mesa').split(':')[0], numero: meta('kc-mesa').split(':').slice(1).join(':') } : null;
  const nomeMesa = () => MESA ? `${MESA.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${MESA.numero}` : '';
  const urlLoja = () => MESA ? `/m/${MESA_TOKEN}` : `/loja/${slug}`;
  // Mesa/comanda: contato da loja e botão de ajuda pelo WhatsApp, já dizendo em que mesa o cliente está.
  const foneLoja = n => { const d = String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d; };
  const zapLoja = (l, texto) => `https://wa.me/55${String(l.whatsapp || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}?text=${encodeURIComponent(texto)}`;
  const ajudaMesa = (l, pedido) => !MESA || String(l.whatsapp || '').replace(/\D/g, '').length < 10 ? '' : `<div class="ajuda-mesa"><div class="am-txt"><b>Precisa de ajuda?</b><br>Fale com a ${esc(l.nome)} · ${esc(foneLoja(l.whatsapp))}</div>
    <a class="btn-loja am-zap" target="_blank" rel="noopener" href="${esc(zapLoja(l, `Olá! Estou na ${nomeMesa()}${pedido ? ` (pedido nº ${pedido})` : ''} e preciso de ajuda.`))}">${icone('zap')} WhatsApp</a>
    <a class="btn-loja btn-sec am-tel" href="tel:+55${esc(String(l.whatsapp).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''))}">Ligar</a></div>`;
  const app = $('#app');
  let loja = null;

  // ---------- Camada social: curtir, mensagem e compartilhar ----------
  // Visitante anônimo: um token guardado neste aparelho (sem cadastro). O servidor guarda só o hash dele.
  let visitante = '';
  try {
    visitante = localStorage.getItem('2kclick.visitante') || '';
    if (!visitante) {
      visitante = crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '')
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('2kclick.visitante', visitante);
    }
  } catch { visitante = ''; }
  const curt = { loja: 0, produtos: {}, minhas: new Set() };
  const totalDe = id => id === '' ? curt.loja : (curt.produtos[id] || 0);
  const zapValido = l => String(l.whatsapp || '').replace(/\D/g, '').length >= 10;
  const btnCurtir = id => `<button type="button" class="btn-acao curtir" data-curtir="${esc(id)}" aria-pressed="false" aria-label="Curtir">${icone('coracao')}<span class="n"></span></button>`;
  function pintarCurtidas() {
    $$('[data-curtir]').forEach(b => {
      const id = b.dataset.curtir, ativo = curt.minhas.has(id);
      b.classList.toggle('ativo', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      const n = b.querySelector('.n');
      if (n) n.textContent = totalDe(id) || '';
    });
  }
  async function carregarCurtidas() {
    if (!visitante) return;
    try {
      const d = await KC.api('GET', `/api/publico/lojas/${slug}/curtidas?v=${encodeURIComponent(visitante)}`);
      curt.loja = d.loja || 0; curt.produtos = d.produtos || {}; curt.minhas = new Set(d.minhas || []);
      pintarCurtidas();
    } catch { /* curtidas indisponíveis agora; a vitrine segue normal */ }
  }
  async function alternarCurtida(id) {
    if (!visitante) { KC.aviso('Não foi possível curtir agora.'); return; }
    const tinha = curt.minhas.has(id), soma = tinha ? -1 : 1;
    if (tinha) curt.minhas.delete(id); else curt.minhas.add(id);
    if (id === '') curt.loja = Math.max(0, curt.loja + soma); else curt.produtos[id] = Math.max(0, (curt.produtos[id] || 0) + soma);
    pintarCurtidas();
    try {
      const r = await KC.api('POST', `/api/publico/lojas/${slug}/curtidas`, { produto: id, visitante });
      if (id === '') curt.loja = r.total; else curt.produtos[id] = r.total;
      if (r.curtida) curt.minhas.add(id); else curt.minhas.delete(id);
      pintarCurtidas();
    } catch (e) { // desfaz a pintura otimista
      if (tinha) curt.minhas.add(id); else curt.minhas.delete(id);
      if (id === '') curt.loja = Math.max(0, curt.loja - soma); else curt.produtos[id] = Math.max(0, (curt.produtos[id] || 0) - soma);
      pintarCurtidas(); KC.mostrarErro(e);
    }
  }
  const urlPublica = extra => `${location.origin}/loja/${slug}${extra || ''}`;
  async function compartilhar(titulo, texto, url) {
    if (navigator.share) {
      try { await navigator.share({ title: titulo, text: texto, url }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    KC.janela(`<div class="corpo"><h2>Compartilhar</h2><p style="color:#6b6e80">${esc(texto)}</p>
      <div class="acoes-item"><a class="btn-acao" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texto + ' ' + url)}">${icone('zap')} WhatsApp</a>
      <button type="button" class="btn-acao" id="copiarLink">${icone('link')} Copiar link</button></div></div>`, j => {
      $('#copiarLink', j).onclick = async () => {
        try { await navigator.clipboard.writeText(url); KC.aviso('Link copiado.'); }
        catch { window.prompt('Copie o link:', url); }
      };
    });
  }

  // ---------- Sacola (guardada no navegador, por loja) ----------
  const CH_SACOLA = '2kclick.sacola.' + slug + (KC.param('balcao') === '1' ? '.balcao' : '') + (MESA_TOKEN ? '.mesa.' + MESA_TOKEN : '');
  let sacola = [];
  try { sacola = JSON.parse(localStorage.getItem(CH_SACOLA) || '[]'); } catch { sacola = []; }
  const guardarSacola = () => { try { localStorage.setItem(CH_SACOLA, JSON.stringify(sacola)); } catch { /* ignora */ } };
  const totalSacola = () => sacola.reduce((s, i) => s + i.total, 0);
  const qtdSacola = () => sacola.reduce((s, i) => s + i.qtd, 0);
  let cliente = {};
  try { cliente = JSON.parse(localStorage.getItem('2kclick.cliente') || '{}'); } catch { cliente = {}; }

  // Igual ao servidor: meio a meio vira "½ Calabresa + ½ Frango".
  const FRACAO = { 2: '½', 3: '⅓', 4: '¼' };
  const nomesDoGrupo = (G, nomes) => G.fracao && nomes.length > 1 && FRACAO[nomes.length] ? nomes.map(n => `${FRACAO[nomes.length]} ${n}`).join(' + ') : nomes.join(' / ');
  const precoGrupo = (G, precos) => !precos.length ? 0 : G.cobranca === 'maior' ? Math.max(...precos) : G.cobranca === 'media' ? Math.round(precos.reduce((a, b) => a + b, 0) / precos.length) : precos.reduce((a, b) => a + b, 0);
  // PDV online: o lojista lança na própria vitrine o pedido do balcão, WhatsApp ou telefone (?balcao=1).
  const BALCAO = KC.param('balcao') === '1', LOJA_PAINEL = KC.param('loja');
  const podePedir = l => MESA ? !!l.autoatendimento && l.aberta : BALCAO || l.aberta || l.agendamento;
  const precoMin = it => it.tamanhos ? Math.min(...it.tamanhos.map(t => t.preco)) : it.preco;
  const temEstoque = it => !it.variacoes || Object.values(it.variacoes.estoque).some(q => q > 0);
  const acharItem = id => loja.categorias.flatMap(c => c.itens).find(i => i.id === id);

  const foto = i => i.foto ? `<img src="${esc(i.foto)}" alt="" loading="lazy">` : icone(i.icone);
  const fotosDe = i => i.fotos && i.fotos.length ? i.fotos : i.foto ? [i.foto] : [];
  // Galeria do produto: arrasta com o dedo, setas, pontos e miniaturas.
  function galeria(i) {
    const f = fotosDe(i);
    if (f.length < 2) return `<div class="foto foto-g">${foto(i)}</div>`;
    return `<div class="galeria"><div class="trilho" id="trilho">${f.map((u, n) => `<img src="${esc(u)}" alt="${esc(i.nome)} · foto ${n + 1}" ${n ? 'loading="lazy"' : ''}>`).join('')}</div>
      <button type="button" class="gal-seta ant" id="galAnt" aria-label="Foto anterior">‹</button><button type="button" class="gal-seta prox" id="galProx" aria-label="Próxima foto">›</button>
      <div class="gal-cont" id="galCont">1/${f.length}</div></div>
      <div class="miniaturas">${f.map((u, n) => `<button type="button" data-gal="${n}" class="${n ? '' : 'sel'}" aria-label="Ver foto ${n + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>`;
  }
  function ligarGaleria(j) {
    const t = $('#trilho', j);
    if (!t) return () => {};
    const total = t.children.length;
    const ir = n => t.scrollTo({ left: Math.max(0, Math.min(total - 1, n)) * t.clientWidth, behavior: 'smooth' });
    const atual = () => Math.round(t.scrollLeft / t.clientWidth);
    t.addEventListener('scroll', () => {
      const n = atual();
      $('#galCont', j).textContent = `${n + 1}/${total}`;
      $$('[data-gal]', j).forEach(b => b.classList.toggle('sel', +b.dataset.gal === n));
    }, { passive: true });
    $('#galAnt', j).onclick = () => ir(atual() - 1);
    $('#galProx', j).onclick = () => ir(atual() + 1);
    $$('[data-gal]', j).forEach(b => { b.onclick = () => ir(+b.dataset.gal); });
    j.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') ir(atual() - 1); if (e.key === 'ArrowRight') ir(atual() + 1); });
    return ir;
  }
  const logo = l => l.logo ? `<img src="${esc(l.logo)}" alt="${esc(l.nome)}">` : esc(KC.iniciais(l.nome));
  const capa = l => l.capa ? ` style="background:url('${esc(l.capa)}') center/cover"` : '';
  function cores(l) {
    document.body.style.setProperty('--cor1', l.cor1);
    document.body.style.setProperty('--cor2', l.cor2);
    $('meta[name=theme-color]').content = l.cor1;
  }

  // ---------- Vitrine ----------
  function vitrine() {
    const l = loja;
    document.title = `${l.nome} · Peça online`;
    cores(l);
    if (l.bloqueada) {
      app.innerHTML = `<div class="capa"${capa(l)}></div><div class="cabeca"><div class="cartao-loja"><div class="logo-loja">${logo(l)}</div>
        <div><h1>${esc(l.nome)}</h1><div class="info">Esta loja está temporariamente fora do ar. Fale com o estabelecimento pelo WhatsApp.</div></div></div></div>${KC.rodapeLoja()}`;
      return;
    }
    const varejo = l.categorias.some(c => c.itens.some(i => i.variacoes));
    const menorTaxa = l.areas.length ? Math.min(...l.areas.map(a => a.taxa)) : 0;
    const destaques = l.categorias.flatMap(c => c.itens).filter(i => i.destaque && !i.indisponivel && temEstoque(i));
    app.innerHTML = `${BALCAO ? `<div class="faixa-balcao"><b>PDV online</b> · lançando pedido de balcão, WhatsApp ou telefone · <a href="painel.html${LOJA_PAINEL ? '?loja=' + encodeURIComponent(LOJA_PAINEL) : ''}">voltar ao painel</a></div>` : ''}
      ${MESA ? `<div class="faixa-mesa">${l.autoatendimento ? `<b>${esc(nomeMesa())}</b> · escolha e peça por aqui${l.autoatendimento.entregaNaMesa ? ', a gente leva até você' : ''}. A conta é paga no caixa.${l.autoatendimento.taxaServico ? ` Taxa de serviço de ${l.autoatendimento.taxaPct}%.` : ' Sem taxa de serviço.'}` : `<b>${esc(nomeMesa())}</b> · o pedido pela mesa está desligado agora. Chame um atendente.`}</div>` : ''}
      <div class="capa"${capa(l)}></div>
      <div class="cabeca"><div class="cartao-loja">
        <div class="logo-loja">${logo(l)}</div>
        <div><h1>${esc(l.nome)}</h1>
          <div class="info"><span class="${l.aberta ? 'aberto' : 'fechado'}">${l.aberta ? 'Aberto agora' : 'Fechado agora' + (l.abreAs ? ' · abre ' + esc(l.abreAs) : '')}</span>
          <span>${esc(l.horario)}</span>
          ${MESA ? '' : l.areas.length ? (varejo ? '<span>Entrega no mesmo dia</span>' : `<span>Entrega a partir de ${brl(menorTaxa)}</span>`) : '<span>Retirada na loja</span>'}
          ${l.pedidoMinimo && !MESA ? `<span>Pedido mínimo ${brl(l.pedidoMinimo)}</span>` : ''}
          ${l.freteGratisAcima && l.areas.length && !MESA ? `<span class="aberto">Frete grátis acima de ${brl(l.freteGratisAcima)}</span>` : ''}
          ${l.agendamento && !MESA ? '<span>Aceita pedido agendado</span>' : ''}
          ${l.fidelidade ? `<span>Fidelidade: a cada ${l.fidelidade.pedidos} pedidos, ${l.fidelidade.pct}% de desconto</span>` : ''}
          ${l.pausaAte ? `<span class="fechado">Pedidos pausados até ${KC.hora(l.pausaAte)}</span>` : ''}</div>
          <div class="acoes-loja">${btnCurtir('')}
            ${zapValido(l) ? `<a class="btn-acao" target="_blank" rel="noopener" href="${esc(zapLoja(l, `Olá! Vim pela loja online da ${l.nome} e quero mais informações.`))}">${icone('zap')} Mensagem</a>` : ''}
            <button type="button" class="btn-acao" data-compartilhar-loja>${icone('compartilhar')} Compartilhar</button></div>
        </div></div>${ajudaMesa(l)}</div>
      ${MESA && String(l.whatsapp || '').replace(/\D/g, '').length >= 10 ? `<a class="zap-flutua" target="_blank" rel="noopener" aria-label="Pedir ajuda pelo WhatsApp" href="${esc(zapLoja(l, `Olá! Estou na ${nomeMesa()} e preciso de ajuda.`))}">${icone('zap')}<span>Ajuda</span></a>` : ''}
      <nav class="abas" aria-label="Categorias">${l.categorias.map((c, n) => `<a href="#cat-${esc(c.id)}" class="${n ? '' : 'ativo'}">${esc(c.nome)}</a>`).join('')}</nav>
      <div class="conteudo">
        ${destaques.length ? `<h2 class="cat">Destaques</h2><div class="destaques">${destaques.map(i => `
          <button class="destaque" data-item="${esc(i.id)}"><div class="foto">${foto(i)}</div><div class="t">${esc(i.nome)}<br><span class="preco">${i.tamanhos ? '<small>a partir de</small> ' : ''}${brl(precoMin(i))}</span></div></button>`).join('')}</div>` : ''}
        ${l.categorias.map(c => `<section id="cat-${esc(c.id)}"><h2 class="cat">${esc(c.nome)}</h2><div class="itens">${c.itens.map(i => {
          const indisp = i.indisponivel || !temEstoque(i);
          return `<div class="item-caixa"><button class="item ${indisp ? 'indisp' : ''}" data-item="${esc(i.id)}" ${indisp ? 'aria-disabled="true"' : ''}>
            <div class="foto">${foto(i)}</div>
            <div><h3>${esc(i.nome)}</h3><p>${esc(i.desc || '')}</p>${fotosDe(i).length > 1 ? `<small class="qtd-fotos">${fotosDe(i).length} fotos</small>` : ''}
            <span class="preco">${indisp ? 'Indisponível no momento' : `${i.tamanhos ? '<small>a partir de</small> ' : ''}${brl(precoMin(i))}`}</span></div></button>
            <div class="item-acoes">${btnCurtir(i.id)}</div></div>`;
        }).join('')}</div></section>`).join('')}
      </div>
      ${KC.rodapeLoja()}
      <div id="barraSacola"></div>`;
    $$('[data-item]').forEach(b => b.addEventListener('click', () => {
      const it = acharItem(b.dataset.item);
      if (!it || it.indisponivel || !temEstoque(it)) { KC.aviso('Este item está indisponível agora.'); return; }
      abrirItem(it);
    }));
    $$('[data-curtir]').forEach(b => b.addEventListener('click', () => alternarCurtida(b.dataset.curtir)));
    const compLoja = $('[data-compartilhar-loja]');
    if (compLoja) compLoja.onclick = () => compartilhar(l.nome, `Olha esta loja online: ${l.nome}${l.cidade ? ' · ' + l.cidade : ''}. Dá para pedir pelo link.`, urlPublica());
    pintarCurtidas();
    carregarCurtidas();
    const abas = $$('.abas a');
    const obs = new IntersectionObserver(ents => ents.forEach(e => {
      if (e.isIntersecting) abas.forEach(a => a.classList.toggle('ativo', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-40% 0px -55% 0px' });
    $$('section[id^=cat-]').forEach(s => obs.observe(s));
    // Itens que saíram do cardápio somem da sacola guardada.
    const antes = sacola.length;
    sacola = sacola.filter(s => { const it = s.escolha && acharItem(s.escolha.id); return it && !it.indisponivel; });
    if (sacola.length !== antes) { guardarSacola(); KC.aviso('Alguns itens da sua sacola não estão mais disponíveis e foram retirados.'); }
    barraSacola();
    if (KC.param('sacola') && sacola.length) { history.replaceState(null, '', `/loja/${slug}`); KC.aviso('Seus itens do último pedido estão na sacola. Os preços são conferidos ao finalizar.'); abrirSacola(); }
    const direto = KC.param('item');
    if (direto) { const it = acharItem(direto); if (it && !it.indisponivel) abrirItem(it); }
  }

  function barraSacola() {
    const b = $('#barraSacola');
    if (!b) return;
    if (!sacola.length) { b.innerHTML = ''; return; }
    b.innerHTML = `<button class="btn-loja sacola" id="abrirSacola">${icone('sacola')}<span>Ver sacola · ${qtdSacola()} ${qtdSacola() > 1 ? 'itens' : 'item'}</span><span>${brl(totalSacola())}</span></button>`;
    $('#abrirSacola').onclick = BALCAO ? abrirSacolaBalcao : abrirSacola;
  }

  // ---------- Janela do item ----------
  function abrirItem(it) {
    const l = loja;
    const st = { tam: 0, sel: {}, qtd: 1, cor: null, tamV: null };
    (it.grupos || []).forEach(g => { if (l.grupos[g]) st.sel[g] = []; });
    if (it.variacoes) st.cor = it.variacoes.cores.find(c => it.variacoes.tamanhos.some(t => (it.variacoes.estoque[c + '|' + t] || 0) > 0));

    KC.janela(`${galeria(it)}<div class="corpo"><h2>${esc(it.nome)}</h2><p style="color:#6b6e80;margin:0 0 10px">${esc(it.desc || '')}</p>
      <div class="acoes-item">${btnCurtir(it.id)}
        ${zapValido(l) ? `<a class="btn-acao" target="_blank" rel="noopener" href="${esc(zapLoja(l, `Olá! Vi o produto ${it.nome} (${brl(precoMin(it))}) na loja online e quero saber mais.`))}">${icone('zap')} Mensagem</a>` : ''}
        <button type="button" class="btn-acao" data-compartilhar-prod>${icone('compartilhar')} Compartilhar</button></div>
      <div id="opcoes"></div>
      <label class="campo-l" style="margin-top:12px">Alguma observação?<textarea id="obs" rows="2" maxlength="140" placeholder="Ex.: sem cebola, bem passado"></textarea></label></div>
      <div class="pe-janela"><div class="qtd"><button type="button" id="menos" aria-label="Diminuir">−</button><span id="qtd">1</span><button type="button" id="mais" aria-label="Aumentar">+</button></div>
      <button class="btn-loja" id="adicionar"><span>Adicionar</span><span id="valor"></span></button></div>`, (j, fechar) => {
      const bCurtir = j.querySelector('[data-curtir]');
      if (bCurtir) bCurtir.onclick = () => alternarCurtida(it.id);
      const bComp = j.querySelector('[data-compartilhar-prod]');
      if (bComp) bComp.onclick = () => compartilhar(it.nome, `Olha este produto na ${l.nome}: ${it.nome} por ${brl(precoMin(it))}.`, urlPublica(`?item=${encodeURIComponent(it.id)}`));
      pintarCurtidas();
      const irFoto = ligarGaleria(j);
      const fotoDaCor = () => { const f = it.variacoes && it.variacoes.fotoDaCor && it.variacoes.fotoDaCor[st.cor]; const n = f ? fotosDe(it).indexOf(f) : -1; if (n >= 0) irFoto(n); };
      const estoqueDe = () => it.variacoes && st.cor && st.tamV ? (it.variacoes.estoque[st.cor + '|' + st.tamV] || 0) : Infinity;
      const precoUnit = () => (it.tamanhos ? it.tamanhos[st.tam].preco : it.preco) +
        Object.entries(st.sel).reduce((s, [g, arr]) => s + precoGrupo(l.grupos[g], arr.map(n => l.grupos[g].opcoes[n].preco)), 0);
      const pendencias = () => {
        const p = Object.keys(st.sel).filter(g => st.sel[g].length < l.grupos[g].min).map(g => l.grupos[g].nome);
        if (it.variacoes && !st.tamV) p.push('Tamanho');
        return p;
      };
      const desenhar = () => {
        let h = '';
        if (it.tamanhos) h += `<div class="grupo"><h4>Tamanho <span class="obrig ok">Obrigatório</span></h4><div class="chips">${it.tamanhos.map((t, n) => `<button type="button" class="chip ${n === st.tam ? 'sel' : ''}" data-tam="${n}">${esc(t.nome)} · ${brl(t.preco)}</button>`).join('')}</div></div>`;
        if (it.variacoes) {
          const v = it.variacoes;
          h += `<div class="grupo"><h4>Cor</h4><div class="chips">${v.cores.map((c, n) => {
            const tem = v.tamanhos.some(t => (v.estoque[c + '|' + t] || 0) > 0);
            return `<button type="button" class="chip ${c === st.cor ? 'sel' : ''}" data-cor="${n}" ${tem ? '' : 'disabled'}>${esc(c)}</button>`;
          }).join('')}</div></div>`;
          h += `<div class="grupo"><h4>Tamanho <span class="obrig ${st.tamV ? 'ok' : ''}">Obrigatório</span></h4><div class="chips">${v.tamanhos.map((t, n) => {
            const q = v.estoque[st.cor + '|' + t] || 0;
            return `<button type="button" class="chip ${t === st.tamV ? 'sel' : ''}" data-tamv="${n}" ${q > 0 ? '' : 'disabled'} title="${q > 0 ? 'Em estoque' : 'Esgotado'}">${esc(t)}</button>`;
          }).join('')}</div>${st.tamV ? `<p style="font-size:13px;color:#6b6e80;margin:8px 0 0">${estoqueDe() <= 2 ? `Só ${estoqueDe()} em estoque` : 'Em estoque'}</p>` : ''}</div>`;
        }
        Object.keys(st.sel).forEach(g => {
          const G = l.grupos[g], n = st.sel[g].length, ok = n >= G.min;
          h += `<div class="grupo"><h4><span>${esc(G.nome)}${G.min ? `<span class="obrig ${ok ? 'ok' : ''}">Obrigatório</span>` : ''}</span><small>${n}/${G.max}${G.min ? '' : ' · opcional'}</small></h4>
            ${G.opcoes.map((o, k) => {
              const marcado = st.sel[g].includes(k), cheio = !marcado && n >= G.max && G.max > 1;
              return `<label class="opcao"><span>${esc(o.nome)}${o.preco ? ` <b>+ ${brl(o.preco)}</b>` : ''}</span>
                <input type="${G.max === 1 ? 'radio' : 'checkbox'}" name="g-${esc(g)}" data-g="${esc(g)}" data-k="${k}" ${marcado ? 'checked' : ''} ${cheio ? 'disabled' : ''}></label>`;
            }).join('')}</div>`;
        });
        $('#opcoes', j).innerHTML = h;
        $('#qtd', j).textContent = st.qtd;
        const pend = pendencias();
        $('#valor', j).textContent = brl(precoUnit() * st.qtd);
        $('#adicionar', j).disabled = pend.length > 0 || !podePedir(l);
        $('#adicionar span', j).textContent = !podePedir(l) ? 'Loja fechada' : pend.length ? 'Escolha: ' + pend[0] : 'Adicionar';
      };
      j.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tam) { st.tam = +b.dataset.tam; desenhar(); }
        if (b.dataset.cor) { st.cor = it.variacoes.cores[+b.dataset.cor]; st.tamV = null; st.qtd = 1; desenhar(); fotoDaCor(); }
        if (b.dataset.tamv) { st.tamV = it.variacoes.tamanhos[+b.dataset.tamv]; st.qtd = Math.min(st.qtd, estoqueDe()); desenhar(); }
      });
      j.addEventListener('change', e => {
        const i = e.target;
        if (!i.dataset.g) return;
        const g = i.dataset.g, k = +i.dataset.k, G = l.grupos[g];
        if (G.max === 1) st.sel[g] = [k];
        else st.sel[g] = i.checked ? [...st.sel[g], k].slice(0, G.max) : st.sel[g].filter(x => x !== k);
        desenhar();
      });
      $('#menos', j).onclick = () => { st.qtd = Math.max(1, st.qtd - 1); desenhar(); };
      $('#mais', j).onclick = () => {
        if (st.qtd + 1 > estoqueDe()) { KC.aviso('Não há mais unidades em estoque.'); return; }
        st.qtd++; desenhar();
      };
      $('#adicionar', j).onclick = () => {
        const partes = [];
        if (it.tamanhos) partes.push(it.tamanhos[st.tam].nome);
        if (it.variacoes) partes.push(st.cor, 'Tam. ' + st.tamV);
        Object.entries(st.sel).forEach(([g, arr]) => { if (arr.length) partes.push(nomesDoGrupo(l.grupos[g], arr.map(n => l.grupos[g].opcoes[n].nome))); });
        const obs = $('#obs', j).value.trim();
        if (obs) partes.push('Obs.: ' + obs);
        // "escolha" é o que vai para o servidor; o resto é só para mostrar.
        sacola.push({ escolha: { id: it.id, tam: it.tamanhos ? st.tam : undefined, sel: st.sel, cor: st.cor, tamV: st.tamV, qtd: st.qtd, obs },
          nome: it.nome, qtd: st.qtd, total: precoUnit() * st.qtd, detalhe: partes.join(' · ') });
        guardarSacola(); barraSacola(); fechar();
        KC.aviso(`${it.nome} foi para a sacola.`);
      };
      desenhar();
    });
  }

  // ---------- PDV online (modo balcão) ----------
  const FORMAS_BALCAO = ['Dinheiro', 'Pix', 'Cartão de crédito', 'Cartão de débito', 'Vale-refeição'];
  const ORIGENS = [['balcao', 'Balcão'], ['whatsapp', 'WhatsApp'], ['telefone', 'Telefone'], ['mesa', 'Mesa'], ['outro', 'Outro']];
  function abrirSacolaBalcao() {
    const l = loja;
    // Modo: venda direta no balcão (já entregue e paga), retirada, entrega ou agendamento (retirada ou entrega em dia e hora marcados).
    const st = { origem: 'balcao', modo: 'direta', tipo: 'retirada', agTipo: 'retirada', dia: '', hora: '', bairro: '', taxaManual: '', pag: 'Dinheiro', troco: '', desconto: '', cupom: null, enviando: false };
    const dias = Array.from({ length: 31 }, (_, n) => { const d = new Date(); d.setDate(d.getDate() + n); return { v: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, t: n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) }; });
    KC.janela(`<div class="corpo"><h2>Lançar pedido</h2><div id="lista"></div>
      <label class="campo-l">Origem<select id="bOrigem">${ORIGENS.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <div class="seg seg4"><button type="button" data-bmodo="direta">Venda no balcão</button><button type="button" data-bmodo="retirada">Retirada</button><button type="button" data-bmodo="entrega">Entrega</button><button type="button" data-bmodo="agendar">Agendar</button></div>
      <p id="bModoInfo" style="font-size:13px;color:#6b6e80;margin:-4px 0 10px"></p>
      <div id="bAgenda"></div>
      <div id="bEntrega"></div>
      <label class="campo-l">Nome do cliente (opcional)<input id="bNome" maxlength="60" placeholder="Cliente balcão"></label>
      <label class="campo-l">WhatsApp (opcional: recebe o resumo e o andamento)<input id="bZap" inputmode="tel" placeholder="(85) 9 9999-9999"></label>
      <label class="campo-l">Pagamento<select id="bPag">${FORMAS_BALCAO.map(f => `<option>${f}</option>`).join('')}</select></label>
      <label class="campo-l" id="bCampoTroco">Troco para quanto? (dinheiro)<input id="bTroco" inputmode="decimal" placeholder="Ex.: 100"><small id="bTrocoInfo" style="color:#6b6e80"></small></label>
      <label class="campo-l">Desconto (R$, opcional)<input id="bDesc" inputmode="decimal" placeholder="0,00"></label>
      <label class="campo-l">Observação<textarea id="bObs" rows="2" maxlength="200"></textarea></label>
      <label class="campo-l">CPF ou CNPJ na nota (opcional)<input id="bCpf" inputmode="numeric" maxlength="18"></label>
      <div id="bResumo"></div><div id="bAlertas"></div></div>
      <div class="pe-janela"><button class="btn-loja" id="bLancar"><span>Lançar pedido</span><span id="bTotal"></span></button></div>`, (j, fechar) => {
      const calc = () => {
        const sub = totalSacola();
        const area = l.areas.find(a => a.bairro === st.bairro);
        const taxa = st.tipo !== 'entrega' ? 0 : st.taxaManual !== '' ? (KC.reais(st.taxaManual) || 0) : area ? (l.freteGratisAcima && sub >= l.freteGratisAcima ? 0 : area.taxa) : 0;
        const desc = Math.min(KC.reais(st.desconto || '0') || 0, sub + taxa);
        return { sub, taxa, desc, total: sub + taxa - desc };
      };
      const desenhar = () => {
        $('#lista', j).innerHTML = sacola.length ? sacola.map((x, n) => `<div class="resumo"><span>${x.qtd}× ${esc(x.nome)}<br><small style="color:#6b6e80">${esc(x.detalhe || '')}</small></span>
          <span style="text-align:right;white-space:nowrap">${brl(x.total)}<br><button type="button" data-btira="${n}" style="border:0;background:none;color:#c0263f;font-size:13px;padding:4px 0">Remover</button></span></div>`).join('') : '<p>Nenhum item. Escolha os itens na vitrine.</p>';
        st.tipo = st.modo === 'agendar' ? st.agTipo : st.modo === 'entrega' ? 'entrega' : 'retirada';
        $$('[data-bmodo]', j).forEach(b => b.classList.toggle('sel', b.dataset.bmodo === st.modo));
        $('#bModoInfo', j).textContent = { direta: 'O cliente leva na hora: o pedido já entra como entregue e pago, direto no caixa.', retirada: 'O pedido vai para o preparo e o cliente busca na loja.',
          entrega: 'O pedido vai para o preparo e sai com o motoboy.', agendar: 'Encomenda: o pedido fica marcado para o dia e a hora escolhidos.' }[st.modo];
        $('#bAgenda', j).innerHTML = st.modo !== 'agendar' ? '' : `<div class="seg"><button type="button" data-agtipo="retirada" class="${st.agTipo === 'retirada' ? 'sel' : ''}">Cliente vem buscar</button><button type="button" data-agtipo="entrega" class="${st.agTipo === 'entrega' ? 'sel' : ''}">Entregar</button></div>
          <div class="linha" style="gap:8px;flex-wrap:nowrap;margin-bottom:10px"><label class="campo-l" style="flex:1;margin:0">Dia<select id="bDia"><option value="">Escolha</option>${dias.map(d => `<option value="${d.v}" ${d.v === st.dia ? 'selected' : ''}>${esc(d.t)}</option>`).join('')}</select></label>
          <label class="campo-l" style="flex:1;margin:0">Hora<input type="time" id="bHora" step="900" value="${esc(st.hora)}"></label></div>`;
        $('#bEntrega', j).innerHTML = st.tipo !== 'entrega' ? '' : `<label class="campo-l">Bairro<select id="bBairro"><option value="">Escolha</option>${l.areas.map(a => `<option ${a.bairro === st.bairro ? 'selected' : ''}>${esc(a.bairro)}</option>`).join('')}<option value="__outro" ${st.bairro && !l.areas.some(a => a.bairro === st.bairro) ? 'selected' : ''}>Outro bairro</option></select></label>
          ${st.bairro && !l.areas.some(a => a.bairro === st.bairro) || st.bairro === '__outro' ? `<label class="campo-l">Nome do bairro<input id="bBairroNome" maxlength="50" value="${esc(st.bairro === '__outro' ? '' : st.bairro)}"></label>` : ''}
          <label class="campo-l">Taxa de entrega (R$${l.areas.some(a => a.bairro === st.bairro) ? ', deixe vazio para usar a do bairro' : ''})<input id="bTaxa" inputmode="decimal" value="${esc(st.taxaManual)}"></label>
          <label class="campo-l">Endereço (rua, número e referência)<input id="bEnd" maxlength="160" value="${esc(st.end || '')}"></label>`;
        const c = calc();
        $('#bResumo', j).innerHTML = `<div class="resumo"><span>Produtos</span><span>${brl(c.sub)}</span></div>${st.tipo === 'entrega' ? `<div class="resumo"><span>Taxa de entrega</span><span>${brl(c.taxa)}</span></div>` : ''}
          ${c.desc ? `<div class="resumo" style="color:#15803d"><span>Desconto</span><span>− ${brl(c.desc)}</span></div>` : ''}<div class="resumo total"><span>Total</span><span>${brl(c.total)}</span></div>`;
        $('#bTotal', j).textContent = brl(c.total);
        $('#bCampoTroco', j).classList.toggle('oculto', st.pag !== 'Dinheiro');
        const tr = st.pag === 'Dinheiro' ? KC.reais(st.troco || '0') || 0 : 0;
        $('#bTrocoInfo', j).textContent = tr > c.total ? `Troco: ${brl(tr - c.total)}` : '';
        const falta = [];
        if (!sacola.length) falta.push('Escolha pelo menos um item.');
        if (st.modo === 'agendar' && !(st.dia && st.hora)) falta.push('Escolha o dia e a hora do agendamento.');
        if (tr && tr < c.total) falta.push(`O valor recebido (${brl(tr)}) é menor que o total.`);
        $('#bAlertas', j).innerHTML = falta.map(f => `<div class="alerta">${esc(f)}</div>`).join('');
        $('#bLancar', j).disabled = !!falta.length || st.enviando;
        $('#bLancar span', j).textContent = st.enviando ? 'Lançando…' : 'Lançar pedido';
      };
      j.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.bmodo) { st.modo = b.dataset.bmodo; desenhar(); }
        if (b.dataset.agtipo) { st.agTipo = b.dataset.agtipo; desenhar(); }
        if (b.dataset.btira) { sacola.splice(+b.dataset.btira, 1); guardarSacola(); barraSacola(); desenhar(); }
      });
      j.addEventListener('change', e => {
        const id = e.target.id;
        if (id === 'bOrigem') st.origem = e.target.value;
        if (id === 'bPag') { st.pag = e.target.value; desenhar(); }
        if (id === 'bBairro') { st.bairro = e.target.value; desenhar(); }
        if (id === 'bDia') { st.dia = e.target.value; desenhar(); }
        if (id === 'bHora') { st.hora = e.target.value; desenhar(); }
      });
      j.addEventListener('input', e => {
        const id = e.target.id, v = e.target.value;
        if (id === 'bTroco') st.troco = v; if (id === 'bDesc') st.desconto = v; if (id === 'bTaxa') st.taxaManual = v; if (id === 'bEnd') st.end = v; if (id === 'bBairroNome') st.bairroNome = v;
        if (['bTroco', 'bDesc', 'bTaxa'].includes(id)) { const pos = e.target.selectionStart; desenhar(); const n = $('#' + id, j); n.focus(); n.setSelectionRange(pos, pos); }
      });
      $('#bLancar', j).onclick = async () => {
        const outro = st.bairro === '__outro' || (st.bairro && !l.areas.some(a => a.bairro === st.bairro));
        const bairro = outro ? (st.bairroNome || '').trim() : st.bairro;
        if (st.tipo === 'entrega' && !bairro) { KC.aviso('Escolha ou digite o bairro.'); return; }
        if (st.tipo === 'entrega' && outro && st.taxaManual === '') { KC.aviso('Informe a taxa de entrega desse bairro.'); return; }
        st.enviando = true; desenhar();
        try {
          const ped = await KC.api('POST', '/api/painel/pedidos' + (LOJA_PAINEL ? '?loja=' + encodeURIComponent(LOJA_PAINEL) : ''), {
            itens: sacola.map(x => x.escolha), origem: st.origem, tipo: st.tipo, bairro, endereco: st.end || '', taxaManual: st.tipo === 'entrega' && st.taxaManual !== '' ? KC.reais(st.taxaManual) : undefined,
            nome: $('#bNome', j).value, whatsapp: $('#bZap', j).value, pagamento: st.pag, troco: st.pag === 'Dinheiro' ? st.troco : '', descontoManual: KC.reais(st.desconto || '0') || 0,
            obs: $('#bObs', j).value, cpf: $('#bCpf', j).value, concluido: st.modo === 'direta',
            agendado: st.modo === 'agendar' ? new Date(`${st.dia}T${st.hora}:00`).toISOString() : '' });
          sacola = []; guardarSacola(); barraSacola(); fechar();
          KC.aviso(`Pedido #${ped.numero} lançado (${brl(ped.total)}). Já está no painel${ped.status === 'entregue' ? ' e no caixa' : ''}.`, 5000);
        } catch (e) { st.enviando = false; desenhar(); KC.mostrarErro(e); }
      };
      desenhar();
    });
  }

  // ---------- Sacola e finalização ----------
  function abrirSacola() {
    if (MESA) { abrirSacolaMesa(); return; }
    const l = loja;
    const st = { tipo: l.areas.length ? 'entrega' : 'retirada', bairro: '', fora: false, pag: (l.pagamentos || ['Pix'])[0], cupom: null, end: cliente.end || '', enviando: false,
      agendar: !l.aberta && l.agendamento, dia: '', hora: '', fid: null, obs: '', cpf: cliente.cpf || '', notaCpf: !!cliente.cpf, troco: '' };
    // Próximos dias para agendar (no horário do aparelho do cliente).
    const diasAgenda = Array.from({ length: (l.diasAgenda || 7) + 1 }, (_, n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; })
      .map((d, n) => ({ valor: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, nome: n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) }));
    const agendadoIso = () => st.agendar && st.dia && st.hora ? new Date(`${st.dia}T${st.hora}:00`).toISOString() : '';
    KC.janela(`<div class="corpo"><h2>Sua sacola</h2><div id="lista"></div>
      ${l.areas.length ? '<div class="seg"><button type="button" data-tipo="entrega">Entrega</button><button type="button" data-tipo="retirada">Retirar na loja</button></div>' : ''}
      <div id="endereco"></div>
      ${l.agendamento ? `<div class="seg" style="margin-top:4px">${l.aberta && !l.pausaAte ? '<button type="button" data-quando="agora">Para agora</button>' : ''}<button type="button" data-quando="agendar">Agendar</button></div>
        <div id="agenda"></div>` : ''}
      <label class="campo-l">Seu nome<input id="nome" autocomplete="name" maxlength="60" value="${esc(cliente.nome || '')}"></label>
      <label class="campo-l">WhatsApp<input id="zap" inputmode="tel" autocomplete="tel" placeholder="(85) 9 9999-9999" value="${esc(cliente.zap || '')}"></label>
      <label class="opcao" style="border:0;padding:0 0 10px"><span style="font-size:14px">Quero receber o andamento do pedido no WhatsApp</span><input type="checkbox" id="avisoZap" checked></label>
      <label class="campo-l">Pagamento<select id="pag">${(l.pagamentos || ['Pix', 'Dinheiro']).map(f => `<option>${esc(f)}</option>`).join('')}</select></label>
      <label class="campo-l oculto" id="campoTroco">Troco para quanto?<input id="troco" inputmode="decimal" maxlength="10" placeholder="Ex.: 100"><small id="trocoInfo" style="color:#6b6e80"></small></label>
      <label class="campo-l">Observação para a loja (opcional)<textarea id="obsGeral" rows="2" maxlength="200" placeholder="Ex.: interfone quebrado, ligar ao chegar; ponto de referência">${esc(st.obs)}</textarea></label>
      <label class="opcao" style="border:0;padding:0 0 6px"><span style="font-size:14px">CPF ou CNPJ na nota</span><input type="checkbox" id="notaCpf" ${st.notaCpf ? 'checked' : ''}></label>
      <label class="campo-l ${st.notaCpf ? '' : 'oculto'}" id="campoCpf">CPF ou CNPJ<input id="cpf" inputmode="numeric" maxlength="18" value="${esc(st.cpf)}"></label>
      <div id="fidelidade"></div>
      ${l.temCupom ? '<div class="linha" style="gap:8px;margin-bottom:10px;flex-wrap:nowrap"><input id="cupom" placeholder="Cupom de desconto" maxlength="20" style="flex:1;min-width:0;border:1px solid #d6d7e0;border-radius:10px;padding:10px 12px"><button type="button" class="btn-loja btn-sec" id="aplicar">Aplicar</button></div>' : ''}
      <div id="resumo"></div><div id="alertas"></div></div>
      <div class="pe-janela"><button class="btn-loja" id="finalizar"><span>Fazer pedido</span><span id="totalF"></span></button></div>`, (j, fechar) => {
      const calc = () => {
        const sub = totalSacola();
        const gratis = l.freteGratisAcima && sub >= l.freteGratisAcima;
        const taxa = st.tipo === 'entrega' && st.bairro && !gratis ? (l.areas.find(a => a.bairro === st.bairro) || { taxa: 0 }).taxa : 0;
        const cupomOk = st.cupom && !(st.cupom.minimo && sub < st.cupom.minimo);
        let desc = !cupomOk ? 0 : st.cupom.tipo === 'pct' ? Math.round(sub * st.cupom.valor / 100) : st.cupom.tipo === 'frete' ? taxa : st.cupom.tipo === 'valor' ? Math.min(st.cupom.valor, sub) : 0;
        const descFid = st.fid && st.fid.ativo && st.fid.selos >= st.fid.meta ? Math.round(sub * st.fid.pct / 100) : 0;
        desc = Math.min(desc + descFid, sub + taxa);
        return { sub, taxa, desc, descFid, gratis, total: sub + taxa - desc };
      };
      const desenhar = () => {
        $('#lista', j).innerHTML = sacola.length ? sacola.map((s, n) => `<div class="resumo" style="align-items:flex-start;border-bottom:1px dashed #ececf2;padding:8px 0">
          <span><b>${s.qtd}× ${esc(s.nome)}</b><br><small style="color:#6b6e80">${esc(s.detalhe)}</small></span>
          <span style="text-align:right;white-space:nowrap">${brl(s.total)}<br><button type="button" data-tirar="${n}" style="border:0;background:none;color:#c0263f;font-size:13px;padding:4px 0">Remover</button></span></div>`).join('') : '<p>Sua sacola está vazia.</p>';
        $$('[data-tipo]', j).forEach(b => b.classList.toggle('sel', b.dataset.tipo === st.tipo));
        $('#endereco', j).innerHTML = st.tipo === 'entrega' ? `
          <label class="campo-l">Bairro<select id="bairro"><option value="">Escolha o bairro</option>${l.areas.map((a, n) => `<option ${a.bairro === st.bairro ? 'selected' : ''} value="${n}">${esc(a.bairro)} · ${brl(a.taxa)} · ${esc(a.tempo)}</option>`).join('')}<option value="fora" ${st.fora ? 'selected' : ''}>Meu bairro não está na lista</option></select></label>
          ${st.fora ? '<div class="alerta">Ainda não entregamos no seu bairro. Você pode escolher <b>Retirar na loja</b>.</div>' : ''}
          <label class="campo-l">Endereço (rua, número e referência)<input id="end" autocomplete="street-address" maxlength="160" value="${esc(st.end)}"></label>` :
          `<div class="alerta" style="background:#eef6ff;color:#1d4e89">Retire em ${esc(l.nome)} · ${esc(l.cidade)}. Avisamos no WhatsApp quando estiver pronto.</div>`;
        const c = calc();
        $('#resumo', j).innerHTML = `<div class="resumo"><span>Produtos</span><span>${brl(c.sub)}</span></div>
          <div class="resumo"><span>Taxa de entrega</span><span>${st.tipo === 'retirada' || c.gratis ? 'Grátis' : st.bairro ? brl(c.taxa) : 'escolha o bairro'}</span></div>
          ${c.desc ? `<div class="resumo" style="color:#15803d"><span>Desconto${st.cupom ? ' (' + esc(st.cupom.codigo) + ')' : ''}${c.descFid ? ' · fidelidade' : ''}</span><span>− ${brl(c.desc)}</span></div>` : ''}
          ${st.tipo === 'entrega' && l.freteGratisAcima && !c.gratis ? `<p style="font-size:13px;color:#15803d;margin:4px 0">Faltam ${brl(l.freteGratisAcima - c.sub)} para o frete grátis.</p>` : ''}
          <div class="resumo total"><span>Total</span><span>${brl(c.total)}</span></div>`;
        $('#totalF', j).textContent = brl(c.total);
        const falta = [];
        if (!l.aberta && !st.agendar) falta.push(l.abreAs ? `A loja está fechada agora. Abre ${l.abreAs}.` : `A loja está fechada agora. Horário: ${l.horario}.`);
        if (st.agendar && !(st.dia && st.hora)) falta.push('Escolha o dia e a hora do agendamento.');
        if (st.cupom && st.cupom.minimo && c.sub < st.cupom.minimo) falta.push(`O cupom ${st.cupom.codigo} vale a partir de ${brl(st.cupom.minimo)} em produtos.`);
        const tr = st.pag === 'Dinheiro' ? KC.reais(st.troco || '0') || 0 : 0;
        if (tr && tr < c.total) falta.push(`O troco para ${brl(tr)} é menor que o total (${brl(c.total)}).`);
        $('#trocoInfo', j).textContent = tr > c.total ? `O entregador leva ${brl(tr - c.total)} de troco.` : '';
        $$('[data-quando]', j).forEach(b => b.classList.toggle('sel', (b.dataset.quando === 'agendar') === st.agendar));
        const ag = $('#agenda', j);
        if (ag) ag.innerHTML = st.agendar ? `<div class="linha" style="gap:8px;flex-wrap:nowrap;margin-bottom:10px"><label class="campo-l" style="flex:1;margin:0">Dia<select id="agDia"><option value="">Escolha</option>${diasAgenda.map(d => `<option value="${d.valor}" ${d.valor === st.dia ? 'selected' : ''}>${esc(d.nome)}</option>`).join('')}</select></label>
          <label class="campo-l" style="flex:1;margin:0">Hora<input type="time" id="agHora" step="900" value="${esc(st.hora)}"></label></div>
          <p style="font-size:12px;color:#6b6e80;margin:-4px 0 10px">Com pelo menos ${l.antecedencia} min de antecedência${l.semana ? ', no horário de funcionamento' : ''}.</p>` : '';
        const f = st.fid;
        $('#fidelidade', j).innerHTML = f && f.ativo ? `<div class="alerta" style="background:#fff7e0;color:#7a5200">${f.selos >= f.meta ? `<b>Parabéns!</b> Você completou ${f.meta} pedidos e ganhou ${f.pct}% de desconto neste pedido.` : `Fidelidade: você tem <b>${f.selos} de ${f.meta}</b> pedidos. No pedido seguinte ao ${f.meta}º ganha ${f.pct}% de desconto.`}</div>` : '';
        if (l.pedidoMinimo && c.sub < l.pedidoMinimo) falta.push(`Pedido mínimo de ${brl(l.pedidoMinimo)}. Adicione mais itens.`);
        $('#alertas', j).innerHTML = falta.map(f => `<div class="alerta">${esc(f)}</div>`).join('');
        $('#finalizar', j).disabled = !sacola.length || falta.length > 0 || st.enviando;
        $('#finalizar span', j).textContent = st.enviando ? 'Enviando…' : 'Fazer pedido';
        $('#campoTroco', j).classList.toggle('oculto', st.pag !== 'Dinheiro');
        $('#pag', j).value = st.pag;
        const sel = $('#bairro', j);
        if (sel) sel.onchange = () => { st.fora = sel.value === 'fora'; st.bairro = st.fora || sel.value === '' ? '' : l.areas[+sel.value].bairro; desenhar(); };
      };
      j.addEventListener('input', e => {
        const id = e.target.id;
        if (id === 'end') st.end = e.target.value;
        if (id === 'obsGeral') st.obs = e.target.value;
        if (id === 'cpf') st.cpf = e.target.value;
        if (id === 'troco') { st.troco = e.target.value; desenhar(); const t = $('#troco', j); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
      });
      j.addEventListener('change', e => {
        const id = e.target.id;
        if (id === 'agDia') { st.dia = e.target.value; desenhar(); }
        if (id === 'agHora') { st.hora = e.target.value; desenhar(); }
        if (id === 'notaCpf') { st.notaCpf = e.target.checked; $('#campoCpf', j).classList.toggle('oculto', !st.notaCpf); }
      });
      // Fidelidade: quando o WhatsApp está completo, mostra quantos pedidos o cliente já tem.
      const buscarSelos = async () => {
        const z = $('#zap', j).value.replace(/\D/g, '');
        if (!l.fidelidade || z.length < 10) return;
        try { st.fid = await KC.api('GET', `/api/publico/lojas/${slug}/selos?whatsapp=${z}`); desenhar(); } catch { /* sem fidelidade agora */ }
      };
      $('#zap', j).addEventListener('change', buscarSelos);
      if ((cliente.zap || '').length >= 10) buscarSelos();
      j.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tipo) { st.tipo = b.dataset.tipo; desenhar(); }
        if (b.dataset.quando) { st.agendar = b.dataset.quando === 'agendar'; desenhar(); }
        if (b.dataset.tirar) { sacola.splice(+b.dataset.tirar, 1); guardarSacola(); barraSacola(); desenhar(); }
      });
      $('#pag', j).onchange = e => { st.pag = e.target.value; desenhar(); };
      const ap = $('#aplicar', j);
      if (ap) ap.onclick = KC.tentar(async () => {
        st.cupom = await KC.api('POST', `/api/publico/lojas/${slug}/cupom`, { codigo: $('#cupom', j).value });
        KC.aviso('Cupom aplicado.'); desenhar();
      });
      $('#finalizar', j).onclick = async () => {
        const nome = $('#nome', j).value.trim(), zap = $('#zap', j).value.replace(/\D/g, '');
        // Conferências rápidas aqui; o servidor confere tudo de novo.
        if (st.tipo === 'entrega' && !st.bairro) { KC.aviso('Escolha o bairro da entrega.'); return; }
        if (st.tipo === 'entrega' && st.end.trim().length < 5) { KC.aviso('Informe o endereço com número.'); $('#end', j).focus(); return; }
        if (nome.length < 2) { KC.aviso('Informe seu nome.'); $('#nome', j).focus(); return; }
        if (zap.length < 10) { KC.aviso('Informe o WhatsApp com DDD.'); $('#zap', j).focus(); return; }
        if (st.notaCpf && st.cpf.replace(/\D/g, '').length < 11) { KC.aviso('Informe o CPF ou CNPJ da nota, ou desmarque a opção.'); $('#cpf', j).focus(); return; }
        if (st.notaCpf && !KC.documentoValido(st.cpf)) { KC.aviso('CPF ou CNPJ da nota com dígitos inválidos. Confira o número ou desmarque a opção.'); $('#cpf', j).focus(); return; }
        cliente = { nome, zap, end: st.end, cpf: st.notaCpf ? st.cpf : '' };
        try { localStorage.setItem('2kclick.cliente', JSON.stringify(cliente)); } catch { /* ignora */ }
        st.enviando = true; desenhar();
        try {
          const r = await KC.api('POST', `/api/publico/lojas/${slug}/pedidos`, { itens: sacola.map(s => s.escolha), tipo: st.tipo, bairro: st.bairro,
            endereco: st.end, nome, whatsapp: zap, pagamento: st.pag, avisoWhatsapp: $('#avisoZap', j).checked, troco: st.pag === 'Dinheiro' ? st.troco : '', cupom: st.cupom ? st.cupom.codigo : '',
            obs: st.obs, cpf: st.notaCpf ? st.cpf : '', agendado: agendadoIso() });
          sacola = []; guardarSacola(); fechar();
          history.replaceState(null, '', `/loja/${slug}?pedido=${encodeURIComponent(r.token)}`);
          acompanhar(r.token);
        } catch (e) {
          st.enviando = false; desenhar(); KC.mostrarErro(e);
          if (e.tipo === 'uso') carregar(false); // cardápio pode ter mudado
        }
      };
      desenhar();
    });
  }

  // Sacola do autoatendimento: só o nome (e o WhatsApp, se quiser o aviso). Sem endereço, sem pagamento: a conta fecha no caixa.
  function abrirSacolaMesa() {
    const l = loja, aa = l.autoatendimento || {}, st = { enviando: false, obs: '' };
    KC.janela(`<div class="corpo"><h2>${esc(nomeMesa())}: seu pedido</h2><div id="lista"></div>
      <label class="campo-l">Seu nome (para chamar você)<input id="nome" autocomplete="given-name" maxlength="60" value="${esc(cliente.nome || '')}" placeholder="Ex.: Ana"></label>
      <label class="campo-l">WhatsApp ${aa.zapObrigatorio ? '' : '(opcional)'}<input id="zap" inputmode="tel" autocomplete="tel" placeholder="(85) 9 9999-9999" value="${esc(cliente.zap || '')}"><small style="color:#6b6e80">Com o WhatsApp você recebe o aviso quando o pedido ficar pronto.</small></label>
      <label class="campo-l">Observação (opcional)<textarea id="obsGeral" rows="2" maxlength="200" placeholder="Ex.: sem gelo, ponto da carne"></textarea></label>
      <div id="resumo"></div></div>
      <div class="pe-janela"><button class="btn-loja" id="finalizar"><span>Enviar pedido</span><span id="totalF"></span></button></div>`, (j, fechar) => {
      const desenhar = () => {
        const sub = totalSacola(), taxa = aa.taxaServico ? Math.round(sub * (aa.taxaPct || 0) / 100) : 0;
        $('#lista', j).innerHTML = sacola.map((s, n) => `<div class="resumo"><span>${s.qtd}× ${esc(s.nome)}<br><small style="color:#6b6e80">${esc(s.detalhe || '')}</small></span><span>${brl(s.total)} <button type="button" class="btn-loja btn-sec" data-tirar="${n}" aria-label="Tirar">✕</button></span></div>`).join('') || '<p>A sacola está vazia.</p>';
        $('#resumo', j).innerHTML = `${taxa ? `<div class="resumo"><span>Taxa de serviço (${aa.taxaPct}%)</span><span>${brl(taxa)}</span></div>` : ''}<div class="resumo total"><span>Total deste pedido</span><span>${brl(sub + taxa)}</span></div><p style="font-size:13px;color:#6b6e80">Pode pedir mais vezes: tudo vai para a conta da ${esc(nomeMesa().toLowerCase())}, que você paga no caixa.</p>`;
        $('#totalF', j).textContent = brl(sub + taxa); $('#finalizar', j).disabled = st.enviando || !sacola.length;
      };
      j.onclick = e => { const b = e.target.closest('[data-tirar]'); if (b) { sacola.splice(+b.dataset.tirar, 1); guardarSacola(); desenhar(); barraSacola(); } };
      $('#finalizar', j).onclick = async () => {
        const nome = $('#nome', j).value.trim(), zap = $('#zap', j).value.replace(/\D/g, '');
        if (aa.zapObrigatorio && zap.length < 10) { KC.aviso('Informe o WhatsApp com DDD.'); $('#zap', j).focus(); return; }
        if (zap && zap.length < 10) { KC.aviso('WhatsApp incompleto: use DDD + número, ou deixe em branco.'); $('#zap', j).focus(); return; }
        cliente = { ...cliente, nome, zap }; try { localStorage.setItem('2kclick.cliente', JSON.stringify(cliente)); } catch { /* ignora */ }
        st.enviando = true; desenhar();
        try {
          const r = await KC.api('POST', `/api/publico/lojas/${slug}/pedidos`, { itens: sacola.map(s => s.escolha), mesaToken: MESA_TOKEN, nome, whatsapp: zap, avisoWhatsapp: !!zap, obs: $('#obsGeral', j).value });
          sacola = []; guardarSacola(); fechar();
          history.replaceState(null, '', `${urlLoja()}?pedido=${encodeURIComponent(r.token)}`);
          acompanhar(r.token);
        } catch (e) { st.enviando = false; desenhar(); KC.mostrarErro(e); if (e.tipo === 'uso') carregar(false); }
      };
      desenhar();
    });
  }

  // ---------- Acompanhamento do pedido (atualiza sozinho) ----------
  const ETAPAS = { entrega: [['novo', 'Pedido recebido'], ['preparo', 'Em preparo'], ['saiu', 'Saiu para entrega'], ['entregue', 'Entregue']],
    retirada: [['novo', 'Pedido recebido'], ['preparo', 'Em preparo'], ['pronto', 'Pronto para retirar'], ['entregue', 'Retirado']],
    mesa: [['novo', 'Pedido recebido'], ['preparo', 'Em preparo'], ['pronto', 'Pronto'], ['entregue', 'Servido']] };
  let fonte = null;

  // Pix "copia e cola" com o valor do pedido (BR Code do Banco Central), feito aqui no celular a partir da chave da loja.
  const pixCopia = p => { try { return typeof PIX !== 'undefined' && p.loja.pix ? PIX.copiaECola({ chave: p.loja.pix.chave, tipo: p.loja.pix.tipo, nome: p.loja.pix.titular || p.loja.nome, cidade: p.loja.cidade, valor: p.total, txid: 'PEDIDO' + p.numero }) : ''; } catch { return ''; } };
  async function acompanhar(token) {
    let p;
    try { p = await KC.api('GET', '/api/publico/pedidos/' + encodeURIComponent(token)); }
    catch (e) { KC.mostrarErro(e); carregar(); return; }
    cores(p.loja);
    document.title = `Pedido nº ${p.numero} · ${p.loja.nome}`;
    const etapas = (ETAPAS[p.tipo] || ETAPAS.entrega).map(e => p.tipo === 'mesa' && e[0] === 'pronto' ? ['pronto', p.loja.autoatendimento === false ? 'Pronto: retire no balcão' : 'Pronto: indo para a mesa'] : e);
    const atual = Math.max(0, etapas.findIndex(e => e[0] === p.status));
    const texto = `Olá! Fiz o pedido nº ${p.numero} pelo cardápio digital:\n` + p.itens.map(i => `${i.qtd}x ${i.nome}${i.detalhe ? ' (' + i.detalhe + ')' : ''}`).join('\n') + `\nTotal: ${brl(p.total)} · ${p.pagamento}`;
    app.innerHTML = `<div class="capa" style="height:110px"></div><div class="cabeca"><div class="cartao-loja" style="display:block">
      <h1>Pedido nº ${p.numero}${p.mesa ? ` · ${p.mesa.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${esc(p.mesa.numero)}` : ''}</h1>
      <div class="info"><span>${esc(p.loja.nome)}</span><span>feito às ${KC.hora(p.criado)}</span>${p.agendado && !['entregue', 'cancelado'].includes(p.status) ? `<span><b>Agendado para ${KC.dataHora(p.agendado)}</b></span>` : p.previsao && !['entregue', 'cancelado'].includes(p.status) ? `<span><b>${p.tipo === 'entrega' ? 'Previsão de entrega' : p.tipo === 'mesa' ? 'Previsão' : 'Pronto para retirar'} até ${KC.hora(p.previsao)}</b></span>` : ''}<span>${p.tipo === 'entrega' ? 'Entrega · ' + esc(p.bairro) : p.tipo === 'mesa' ? 'Pedido feito na mesa' : 'Retirada na loja'}</span></div>
      ${p.status === 'cancelado' ? '<div class="alerta">Este pedido foi recusado pela loja. Fale com ela pelo WhatsApp.</div>' :
        `<div class="passos">${etapas.map((e, n) => `<div class="passo ${n < atual ? 'feito' : n === atual ? 'atual feito' : ''}"><i></i><span>${e[1]}${e[0] === 'saiu' && p.entregador ? ' com ' + esc(p.entregador) : ''}</span></div>`).join('')}</div>`}
      ${p.avisoWhatsapp && !['entregue', 'cancelado'].includes(p.status) ? '<p style="font-size:13px;color:#15803d;margin:0 0 10px">Você também recebe cada etapa no seu WhatsApp.</p>' : ''}
      ${p.loja.pix && !['entregue', 'cancelado'].includes(p.status) ? `<div class="alerta caixa-pix" style="background:#eefaf3;color:#14532d"><b>Pagamento por Pix</b><br>
        ${pixCopia(p) ? `<img class="pix-qr-loja" src="${QR.png(pixCopia(p), 480)}" alt="QR Code do Pix com o valor"><br><small>Abra o app do banco, Pix › Ler QR Code: o valor já vem preenchido.</small><br><button type="button" class="btn-loja btn-sec" id="copiarCola" style="margin:6px 0">Copiar Pix copia e cola</button><br>` : ''}
        Chave ${esc(p.loja.pix.tipo)}: <b id="chavePix">${esc(p.loja.pix.chave)}</b><br><small>${esc(p.loja.pix.titular)}${p.loja.pix.banco ? ' · ' + esc(p.loja.pix.banco) : ''} · valor ${brl(p.total)}</small>
        <div class="linha" style="gap:8px;margin-top:8px"><button type="button" class="btn-loja btn-sec" id="copiarPix">Copiar chave</button>
        <a class="btn-loja btn-sec" target="_blank" rel="noopener" href="https://wa.me/55${esc(p.loja.whatsapp)}?text=${encodeURIComponent(`Olá! Segue o comprovante do Pix do pedido nº ${p.numero} (${brl(p.total)}).`)}">${icone('zap')} Enviar comprovante</a></div></div>`
        : p.pagamento.startsWith('Pix') && p.status === 'novo' ? '<div class="alerta" style="background:#eefaf3;color:#14532d"><b>Pagamento por Pix.</b> A loja manda a chave Pix pelo WhatsApp e confirma o pagamento.</div>' : ''}
      ${p.tipo === 'retirada' && p.loja.endereco && !['entregue', 'cancelado'].includes(p.status) ? `<p style="font-size:14px;margin:0 0 10px">📍 Retirar em <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.loja.endereco + (p.loja.cidade ? ', ' + p.loja.cidade : ''))}">${esc(p.loja.endereco)}</a></p>` : ''}
      ${p.status === 'entregue' ? (p.nota ? `<div class="alerta" style="background:#fff7e0;color:#7a5200">Você avaliou com ${'★'.repeat(p.nota)}. Obrigado!${p.loja.linkGoogle ? ` <a target="_blank" rel="noopener" href="${esc(p.loja.linkGoogle)}">Conte também no Google</a>` : ''}</div>`
        : `<div class="avaliar"><b>Como foi o seu pedido?</b><div class="estrelas">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-nota="${n}" aria-label="${n} estrela(s)">★</button>`).join('')}</div>
          <textarea id="comentario" rows="2" maxlength="300" placeholder="Conte o que achou (opcional)"></textarea><button type="button" class="btn-loja" id="enviarNota" disabled>Enviar avaliação</button></div>`) : ''}
      ${p.obs ? `<p style="font-size:13px;margin:0 0 8px"><b>Sua observação:</b> ${esc(p.obs)}</p>` : ''}
      ${p.itens.map(i => `<div class="resumo"><span>${i.qtd}× ${esc(i.nome)}<br><small style="color:#6b6e80">${esc(i.detalhe || '')}</small></span><span>${brl(i.total)}</span></div>`).join('')}
      ${p.tipo === 'mesa' ? (p.taxa ? `<div class="resumo"><span>Taxa de serviço</span><span>${brl(p.taxa)}</span></div>` : '') : `<div class="resumo"><span>Taxa de entrega</span><span>${brl(p.taxa)}</span></div>`}
      ${p.desconto ? `<div class="resumo" style="color:#15803d"><span>Desconto${p.cupom ? ' (' + esc(p.cupom) + ')' : ''}</span><span>− ${brl(p.desconto)}</span></div>` : ''}
      <div class="resumo total"><span>Total · ${esc(p.pagamento)}</span><span>${brl(p.total)}</span></div>
      <div class="linha" style="margin-top:14px"><a class="btn-loja" href="https://wa.me/55${esc(p.loja.whatsapp)}?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">${icone('zap')} Falar com a loja</a>
      ${['entregue', 'cancelado'].includes(p.status) && p.itens.some(i => i.escolha) ? '<button type="button" class="btn-loja btn-sec" id="pedirDeNovo">Pedir de novo</button>' : ''}
      <a class="btn-loja btn-sec" href="${MESA ? esc(urlLoja()) : '/loja/' + esc(p.loja.slug)}">${MESA ? 'Pedir mais' : 'Fazer outro pedido'}</a></div>
      ${ajudaMesa(p.loja, p.numero)}
      <p style="font-size:12px;color:#7b7e90;margin:12px 0 0">Guarde esta página: ela se atualiza sozinha quando a loja muda o status do pedido.</p>
    </div></div>${KC.rodapeLoja()}`;
    const cc = $('#copiarCola');
    if (cc) cc.onclick = () => KC.copiar(pixCopia(p), 'Pix copia e cola copiado. Cole no app do seu banco.');
    const cp = $('#copiarPix');
    if (cp) cp.onclick = () => KC.copiar(p.loja.pix.chave, 'Chave Pix copiada. Cole no app do seu banco.');
    let nota = 0;
    $$('[data-nota]').forEach(b => b.onclick = () => { nota = +b.dataset.nota; $$('[data-nota]').forEach(x => x.classList.toggle('sel', +x.dataset.nota <= nota)); $('#enviarNota').disabled = false; });
    const en = $('#enviarNota');
    if (en) en.onclick = KC.tentar(async () => { en.disabled = true; await KC.api('POST', `/api/publico/pedidos/${encodeURIComponent(token)}/avaliacao`, { nota, comentario: $('#comentario').value }); KC.aviso('Obrigado pela avaliação!'); acompanhar(token); });
    // Pedir de novo: põe na sacola as mesmas escolhas; o preço é conferido de novo ao finalizar.
    const pn = $('#pedirDeNovo');
    if (pn) pn.onclick = () => {
      const chave = '2kclick.sacola.' + p.loja.slug;
      try { localStorage.setItem(chave, JSON.stringify(p.itens.filter(i => i.escolha).map(i => ({ escolha: i.escolha, nome: i.nome, qtd: i.qtd, total: i.total, detalhe: i.detalhe })))); } catch { /* ignora */ }
      location.href = `/loja/${p.loja.slug}?sacola=1`;
    };
    if (!fonte && !['entregue', 'cancelado'].includes(p.status)) {
      fonte = new EventSource(`/api/publico/pedidos/${encodeURIComponent(token)}/eventos`);
      fonte.addEventListener('status', () => acompanhar(token));
    }
    if (fonte && ['entregue', 'cancelado'].includes(p.status)) { fonte.close(); fonte = null; }
  }

  async function carregar(mostrar = true) {
    if (!slug) { app.innerHTML = '<div class="conteudo"><h1>Loja não encontrada</h1></div>'; return; }
    try { loja = await KC.api('GET', '/api/publico/lojas/' + slug); }
    catch (e) {
      app.innerHTML = `<div class="conteudo" style="padding-top:40px"><h1>${e.status === 404 ? 'Loja não encontrada' : 'Não foi possível abrir a loja'}</h1><p>${esc(e.message)}</p></div>${KC.rodapeLoja()}`;
      return;
    }
    if (mostrar) vitrine();
  }

  const token = KC.param('pedido');
  if (token) acompanhar(token); else carregar();
})();
