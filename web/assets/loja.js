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
  // Totem do balcão (/totem/<código>): tela cheia, cardápio com fotos grandes, senha no fim e volta sozinho para o início.
  const TOTEM_TOKEN = meta('kc-totem'), TOTEM = !!TOTEM_TOKEN;
  const nomeMesa = () => MESA ? `${MESA.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${MESA.numero}` : '';
  const urlLoja = () => MESA ? `/m/${MESA_TOKEN}` : TOTEM ? `/totem/${TOTEM_TOKEN}` : `/loja/${slug}`;
  // Mesa/comanda: contato da loja e botão de ajuda pelo WhatsApp, já dizendo em que mesa o cliente está.
  const foneLoja = n => { const d = String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d; };
  const zapLoja = (l, texto) => `https://wa.me/55${String(l.whatsapp || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}?text=${encodeURIComponent(texto)}`;
  const ajudaMesa = (l, pedido) => !MESA || String(l.whatsapp || '').replace(/\D/g, '').length < 10 ? '' : `<div class="ajuda-mesa"><div class="am-txt"><b>Precisa de ajuda?</b><br>Fale com a ${esc(l.nome)} · ${esc(foneLoja(l.whatsapp))}</div>
    <a class="btn-loja am-zap" target="_blank" rel="noopener" href="${esc(zapLoja(l, `Olá! Estou na ${nomeMesa()}${pedido ? ` (pedido nº ${pedido})` : ''} e preciso de ajuda.`))}">${icone('zap')} WhatsApp</a>
    <a class="btn-loja btn-sec am-tel" href="tel:+55${esc(String(l.whatsapp).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''))}">Ligar</a></div>`;
  const app = $('#app');
  let loja = null;

  // ---------- Sacola (guardada no navegador, por loja) ----------
  const CH_SACOLA = '2kclick.sacola.' + slug + (KC.param('balcao') === '1' ? '.balcao' : '') + (MESA_TOKEN ? '.mesa.' + MESA_TOKEN : '') + (TOTEM ? '.totem' : '');
  let sacola = [];
  try { sacola = JSON.parse(localStorage.getItem(CH_SACOLA) || '[]'); } catch { sacola = []; }
  const guardarSacola = () => { try { localStorage.setItem(CH_SACOLA, JSON.stringify(sacola)); } catch { /* ignora */ } };
  const totalSacola = () => sacola.reduce((s, i) => s + i.total, 0);
  const qtdSacola = () => sacola.reduce((s, i) => s + i.qtd, 0);
  // ---------- Social: curtir, salvar, comentar, enviar e compartilhar ----------
  // O aparelho ganha um código aleatório (sem cadastro) que identifica a curtida e o salvo deste cliente.
  const aparelho = (() => { const k = '2kclick.aparelho'; try { let v = localStorage.getItem(k); if (!/^[A-Za-z0-9_-]{16,40}$/.test(v || '')) { const b = new Uint8Array(18); crypto.getRandomValues(b); v = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); localStorage.setItem(k, v); } return v; } catch { return ''; } })();
  let social = { ativo: false, itens: {} };
  const soc = id => social.itens[id] || (social.itens[id] = { curtidas: 0, comentarios: 0, curtiu: false, salvou: false });
  const BALCAO_ = KC.param('balcao') === '1' || TOTEM;
  const socialLigado = () => !!(loja && loja.social && social.ativo && aparelho && !BALCAO_);
  const vistosSessao = new Set();
  const linkItem = it => `${location.origin}/loja/${slug}?item=${encodeURIComponent(it.id)}`;
  const contar = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' mi' : n >= 1e4 ? Math.floor(n / 1e3) + ' mil' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '').replace('.', ',') + ' mil' : String(n);
  const posSocial = (id, tipo, corpo) => KC.api('POST', `/api/publico/lojas/${slug}/itens/${encodeURIComponent(id)}/${tipo}`, { cliente: aparelho, ...corpo });
  async function carregarSocial() {
    if (!loja || BALCAO_ || loja.bloqueada) return;
    try { social = await KC.api('GET', `/api/publico/lojas/${slug}/social${aparelho ? '?cliente=' + encodeURIComponent(aparelho) : ''}`); } catch { social = { ativo: false, itens: {} }; }
  }
  const resumoCartao = id => { const x = social.itens[id]; if (!socialLigado() || !x || !(x.curtidas || x.comentarios)) return '';
    return `<small class="soc-mini">${x.curtidas ? `${KC.icone('coracao', x.curtiu ? 'cheio' : '')} ${contar(x.curtidas)}` : ''}${x.comentarios ? ` ${KC.icone('balao')} ${contar(x.comentarios)}` : ''}</small>`; };
  const notaHtml = id => { const x = social.itens[id]; return x && x.nota ? `<span class="nota" title="${x.notas} avaliação(ões) de pedidos">★ ${String(x.nota).replace('.', ',')}</span>` : ''; };
  const coracaoCard = id => { if (!socialLigado()) return ''; const x = social.itens[id] || {}; return `<button type="button" class="coracao-card ${x.curtiu ? 'on' : ''}" data-curtir="${esc(id)}" aria-pressed="${!!x.curtiu}" aria-label="${x.curtiu ? 'Descurtir' : 'Curtir'}">${KC.icone('coracao', x.curtiu ? 'cheio' : '')}</button>`; };
  async function curtirDoCartao(b) {
    const id = b.dataset.curtir, x = soc(id), valor = !x.curtiu;
    x.curtiu = valor; x.curtidas += valor ? 1 : -1; vitrineAtualizar();
    try { const r = await posSocial(id, 'curtir', { valor }); x.curtidas = r.total; vitrineAtualizar(); } catch (e) { x.curtiu = !valor; x.curtidas += valor ? -1 : 1; vitrineAtualizar(); KC.mostrarErro(e); }
  }
  // Cupom que veio no link (?cupom=PRIMEIRO_PEDIDO): fica guardado e já entra na finalização.
  const CH_CUPOM = '2kclick.cupom.' + slug;
  let cupomLink = null;
  const textoCupom = c => c.tipo === 'pct' ? `${c.valor}% de desconto` : c.tipo === 'valor' ? `${brl(c.valor)} de desconto` : c.tipo === 'frete' ? 'entrega grátis' : 'desconto';
  async function carregarCupomLink() {
    const doLink = (KC.param('cupom') || KC.param('coupon') || '').trim();
    let cod = doLink; if (!cod) { try { cod = sessionStorage.getItem(CH_CUPOM) || ''; } catch { cod = ''; } }
    if (!cod || !loja || !loja.temCupom || MESA || BALCAO_) return;
    try { cupomLink = await KC.api('POST', `/api/publico/lojas/${slug}/cupom`, { codigo: cod }); try { sessionStorage.setItem(CH_CUPOM, cupomLink.codigo); } catch { /* ignora */ } }
    catch { cupomLink = null; try { sessionStorage.removeItem(CH_CUPOM); } catch { /* ignora */ } if (doLink) KC.aviso(`O cupom ${doLink.toUpperCase()} não está valendo agora.`); }
  }
  let cliente = {};
  try { cliente = JSON.parse(localStorage.getItem('2kclick.cliente') || '{}'); } catch { cliente = {}; }

  // Igual ao servidor: meio a meio vira "½ Calabresa + ½ Frango".
  const FRACAO = { 2: '½', 3: '⅓', 4: '¼' };
  const nomesDoGrupo = (G, nomes) => G.fracao && nomes.length > 1 && FRACAO[nomes.length] ? nomes.map(n => `${FRACAO[nomes.length]} ${n}`).join(' + ') : nomes.join(' / ');
  const precoGrupo = (G, precos) => !precos.length ? 0 : G.cobranca === 'maior' ? Math.max(...precos) : G.cobranca === 'media' ? Math.round(precos.reduce((a, b) => a + b, 0) / precos.length) : precos.reduce((a, b) => a + b, 0);
  // PDV online: o lojista lança na própria vitrine o pedido do balcão, WhatsApp ou telefone (?balcao=1).
  const BALCAO = KC.param('balcao') === '1', LOJA_PAINEL = KC.param('loja');
  const podePedir = l => MESA ? !!l.autoatendimento && l.aberta : TOTEM ? l.aberta : BALCAO || l.aberta || l.agendamento;
  const precoMin = it => it.tamanhos ? Math.min(...it.tamanhos.map(t => t.preco)) : it.preco;
  const temEstoque = it => !it.variacoes || Object.values(it.variacoes.estoque).some(q => q > 0);
  const acharItem = id => loja.categorias.flatMap(c => c.itens).find(i => i.id === id);

  // Preço "De/Por" com a % de desconto, selos do produto e o "+" que põe direto na sacola.
  const temDe = i => !!i.precoDe && i.precoDe > precoMin(i);
  const pctOff = i => Math.round((1 - precoMin(i) / i.precoDe) * 100);
  const precoHtml = (i, semOff) => `${i.tamanhos ? '<small>a partir de</small> ' : ''}${temDe(i) ? `<s class="de">${brl(i.precoDe)}</s> ` : ''}<span class="por">${brl(precoMin(i))}</span>${temDe(i) && !semOff ? ` <em class="off">-${pctOff(i)}%</em>` : ''}`;
  const SELOS = { novidade: ['Novidade', 'novo'], recomendado: ['Recomendado', 'rec'], promocao: ['Promoção', 'promo'], gelada: ['🧊 Bebida gelada', 'gel'], picante: ['🌶️ Picante', 'pic'], vegano: ['🌱 Vegano', 'veg'] };
  const selosHtml = i => { const s = (i.selos || []).filter(k => SELOS[k]).map(k => `<span class="selo s-${SELOS[k][1]}">${SELOS[k][0]}</span>`);
    if (i.serve) s.push(`<span class="selo s-serve">👥 Serve ${i.serve} ${i.serve > 1 ? 'pessoas' : 'pessoa'}</span>`);
    return s.length ? `<span class="selos">${s.join('')}</span>` : ''; };
  // Produto sem escolha nenhuma (sem tamanho, adicional ou grade): o "+" coloca direto na sacola.
  const simples = i => !i.tamanhos && !i.variacoes && !(i.grupos || []).some(g => loja.grupos[g]);
  function adicionarRapido(it) {
    if (!it || it.indisponivel || !temEstoque(it)) { KC.aviso('Este item está indisponível agora.'); return; }
    if (!simples(it)) { abrirItem(it); return; }
    if (!podePedir(loja)) { KC.aviso(loja.abreAs ? `A loja está fechada agora. Abre ${loja.abreAs}.` : 'A loja está fechada agora.'); return; }
    const ja = sacola.find(s => s.escolha && s.escolha.id === it.id && !s.escolha.obs && !s.detalhe);
    if (ja) { ja.qtd++; ja.escolha.qtd = ja.qtd; ja.total = it.preco * ja.qtd; }
    else sacola.push({ escolha: { id: it.id, sel: {}, cor: null, tamV: null, qtd: 1, obs: '' }, nome: it.nome, qtd: 1, total: it.preco, detalhe: '' });
    guardarSacola(); barraSacola(); KC.aviso(`${it.nome} foi para a sacola.`);
    kz.festa();
  }
  const cartaoDestaque = (i, topo = '') => `<div class="destaque" role="button" tabindex="0" data-item="${esc(i.id)}">${topo}<div class="foto">${foto(i)}${temDe(i) ? `<em class="off-tag">-${pctOff(i)}%</em>` : ''}</div>
    <div class="t">${esc(i.nome)}<br><span class="preco">${precoHtml(i, true)}</span></div><button type="button" class="mais-rapido" data-rapido="${esc(i.id)}" aria-label="Adicionar ${esc(i.nome)}">+</button></div>`;
  const foto = i => (i.foto ? `<img src="${esc(i.foto)}" alt="" loading="lazy">` : icone(i.icone)) + (i.video ? '<span class="tem-video" aria-label="Tem vídeo">▶</span>' : '');
  const fotosDe = i => i.fotos && i.fotos.length ? i.fotos : i.foto ? [i.foto] : [];
  // Galeria do produto: arrasta com o dedo, setas, pontos e miniaturas.
  function galeria(i) {
    const f = fotosDe(i), v = i.video;
    if (f.length < 2 && !v) return `<div class="foto foto-g">${foto(i)}</div>`;
    // Vídeo do produto: primeiro slide, toca sozinho sem som (toque no alto-falante para ouvir).
    const slideVideo = v ? `<div class="slide-video"><video id="vidProd" src="${esc(v)}" ${f[0] ? `poster="${esc(f[0])}"` : ''} muted loop playsinline autoplay preload="metadata"></video><button type="button" class="vid-som" id="vidSom" aria-label="Ligar o som">🔇</button></div>` : '';
    const total = f.length + (v ? 1 : 0);
    if (total < 2) return `<div class="galeria"><div class="trilho" id="trilho">${slideVideo}</div></div>`;
    return `<div class="galeria"><div class="trilho" id="trilho">${slideVideo}${f.map((u, n) => `<img src="${esc(u)}" alt="${esc(i.nome)} · foto ${n + 1}" ${n ? 'loading="lazy"' : ''}>`).join('')}</div>
      <button type="button" class="gal-seta ant" id="galAnt" aria-label="Foto anterior">‹</button><button type="button" class="gal-seta prox" id="galProx" aria-label="Próxima foto">›</button>
      <div class="gal-cont" id="galCont">1/${total}</div></div>
      <div class="miniaturas">${v ? `<button type="button" data-gal="0" class="sel mini-video" aria-label="Ver o vídeo">${f[0] ? `<img src="${esc(f[0])}" alt="">` : ''}<span>▶</span></button>` : ''}${f.map((u, n) => `<button type="button" data-gal="${n + (v ? 1 : 0)}" class="${n || v ? '' : 'sel'}" aria-label="Ver foto ${n + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>`;
  }
  function ligarGaleria(j) {
    const t = $('#trilho', j), vp = $('#vidProd', j), vs = $('#vidSom', j);
    if (vs) vs.onclick = ev => { ev.stopPropagation(); vp.muted = !vp.muted; vs.textContent = vp.muted ? '🔇' : '🔊'; vs.setAttribute('aria-label', vp.muted ? 'Ligar o som' : 'Desligar o som'); if (vp.paused) vp.play().catch(() => {}); };
    if (vp) vp.play().catch(() => {});
    if (!t || !$('#galCont', j)) return () => {};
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
    const abasHtml = () => `<nav class="abas" aria-label="Categorias"><button type="button" class="aba-menu" id="menuCats" aria-label="Ver todas as categorias">☰</button>${l.categorias.map((c, n) => { const p0 = c.itens[0] || {}; return `<a href="#cat-${esc(c.id)}" class="${n ? '' : 'ativo'}">${p0.foto ? `<img class="ic-aba" src="${esc(p0.foto)}" alt="">` : p0.icone ? KC.icone(p0.icone, 'ic-aba') : ''}${esc(c.nome)}</a>`; }).join('')}</nav>`;
    const layout = TOTEM && (l.vitrine || {}).layout !== 'mercado' ? 'grade' : (l.vitrine || {}).layout || 'lista', mercado = layout === 'mercado', classico = layout === 'classico', grade = layout === 'grade' || mercado, bn = (l.vitrine || {}).banner;
    const itemBanner = bn && bn.alvo.startsWith('item:') ? acharItem(bn.alvo.slice(5)) : null;
    const V = l.vitrine || {}, zapOk = String(l.whatsapp || '').replace(/\D/g, '').length >= 10;
    const maisPed = V.maisPedidos !== false && !BALCAO ? (l.maisPedidos || []).map(acharItem).filter(i => i && !i.indisponivel && temEstoque(i)) : [];
    const fid = l.fidelidade;
    app.innerHTML = `${!BALCAO && !MESA && !l.aberta ? `<div class="faixa-fechada" role="status">🔒 ${l.pausaAte ? `Pedidos pausados até ${KC.hora(l.pausaAte)}` : `Loja fechada agora${l.abreAs ? ' · abre ' + esc(l.abreAs) : ''}`}. ${l.agendamento ? 'Dá para agendar o seu pedido.' : 'Você pode olhar o cardápio à vontade.'}</div>` : ''}
      ${V.aviso && !BALCAO ? `<div class="faixa-aviso">📣 ${esc(V.aviso)}</div>` : ''}
      ${cupomLink && !BALCAO && !MESA ? `<div class="faixa-cupom">🎟️ Cupom <b>${esc(cupomLink.codigo)}</b> ativado: ${esc(textoCupom(cupomLink))}. O desconto entra na finalização.</div>` : ''}
      ${BALCAO ? `<div class="faixa-balcao"><b>PDV online</b> · lançando pedido de balcão, WhatsApp ou telefone · <a href="painel.html${LOJA_PAINEL ? '?loja=' + encodeURIComponent(LOJA_PAINEL) : ''}">voltar ao painel</a></div>` : ''}
      ${MESA ? `<div class="faixa-mesa">${l.autoatendimento ? `<b>${esc(nomeMesa())}</b> · escolha e peça por aqui${l.autoatendimento.entregaNaMesa ? ', a gente leva até você' : ''}. A conta é paga no caixa.${l.autoatendimento.taxaServico ? ` Taxa de serviço de ${l.autoatendimento.taxaPct}%.` : ' Sem taxa de serviço.'}` : `<b>${esc(nomeMesa())}</b> · o pedido pela mesa está desligado agora. Chame um atendente.`}</div>` : ''}
      <div class="capa"${capa(l)}></div>
      <div class="cabeca"><div class="cartao-loja">
        <div class="logo-loja">${logo(l)}</div>
        <div><h1>${esc(l.nome)}</h1>
          ${l.notaLoja && V.avaliacoes !== false && !BALCAO ? `<button type="button" class="nota-loja" id="verAval">★ ${String(l.notaLoja.media).replace('.', ',')} <small>· ${l.notaLoja.qtd} ${l.notaLoja.qtd === 1 ? 'avaliação' : 'avaliações'}</small> ›</button>` : ''}
          <div class="info"><span class="${l.aberta ? 'aberto' : 'fechado'}">${l.aberta ? 'Aberto agora' : 'Fechado agora' + (l.abreAs ? ' · abre ' + esc(l.abreAs) : '')}</span>
          <span>${esc(l.horario)}</span>
          ${MESA || TOTEM ? '' : (l.areas.length || l.entregaRaio) ? (varejo ? '<span>Entrega no mesmo dia</span>' : (l.areas.length ? `<span>Entrega a partir de ${brl(menorTaxa)}</span>` : `<span>Entrega por raio até ${String(l.entregaRaio.maxKm).replace('.', ',')} km</span>`)) : '<span>Retirada na loja</span>'}
          ${l.pedidoMinimo && !MESA && !TOTEM ? `<span>Pedido mínimo ${brl(l.pedidoMinimo)}</span>` : ''}
          ${MESA || BALCAO ? '' : `<span class="tempos">${(l.areas.length || l.entregaRaio) && !varejo ? `🛵 Entrega ~${l.tempoEntrega} min${l.limites && l.limites.entrega !== l.limites.fecha ? ' · pedidos até ' + l.limites.entrega : ''}` : ''}${(l.areas.length || l.entregaRaio) && !varejo ? ' &nbsp; ' : ''}🥡 Retirada ~${l.tempoRetirada} min${l.limites && l.limites.retirada !== l.limites.fecha ? ' · até ' + l.limites.retirada : ''}</span>`}
          ${l.endereco && !MESA ? `<a class="end-mapa" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.endereco, l.cidade].filter(Boolean).join(', '))}">📍 ${esc(l.endereco)}</a>` : ''}
          ${l.freteGratisAcima && (l.areas.length || l.entregaRaio) && !MESA ? `<span class="aberto">Frete grátis acima de ${brl(l.freteGratisAcima)}</span>` : ''}
          ${l.agendamento && !MESA ? '<span>Aceita pedido agendado</span>' : ''}
          ${fid ? `<span class="fid-topo">${fid.modo === 'pontos' ? `⭐ Ganhe pontos: 1 a cada ${brl(fid.cada)}; com ${fid.meta} pontos, ${fid.pct}% de desconto` : `⭐ Fidelidade: a cada ${fid.pedidos} pedidos, ${fid.pct}% de desconto`}</span>` : ''}
          ${l.pausaAte ? `<span class="fechado">Pedidos pausados até ${KC.hora(l.pausaAte)}</span>` : ''}</div>
        ${l.agenda && !MESA && !BALCAO ? `<a class="btn-loja" style="margin-top:10px" href="/agenda/${esc(l.slug)}">📅 Agendar horário</a>` : ''}</div></div>${ajudaMesa(l)}</div>
      ${!MESA && !BALCAO && zapOk && V.zap !== false ? `<a class="zap-flutua zap-duvida" target="_blank" rel="noopener" aria-label="Tirar dúvidas no WhatsApp" href="${esc(zapLoja(l, `Olá, ${l.nome}! Tenho uma dúvida sobre o cardápio.`))}">${icone('zap')}<span>Dúvidas?</span></a>` : ''}
      ${MESA && mesaInfo && mesaInfo.chamar ? `<button type="button" class="zap-flutua garcom-flutua" id="abrirMesaHub" aria-label="Chamar o garçom ou pedir a conta">🔔<span>Garçom</span></button>` : ''}
      ${MESA && !(mesaInfo && mesaInfo.chamar) && String(l.whatsapp || '').replace(/\D/g, '').length >= 10 ? `<a class="zap-flutua" target="_blank" rel="noopener" aria-label="Pedir ajuda pelo WhatsApp" href="${esc(zapLoja(l, `Olá! Estou na ${nomeMesa()} e preciso de ajuda.`))}">${icone('zap')}<span>Ajuda</span></a>` : ''}
      ${mercado ? `<div class="mercado-topo conteudo"><label class="busca-vit">${icone('busca')}<input id="buscaVit" type="search" placeholder="Buscar produtos" autocomplete="off" aria-label="Buscar produtos"></label>
          <nav class="cat-bolhas" aria-label="Categorias">${l.categorias.map(c => { const p0 = c.itens.find(i => i.foto) || c.itens[0] || {}; return `<a href="#cat-${esc(c.id)}"><span class="bolha">${p0.foto ? `<img src="${esc(p0.foto)}" alt="" loading="lazy">` : KC.icone(p0.icone || 'sacola')}</span>${esc(c.nome)}</a>`; }).join('')}</nav></div>` : abasHtml()}
      <div class="conteudo">
        ${bn ? `<button type="button" class="banner-promo" id="bannerPromo"><span class="bp-t"><b>${esc(bn.titulo)}</b>${bn.subtitulo ? `<small>${esc(bn.subtitulo)}</small>` : ''}<em>Ver agora ›</em></span>${itemBanner ? `<span class="bp-foto">${foto(itemBanner)}</span>` : `<span class="bp-foto bp-ico">${KC.icone('sacola')}</span>`}</button>` : ''}
        ${htmlSalvos()}
        ${maisPed.length >= 2 ? `<h2 class="cat">🔥 Mais pedidos</h2><div class="destaques mais-pedidos">${maisPed.map((i, n) => cartaoDestaque(i, n ? '' : '<span class="fav">🔥 O favorito!</span>')).join('')}</div>` : ''}
        ${destaques.length ? `<h2 class="cat">Destaques</h2><div class="destaques">${destaques.map(i => cartaoDestaque(i)).join('')}</div>` : ''}
        ${l.categorias.map(c => `<section id="cat-${esc(c.id)}"><h2 class="cat">${esc(c.nome)}${mercado ? ` <small>${c.itens.length} ${c.itens.length === 1 ? 'item' : 'itens'}</small>` : ''}</h2><div class="itens${grade ? ' grade' : ''}${mercado ? ' mercado' : ''}${classico ? ' classico' : ''}">${c.itens.map(i => {
          const indisp = i.indisponivel || !temEstoque(i);
          if (grade) return `<div class="card-g ${indisp ? 'indisp' : ''}" role="button" tabindex="0" data-item="${esc(i.id)}" ${indisp ? 'aria-disabled="true"' : ''}>
            <div class="foto">${foto(i)}${coracaoCard(i.id)}${temDe(i) && !indisp ? `<em class="off-tag">-${pctOff(i)}%</em>` : ''}</div><div class="t"><h3>${esc(i.nome)}</h3>${selosHtml(i)}
            <div class="pn"><span class="preco">${indisp ? 'Esgotado' : precoHtml(i, true)}</span>${notaHtml(i.id)}</div></div></div>`;
          if (classico) return `<button class="item classico ${indisp ? 'indisp' : ''}" data-item="${esc(i.id)}" ${indisp ? 'aria-disabled="true"' : ''}>
            <div class="ct"><h3>${esc(i.nome)}</h3>${selosHtml(i)}${i.desc ? `<p class="ingr">${esc(i.desc)}</p>` : ''}${resumoCartao(i.id)}${notaHtml(i.id) ? `<span class="nota-l">${notaHtml(i.id)}</span>` : ''}</div>
            <span class="preco">${indisp ? 'Esgotado' : precoHtml(i)}</span></button>`;
          return `<button class="item ${indisp ? 'indisp' : ''}" data-item="${esc(i.id)}" ${indisp ? 'aria-disabled="true"' : ''}>
            <div class="foto">${foto(i)}</div>
            <div><h3>${esc(i.nome)}</h3>${selosHtml(i)}<p>${esc(i.desc || '')}</p>${fotosDe(i).length > 1 ? `<small class="qtd-fotos">${fotosDe(i).length} fotos</small>` : ''}${resumoCartao(i.id)}${notaHtml(i.id) ? `<span class="nota-l">${notaHtml(i.id)}</span>` : ''}
            <span class="preco">${indisp ? 'Esgotado no momento' : precoHtml(i)}</span></div></button>`;
        }).join('')}</div></section>`).join('')}
      </div>
      ${KC.rodapeLoja()}
      <div id="barraSacola"></div>`;
    $$('[data-curtir]').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); curtirDoCartao(b); }));
    // Busca da vitrine (modelo Mercado): filtra os produtos pelo nome e pela descrição, sem recarregar.
    const bv = $('#buscaVit');
    if (bv) bv.addEventListener('input', () => {
      const t = bv.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); let achou = 0;
      $$('section[id^="cat-"]').forEach(sec => { let n = 0;
        sec.querySelectorAll('[data-item]').forEach(c => { const it = acharItem(c.dataset.item), txt = `${it?.nome || ''} ${it?.desc || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), ok = !t || txt.includes(t); c.hidden = !ok; if (ok) n++; });
        sec.hidden = !n; achou += n; });
      $('.nada-achado')?.remove();
      if (!achou) $('.busca-vit').insertAdjacentHTML('afterend', `<p class="nada-achado">Nada encontrado para “${esc(bv.value)}”.</p>`);
    });
    $$('[data-rapido]').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); adicionarRapido(acharItem(b.dataset.rapido)); }));
    const vav = $('#verAval'); if (vav) vav.onclick = abrirAvaliacoes;
    const amh = $('#abrirMesaHub'); if (amh) amh.onclick = () => telaMesa();
    const mc = $('#menuCats'); if (mc) mc.onclick = () => KC.janela(`<div class="corpo"><h2>Categorias</h2><div class="menu-cats">${l.categorias.map(c => `<button type="button" data-irCat="${esc(c.id)}"><span>${esc(c.nome)}</span><small>${c.itens.length} ${c.itens.length === 1 ? 'item' : 'itens'} ›</small></button>`).join('')}</div></div>`, (j, fechar) => {
      j.addEventListener('click', e => { const b = e.target.closest('[data-ircat]'); if (!b) return; fechar(); $('#cat-' + CSS.escape(b.dataset.ircat))?.scrollIntoView({ behavior: 'smooth' }); }); });
    $$('.card-g, .destaque').forEach(c => c.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === c) { ev.preventDefault(); c.click(); } }));
    const fp = $('#bannerPromo');
    if (fp) fp.onclick = () => { if (itemBanner && !itemBanner.indisponivel && temEstoque(itemBanner)) abrirItem(itemBanner); else if (bn.alvo.startsWith('cat:')) $('#cat-' + CSS.escape(bn.alvo.slice(4)))?.scrollIntoView({ behavior: 'smooth' }); else $('.abas')?.scrollIntoView({ behavior: 'smooth' }); };
    $$('[data-item]').forEach(b => b.addEventListener('click', () => {
      const it = acharItem(b.dataset.item);
      if (!it || it.indisponivel || !temEstoque(it)) { KC.aviso('Este item está indisponível agora.'); return; }
      abrirItem(it);
    }));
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
    $('#abrirSacola').onclick = TOTEM ? abrirSacolaTotem : BALCAO ? abrirSacolaBalcao : abrirSacola;
  }

  // ---------- Janela do item ----------
  function abrirItem(it) {
    const l = loja;
    const st = { tam: 0, sel: {}, qtd: 1, cor: null, tamV: null, busca: {} };
    const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    (it.grupos || []).forEach(g => { if (l.grupos[g]) st.sel[g] = []; });
    if (it.variacoes) st.cor = it.variacoes.cores.find(c => it.variacoes.tamanhos.some(t => (it.variacoes.estoque[c + '|' + t] || 0) > 0));

    KC.janela(`${galeria(it)}<div class="corpo">${socialLigado() ? '<div class="soc-barra" id="socBarra"></div>' : ''}<h2>${esc(it.nome)}</h2>${selosHtml(it)}<p style="color:#6b6e80;margin:0 0 10px">${esc(it.desc || '')}</p>${temDe(it) ? `<p class="preco-janela">${precoHtml(it)}</p>` : ''}${socialLigado() ? '<div class="soc-coments" id="socComent" hidden></div>' : ''}<div id="opcoes"></div>
      <label class="campo-l" style="margin-top:12px">Alguma observação?<textarea id="obs" rows="2" maxlength="140" placeholder="Ex.: sem cebola, bem passado"></textarea></label></div>
      <div class="pe-janela"><div class="qtd"><button type="button" id="menos" aria-label="Diminuir">−</button><span id="qtd">1</span><button type="button" id="mais" aria-label="Aumentar">+</button></div>
      <button class="btn-loja" id="adicionar"><span>Adicionar</span><span id="valor"></span></button></div>`, (j, fechar) => {
      const irFoto = ligarGaleria(j);
      if (socialLigado()) ligarSocial(it, j);
      const fotoDaCor = () => { const f = it.variacoes && it.variacoes.fotoDaCor && it.variacoes.fotoDaCor[st.cor]; const n = f ? fotosDe(it).indexOf(f) : -1; if (n >= 0) irFoto(n + (it.video ? 1 : 0)); };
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
          const busca = semAcento(st.busca[g]);
          h += `<div class="grupo"><h4><span>${esc(G.nome)}${G.min ? `<span class="obrig ${ok ? 'ok' : ''}">Obrigatório</span>` : ''}</span><small class="cont-op ${ok ? 'ok' : ''}">${n}/${G.max}${G.min ? '' : ' · opcional'}</small></h4>
            ${G.fracao && G.max > 1 ? `<p class="nota-grupo">Escolha até ${G.max} sabores. ${G.cobranca === 'media' ? 'O valor final é a média dos sabores escolhidos.' : G.cobranca === 'maior' ? 'O valor final é o do sabor mais caro.' : 'O valor é a soma dos sabores.'}</p>` : ''}
            ${G.opcoes.length > 8 ? `<input type="search" class="busca-op" data-busca="${esc(g)}" placeholder="Buscar ${G.fracao ? 'sabor' : 'opção'}…" value="${esc(st.busca[g] || '')}" aria-label="Buscar em ${esc(G.nome)}">` : ''}
            ${G.opcoes.map((o, k) => {
              const marcado = st.sel[g].includes(k), cheio = !marcado && n >= G.max && G.max > 1, some = busca && !marcado && !semAcento(o.nome + ' ' + (o.desc || '')).includes(busca);
              return `<label class="opcao" data-opg="${esc(g)}" data-optxt="${esc(semAcento(o.nome + ' ' + (o.desc || '')))}" ${some ? 'hidden' : ''}><span>${esc(o.nome)}${o.preco ? ` <b>${G.fracao && G.cobranca !== 'soma' ? '' : '+ '}${brl(o.preco)}</b>` : ''}${o.desc ? `<small class="op-desc">${esc(o.desc)}</small>` : ''}</span>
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
      // Busca dentro do grupo (muitos sabores): filtra sem redesenhar, para não perder o que está digitando.
      j.addEventListener('input', e => {
        const b = e.target.closest('[data-busca]'); if (!b) return;
        const g = b.dataset.busca, t = semAcento(b.value); st.busca[g] = b.value;
        $$(`[data-opg="${CSS.escape(g)}"]`, j).forEach(lb => { lb.hidden = !!t && !lb.querySelector('input').checked && !lb.dataset.optxt.includes(t); });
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
        kz.festa();
      };
      desenhar();
    });
  }

  // ---------- Barra social do produto (como no Instagram) ----------
  function ligarSocial(it, j) {
    const x = soc(it.id), barra = $('#socBarra', j), area = $('#socComent', j);
    if (!vistosSessao.has(it.id)) { vistosSessao.add(it.id); posSocial(it.id, 'evento', { tipo: 'visto' }).catch(() => {}); }
    const desenhar = () => {
      barra.innerHTML = `<button type="button" class="soc-bt ${x.curtiu ? 'on' : ''}" id="socCurtir" aria-pressed="${x.curtiu}" aria-label="${x.curtiu ? 'Descurtir' : 'Curtir'}">${KC.icone('coracao', x.curtiu ? 'cheio' : '')}<span>${x.curtidas ? contar(x.curtidas) : ''}</span></button>
        ${loja.social.comentarios ? `<button type="button" class="soc-bt" id="socComentar" aria-label="Comentários">${KC.icone('balao')}<span>${x.comentarios ? contar(x.comentarios) : ''}</span></button>` : ''}
        <button type="button" class="soc-bt" id="socCompart" aria-label="Compartilhar">${KC.icone('repost')}</button>
        <button type="button" class="soc-bt" id="socEnviar" aria-label="Enviar para um amigo no WhatsApp">${KC.icone('aviao')}</button>
        <span class="espaco"></span>
        <button type="button" class="soc-bt ${x.salvou ? 'on-salvo' : ''}" id="socSalvar" aria-pressed="${x.salvou}" aria-label="${x.salvou ? 'Tirar dos salvos' : 'Salvar para depois'}">${KC.icone('salvar', x.salvou ? 'cheio' : '')}</button>`;
    };
    const curtir = async (forcar) => {
      const valor = forcar ?? !x.curtiu; if (valor === x.curtiu) return;
      x.curtiu = valor; x.curtidas += valor ? 1 : -1; desenhar(); vitrineAtualizar();
      try { const r = await posSocial(it.id, 'curtir', { valor }); x.curtidas = r.total; desenhar(); vitrineAtualizar(); }
      catch (e) { x.curtiu = !valor; x.curtidas += valor ? -1 : 1; desenhar(); KC.mostrarErro(e); }
    };
    const salvar = async () => {
      const valor = !x.salvou; x.salvou = valor; desenhar();
      try { await posSocial(it.id, 'salvar', { valor }); KC.aviso(valor ? 'Salvo! Ele aparece em "Salvos por você" na loja.' : 'Tirado dos salvos.'); atualizarSalvos(); }
      catch (e) { x.salvou = !valor; desenhar(); KC.mostrarErro(e); }
    };
    const texto = `Olha que demais: ${it.nome} na ${loja.nome}`;
    const compartilhar = async () => {
      const url = linkItem(it);
      if (navigator.share) { try { await navigator.share({ title: it.nome, text: texto, url }); posSocial(it.id, 'evento', { tipo: 'compartilhado', canal: 'sistema' }).catch(() => {}); } catch { /* cancelou */ } return; }
      try { await navigator.clipboard.writeText(url); KC.aviso('Link do produto copiado. É só colar para quem quiser.'); posSocial(it.id, 'evento', { tipo: 'compartilhado', canal: 'copiar' }).catch(() => {}); }
      catch { KC.aviso(url, 6000); }
    };
    const enviar = () => {
      window.open(`https://wa.me/?text=${encodeURIComponent(texto + '\n' + linkItem(it))}`, '_blank', 'noopener');
      posSocial(it.id, 'evento', { tipo: 'enviado', canal: 'whatsapp' }).catch(() => {});
    };
    const abrirComentarios = async () => {
      area.hidden = !area.hidden; if (area.hidden) return;
      area.innerHTML = '<p class="sub">Carregando os comentários…</p>';
      let lista = [];
      try { lista = (await KC.api('GET', `/api/publico/lojas/${slug}/itens/${encodeURIComponent(it.id)}/comentarios?cliente=${encodeURIComponent(aparelho)}`)).comentarios; }
      catch (e) { area.innerHTML = `<p class="sub">${esc(e.message)}</p>`; return; }
      const linha = c => `<div class="soc-c${c.pendente ? ' pend' : ''}"><b>${esc(c.nome)}</b> ${esc(c.texto)}<small>${KC.dataHora(c.criado)}${c.pendente ? ' · aguardando a loja aprovar' : ''}</small>${c.resposta ? `<div class="soc-resp"><b>${esc(loja.nome)}</b> ${esc(c.resposta)}</div>` : ''}</div>`;
      area.innerHTML = `<div class="soc-lista">${lista.map(linha).join('') || '<p class="sub">Seja o primeiro a comentar.</p>'}</div>
        <form class="soc-form" id="socForm"><input id="socNome" maxlength="40" placeholder="Seu nome" value="${esc((cliente.nome || '').split(' ')[0])}" autocomplete="given-name">
        <input id="socTexto" maxlength="280" placeholder="Escreva um comentário…" autocomplete="off"><button class="btn-loja" type="submit">Publicar</button></form>
        <small class="sub">Sem links nem telefone. Para falar com a loja, use o WhatsApp.${loja.social.moderar ? ' O comentário aparece depois que a loja aprovar.' : ''}</small>`;
      $('#socForm', j).onsubmit = KC.tentar(async e => {
        e.preventDefault();
        const r = await posSocial(it.id, 'comentarios', { nome: $('#socNome', j).value.trim(), texto: $('#socTexto', j).value.trim() });
        if (r.situacao === 'publicado') { x.comentarios++; desenhar(); vitrineAtualizar(); }
        $('#socTexto', j).value = '';
        $('.soc-lista', j).insertAdjacentHTML('afterbegin', linha(r.comentario)); $('.soc-lista .sub', j)?.remove();
        KC.aviso(r.situacao === 'publicado' ? 'Comentário publicado. Obrigado!' : 'Recebido! Ele aparece depois que a loja aprovar.');
      });
    };
    barra.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'socCurtir') curtir(); if (b.id === 'socSalvar') salvar(); if (b.id === 'socCompart') compartilhar(); if (b.id === 'socEnviar') enviar(); if (b.id === 'socComentar') abrirComentarios(); });
    // Toque duplo na foto curte, com o coração animado.
    const fotoBox = $('.galeria, .foto-g', j);
    if (fotoBox) fotoBox.addEventListener('dblclick', () => { curtir(true); const c = document.createElement('div'); c.className = 'soc-pop'; c.innerHTML = KC.icone('coracao', 'cheio'); fotoBox.append(c); setTimeout(() => c.remove(), 900); });
    desenhar();
  }
  // Os contadores dos cartões e a linha "Salvos por você" acompanham o que o cliente faz no produto.
  const htmlSalvos = () => { const salvos = socialLigado() ? loja.categorias.flatMap(c => c.itens).filter(i => social.itens[i.id]?.salvou) : [];
    return salvos.length ? `<div id="blocoSalvos"><h2 class="cat">${KC.icone('salvar', 'ic-cat')} Salvos por você</h2><div class="destaques" id="salvos">${salvos.map(i => cartaoDestaque(i)).join('')}</div></div>` : '<div id="blocoSalvos"></div>'; };
  function atualizarSalvos() {
    const b = $('#blocoSalvos'); if (!b) return;
    b.outerHTML = htmlSalvos();
    $$('#salvos [data-rapido]').forEach(x => x.addEventListener('click', ev => { ev.stopPropagation(); adicionarRapido(acharItem(x.dataset.rapido)); }));
    $$('#salvos [data-item]').forEach(x => x.addEventListener('click', () => { const it = acharItem(x.dataset.item); if (it && !it.indisponivel && temEstoque(it)) abrirItem(it); else KC.aviso('Este item está indisponível agora.'); }));
  }
  const vitrineAtualizar = () => { $$('[data-curtir]').forEach(b => { const x = social.itens[b.dataset.curtir] || {}; b.classList.toggle('on', !!x.curtiu); b.setAttribute('aria-pressed', !!x.curtiu); b.innerHTML = KC.icone('coracao', x.curtiu ? 'cheio' : ''); });
    $$('[data-item].item').forEach(b => { const v = b.querySelector('.soc-mini'), n = resumoCartao(b.dataset.item), alvo = b.querySelector('div:not(.foto)');
    if (v) v.outerHTML = n || ''; else if (n && alvo) alvo.querySelector('.preco')?.insertAdjacentHTML('beforebegin', n); }); };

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
    const st = { tipo: (l.areas.length || l.entregaRaio) ? 'entrega' : 'retirada', bairro: l.areas.some(a => a.bairro === cliente.bairro) ? cliente.bairro : '', fora: false, pag: (l.pagamentos || ['Pix'])[0], cupom: null, end: cliente.end || '', enviando: false,
      agendar: !l.aberta && l.agendamento, dia: '', hora: '', fid: null, obs: '', cpf: cliente.cpf || '', notaCpf: !!cliente.cpf, troco: '' };
    if (cupomLink && l.temCupom) st.cupom = cupomLink;
    // Próximos dias para agendar (no horário do aparelho do cliente).
    const diasAgenda = Array.from({ length: (l.diasAgenda || 7) + 1 }, (_, n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; })
      .map((d, n) => ({ valor: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, nome: n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) }));
    const agendadoIso = () => st.agendar && st.dia && st.hora ? new Date(`${st.dia}T${st.hora}:00`).toISOString() : '';
    KC.janela(`<div class="corpo"><h2>Sua sacola</h2><div id="lista"></div>
      ${(l.areas.length || l.entregaRaio) ? '<div class="seg"><button type="button" data-tipo="entrega">Entrega</button><button type="button" data-tipo="retirada">Retirar na loja</button></div>' : ''}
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
      <div id="fidelidade"></div><div id="cashback"></div>
      ${l.temCupom ? `<div class="linha" style="gap:8px;margin-bottom:10px;flex-wrap:nowrap"><input id="cupom" placeholder="Cupom de desconto" maxlength="20" value="${esc(st.cupom ? st.cupom.codigo : '')}" style="flex:1;min-width:0;border:1px solid #d6d7e0;border-radius:10px;padding:10px 12px"><button type="button" class="btn-loja btn-sec" id="aplicar">Aplicar</button></div>` : ''}
      <div id="resumo"></div><div id="alertas"></div></div>
      <div class="pe-janela"><button class="btn-loja" id="finalizar"><span>Fazer pedido</span><span id="totalF"></span></button></div>`, (j, fechar) => {
      const calc = () => {
        const sub = totalSacola();
        const gratis = l.freteGratisAcima && sub >= l.freteGratisAcima;
        const taxa = st.tipo === 'entrega' && !gratis ? (st.bairro ? (l.areas.find(a => a.bairro === st.bairro) || { taxa: 0 }).taxa : st.raio ? st.raio.taxa : 0) : 0;
        const cupomOk = st.cupom && !(st.cupom.minimo && sub < st.cupom.minimo);
        let desc = !cupomOk ? 0 : st.cupom.tipo === 'pct' ? Math.round(sub * st.cupom.valor / 100) : st.cupom.tipo === 'frete' ? taxa : st.cupom.tipo === 'valor' ? Math.min(st.cupom.valor, sub) : 0;
        const descFid = st.fid && st.fid.ativo && st.fid.selos >= st.fid.meta ? Math.round(sub * st.fid.pct / 100) : 0;
        desc = Math.min(desc + descFid, sub + taxa);
        const cash = st.usaCash && st.cash && st.cash.saldo > 0 ? Math.max(0, Math.min(st.cash.saldo, Math.round(sub * st.cash.maxUso / 100), sub + taxa - desc)) : 0;
        desc += cash;
        return { sub, taxa, desc, descFid, cash, gratis, total: sub + taxa - desc };
      };
      const desenhar = () => {
        $('#lista', j).innerHTML = sacola.length ? sacola.map((s, n) => `<div class="resumo" style="align-items:flex-start;border-bottom:1px dashed #ececf2;padding:8px 0">
          <span><b>${s.qtd}× ${esc(s.nome)}</b><br><small style="color:#6b6e80">${esc(s.detalhe)}</small></span>
          <span style="text-align:right;white-space:nowrap">${brl(s.total)}<br><button type="button" data-tirar="${n}" style="border:0;background:none;color:#c0263f;font-size:13px;padding:4px 0">Remover</button></span></div>`).join('') : '<p>Sua sacola está vazia.</p>';
        $$('[data-tipo]', j).forEach(b => b.classList.toggle('sel', b.dataset.tipo === st.tipo));
        $('#endereco', j).innerHTML = st.tipo === 'entrega' ? `
          <label class="campo-l">Bairro<select id="bairro"><option value="">Escolha o bairro</option>${l.areas.map((a, n) => `<option ${a.bairro === st.bairro ? 'selected' : ''} value="${n}">${esc(a.bairro)} · ${brl(a.taxa)} · ${esc(a.tempo)}</option>`).join('')}<option value="fora" ${st.fora ? 'selected' : ''}>Meu bairro não está na lista</option></select></label>
          ${l.entregaRaio ? `<div class="campo-l"><button type="button" class="btn" id="usarLocal">📍 Usar minha localização (entrega por raio, até ${String(l.entregaRaio.maxKm).replace('.', ',')} km)</button>${st.raio ? `<div class="sub" style="margin:6px 0 0">Você está a <b>${String(st.raio.km).replace('.', ',')} km</b> da loja · taxa <b>${brl(st.raio.taxa)}</b> · ${esc(l.entregaRaio.tempo)}</div>` : ''}${st.raioErro ? `<div class="alerta">${esc(st.raioErro)}</div>` : ''}</div>` : ''}
          ${st.fora ? '<div class="alerta">Ainda não entregamos no seu bairro. Você pode escolher <b>Retirar na loja</b>.</div>' : ''}
          <label class="campo-l">Endereço (rua, número e referência)<input id="end" autocomplete="street-address" maxlength="160" value="${esc(st.end)}"></label>
          ${(cliente.enderecos || []).length > 1 ? `<div class="end-salvos">${cliente.enderecos.map((e, n) => `<button type="button" class="chip ${e.end === st.end ? 'sel' : ''}" data-endsalvo="${n}">${esc(e.end.slice(0, 28))}${e.bairro ? ' · ' + esc(e.bairro) : ''}</button>`).join('')}</div>` : ''}
          ${'geolocation' in navigator ? `<button type="button" class="btn-loja btn-sec loc-bt ${st.local ? 'ok' : ''}" id="minhaLoc">${st.local ? '✓ Localização marcada: você vai ver a moto chegando' : '📍 Usar minha localização (para acompanhar a moto ao vivo)'}</button>` : ''}` :
          `<div class="alerta" style="background:#eef6ff;color:#1d4e89">Retire em ${esc(l.nome)} · ${esc(l.cidade)}. Avisamos no WhatsApp quando estiver pronto.</div>`;
        const c = calc();
        $('#resumo', j).innerHTML = `<div class="resumo"><span>Produtos</span><span>${brl(c.sub)}</span></div>
          <div class="resumo"><span>Taxa de entrega</span><span>${st.tipo === 'retirada' || c.gratis ? 'Grátis' : st.bairro || st.raio ? brl(c.taxa) : 'escolha o bairro'}</span></div>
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
        const ck = st.cash;
        const cashEl = $('#cashback', j);
        if (cashEl) cashEl.innerHTML = ck && ck.ativo && ck.saldo > 0 ? `<label class="chave" style="background:#ecfdf3;border-radius:12px;padding:10px 12px;display:flex;gap:8px;align-items:center"><input type="checkbox" id="usaCash" ${st.usaCash ? 'checked' : ''}><span>💚 Usar meu cashback: <b>${brl(ck.saldo)}</b> (até ${ck.maxUso}% dos produtos)${c.cash ? ` · <b>− ${brl(c.cash)}</b> neste pedido` : ''}</span></label>` : ck && ck.ativo ? `<div class="sub" style="margin:0 0 8px">💚 Cashback: você ganha ${ck.pct}% de volta quando o pedido for concluído.</div>` : '';
        const uc = $('#usaCash', j); if (uc) uc.onchange = () => { st.usaCash = uc.checked; desenhar(); };
        const f = st.fid;
        $('#fidelidade', j).innerHTML = !f || !f.ativo ? '' : f.modo === 'pontos'
          ? `<div class="alerta fid-pontos" style="background:#fff7e0;color:#7a5200">${f.selos >= f.meta ? `<b>Parabéns!</b> Você juntou ${f.meta} pontos e ganhou ${f.pct}% de desconto neste pedido.` : `⭐ Você tem <b>${f.selos} de ${f.meta}</b> pontos. Faltam <b>${f.meta - f.selos}</b> para ganhar ${f.pct}% de desconto.`}
            <div class="barra-fid"><i style="width:${Math.min(100, Math.round(f.selos / f.meta * 100))}%"></i></div><small>Este pedido vale +${Math.floor(c.sub / (f.cada || 1000))} pontos quando for concluído (1 ponto a cada ${brl(f.cada || 1000)}).</small></div>`
          : `<div class="alerta" style="background:#fff7e0;color:#7a5200">${f.selos >= f.meta ? `<b>Parabéns!</b> Você completou ${f.meta} pedidos e ganhou ${f.pct}% de desconto neste pedido.` : `Fidelidade: você tem <b>${f.selos} de ${f.meta}</b> pedidos. No pedido seguinte ao ${f.meta}º ganha ${f.pct}% de desconto.`}</div>`;
        if (l.pedidoMinimo && c.sub < l.pedidoMinimo) falta.push(`Pedido mínimo de ${brl(l.pedidoMinimo)}. Adicione mais itens.`);
        $('#alertas', j).innerHTML = falta.map(f => `<div class="alerta">${esc(f)}</div>`).join('');
        $('#finalizar', j).disabled = !sacola.length || falta.length > 0 || st.enviando;
        $('#finalizar span', j).textContent = st.enviando ? 'Enviando…' : 'Fazer pedido';
        $('#campoTroco', j).classList.toggle('oculto', st.pag !== 'Dinheiro');
        $('#pag', j).value = st.pag;
        const ul = $('#usarLocal', j);
        if (ul) ul.onclick = () => {
          if (!navigator.geolocation) { st.raioErro = 'Seu aparelho não deixa pegar a localização. Escolha o bairro da lista.'; desenhar(); return; }
          ul.disabled = true; ul.textContent = 'Buscando sua localização…';
          navigator.geolocation.getCurrentPosition(async pos => {
            try { const r = await KC.api('POST', `/api/publico/lojas/${slug}/raio`, { lat: pos.coords.latitude, lng: pos.coords.longitude }); st.raio = { ...r, lat: pos.coords.latitude, lng: pos.coords.longitude }; st.raioErro = ''; st.bairro = ''; st.fora = false; }
            catch (err) { st.raio = null; st.raioErro = err.message || 'Não consegui calcular a entrega.'; }
            desenhar();
          }, () => { st.raioErro = 'Não consegui pegar a localização. Permita no navegador ou escolha o bairro da lista.'; st.raio = null; desenhar(); }, { enableHighAccuracy: true, timeout: 12000 });
        };
        const sel = $('#bairro', j);
        if (sel) sel.onchange = () => { st.raio = null; st.raioErro = ''; st.fora = sel.value === 'fora'; st.bairro = st.fora || sel.value === '' ? '' : l.areas[+sel.value].bairro; desenhar(); };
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
      const buscarCash = async () => {
        const z = $('#zap', j).value.replace(/\D/g, '');
        if (!l.cashback || z.length < 10) return;
        try { st.cash = await KC.api('GET', `/api/publico/lojas/${slug}/cashback?whatsapp=${z}`); desenhar(); } catch { /* sem cashback agora */ }
      };
      $('#zap', j).addEventListener('change', buscarCash);
      $('#zap', j).addEventListener('change', buscarSelos);
      if ((cliente.zap || '').length >= 10) { buscarSelos(); buscarCash(); }
      j.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tipo) { st.tipo = b.dataset.tipo; desenhar(); }
        if (b.dataset.endsalvo) { const e = cliente.enderecos[+b.dataset.endsalvo]; st.end = e.end; if (l.areas.some(a => a.bairro === e.bairro)) st.bairro = e.bairro; desenhar(); }
        if (b.id === 'minhaLoc') { b.disabled = true; b.textContent = 'Pegando sua localização…';
          navigator.geolocation.getCurrentPosition(pos => { st.local = { lat: pos.coords.latitude, lng: pos.coords.longitude }; desenhar(); KC.aviso('Localização marcada. Confira o endereço com número.'); },
            () => { st.local = null; desenhar(); KC.aviso('Não foi possível pegar a localização. O pedido segue normal pelo endereço.'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }); }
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
        if (st.tipo === 'entrega' && !st.bairro && !st.raio) { KC.aviso(l.entregaRaio ? 'Escolha o bairro ou use a sua localização.' : 'Escolha o bairro da entrega.'); return; }
        if (st.tipo === 'entrega' && st.end.trim().length < 5) { KC.aviso('Informe o endereço com número.'); $('#end', j).focus(); return; }
        if (nome.length < 2) { KC.aviso('Informe seu nome.'); $('#nome', j).focus(); return; }
        if (zap.length < 10) { KC.aviso('Informe o WhatsApp com DDD.'); $('#zap', j).focus(); return; }
        if (st.notaCpf && st.cpf.replace(/\D/g, '').length < 11) { KC.aviso('Informe o CPF ou CNPJ da nota, ou desmarque a opção.'); $('#cpf', j).focus(); return; }
        if (st.notaCpf && !KC.documentoValido(st.cpf)) { KC.aviso('CPF ou CNPJ da nota com dígitos inválidos. Confira o número ou desmarque a opção.'); $('#cpf', j).focus(); return; }
        cliente = { ...cliente, nome, zap, end: st.end, bairro: st.bairro, cpf: st.notaCpf ? st.cpf : '' };
        try { localStorage.setItem('2kclick.cliente', JSON.stringify(cliente)); } catch { /* ignora */ }
        st.enviando = true; desenhar();
        try {
          const r = await KC.api('POST', `/api/publico/lojas/${slug}/pedidos`, { itens: sacola.map(s => s.escolha), tipo: st.tipo, bairro: st.bairro, lat: st.raio && !st.bairro ? st.raio.lat : undefined, lng: st.raio && !st.bairro ? st.raio.lng : undefined,
            endereco: st.end, nome, whatsapp: zap, pagamento: st.pag, avisoWhatsapp: $('#avisoZap', j).checked, troco: st.pag === 'Dinheiro' ? st.troco : '', cupom: st.cupom ? st.cupom.codigo : '', usarCashback: !!st.usaCash,
            obs: st.obs, cpf: st.notaCpf ? st.cpf : '', agendado: agendadoIso(), local: st.tipo === 'entrega' && st.local ? st.local : undefined });
          guardarMeuPedido({ slug, token: r.token, numero: r.numero, criado: new Date().toISOString(), itens: sacola.map(x => ({ ...x.escolha, nome: x.nome })) });
          cliente = { ...cliente, enderecos: [{ bairro: st.bairro, end: st.end }, ...(cliente.enderecos || []).filter(e => e.end !== st.end)].filter(e => e.end).slice(0, 5) };
          try { localStorage.setItem('2kclick.cliente', JSON.stringify(cliente)); } catch { /* ignora */ }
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
  // ---------- Acompanhamento animado e rastreio ao vivo ----------
  let pedidoAtual = null, relogioRastreio = null;
  const mapaRua = () => `<svg class="rs-ruas" viewBox="0 0 320 170" preserveAspectRatio="none" aria-hidden="true"><rect width="320" height="170" fill="#eef0f5"/>
    <g stroke="#fff" stroke-width="9" fill="none"><path d="M0 40h320M0 112h320M58 0v170M150 0v170M248 0v170"/><path d="M0 160 L120 0M200 170 L320 60" stroke-width="6"/></g>
    <g fill="#dfe6d8"><rect x="66" y="50" width="76" height="54" rx="6"/><rect x="258" y="120" width="56" height="44" rx="6"/></g><g fill="#d6e4f2"><rect x="160" y="2" width="80" height="32" rx="6"/></g></svg>`;
  const ROTA = 'M34 138 C 70 138, 64 112, 104 112 S 150 78, 168 70 S 230 44, 288 34';
  function heroPedido(p) {
    if (p.status === 'cancelado') return '';
    const prev = p.previsao ? KC.hora(p.previsao) : '';
    if (p.status === 'novo') return `<div class="hero-ped"><div class="hp-busca">${mapaRua()}<span class="hp-lupa"></span></div><b>Enviando o pedido para a loja…</b><small>Avisamos assim que ela aceitar.</small></div>`;
    if (p.status === 'preparo') return `<div class="hero-ped"><div class="hp-prep"><img src="assets/mascote.png" alt=""><i></i><i></i><i></i></div><b>Preparando o seu pedido</b><small>${prev ? (p.tipo === 'entrega' ? 'Previsão de entrega até ' : 'Previsão até ') + prev : 'Já já fica pronto.'}</small></div>`;
    if (p.status === 'pronto') return `<div class="hero-ped"><div class="hp-prep pronto"><img src="assets/mascote.png" alt=""></div><b>${p.tipo === 'mesa' ? 'Pronto! Indo até você' : 'Pronto para retirar!'}</b></div>`;
    if (p.status === 'entregue') return `<div class="hero-ped"><div class="hp-fim"><img src="assets/mascote.png" alt=""><span>✓</span>${'<i></i>'.repeat(10)}</div><b>${p.tipo === 'entrega' ? 'Pedido entregue. Bom apetite!' : p.tipo === 'mesa' ? 'Servido. Bom apetite!' : 'Retirado. Bom apetite!'}</b></div>`;
    if (p.status === 'saiu' && p.tipo === 'entrega') return `<div class="rastreio" id="rastreio"><div class="rs-mapa">${mapaRua()}
        <svg class="rs-rota" viewBox="0 0 320 170" preserveAspectRatio="none" aria-hidden="true"><path id="rsRota" d="${ROTA}" fill="none" stroke="#c9cbe0" stroke-width="4" stroke-dasharray="2 7" stroke-linecap="round"/><path id="rsFeito" d="${ROTA}" fill="none" stroke="var(--cor1)" stroke-width="4.5" stroke-linecap="round"/></svg>
        <span class="rs-pino loja" style="left:${34 / 3.2}%;top:${138 / 1.7}%">${icone('loja')}</span><span class="rs-pino casa" style="left:${288 / 3.2}%;top:${34 / 1.7}%">⌂</span>
        <div class="rs-moto anda" id="rsMoto">${KC.motoRobo()}</div></div>
      <div class="rs-info"><div><b id="rsEta"></b><small id="rsSub"></small></div><a class="btn-loja btn-sec" id="rsMapa" target="_blank" rel="noopener" hidden>Ver no mapa</a></div>
      <div class="rs-barra"><i id="rsProg"></i></div>
      <div class="rs-ent"><span class="rs-av">${esc((p.entregador || 'M')[0])}</span><span><b>${p.entregador ? esc(p.entregador) : 'Seu entregador'}</b><small>está levando o seu pedido</small></span></div></div>`;
    return '';
  }
  // Atualiza a moto, o tempo, a distância e a barra sem redesenhar a tela (chega a posição a cada ~8 s).
  function ligarRastreio(p) {
    pedidoAtual = p; clearInterval(relogioRastreio);
    if (!$('#rastreio')) return;
    const r = p.rastreio || {}, agora = Date.now();
    const ini = Date.parse(r.inicioEm || p.criado), fim = Date.parse(p.previsao || '') || ini + 30 * 60000;
    const prog = r.progresso ?? Math.max(0.05, Math.min(0.95, (agora - ini) / Math.max(60000, fim - ini)));
    const rota = $('#rsRota'), feito = $('#rsFeito'), len = rota.getTotalLength(), pt = rota.getPointAtLength(prog * len);
    feito.style.strokeDasharray = `${prog * len} ${len}`;
    const moto = $('#rsMoto'); moto.style.left = (pt.x / 3.2) + '%'; moto.style.top = (pt.y / 1.7) + '%';
    $('#rsProg').style.width = Math.round(prog * 100) + '%';
    const seg = r.em ? Math.round((agora - Date.parse(r.em)) / 1000) : null;
    $('#rsEta').textContent = r.chegou ? 'Chegando! O entregador está aí perto' : r.minutos != null ? `Chega em ~${r.minutos} min` : p.previsao ? `Previsão até ${KC.hora(p.previsao)}` : 'Saiu para entrega';
    $('#rsSub').textContent = r.aguardando || !r.em ? 'O mapa ao vivo aparece quando o entregador ligar a localização.'
      : `${r.km != null ? `a ${String(r.km).replace('.', ',')} km · ` : ''}${seg < 20 ? 'atualizado agora' : seg < 180 ? `atualizado há ${seg} s` : `sem sinal há ${Math.round(seg / 60)} min`}`;
    const m = $('#rsMapa'); if (r.lat != null) { m.hidden = false; m.href = `https://www.google.com/maps?q=${r.lat},${r.lng}`; }
    relogioRastreio = setInterval(() => { if ($('#rastreio')) ligarRastreio(pedidoAtual); else clearInterval(relogioRastreio); }, 15000);
  }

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
      ${heroPedido(p)}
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
          ${p.tipo === 'entrega' ? `<b style="font-size:14px">E a entrega? <small style="font-weight:400;color:#6b6e80">(opcional)</small></b><div class="estrelas">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-notae="${n}" aria-label="Entrega: ${n} estrela(s)">★</button>`).join('')}</div>` : ''}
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
    let nota = 0, notaE = 0;
    $$('[data-nota]').forEach(b => b.onclick = () => { nota = +b.dataset.nota; $$('[data-nota]').forEach(x => x.classList.toggle('sel', +x.dataset.nota <= nota)); $('#enviarNota').disabled = false; });
    $$('[data-notae]').forEach(b => b.onclick = () => { notaE = +b.dataset.notae; $$('[data-notae]').forEach(x => x.classList.toggle('sel', +x.dataset.notae <= notaE)); });
    const en = $('#enviarNota');
    if (en) en.onclick = KC.tentar(async () => { en.disabled = true; await KC.api('POST', `/api/publico/pedidos/${encodeURIComponent(token)}/avaliacao`, { nota, notaEntrega: notaE || undefined, comentario: $('#comentario').value }); KC.aviso('Obrigado pela avaliação!'); acompanhar(token); });
    // Pedir de novo: põe na sacola as mesmas escolhas; o preço é conferido de novo ao finalizar.
    const pn = $('#pedirDeNovo');
    if (pn) pn.onclick = () => {
      const chave = '2kclick.sacola.' + p.loja.slug;
      try { localStorage.setItem(chave, JSON.stringify(p.itens.filter(i => i.escolha).map(i => ({ escolha: i.escolha, nome: i.nome, qtd: i.qtd, total: i.total, detalhe: i.detalhe })))); } catch { /* ignora */ }
      location.href = `/loja/${p.loja.slug}?sacola=1`;
    };
    ligarRastreio(p); barraApp();
    if (!fonte && !['entregue', 'cancelado'].includes(p.status)) {
      fonte = new EventSource(`/api/publico/pedidos/${encodeURIComponent(token)}/eventos`);
      fonte.addEventListener('status', () => acompanhar(token));
      fonte.addEventListener('posicao', ev => { try { pedidoAtual.rastreio = JSON.parse(ev.data); ligarRastreio(pedidoAtual); } catch { /* ignora */ } });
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
    await Promise.all([carregarSocial(), cupomLink ? null : carregarCupomLink()]);
    if (mostrar) vitrine();
    barraApp(); ofertaInstalar(); kzinho();
  }

  // ---------- Avaliações da loja: nota do pedido e da entrega, comentários e respostas ----------
  const estrelas = n => `<span class="estr">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
  function abrirAvaliacoes() {
    KC.janela(`<div class="corpo"><h2>Avaliações · ${esc(loja.nome)}</h2><div id="avCorpo"><p class="sub">Carregando…</p></div></div>`, async j => {
      let pag = 0;
      const linha = a => `<div class="av-card"><div class="av-top"><b>${esc(a.nome)}</b><small>${a.data ? new Date(a.data).toLocaleDateString('pt-BR') : ''}</small></div>
        <div class="av-notas">${estrelas(a.nota)}${a.notaEntrega ? `<small>Entrega ${estrelas(a.notaEntrega)}</small>` : ''}</div>
        ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ''}${a.resposta ? `<div class="av-resp"><b>Resposta da loja</b>${esc(a.resposta)}</div>` : ''}</div>`;
      try {
        const d = await KC.api('GET', `/api/publico/lojas/${slug}/avaliacoes`);
        if (!d.ativo) { $('#avCorpo', j).innerHTML = '<p class="sub">Esta loja não mostra as avaliações.</p>'; return; }
        const r = d.resumo, max = Math.max(1, ...Object.values(r.distribuicao));
        $('#avCorpo', j).innerHTML = `<div class="av-resumo"><div class="av-media"><b>${r.media ? String(r.media).replace('.', ',') : '–'}</b>${estrelas(Math.round(r.media || 0))}<small>${r.qtd} ${r.qtd === 1 ? 'avaliação' : 'avaliações'}</small></div>
          <div class="av-dist">${[5, 4, 3, 2, 1].map(k => `<div><span>${k}★</span><i><em style="width:${Math.round(r.distribuicao[k] / max * 100)}%"></em></i><small>${r.distribuicao[k]}</small></div>`).join('')}</div></div>
          <div class="av-chips"><span>🍽️ Pedido <b>★ ${r.media ? String(r.media).replace('.', ',') : '–'}</b></span>${r.entrega ? `<span>🛵 Entrega <b>★ ${String(r.entrega).replace('.', ',')}</b></span>` : ''}</div>
          <div id="avLista">${d.lista.map(linha).join('') || '<p class="sub">Ainda não há comentários.</p>'}</div>${d.mais ? '<button type="button" class="btn-loja btn-sec" id="avMais" style="width:100%">Ver mais</button>' : ''}`;
        const mais = $('#avMais', j);
        if (mais) mais.onclick = KC.tentar(async () => { pag++; const x = await KC.api('GET', `/api/publico/lojas/${slug}/avaliacoes?pagina=${pag}`); $('#avLista', j).insertAdjacentHTML('beforeend', x.lista.map(linha).join('')); if (!x.mais) mais.remove(); });
      } catch (e) { $('#avCorpo', j).innerHTML = `<p class="sub">${esc(e.message)}</p>`; }
    });
  }
  // ---------- Instalar o app da loja (ícone na tela inicial) ----------
  let pedidoInstalar = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedidoInstalar = e; ofertaInstalar(); });
  const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function ofertaInstalar() {
    if (!loja || MESA || BALCAO_ || loja.bloqueada || instalado() || $('#faixaInstalar') || KC.param('pedido')) return;
    let fora = false; try { fora = !!localStorage.getItem('2kclick.semapp.' + slug); } catch { /* ignora */ }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    if (fora || (!pedidoInstalar && !ios)) return;
    document.body.insertAdjacentHTML('beforeend', `<div class="faixa-instalar" id="faixaInstalar"><span class="fi-logo">${logo(loja)}</span><span class="fi-t"><b>Instale o app da ${esc(loja.nome)}</b><small>${pedidoInstalar ? 'Peça com um toque, direto da tela inicial.' : 'Toque em Compartilhar ⬆️ e depois em “Adicionar à Tela de Início”.'}</small></span>
      ${pedidoInstalar ? '<button type="button" class="btn-loja" id="fiOk">Instalar</button>' : '<button type="button" class="btn-loja" data-instalar-app>Ver como</button>'}<button type="button" class="fi-x" id="fiX" aria-label="Agora não">✕</button></div>`);
    $('#fiX').onclick = () => { try { localStorage.setItem('2kclick.semapp.' + slug, '1'); } catch { /* ignora */ } $('#faixaInstalar').remove(); };
    const ok = $('#fiOk'); if (ok) ok.onclick = async () => { pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice.catch(() => ({})); pedidoInstalar = null; $('#faixaInstalar')?.remove(); if (r.outcome === 'accepted') KC.aviso('App instalado! Ele fica na tela inicial do celular.'); };
  }

  // ---------- Tela da mesa (QR Code): chamar o garçom, pedir a conta e ver o cardápio ----------
  let mesaInfo = null, mesaVigia = null;
  async function carregarMesa() { if (!MESA_TOKEN) return null; try { mesaInfo = await KC.api('GET', '/api/publico/mesas/' + encodeURIComponent(MESA_TOKEN)); } catch { mesaInfo = null; } return mesaInfo; }
  const hhmm = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function statusMesa() {
    const m = mesaInfo; if (!m) return '';
    return m.chamados.map(c => c.atendido
      ? `<div class="mh-st ok">✅ ${c.tipo === 'conta' ? 'Conta atendida' : 'O garçom atendeu o seu chamado'} <small>às ${hhmm(c.atendido)}</small></div>`
      : `<div class="mh-st vindo"><span class="mh-pulso"></span><b>${c.tipo === 'conta' ? '🧾 Conta pedida!' : '🙋 Garçom a caminho!'}</b><small>${c.tipo === 'conta' ? `Já vamos trazer${c.pagamento ? ' · ' + esc(c.pagamento) : ''}${c.pessoas > 1 ? ` · dividir em ${c.pessoas}` : ''}` : 'A equipe já foi avisada'} · pedido às ${hhmm(c.criado)}</small></div>`).join('');
  }
  async function telaMesa() {
    if (!mesaInfo) await carregarMesa();
    const m = mesaInfo; if (!m || !m.chamar) return;
    const L = m.loja, zap = String(L.whatsapp || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    $('#mesaHub')?.remove();
    document.body.style.setProperty('--cor1', L.cor1); document.body.style.setProperty('--cor2', L.cor2);
    document.body.insertAdjacentHTML('beforeend', `<div class="mesa-hub" id="mesaHub" role="dialog" aria-label="Atendimento da ${esc(nomeMesa())}"><div class="mh-card">
      <div class="mh-logo">${L.logo ? `<img src="${esc(L.logo)}" alt="">` : esc(KC.iniciais(L.nome))}</div><h1>${esc(L.nome)}</h1><span class="mh-mesa">${esc(nomeMesa())}</span>
      <p class="mh-perg">Como podemos ajudar?</p><div id="mhStatus">${statusMesa()}</div>
      <button type="button" class="mh-principal" data-mh="garcom"><span class="mh-ic">🔔</span><span class="mh-t"><small>AÇÃO PRINCIPAL</small>Chamar garçom</span><span>›</span></button>
      <button type="button" class="mh-op" data-mh="conta"><span class="mh-ic">🧾</span><span class="mh-t">Pedir a conta${m.conta.total ? `<small>${brl(m.conta.total)} até agora</small>` : ''}</span><span>›</span></button>
      <button type="button" class="mh-op" data-mh="cardapio"><span class="mh-ic">📖</span><span class="mh-t">${m.pedir ? 'Ver o cardápio e pedir' : 'Ver o cardápio'}${m.pedir ? '<small>O pedido vai direto para a cozinha</small>' : ''}</span><span>›</span></button>
      <div class="mh-links">${L.instagram ? `<a target="_blank" rel="noopener" href="https://instagram.com/${encodeURIComponent(L.instagram)}">📷 Instagram</a>` : ''}${L.linkGoogle ? `<a target="_blank" rel="noopener" href="${esc(L.linkGoogle)}">⭐ Avaliar no Google</a>` : ''}${zap.length >= 10 ? `<a target="_blank" rel="noopener" href="https://wa.me/55${zap}?text=${encodeURIComponent(`Olá! Estou na ${nomeMesa()}.`)}">💬 WhatsApp</a>` : ''}</div>
      <small class="mh-rod">Atendimento pelo celular · 2Kclick</small></div></div>`);
    const hub = $('#mesaHub');
    const atualizar = async () => { await carregarMesa(); const st = $('#mhStatus'); if (st) st.innerHTML = statusMesa(); vigiar(); };
    const vigiar = () => { clearTimeout(mesaVigia); if ($('#mesaHub') && mesaInfo && mesaInfo.chamados.some(c => !c.atendido)) mesaVigia = setTimeout(atualizar, 6000); };
    hub.addEventListener('click', KC.tentar(async e => {
      const b = e.target.closest('[data-mh]'); if (!b) return;
      if (b.dataset.mh === 'cardapio') { hub.remove(); clearTimeout(mesaVigia); try { sessionStorage.setItem('2kclick.mesahub.' + MESA_TOKEN, 'cardapio'); } catch { /* ignora */ } if (!loja) await carregar(); return; }
      if (b.dataset.mh === 'garcom') {
        b.disabled = true; mesaInfo = await KC.api('POST', `/api/publico/mesas/${encodeURIComponent(MESA_TOKEN)}/chamar`, { tipo: 'garcom' }); b.disabled = false;
        $('#mhStatus').innerHTML = statusMesa(); KC.aviso('Pronto! O garçom já foi chamado.'); kz.falar('Chamei o garçom para você! Já já ele chega. 🙋', 6000); vigiar();
      }
      if (b.dataset.mh === 'conta') pedirConta(atualizar);
    }));
    vigiar();
  }
  function pedirConta(depois) {
    const m = mesaInfo, c = m.conta, st = { pag: '', pessoas: 1 };
    KC.janela(`<div class="corpo"><h2>Pedir a conta · ${esc(nomeMesa())}</h2>
      ${c.itens.length ? `<div class="mh-conta">${c.itens.map(i => `<div class="resumo"><span>${i.qtd}× ${esc(i.nome)}${i.detalhe ? `<br><small style="color:#6b6e80">${esc(i.detalhe)}</small>` : ''}</span><span>${brl(i.total)}</span></div>`).join('')}
        ${c.taxa ? `<div class="resumo"><span>Taxa de serviço</span><span>${brl(c.taxa)}</span></div>` : ''}<div class="resumo total"><span>Total pedido pelo celular</span><span>${brl(c.total)}</span></div>
        <p class="sub" style="font-size:12px">O que foi pedido direto com o garçom entra na conta que ele traz.</p></div>` : '<p class="sub">Os pedidos feitos com o garçom entram na conta que ele traz.</p>'}
      <h4 style="margin:12px 0 6px">Como vai pagar?</h4><div class="chips">${(m.loja.pagamentos || ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro']).map(f => `<button type="button" class="chip" data-pag="${esc(f)}">${esc(f)}</button>`).join('')}</div>
      <h4 style="margin:14px 0 6px">Dividir a conta?</h4><div class="qtd mh-pessoas"><button type="button" id="pMenos" aria-label="Menos pessoas">−</button><span id="pQtd">1</span><button type="button" id="pMais" aria-label="Mais pessoas">+</button></div><small id="pCada" class="sub"></small></div>
      <div class="pe-janela"><button class="btn-loja" id="enviarConta" style="width:100%"><span>Pedir a conta</span></button></div>`, (j, fechar) => {
      const des = () => { $$('[data-pag]', j).forEach(b => b.classList.toggle('sel', b.dataset.pag === st.pag)); $('#pQtd', j).textContent = st.pessoas;
        $('#pCada', j).textContent = st.pessoas > 1 ? (c.total ? `${brl(Math.ceil(c.total / st.pessoas))} para cada um (do que foi pedido pelo celular)` : `Dividir em ${st.pessoas} pessoas`) : ''; };
      j.addEventListener('click', e => { const b = e.target.closest('[data-pag]'); if (b) { st.pag = b.dataset.pag; des(); } });
      $('#pMenos', j).onclick = () => { st.pessoas = Math.max(1, st.pessoas - 1); des(); };
      $('#pMais', j).onclick = () => { st.pessoas = Math.min(30, st.pessoas + 1); des(); };
      $('#enviarConta', j).onclick = KC.tentar(async () => {
        mesaInfo = await KC.api('POST', `/api/publico/mesas/${encodeURIComponent(MESA_TOKEN)}/chamar`, { tipo: 'conta', pagamento: st.pag, pessoas: st.pessoas });
        fechar(); KC.aviso('Conta pedida! Já vamos levar até a sua mesa.'); depois && depois();
      });
      des();
    });
  }

  // ---------- K'zinho: o robô da K'INFOR flutuando na loja, com dicas e um menu de ajuda ----------
  // ---------- K'zinho, o robô mascote da K'INFOR, ajudando o cliente no cardápio ----------
  // Brinca (pirueta, giro, aceno, dancinha), comemora quando um produto chega na sacola, fala em voz alta (com botão para tirar o som),
  // ouve o cliente pelo microfone ("quero uma pizza calabresa"), mostra como usar o cardápio e pode ser minimizado ou escondido.
  const kz = { falar: () => {}, festa: () => {}, ligado: false };
  const kzChave = k => `2kclick.kz${k}.${slug}`;
  const kzLer = (k, p) => { try { const v = localStorage.getItem(kzChave(k)); return v === null ? p : v; } catch { return p; } };
  const kzGravar = (k, v) => { try { localStorage.setItem(kzChave(k), v); } catch { /* sem armazenamento */ } };
  const kzAnima = () => document.documentElement.dataset.animacoes !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Voz do K'zinho: a do próprio aparelho, em português, um pouco mais aguda e animada.
  const kzVoz = {
    pode: 'speechSynthesis' in window,
    ligada: () => kzLer('som', '1') === '1',
    dizer(texto) {
      if (!this.pode || !this.ligada()) return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // o navegador só deixa falar depois do primeiro toque
      const limpo = String(texto).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/K'zinho/g, 'Kazinho').replace(/\s+/g, ' ').trim();
      if (!limpo) return;
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(limpo); u.lang = 'pt-BR'; u.rate = 1.06; u.pitch = 1.45;
        const v = speechSynthesis.getVoices().find(x => /pt[-_]BR/i.test(x.lang)); if (v) u.voice = v;
        speechSynthesis.speak(u);
      } catch { /* aparelho sem voz */ }
    },
    calar() { try { if (this.pode) speechSynthesis.cancel(); } catch { /* ignora */ } }
  };
  const ACOES_KZ = ['kz-pirueta', 'kz-giro', 'kz-aceno', 'kz-danca'];
  function kzinho() {
    // Também na mesa/comanda (QR Code), no balcão e no totem: é onde o cliente pede sozinho e mais precisa de ajuda.
    if (kz.ligado || !loja || loja.bloqueada || (loja.vitrine || {}).robo === false) return;
    try { if (localStorage.getItem('2kclick.semkz.' + slug)) return; } catch { /* segue */ }
    kz.ligado = true;
    const el = document.createElement('div'); el.className = 'kzinho';
    el.innerHTML = `<div class="kz-fala" hidden role="status" aria-live="polite"><span class="kz-txt"></span><span class="kz-bts"></span></div>
      <div class="kz-ctrl"><button type="button" class="kz-som" aria-label="Tirar o som do K'zinho"></button><button type="button" class="kz-min" aria-label="Minimizar o K'zinho">–</button></div>
      <button type="button" class="kz-corpo" aria-label="K'zinho: ajuda para pedir"><img src="assets/mascote.png" alt="" draggable="false"></button>`;
    document.body.append(el);
    const fala = $('.kz-fala', el), txt = $('.kz-txt', el), bts = $('.kz-bts', el), corpo = $('.kz-corpo', el), som = $('.kz-som', el);
    let t, ditas = new Set();
    const pintarSom = () => { const on = kzVoz.ligada(); som.textContent = on ? '🔊' : '🔇'; som.setAttribute('aria-label', on ? "Tirar o som do K'zinho" : "Ligar a voz do K'zinho"); som.hidden = !kzVoz.pode; };
    const minimizado = () => el.classList.contains('kz-mini');
    const acao = nome => { if (!kzAnima() || minimizado()) return; el.classList.remove(...ACOES_KZ, 'kz-pulo'); void el.offsetWidth; el.classList.add(nome || ACOES_KZ[Math.floor(Math.random() * ACOES_KZ.length)]); };
    el.addEventListener('animationend', e => { if (/^kzA/.test(e.animationName)) el.classList.remove(...ACOES_KZ); });
    // falar(texto, tempo, uma-vez, botões [[rótulo, função]])
    kz.falar = (texto, ms = 7000, uma, botoes) => {
      if (uma && ditas.has(uma)) return; if (uma) ditas.add(uma);
      if (minimizado()) { el.classList.add('kz-novidade'); return; }
      txt.textContent = texto; bts.innerHTML = '';
      (botoes || []).forEach(([rot, fn, cls]) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls || ''; b.textContent = rot; b.onclick = e => { e.stopPropagation(); fala.hidden = true; fn(); }; bts.append(b); });
      fala.hidden = false; el.classList.remove('kz-pulo'); void el.offsetWidth; el.classList.add('kz-pulo');
      kzVoz.dizer(texto);
      clearTimeout(t); if (ms) t = setTimeout(() => { fala.hidden = true; }, ms);
    };
    // Comemoração quando um produto chega na sacola.
    const FESTA = ['Chegou! 🎉', 'Oba, tá na sacola! 😋', 'Boa! Mais um na sacola 🛍️', 'Hummm, ótima escolha! ✨'];
    kz.festa = () => { acao('kz-pirueta'); if (!ditas.has('primeiro-item')) kz.falar('Chegou! 🎉 Quando terminar, toque em "Ver sacola" lá embaixo.', 6000, 'primeiro-item'); else kz.falar(FESTA[Math.floor(Math.random() * FESTA.length)], 2600); };
    fala.addEventListener('click', e => { if (!e.target.closest('button')) fala.hidden = true; });
    corpo.addEventListener('click', () => { if (minimizado()) { el.classList.remove('kz-mini', 'kz-novidade'); kzGravar('min', '0'); acao('kz-aceno'); kz.falar('Voltei! 👋 Precisando, é só tocar em mim.', 4000); return; } acao('kz-giro'); ajudaKz(); });
    som.addEventListener('click', () => { const on = !kzVoz.ligada(); kzGravar('som', on ? '1' : '0'); pintarSom(); if (on) kz.falar('Voz ligada! 🔊', 2500); else { kzVoz.calar(); kz.falar('Tudo bem, fico só no balãozinho. 🤫', 3000); } });
    $('.kz-min', el).addEventListener('click', () => { kzVoz.calar(); fala.hidden = true; el.classList.add('kz-mini'); kzGravar('min', '1'); });
    pintarSom();
    if (kzLer('min', '0') === '1') el.classList.add('kz-mini');
    // Brincadeiras de vez em quando (pirueta, giro, aceno, dancinha), sem atrapalhar quem está escolhendo.
    const brincar = () => { setTimeout(() => { if (!$('.fundo-janela') && document.visibilityState === 'visible') acao(); brincar(); }, 14000 + Math.random() * 12000); };
    brincar();
    // Primeira fala conforme a situação da loja e do cliente; na primeira visita oferece mostrar como funciona.
    const l = loja, nome = (cliente.nome || '').split(' ')[0];
    const saudar = () => {
      // Na tela de atendimento da mesa (garçom, conta, cardápio) o K'zinho explica as opções e, ao entrar no cardápio, se apresenta de novo.
      if ($('#mesaHub')) { acao('kz-aceno'); kz.falar(`Oi${nome ? ', ' + nome : ''}! Bem-vindo à ${nomeMesa()} 🍽️ Quer chamar o garçom, pedir a conta ou fazer o pedido pelo cardápio? É só tocar!`, 12000, 'hub');
        const esperar = setInterval(() => { if (!$('#mesaHub')) { clearInterval(esperar); setTimeout(saudar, 700); } }, 600); return; }
      acao('kz-aceno');
      if (KC.param('pedido')) kz.falar(MESA ? `Seu pedido já foi para a cozinha! Eu aviso cada etapa aqui. ${mesaInfo && mesaInfo.chamar ? 'Precisa de algo? Toque em 🔔 Garçom.' : ''} 🍽️` : 'Estou de olho no seu pedido! Esta tela se atualiza sozinha a cada etapa. 🛵', 7000, 'oi');
      else if (MESA && l.aberta) kz.falar(`Oi${nome ? ', ' + nome : ''}! Bem-vindo à ${nomeMesa()} 🍽️ Escolha, ponha na sacola e o pedido vai direto para a cozinha. Quer que eu mostre?`, 14000, 'oi',
        [['Mostrar', () => tourKz(), 'kz-sim'], ['Agora não', () => { kzGravar('tour', '1'); kz.falar(`Beleza! Precisando, toque em mim${mesaInfo && mesaInfo.chamar ? ' ou no 🔔 Garçom' : ''}. 😉`, 4500); }]]);
      else if (TOTEM && l.aberta) kz.falar('Oi! Eu sou o K\'zinho 🤖 Toque na tela para começar o seu pedido. Eu te ajudo até o final, pode até falar comigo! 🎤', 0, 'oi');
      else if (BALCAO_ && l.aberta) kz.falar('Oi! Faça o seu pedido por aqui e pague no caixa. Qualquer dúvida, toque em mim! 🤖', 9000, 'oi');
      else if (!l.aberta) kz.falar(`A ${l.nome} está fechada agora${l.abreAs ? ', abre ' + l.abreAs : ''}. ${l.agendamento ? 'Mas dá para agendar o seu pedido! 📅' : 'Pode olhar o cardápio à vontade. 👀'}`, 9000, 'oi');
      else if (cupomLink) kz.falar(`Oba${nome ? ', ' + nome : ''}! O cupom ${cupomLink.codigo} já está ativado: ${textoCupom(cupomLink)}. 🎟️`, 9000, 'oi');
      else if (kzLer('tour', '') !== '1') kz.falar(`Oi${nome ? ', ' + nome : ''}! Eu sou o K'zinho 🤖 Quer que eu te mostre como pedir?`, 14000, 'oi',
        [['Mostrar', () => tourKz(), 'kz-sim'], ['Agora não', () => { kzGravar('tour', '1'); kz.falar('Beleza! Se precisar, é só tocar em mim. 😉', 4000); }]]);
      else kz.falar(`Oi${nome ? ', ' + nome : ''}! Eu sou o K'zinho 🤖 Quer ajuda para achar algo ou fazer o pedido? É só tocar em mim.`, 8000, 'oi');
    };
    setTimeout(saudar, 1800);
    // Lembrete gentil: itens na sacola e o cliente parado um tempo.
    let parado; const vigiar = () => { clearTimeout(parado); parado = setTimeout(() => { if (sacola.length && !$('.fundo-janela') && !KC.param('pedido')) kz.falar(`Seus ${qtdSacola()} item(ns) estão na sacola (${brl(totalSacola())}). Quando quiser, toque em "Ver sacola". 🛍️`, 8000, 'sacola-parada'); }, 40000); };
    ['scroll', 'click', 'touchstart'].forEach(ev => addEventListener(ev, vigiar, { passive: true })); vigiar();
  }
  // Passeio guiado: o K'zinho mostra cada parte do cardápio, destacando na tela.
  function tourKz() {
    kzGravar('tour', '1');
    const passos = [
      ...(MESA ? [['.faixa-mesa', `Aqui mostra que você está na ${nomeMesa()}: o pedido vai direto para a cozinha, sem precisar chamar ninguém. 🍽️`]] : []),
      ['#buscaVit', 'Aqui você procura qualquer produto pelo nome. 🔎'],
      ['.abas', 'Nestas abas ficam as categorias. Toque para pular direto. 📂'],
      ['.card-g, .item', 'Toque no produto para ver os detalhes, escolher e pôr na sacola. 😋'],
      ['#barraSacola', 'O que você escolher aparece aqui embaixo. Toque em "Ver sacola" para fechar o pedido. 🛍️'],
      ['.barra-app', 'Aqui você acompanha os seus pedidos e o seu perfil. 📦'],
      ['#abrirMesaHub', 'Precisa do garçom ou quer a conta? É só tocar aqui. 🔔'],
      ['.ajuda-mesa .am-zap, .zap-flutua:not(.garcom-flutua)', 'Qualquer dificuldade, fale com a loja pelo WhatsApp por aqui. 📱'],
      ['.kzinho .kz-corpo', 'E eu fico aqui! Toque em mim para ajuda, até falando no microfone. 🎤 Para tirar o som use o 🔊, e para me encolher, o –.']
    ].filter(([s]) => { const e = $(s); return e && e.offsetParent !== null; });
    let n = 0;
    const limpar = () => $$('.kz-destaque').forEach(e => e.classList.remove('kz-destaque'));
    const ir = () => {
      limpar();
      if (n >= passos.length) { kz.falar('Pronto! Agora é com você. Bom apetite! 😋', 5000); return; }
      const [sel, texto] = passos[n], alvo = $(sel);
      alvo.classList.add('kz-destaque'); if (!sel.startsWith('.kzinho')) alvo.scrollIntoView({ behavior: kzAnima() ? 'smooth' : 'auto', block: 'center' });
      n++;
      kz.falar(texto, 0, null, [[n < passos.length ? 'Próximo ›' : 'Entendi!', ir, 'kz-sim'], ['Sair', () => { limpar(); kz.falar('Tudo bem! Estou aqui se precisar. 😉', 3500); }]]);
    };
    ir();
  }
  // Ouvir o cliente: "quero duas coca", "tem açaí?", "minha sacola", "acompanhar pedido".
  const OuvirKz = window.SpeechRecognition || window.webkitSpeechRecognition;
  const NUM_KZ = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
  function entenderKz(frase, itens) {
    const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const f = semAc(frase);
    if (/\b(sacola|carrinho)\b/.test(f)) return { tipo: 'sacola' };
    if (/\b(acompanhar|meu pedido|meus pedidos|status)\b/.test(f)) return { tipo: 'pedidos' };
    if (/\b(garcom|conta|fechar a conta)\b/.test(f)) return { tipo: 'garcom' };
    if (/\b(whats|atendente|falar com a loja|ajuda)\b/.test(f)) return { tipo: 'zap' };
    const qtd = (f.match(/\b(\d{1,2})\b/) || [])[1] || Object.entries(NUM_KZ).find(([p]) => new RegExp(`\\b${p}\\b`).test(f))?.[1] || 1;
    const PARADAS = /\b(quero|queria|gostaria|de|da|do|das|dos|um|uma|uns|umas|dois|duas|tres|quatro|cinco|me|ve|manda|por|favor|tem|voce|vc|o|a|os|as|e|com|pra|para|mais|k?azinho)\b/g;
    const termos = f.replace(/\d+/g, ' ').replace(PARADAS, ' ').split(/\s+/).filter(w => w.length > 1);
    if (!termos.length) return { tipo: 'nada' };
    const pont = itens.map(i => { const nome = semAc(i.nome + ' ' + (i.desc || '')); return [i, termos.reduce((s, w) => s + (nome.includes(w) ? (semAc(i.nome).includes(w) ? 2 : 1) : (w.length > 4 && nome.includes(w.slice(0, -1)) ? 1 : 0)), 0)]; })
      .filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]);
    return { tipo: 'produtos', qtd: Math.min(+qtd, 20), termos: termos.join(' '), itens: pont.slice(0, 8).map(([i]) => i), certeiro: pont.length && (pont.length === 1 || pont[0][1] > pont[1][1]) ? pont[0][0] : null };
  }
  function ajudaKz() {
    const l = loja, maisPed = $('.mais-pedidos') || $('.destaques'), zapOk = String(l.whatsapp || '').replace(/\D/g, '').length >= 10;
    const ops = [
      ['buscar', '🔎', 'Procurar um produto'],
      OuvirKz ? ['ouvir', '🎤', 'Falar o que eu quero'] : null,
      maisPed && !KC.param('pedido') ? ['mais', '🔥', 'Ver o que mais sai'] : null,
      sacola.length ? ['sacola', '🛍️', `Ver minha sacola (${qtdSacola()})`] : null,
      MESA && mesaInfo && mesaInfo.chamar ? ['garcom', '🔔', 'Chamar o garçom ou pedir a conta'] : null,
      TOTEM ? null : ['pedidos', '📦', 'Acompanhar meu pedido'],
      l.fidelidade ? ['pontos', '⭐', l.fidelidade.modo === 'pontos' ? 'Meus pontos' : 'Minha fidelidade'] : null,
      l.notaLoja && (l.vitrine || {}).avaliacoes !== false ? ['aval', '💬', 'O que os clientes dizem'] : null,
      ['tour', '🧭', 'Me mostra como funciona'],
      ['como', '🧾', 'Como faço o pedido?'],
      zapOk && !TOTEM ? ['zap', '📱', MESA ? `Pedir ajuda no WhatsApp (${nomeMesa()})` : 'Falar com a loja no WhatsApp'] : null,
      kzVoz.pode ? ['som', kzVoz.ligada() ? '🔇' : '🔊', kzVoz.ligada() ? 'Tirar a minha voz' : 'Ligar a minha voz'] : null,
      ['minimizar', '➖', "Encolher o K'zinho"],
      TOTEM ? null : ['esconder', '🙈', "Esconder o K'zinho"]
    ].filter(Boolean);
    KC.janela(`<div class="corpo kz-ajuda"><div class="kz-topo"><img src="assets/mascote.png" alt="" class="kz-topo-img"><div><h2>Como posso ajudar?</h2><p class="sub">Sou o K'zinho, o ajudante da ${esc(l.nome)}.</p></div></div>
      <div id="kzOuvindo" class="kz-ouvindo" hidden><span class="kz-onda"><i></i><i></i><i></i><i></i></span><b>Pode falar…</b><small>Ex.: “quero duas coca lata”, “tem açaí?”</small></div>
      <div id="kzBusca" hidden><input type="search" id="kzTxt" placeholder="Ex.: pizza, coca, camiseta…" autocomplete="off"><div id="kzRes"></div></div>
      <div class="kz-ops">${ops.map(o => `<button type="button" data-kz="${o[0]}"><span>${o[1]}</span>${esc(o[2])}</button>`).join('')}</div><div id="kzComo"></div></div>`, (j, fechar) => {
      const itens = l.categorias.flatMap(c => c.itens).filter(i => !i.indisponivel && temEstoque(i));
      const semAc = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const lista = r => r.map(i => `<button type="button" class="kz-item" data-kzitem="${esc(i.id)}"><span class="kz-f">${foto(i)}</span><span>${esc(i.nome)}<small>${precoHtml(i)}</small></span></button>`).join('');
      const achar = () => { const t = semAc($('#kzTxt', j).value.trim()); const r = t ? itens.filter(i => semAc(i.nome + ' ' + (i.desc || '')).includes(t)).slice(0, 8) : [];
        $('#kzRes', j).innerHTML = !t ? '' : r.length ? lista(r) : `<p class="sub">Não achei “${esc($('#kzTxt', j).value)}”. Tente outra palavra${zapOk ? ' ou pergunte à loja no WhatsApp' : ''}.</p>`; };
      let rec = null;
      const ouvir = () => {
        if (rec) { try { rec.stop(); } catch { /* já parou */ } return; }
        kzVoz.calar();
        rec = new OuvirKz(); rec.lang = 'pt-BR'; rec.interimResults = false; rec.maxAlternatives = 1;
        $('#kzOuvindo', j).hidden = false; $('#kzBusca', j).hidden = true;
        rec.onresult = ev => {
          const frase = ev.results[0][0].transcript, r = entenderKz(frase, itens);
          $('#kzOuvindo', j).hidden = true; $('#kzBusca', j).hidden = false; $('#kzTxt', j).value = frase;
          if (r.tipo === 'sacola') { fechar(); $('#abrirSacola')?.click(); return; }
          if (r.tipo === 'pedidos') { fechar(); telaMeusPedidos(); return; }
          if (r.tipo === 'garcom' && MESA && mesaInfo && mesaInfo.chamar) { fechar(); telaMesa(); return; }
          if ((r.tipo === 'zap' || r.tipo === 'garcom') && zapOk && !TOTEM) { fechar(); window.open(zapLoja(l, MESA ? `Olá! Estou na ${nomeMesa()} e preciso de ajuda.` : `Olá, ${l.nome}! Preciso de uma ajuda.`), '_blank', 'noopener'); return; }
          if (r.tipo !== 'produtos' || !r.itens.length) { $('#kzRes', j).innerHTML = `<p class="sub">Ouvi “${esc(frase)}”, mas não achei no cardápio. Tente de novo ou digite.</p>`; kz.falar('Não achei esse, tenta falar de outro jeito? 🤔', 4000); return; }
          const c = r.certeiro;
          if (c && simples(c)) {
            $('#kzRes', j).innerHTML = `<div class="kz-achei"><span class="kz-f">${foto(c)}</span><div><b>${r.qtd > 1 ? r.qtd + 'x ' : ''}${esc(c.nome)}</b><small>${precoHtml(c)}</small></div><button type="button" class="btn-loja" id="kzPor">Pôr na sacola</button></div>${r.itens.length > 1 ? '<p class="sub">Ou escolha outro:</p>' + lista(r.itens.filter(i => i !== c)) : ''}`;
            $('#kzPor', j).onclick = () => { fechar(); for (let q = 0; q < r.qtd; q++) adicionarRapido(c); };
            kz.falar(`Achei ${c.nome}! Quer pôr ${r.qtd > 1 ? r.qtd + ' na' : 'na'} sacola?`, 5000);
          } else { $('#kzRes', j).innerHTML = lista(r.itens); kz.falar(c ? `Achei ${c.nome}! Toque para escolher os detalhes.` : `Achei ${r.itens.length} opções. Qual delas?`, 5000); }
        };
        rec.onerror = ev => { $('#kzOuvindo', j).hidden = true; if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') KC.aviso('Libere o microfone no navegador para falar com o K\'zinho. Você também pode digitar.'); };
        rec.onend = () => { rec = null; $('#kzOuvindo', j).hidden = true; };
        try { rec.start(); } catch { rec = null; $('#kzOuvindo', j).hidden = true; }
      };
      j.addEventListener('input', e => { if (e.target.id === 'kzTxt') achar(); });
      j.addEventListener('click', e => {
        const it = e.target.closest('[data-kzitem]'); if (it) { fechar(); abrirItem(acharItem(it.dataset.kzitem)); return; }
        const b = e.target.closest('[data-kz]'); if (!b) return;
        const o = b.dataset.kz;
        if (o === 'buscar') { $('#kzBusca', j).hidden = false; $('#kzTxt', j).focus(); return; }
        if (o === 'ouvir') { ouvir(); return; }
        if (o === 'como') { $('#kzComo', j).innerHTML = `<ol class="kz-passos"><li>Toque no produto (ou no <b>+</b>) para pôr na sacola.</li><li>Escolha tamanho, sabores ou adicionais, se tiver.</li><li>Toque em <b>Ver sacola</b>, escolha entrega ou retirada e a forma de pagamento.</li><li>Toque em <b>Fazer pedido</b>: você acompanha cada etapa aqui${l.whatsapp ? ' e no WhatsApp' : ''}.</li></ol>`; return; }
        fechar();
        if (o === 'mais') maisPed.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (o === 'sacola') $('#abrirSacola')?.click();
        if (o === 'pedidos') telaMeusPedidos();
        if (o === 'pontos') telaPerfil();
        if (o === 'aval') abrirAvaliacoes();
        if (o === 'tour') setTimeout(tourKz, 250);
        if (o === 'som') $('.kzinho .kz-som')?.click();
        if (o === 'minimizar') $('.kzinho .kz-min')?.click();
        if (o === 'zap') window.open(zapLoja(l, MESA ? `Olá! Estou na ${nomeMesa()} e preciso de ajuda.` : `Olá, ${l.nome}! Preciso de uma ajuda com o meu pedido.`), '_blank', 'noopener');
        if (o === 'garcom') telaMesa();
        if (o === 'esconder') { try { localStorage.setItem('2kclick.semkz.' + slug, '1'); } catch { /* ignora */ } kzVoz.calar(); $('.kzinho')?.remove(); kz.ligado = false; kz.falar = kz.festa = () => {}; KC.aviso("K'zinho escondido. Ele volta se você limpar os dados do navegador."); }
      });
    });
  }

  // ---------- Barra inferior de aplicativo: Cardápio, Meus pedidos e Perfil ----------
  const CH_MEUS = '2kclick.meuspedidos';
  const meusPedidos = () => { try { return JSON.parse(localStorage.getItem(CH_MEUS) || '[]'); } catch { return []; } };
  function guardarMeuPedido(p) { try { localStorage.setItem(CH_MEUS, JSON.stringify([p, ...meusPedidos().filter(x => x.token !== p.token)].slice(0, 30))); } catch { /* ignora */ } }
  function barraApp() {
    if (MESA || BALCAO_ || (loja && loja.bloqueada) || $('.barra-app')) return;
    document.body.classList.add('com-barra-app');
    document.body.insertAdjacentHTML('beforeend', `<nav class="barra-app" aria-label="Menu da loja">
      <button type="button" data-app="cardapio" class="sel">${icone('cardapio')}<span>Cardápio</span></button>
      <button type="button" data-app="pedidos">${icone('sacola')}<span>Meus pedidos</span></button>
      <button type="button" data-app="perfil">${icone('pessoa')}<span>Perfil</span></button></nav>`);
    $('.barra-app').addEventListener('click', e => { const b = e.target.closest('[data-app]'); if (!b) return;
      if (b.dataset.app === 'cardapio') { if (KC.param('pedido')) { history.replaceState(null, '', `/loja/${slug}`); carregar(); } else scrollTo({ top: 0, behavior: 'smooth' }); }
      if (b.dataset.app === 'pedidos') telaMeusPedidos();
      if (b.dataset.app === 'perfil') telaPerfil(); });
  }
  const STATUS_TXT = { novo: 'Aguardando a loja', preparo: 'Em preparo', saiu: 'Saiu para entrega', pronto: 'Pronto', entregue: 'Concluído', cancelado: 'Cancelado' };
  async function telaMeusPedidos() {
    const meus = meusPedidos().filter(p => p.slug === slug);
    KC.janela(`<div class="corpo"><h2>Meus pedidos</h2><div id="mpLista">${meus.length ? '<p class="sub">Carregando…</p>' : '<p class="sub">Você ainda não fez pedido nesta loja por este celular.</p>'}</div></div>`, async (j, fechar) => {
      if (!meus.length) return;
      const dados = await Promise.all(meus.slice(0, 15).map(m => KC.api('GET', '/api/publico/pedidos/' + encodeURIComponent(m.token)).then(p => ({ m, p })).catch(() => null)));
      $('#mpLista', j).innerHTML = dados.filter(Boolean).map(({ m, p }) => `<div class="mp-card"><div class="mp-top"><b>Pedido nº ${p.numero}</b><span class="mp-st ${p.status}">${STATUS_TXT[p.status] || p.status}</span></div>
        <small class="sub">${KC.dataHora(p.criado)} · ${p.tipo === 'entrega' ? 'Entrega' : p.tipo === 'retirada' ? 'Retirada' : 'Mesa'} · <b>${brl(p.total)}</b></small>
        <p class="mp-itens">${p.itens.map(i => `${i.qtd}× ${esc(i.nome)}`).join(', ')}</p>
        <div class="mp-bts"><button type="button" class="btn-loja btn-sec" data-mpver="${esc(m.token)}">Acompanhar</button>${m.itens && m.itens.length ? `<button type="button" class="btn-loja" data-mprep="${esc(m.token)}">Pedir de novo</button>` : ''}</div></div>`).join('') || '<p class="sub">Não foi possível carregar os pedidos agora.</p>';
      j.addEventListener('click', KC.tentar(async e => {
        const v = e.target.closest('[data-mpver]'), r = e.target.closest('[data-mprep]');
        if (v) { fechar(); history.replaceState(null, '', `/loja/${slug}?pedido=${encodeURIComponent(v.dataset.mpver)}`); acompanhar(v.dataset.mpver); }
        if (r) { const m = meus.find(x => x.token === r.dataset.mprep), q = await KC.api('POST', `/api/publico/lojas/${slug}/repetir`, { itens: m.itens });
          if (!q.itens.length) { KC.aviso('Os itens desse pedido não estão disponíveis agora.'); return; }
          sacola.push(...q.itens); guardarSacola(); barraSacola(); fechar();
          if (KC.param('pedido')) { history.replaceState(null, '', `/loja/${slug}`); await carregar(); }
          KC.aviso(`${q.itens.length} item(ns) na sacola com o preço de hoje.${q.faltando.length ? ' Alguns itens não estão disponíveis agora.' : ''}`);
          $('#abrirSacola')?.click(); }
      }));
    });
  }
  function telaPerfil() {
    KC.janela(`<div class="corpo"><h2>Meu perfil</h2><div id="pfFid"></div><p class="sub">Fica guardado só neste celular e já vem preenchido nos próximos pedidos.</p>
      <label class="campo-l">Nome<input id="pfNome" maxlength="60" autocomplete="name" value="${esc(cliente.nome || '')}"></label>
      <label class="campo-l">WhatsApp com DDD<input id="pfZap" inputmode="tel" maxlength="16" autocomplete="tel" value="${esc(cliente.zap || '')}"></label>
      <label class="campo-l">CPF para a nota (opcional)<input id="pfCpf" inputmode="numeric" maxlength="18" value="${esc(cliente.cpf || '')}"></label>
      <h3 style="margin:14px 0 6px">Endereços</h3>${(cliente.enderecos || []).map((e, n) => `<div class="pf-end"><span>${esc(e.end)}${e.bairro ? ' · ' + esc(e.bairro) : ''}</span><button type="button" class="btn-loja btn-sec" data-tiraend="${n}">Remover</button></div>`).join('') || '<p class="sub">Os endereços usados nos pedidos aparecem aqui.</p>'}
      <div style="display:flex;gap:8px;margin-top:16px"><button type="button" class="btn-loja btn-sec" id="pfLimpar">Apagar meus dados</button><button type="button" class="btn-loja" id="pfOk" style="flex:1">Salvar</button></div></div>`, (j, fechar) => {
      const grava = () => { try { localStorage.setItem('2kclick.cliente', JSON.stringify(cliente)); } catch { /* ignora */ } };
      // Fidelidade: quanto o cliente já juntou e quanto falta para o prêmio.
      const fl = loja && loja.fidelidade, z = String(cliente.zap || '').replace(/\D/g, '');
      if (fl && z.length >= 10) KC.api('GET', `/api/publico/lojas/${slug}/selos?whatsapp=${z}`).then(f => { if (!f.ativo) return; const un = f.modo === 'pontos' ? 'pontos' : 'pedidos';
        $('#pfFid', j).innerHTML = `<div class="alerta fid-pontos" style="background:#fff7e0;color:#7a5200">⭐ <b>${f.selos} de ${f.meta} ${un}</b> na ${esc(loja.nome)}. ${f.selos >= f.meta ? `O próximo pedido ganha ${f.pct}% de desconto!` : `Faltam ${f.meta - f.selos} ${un} para ${f.pct}% de desconto.`}<div class="barra-fid"><i style="width:${Math.min(100, Math.round(f.selos / f.meta * 100))}%"></i></div></div>`; }).catch(() => {});
      else if (fl) $('#pfFid', j).innerHTML = `<div class="alerta fid-pontos" style="background:#fff7e0;color:#7a5200">⭐ ${fl.modo === 'pontos' ? `Ganhe 1 ponto a cada ${brl(fl.cada)} e troque ${fl.meta} pontos por ${fl.pct}% de desconto.` : `A cada ${fl.pedidos} pedidos, ${fl.pct}% de desconto.`} Não precisa de cadastro: conta pelo seu WhatsApp.</div>`;
      j.addEventListener('click', e => { const b = e.target.closest('[data-tiraend]'); if (b) { cliente.enderecos.splice(+b.dataset.tiraend, 1); grava(); fechar(); telaPerfil(); } });
      $('#pfOk', j).onclick = () => { cliente = { ...cliente, nome: $('#pfNome', j).value.trim(), zap: $('#pfZap', j).value.replace(/\D/g, ''), cpf: $('#pfCpf', j).value.trim() }; grava(); fechar(); KC.aviso('Perfil salvo.'); };
      $('#pfLimpar', j).onclick = () => { if (!confirm('Apagar nome, WhatsApp, endereços e o histórico de pedidos deste celular?')) return; cliente = {}; try { localStorage.removeItem('2kclick.cliente'); localStorage.removeItem(CH_MEUS); } catch { /* ignora */ } fechar(); KC.aviso('Seus dados foram apagados deste celular.'); };
    });
  }

  // ---------- Puxar para atualizar: o braço do robô K'INFOR desce e "puxa" o cardápio ----------
  const bracoRobo = () => `<svg viewBox="0 0 92 190" aria-hidden="true"><defs><linearGradient id="metal" x1="0" x2="1"><stop offset="0" stop-color="#b9bccb"/><stop offset=".5" stop-color="#f4f5fa"/><stop offset="1" stop-color="#9da1b4"/></linearGradient></defs>
    <rect x="37" y="-40" width="18" height="150" rx="9" fill="url(#metal)"/><rect x="37" y="40" width="18" height="6" fill="#8a8ea3"/><rect x="37" y="80" width="18" height="6" fill="#8a8ea3"/>
    <circle cx="46" cy="118" r="12" fill="var(--cor1,#5b0fa0)"/><circle cx="46" cy="118" r="4" fill="#fff"/>
    <g class="garra"><rect x="39" y="122" width="14" height="22" rx="6" fill="url(#metal)"/><circle cx="46" cy="152" r="13" fill="#2b2b3a"/>
      <text x="46" y="157" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" font-family="Arial">K</text>
      <path d="M36 158c-10 6-12 16-6 24" stroke="var(--cor1,#5b0fa0)" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M56 158c10 6 12 16 6 24" stroke="var(--cor2,#e91e8c)" stroke-width="6" stroke-linecap="round" fill="none"/>
      <circle cx="46" cy="140" r="2.2" fill="#22e3a0"/></g></svg><span class="msg">Puxe para atualizar</span>`;
  function puxarParaAtualizar(acao) {
    if (!('ontouchstart' in window) || BALCAO_) return;
    const el = document.createElement('div'); el.className = 'puxar'; el.innerHTML = bracoRobo(); document.body.append(el);
    const msg = el.querySelector('.msg'), LIM = 96, MAX = 150, pos = d => { el.style.transform = `translate(-50%, calc(-100% + ${d}px))`; };
    let y0 = null, d = 0, ocupado = false;
    addEventListener('touchstart', e => { y0 = ocupado || scrollY > 0 || $('.fundo-janela') ? null : e.touches[0].clientY; d = 0; el.classList.remove('solto'); }, { passive: true });
    addEventListener('touchmove', e => { if (y0 === null) return; d = Math.min(MAX, Math.max(0, e.touches[0].clientY - y0) * 0.55); pos(d); el.classList.toggle('ativo', d > 8);
      el.classList.toggle('pronto', d >= LIM); msg.textContent = d >= LIM ? 'Solte para atualizar' : 'Puxe para atualizar'; }, { passive: true });
    addEventListener('touchend', async () => {
      if (y0 === null) return; y0 = null; el.classList.add('solto');
      if (d < LIM) { pos(0); el.classList.remove('pronto', 'ativo'); return; }
      ocupado = true; el.classList.add('carregando'); msg.textContent = 'Atualizando…'; pos(LIM);
      try { await acao(); KC.aviso('Atualizado.'); } catch (e) { KC.mostrarErro(e); }
      finally { setTimeout(() => { el.classList.remove('carregando', 'pronto', 'ativo'); pos(0); ocupado = false; }, 350); }
    });
  }

  // ---------- Totem de autoatendimento no balcão ----------
  let totemCfg = null, totemConsumo = 'aqui', totemUltimo = Date.now(), totemAviso = null;
  const telaTotem = html => { let t = $('#totemTela'); if (!t) { t = document.createElement('div'); t.id = 'totemTela'; document.body.append(t); } t.innerHTML = html; t.hidden = false; return t; };
  const fecharTelaTotem = () => { const t = $('#totemTela'); if (t) { t.hidden = true; t.innerHTML = ''; } };
  // Volta para a tela inicial com a sacola vazia (pedido abandonado, pedido concluído ou "Cancelar pedido").
  function reiniciarTotem() { sacola = []; guardarSacola(); $$('.fundo-janela').forEach(f => f.remove()); totemAviso = null; telaDescanso(); }
  async function iniciarTotem() {
    document.body.classList.add('totem');
    try { totemCfg = await KC.api('GET', '/api/publico/totem/' + encodeURIComponent(TOTEM_TOKEN)); }
    catch (e) { app.innerHTML = `<div class="conteudo totem-erro"><h1>Totem indisponível</h1><p>${esc(e.message)}</p></div>`; return; }
    sacola = []; guardarSacola();
    await carregar(false);
    if (!loja) return;
    telaDescanso();
    // Qualquer toque conta como "cliente usando"; parado além do tempo, pergunta se ainda está aí e depois recomeça.
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { totemUltimo = Date.now(); }, { passive: true, capture: true }));
    setInterval(vigiaTotem, 1000);
    // Cardápio atualizado (preço, esgotado, loja aberta) a cada 3 minutos, só quando ninguém está pedindo.
    setInterval(async () => { if (!$('#totemTela') || $('#totemTela').hidden || $('.totem-fim')) return; const antes = loja; await carregar(false); if (!loja) loja = antes; else if ($('.totem-descanso')) telaDescanso(); }, 180000);
    const canto = document.createElement('button'); canto.type = 'button'; canto.className = 'totem-canto'; canto.setAttribute('aria-label', 'Área do responsável'); document.body.append(canto);
    let toques = [];
    canto.addEventListener('click', () => { const ag = Date.now(); toques = [...toques.filter(t => ag - t < 3000), ag]; if (toques.length >= 5) { toques = []; pedirPinTotem(); } });
  }
  function vigiaTotem() {
    const tela = $('#totemTela'), parado = (Date.now() - totemUltimo) / 1000;
    if (tela && !tela.hidden && !$('.totem-fim')) return; // na tela inicial (ou escolhendo comer aqui/levar) não há o que zerar
    if ($('.totem-fim')) return; // a tela da senha tem a própria contagem
    if (totemAviso) { const n = Math.max(0, 15 - Math.floor((Date.now() - totemAviso.desde) / 1000)); const el = $('#ttConta'); if (el) el.textContent = n; if (n <= 0) reiniciarTotem(); return; }
    if (parado <= (totemCfg.descanso || 60)) return;
    if (!sacola.length && !$('.fundo-janela')) { reiniciarTotem(); return; } // só olhando o cardápio: volta direto para o início
    {
      totemAviso = { desde: Date.now() };
      KC.janela(`<div class="corpo totem-ainda"><h2>Ainda está aí? 👀</h2><p>Por segurança, o pedido vai ser cancelado em <b id="ttConta">15</b> segundos.</p>
        <div class="linha" style="gap:10px"><button class="btn-loja" id="ttSim">Sim, continuar</button><button class="btn-loja btn-sec" id="ttRecomecar">Recomeçar</button></div></div>`, (j, fechar) => {
        $('#ttSim', j).onclick = () => { totemAviso = null; totemUltimo = Date.now(); fechar(); };
        $('#ttRecomecar', j).onclick = () => reiniciarTotem();
      });
    }
  }
  function telaDescanso() {
    const l = loja, fotos = l.categorias.flatMap(c => c.itens).filter(i => i.foto && !i.indisponivel).sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0)).slice(0, 8);
    window.scrollTo(0, 0);
    const t = telaTotem(`<div class="totem-descanso"${l.capa ? ` style="--capa:url('${esc(l.capa)}')"` : ''}>
      ${fotos.length ? `<div class="td-fotos">${fotos.map((i, n) => `<img src="${esc(i.foto)}" alt="" class="${n ? '' : 'on'}">`).join('')}</div>` : ''}
      <div class="td-caixa"><div class="td-logo">${logo(l)}</div><h1>${esc(l.nome)}</h1>
        ${l.aberta ? `<p>${esc(totemCfg.mensagem || 'Peça aqui, pague sem fila e acompanhe pela senha.')}</p><button type="button" class="td-comecar" id="ttComecar">👆 Toque para começar</button>`
          : `<p class="td-fechado">🔒 ${l.abreAs ? `Estamos fechados agora. Abrimos ${esc(l.abreAs)}.` : 'Estamos fechados agora.'}</p>`}
        ${totemCfg.pix || totemCfg.caixa ? `<small>${[totemCfg.pix ? 'Pix pela tela' : '', totemCfg.caixa ? 'cartão ou dinheiro no caixa' : ''].filter(Boolean).join(' · ')}</small>` : ''}</div></div>`);
    const imgs = $$('.td-fotos img', t); let n = 0;
    if (imgs.length > 1) { const rod = setInterval(() => { if (!t.contains(imgs[0])) { clearInterval(rod); return; } imgs[n].classList.remove('on'); n = (n + 1) % imgs.length; imgs[n].classList.add('on'); }, 4000); }
    const c = $('#ttComecar', t); if (c) { c.onclick = () => totemCfg.consumo ? telaConsumo() : comecarTotem(); t.onclick = e => { if (!e.target.closest('button')) c.click(); }; }
  }
  function telaConsumo() {
    const t = telaTotem(`<div class="totem-consumo"><h1>Onde você vai comer?</h1><div class="tc-opcoes">
      <button type="button" data-consumo="aqui"><span>🍽️</span>Comer aqui</button><button type="button" data-consumo="levar"><span>🥡</span>Para levar</button></div>
      <button type="button" class="tc-voltar" id="ttVoltar">‹ Voltar</button></div>`);
    $$('[data-consumo]', t).forEach(b => b.onclick = () => { totemConsumo = b.dataset.consumo; comecarTotem(); });
    $('#ttVoltar', t).onclick = telaDescanso;
  }
  function comecarTotem() { totemUltimo = Date.now(); fecharTelaTotem(); vitrine(); window.scrollTo(0, 0); }
  // Sugestão antes de fechar: bebida, acompanhamento ou sobremesa que ainda não está na sacola (só itens sem escolha, entram com um toque).
  function sugestoesTotem() {
    const naSacola = new Set(sacola.map(s => s.escolha && s.escolha.id)), ok = i => i && !i.indisponivel && temEstoque(i) && simples(i) && !naSacola.has(i.id);
    const CAT = /bebida|refri|suco|drink|cerveja|água|agua|acompanh|porç|porc|batata|frita|sobremesa|doce|sorvete|extra/i;
    const daCat = loja.categorias.filter(c => CAT.test(c.nome)).flatMap(c => c.itens.filter(ok).slice(0, 3));
    const outros = [...(loja.maisPedidos || []).map(acharItem), ...loja.categorias.flatMap(c => c.itens).filter(i => i.destaque)].filter(ok);
    return [...new Map([...daCat, ...outros].map(i => [i.id, i])).values()].slice(0, 4);
  }
  function abrirSacolaTotem() {
    const st = { passo: 'sacola', nome: '', pagamento: '', enviando: false }, sug = totemCfg.sugestao ? sugestoesTotem() : [];
    const TECLAS = ['QWERTYUIOP', 'ASDFGHJKLÇ', 'ZXCVBNM'];
    KC.janela(`<div class="corpo totem-checkout" id="ttCheck"></div>`, (j, fechar) => {
      const desenhar = () => {
        const sub = totalSacola(), c = $('#ttCheck', j);
        const passos = ['sacola', ...(sug.length ? ['sugestao'] : []), 'nome', 'pagar'], pos = passos.indexOf(st.passo);
        const topo = `<div class="tt-passos">${passos.map((p, n) => `<i class="${n <= pos ? 'on' : ''}"></i>`).join('')}</div>`;
        if (st.passo === 'sacola') c.innerHTML = `${topo}<h2>Seu pedido ${totemCfg.consumo ? `<small>${totemConsumo === 'levar' ? '🥡 Para levar' : '🍽️ Comer aqui'}</small>` : ''}</h2>
          <div class="tt-lista">${sacola.map((s, n) => { const it = s.escolha && acharItem(s.escolha.id); return `<div class="tt-linha">${it && it.foto ? `<img src="${esc(it.foto)}" alt="">` : '<span class="tt-sf"></span>'}
            <div class="tt-n"><b>${esc(s.nome)}</b>${s.detalhe ? `<small>${esc(s.detalhe)}</small>` : ''}<span>${brl(s.total)}</span></div>
            <div class="tt-qtd"><button type="button" data-menos="${n}" aria-label="Menos">${s.qtd > 1 ? '−' : '🗑'}</button><b>${s.qtd}</b><button type="button" data-mais="${n}" aria-label="Mais">+</button></div></div>`; }).join('') || '<p>A sacola está vazia.</p>'}</div>
          <div class="tt-total"><span>Total</span><b>${brl(sub)}</b></div>
          <div class="tt-acoes"><button type="button" class="btn-loja btn-sec" id="ttMaisItens">‹ Pedir mais</button><button type="button" class="btn-loja" id="ttAvancar" ${sacola.length ? '' : 'disabled'}>Continuar ›</button></div>
          <button type="button" class="tt-cancelar" id="ttCancelar">Cancelar pedido</button>`;
        if (st.passo === 'sugestao') c.innerHTML = `${topo}<h2>Vai querer acompanhar? 😋</h2><div class="tt-sug">${sug.map(i => { const q = (sacola.find(s => s.escolha && s.escolha.id === i.id) || {}).qtd || 0;
            return `<button type="button" class="tt-card ${q ? 'sel' : ''}" data-sug="${esc(i.id)}"><span class="tt-cf">${i.foto ? `<img src="${esc(i.foto)}" alt="">` : icone(i.icone)}</span><b>${esc(i.nome)}</b><span>${brl(i.preco)}</span><em>${q ? `✓ ${q} na sacola` : '+ Adicionar'}</em></button>`; }).join('')}</div>
          <div class="tt-total"><span>Total</span><b>${brl(sub)}</b></div>
          <div class="tt-acoes"><button type="button" class="btn-loja btn-sec" id="ttVoltarP">‹ Voltar</button><button type="button" class="btn-loja" id="ttAvancar">${sug.some(i => sacola.some(s => s.escolha && s.escolha.id === i.id)) ? 'Continuar ›' : 'Não, obrigado ›'}</button></div>`;
        if (st.passo === 'nome') c.innerHTML = `${topo}<h2>Como podemos te chamar?</h2><p class="sub">Seu nome aparece na senha e é chamado quando o pedido ficar pronto.</p>
          <input id="ttNome" class="tt-nome" maxlength="30" inputmode="none" autocomplete="off" value="${esc(st.nome)}" placeholder="Seu nome">
          <div class="tt-teclado">${TECLAS.map(l => `<div>${[...l].map(k => `<button type="button" data-tecla="${k}">${k}</button>`).join('')}</div>`).join('')}
            <div><button type="button" data-tecla=" " class="tt-espaco">espaço</button><button type="button" data-tecla="⌫" class="tt-apagar" aria-label="Apagar">⌫</button></div></div>
          <div class="tt-acoes"><button type="button" class="btn-loja btn-sec" id="ttVoltarP">‹ Voltar</button><button type="button" class="btn-loja" id="ttAvancar" ${st.nome.trim().length >= 2 ? '' : 'disabled'}>Continuar ›</button></div>`;
        if (st.passo === 'pagar') c.innerHTML = `${topo}<h2>Como vai pagar?</h2><div class="tt-total"><span>${esc(st.nome)} · ${qtdSacola()} ${qtdSacola() > 1 ? 'itens' : 'item'}</span><b>${brl(sub)}</b></div>
          <div class="tt-pagar">${totemCfg.pix ? `<button type="button" data-pagar="Pix"><span>⚡</span><b>Pix aqui na tela</b><small>QR Code com o valor, pague pelo app do banco</small></button>` : ''}
            ${totemCfg.caixa ? `<button type="button" data-pagar="Pagar no caixa"><span>💳</span><b>Pagar no caixa</b><small>Cartão ou dinheiro, mostrando a senha</small></button>` : ''}</div>
          ${st.enviando ? '<p class="sub" style="text-align:center">Enviando o pedido…</p>' : ''}
          <div class="tt-acoes"><button type="button" class="btn-loja btn-sec" id="ttVoltarP" ${st.enviando ? 'disabled' : ''}>‹ Voltar</button></div>`;
      };
      const ir = d => { const passos = ['sacola', ...(sug.length ? ['sugestao'] : []), 'nome', 'pagar']; st.passo = passos[Math.max(0, passos.indexOf(st.passo) + d)]; desenhar(); };
      const enviar = async () => {
        if (st.enviando) return; st.enviando = true; desenhar();
        try {
          const r = await KC.api('POST', `/api/publico/lojas/${slug}/pedidos`, { itens: sacola.map(s => s.escolha), totemToken: TOTEM_TOKEN, nome: st.nome.trim(), consumo: totemConsumo, pagamento: st.pagamento });
          fechar(); telaSenha(r);
        } catch (e) { st.enviando = false; desenhar(); KC.mostrarErro(e); if (e.tipo === 'uso') carregar(false); }
      };
      j.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.mais) { const s = sacola[+b.dataset.mais]; const un = s.total / s.qtd; s.qtd++; s.total = Math.round(un * s.qtd); if (s.escolha) s.escolha.qtd = s.qtd; guardarSacola(); barraSacola(); desenhar(); }
        else if (b.dataset.menos) { const n = +b.dataset.menos, s = sacola[n]; if (s.qtd > 1) { const un = s.total / s.qtd; s.qtd--; s.total = Math.round(un * s.qtd); if (s.escolha) s.escolha.qtd = s.qtd; } else sacola.splice(n, 1); guardarSacola(); barraSacola(); desenhar(); if (!sacola.length) { fechar(); } }
        else if (b.dataset.sug) { const it = acharItem(b.dataset.sug), ja = sacola.find(s => s.escolha && s.escolha.id === it.id);
          if (ja) sacola.splice(sacola.indexOf(ja), 1); else sacola.push({ escolha: { id: it.id, sel: {}, cor: null, tamV: null, qtd: 1, obs: '' }, nome: it.nome, qtd: 1, total: it.preco, detalhe: '' });
          guardarSacola(); barraSacola(); desenhar(); }
        else if (b.dataset.tecla) { const k = b.dataset.tecla; st.nome = k === '⌫' ? st.nome.slice(0, -1) : (st.nome + (st.nome && !st.nome.endsWith(' ') ? k.toLowerCase() : k)).slice(0, 30).replace(/^ /, ''); desenhar(); }
        else if (b.dataset.pagar) { st.pagamento = b.dataset.pagar; enviar(); }
        else if (b.id === 'ttAvancar') ir(1);
        else if (b.id === 'ttVoltarP') ir(-1);
        else if (b.id === 'ttMaisItens') fechar();
        else if (b.id === 'ttCancelar') { if (confirm('Cancelar este pedido e voltar ao início?')) reiniciarTotem(); }
      });
      j.addEventListener('input', e => { if (e.target.id === 'ttNome') { st.nome = e.target.value.slice(0, 30); const a = $('#ttAvancar', j); if (a) a.disabled = st.nome.trim().length < 2; } });
      j.addEventListener('keydown', e => { if (e.target.id === 'ttNome' && e.key === 'Enter' && st.nome.trim().length >= 2) ir(1); });
      desenhar();
    });
  }
  // Tela final: a senha (número do pedido), o Pix com o valor quando for o caso e a impressão do comprovante.
  async function telaSenha(r) {
    let p = null; try { p = await KC.api('GET', '/api/publico/pedidos/' + encodeURIComponent(r.token)); } catch { /* mostra o básico */ }
    const pix = p && p.loja.pix ? pixCopia(p) : '', seg = pix ? 120 : 25;
    const consumo = totemCfg.consumo ? (totemConsumo === 'levar' ? '🥡 Para levar' : '🍽️ Comer aqui') : '';
    const t = telaTotem(`<div class="totem-fim"><div class="tf-ok">✓</div><h1>Pedido feito${p ? ', ' + esc(p.cliente.split(' ')[0]) : ''}!</h1>
      <div class="tf-senha"><small>Sua senha</small><b>${r.numero}</b>${consumo ? `<span>${consumo}</span>` : ''}</div>
      ${pix ? `<div class="tf-pix"><img src="${QR.png(pix, 480)}" alt="QR Code do Pix com o valor"><div><b>Pague ${brl(r.total)} no Pix</b><p>Abra o app do seu banco › Pix › Ler QR Code. O valor já vem preenchido.</p><p>Depois de pagar, aguarde chamarem a sua senha.</p></div></div>`
        : `<p class="tf-msg">${p && /caixa/i.test(p.pagamento) ? `Vá ao caixa com a sua senha para pagar ${brl(r.total)}.` : `Total ${brl(r.total)}.`} Quando ficar pronto, chamamos a senha <b>${r.numero}</b>.</p>`}
      <div class="tf-acoes">${totemCfg.imprimir ? '<button type="button" class="btn-loja btn-sec" id="ttImprimir">🖨️ Imprimir senha</button>' : ''}<button type="button" class="btn-loja" id="ttNovo"><span>Novo pedido (<span id="ttSeg">${seg}</span>)</span></button></div></div>
      <div class="ticket-totem" aria-hidden="true"><b>${esc(loja.nome)}</b><div>SENHA</div><div class="tk-n">${r.numero}</div>${p ? `<div>${esc(p.cliente)}</div>` : ''}${consumo ? `<div>${consumo.replace(/^\S+ /, '').toUpperCase()}</div>` : ''}
        ${p ? `<hr>${p.itens.map(i => `<div class="tk-l"><span>${i.qtd}x ${esc(i.nome)}</span><span>${brl(i.total)}</span></div>`).join('')}<hr>` : ''}<div class="tk-l"><b>TOTAL</b><b>${brl(r.total)}</b></div>
        <div>${p ? esc(p.pagamento) : ''}</div><small>${new Date().toLocaleString('pt-BR')}</small></div>`);
    sacola = []; guardarSacola(); barraSacola();
    const imprimir = () => { try { window.print(); } catch { /* sem impressora */ } };
    const bi = $('#ttImprimir', t); if (bi) bi.onclick = imprimir;
    if (totemCfg.imprimir) setTimeout(imprimir, 600);
    let falta = seg; const rel = setInterval(() => { falta--; const el = $('#ttSeg'); if (!el) { clearInterval(rel); return; } el.textContent = falta; if (falta <= 0) { clearInterval(rel); reiniciarTotem(); } }, 1000);
    $('#ttNovo', t).onclick = () => { clearInterval(rel); reiniciarTotem(); };
  }
  function pedirPinTotem() {
    KC.janela(`<div class="corpo"><h2>Área do responsável</h2>${totemCfg.temPin ? '<label class="campo-l">PIN do totem<input id="ttPinIn" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></label>' : '<p class="sub">Cadastre um PIN no painel (Mesas e totem) para proteger esta área.</p>'}
      <div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn-loja" id="ttRecarregar">Recarregar o cardápio</button><button class="btn-loja btn-sec" id="ttSair">Sair do totem</button></div></div>`, (j, fechar) => {
      const conferir = async () => { await KC.api('POST', `/api/publico/totem/${encodeURIComponent(TOTEM_TOKEN)}/pin`, { pin: ($('#ttPinIn', j) || {}).value || '' }); };
      $('#ttRecarregar', j).onclick = async () => { try { await conferir(); location.reload(); } catch (e) { KC.mostrarErro(e); } };
      $('#ttSair', j).onclick = async () => { try { await conferir(); fechar(); location.href = '/painel'; } catch (e) { KC.mostrarErro(e); } };
    });
  }

  const token = KC.param('pedido');
  if (TOTEM) iniciarTotem();
  else if (token) acompanhar(token);
  else if (MESA) {
    // Pelo QR da mesa: primeiro a tela "Como podemos ajudar?" (se a loja usa o chamado pelo celular); o cardápio carrega por trás.
    let viu = false; try { viu = sessionStorage.getItem('2kclick.mesahub.' + MESA_TOKEN) === 'cardapio'; } catch { /* ignora */ }
    carregarMesa().then(m => { carregar(); if (m && m.chamar && !viu) telaMesa(); });
  } else carregar();
  puxarParaAtualizar(() => KC.param('pedido') ? acompanhar(KC.param('pedido')) : carregar(true));
})();
