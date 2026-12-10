// 2Kclick — núcleo das telas: chamadas ao servidor, erros (ver, copiar e orientar), ícones, mascote,
// propaganda e suporte K'INFOR.
'use strict';
const KC = (() => {
  const VERSAO = '0.32.0';
  // Contatos da K'INFOR: suporte (técnico), financeiro (mensalidade e licença) e vendas (quem quer uma loja ou o sistema).
  const SUPORTE = { whatsapp: '5585987653651', telefone: '(85) 98765-3651', financeiro: '(85) 98590-9766', financeiroZap: '5585985909766', vendas: '(85) 99677-8287', vendasZap: '5585996778287', email: 'kinforsistema@gmail.com', horario: 'todos os dias, das 7h às 23h40', site: 'https://www.kinfor.com.br' };

  const brl = c => (Number(c) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const param = n => new URLSearchParams(location.search).get(n);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const iniciais = nome => String(nome).split(/\s+/).filter(p => p.length > 2 || /^[A-Z0-9]/.test(p)).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dataHora = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const minutos = iso => Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  const reais = v => Math.round(parseFloat(String(v).replace(/\./g, '').replace(',', '.')) * 100);

  function aviso(texto, ms = 3000) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = texto; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, ms);
  }

  function janela(html, aoMontar) {
    const f = document.createElement('div');
    f.className = 'fundo-janela';
    f.innerHTML = `<div class="janela" role="dialog" aria-modal="true">${html}</div>`;
    const fechar = () => { f.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = e => { if (e.key === 'Escape') fechar(); };
    f.addEventListener('click', e => { if (e.target === f || e.target.closest('[data-fechar]')) fechar(); });
    document.addEventListener('keydown', tecla);
    document.body.append(f);
    if (aoMontar) aoMontar(f.querySelector('.janela'), fechar);
    const foco = f.querySelector('input,select,textarea,button');
    if (foco) foco.focus();
    return fechar;
  }

  async function copiar(texto, msg = 'Copiado.') {
    try { await navigator.clipboard.writeText(texto); aviso(msg); return true; }
    catch {
      janela(`<h2>Copie o texto</h2><textarea class="erro-caixa" style="width:100%;min-height:140px" readonly>${esc(texto)}</textarea><p></p>
        <div class="linha"><span class="espaco"></span><button class="btn" data-fechar>Fechar</button></div>`, j => $('textarea', j).select());
      return false;
    }
  }

  // ---------- Erros ----------
  class ErroApi extends Error {
    constructor(msg, status, tipo, codigo) { super(msg); this.status = status; this.tipo = tipo; this.codigo = codigo; }
  }
  // Texto completo para enviar ao suporte (e colar para análise).
  const relatorioErro = e => [`2Kclick ${VERSAO} · ${new Date().toLocaleString('pt-BR')}`, `Página: ${location.pathname}${location.search}`,
    e.codigo ? `Código: ${e.codigo}` : '', `Tipo: ${e.tipo || 'tela'}`, `Mensagem: ${e.message}`, e.stack && e.tipo !== 'uso' ? `Detalhe:\n${e.stack}` : '',
    `Navegador: ${navigator.userAgent}`].filter(Boolean).join('\n');

  // Mostra o erro do jeito certo: engano de uso explica como corrigir; falha do sistema mostra o código e o botão de copiar.
  function mostrarErro(e) {
    if (e && e.tipo === 'uso') {
      janela(`<h2>Atenção</h2><p style="font-size:16px">${esc(e.message)}</p><p class="sub" style="font-size:13px">Corrija a informação indicada e tente de novo.</p>
        <div class="linha"><span class="espaco"></span><button class="btn prim" data-fechar>Entendi</button></div>`);
      return;
    }
    const rede = e && e.tipo === 'rede';
    const texto = relatorioErro(e || new Error('Erro desconhecido'));
    janela(`<h2>${rede ? 'Sem conexão' : 'Algo deu errado'}</h2><p>${esc(e ? e.message : 'Erro desconhecido.')}</p>
      ${rede ? '' : `<p class="sub" style="font-size:13px">O erro já ficou registrado para a K'INFOR corrigir. Se precisar de ajuda agora, copie e envie ao suporte.</p>
      <div class="erro-caixa">${esc(texto)}</div><p></p>`}
      <div class="linha"><span class="espaco"></span>${rede ? '' : '<button class="btn" id="copiarErro">Copiar erro</button>'}
      ${rede ? '' : `<a class="btn" href="https://wa.me/${SUPORTE.whatsapp}?text=${encodeURIComponent('Suporte 2Kclick:\n' + texto)}" target="_blank" rel="noopener">Enviar ao suporte</a>`}
      <button class="btn prim" data-fechar>Fechar</button></div>`, j => {
      const b = $('#copiarErro', j);
      if (b) b.onclick = () => copiar(texto, 'Erro copiado. Cole na conversa com o suporte.');
    });
  }

  function reportar(mensagem, detalhe) {
    try {
      fetch('/api/erros', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ pagina: location.pathname + location.search, mensagem: String(mensagem).slice(0, 500), detalhe: String(detalhe || '').slice(0, 4000) }) }).catch(() => {});
    } catch { /* sem rede */ }
  }
  // Erros de programação nas telas: registra no servidor e mostra a janela com "Copiar erro".
  let ultimoErroTela = 0;
  window.addEventListener('error', ev => {
    reportar(ev.message, (ev.error && ev.error.stack) || `${ev.filename}:${ev.lineno}`);
    if (Date.now() - ultimoErroTela > 5000) { ultimoErroTela = Date.now(); mostrarErro(Object.assign(ev.error || new Error(ev.message), { tipo: 'tela' })); }
  });
  window.addEventListener('unhandledrejection', ev => {
    const e = ev.reason || new Error('Falha sem detalhe');
    if (e instanceof ErroApi) { mostrarErro(e); return; }
    reportar(e.message || String(e), e.stack);
    mostrarErro(Object.assign(e instanceof Error ? e : new Error(String(e)), { tipo: 'tela' }));
  });

  // ---------- Servidor ----------
  async function api(metodo, caminho, corpo) {
    let r;
    try {
      r = await fetch(caminho, { method: metodo, credentials: 'same-origin', headers: corpo !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
    } catch {
      throw new ErroApi('Sem conexão com o servidor. Confira a internet e tente de novo.', 0, 'rede');
    }
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401 && !caminho.startsWith('/api/publico') && caminho !== '/api/entrar') {
        location.href = 'entrar.html?volta=' + encodeURIComponent(location.pathname + location.search);
        await new Promise(() => {}); // a página vai mudar
      }
      throw new ErroApi(dados.erro || `Falha ${r.status}.`, r.status, dados.tipo || (r.status >= 500 ? 'sistema' : 'uso'), dados.codigo);
    }
    return dados;
  }
  // Executa uma ação e mostra o erro sozinho, se houver.
  const tentar = fn => async (...a) => { try { return await fn(...a); } catch (e) { mostrarErro(e); return undefined; } };

  // ---------- Ícones ----------
  const IC = {
    pizza: '<path d="M12 3 3 20h18L12 3z"/><circle cx="11" cy="13" r="1.3"/><circle cx="14" cy="16" r="1.3"/><circle cx="9.5" cy="17" r="1.1"/>',
    copo: '<path d="M6 7h12l-1.5 13h-9L6 7z"/><path d="M5 7c0-2 3-4 7-4s7 2 7 4"/><path d="M9 11h6"/>',
    burger: '<path d="M4 11c0-4 3.5-6 8-6s8 2 8 6H4z"/><path d="M3 14h18"/><path d="M4 17h16v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1z"/>',
    bebida: '<path d="M9 2h6v4l2 3v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9l2-3V2z"/><path d="M7 13h10"/>',
    camisa: '<path d="M8 3 4 6l2 4 2-1v12h8V9l2 1 2-4-4-3c0 2-1.8 3-4 3S8 5 8 3z"/>',
    vestido: '<path d="M9 2h6l-1 5 5 14H5l5-14-1-5z"/>',
    tenis: '<path d="M3 16v-4l4-1 3-4 3 3 4 1 4 2v3H3z"/><path d="M3 19h18"/>',
    prato: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
    doce: '<path d="M4 14h16l-2 6H6l-2-6z"/><path d="M6 14c0-4 3-7 6-7s6 3 6 7"/><circle cx="12" cy="5" r="1.5"/>',
    loja: '<path d="M3 9 5 4h14l2 5"/><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9z"/><path d="M5 13v8h14v-8"/>',
    painel: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
    revenda: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5c3 0 5.5 1.7 5.5 4.5"/>',
    sacola: '<path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    zap: '<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19l-4 1z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2L9 9z"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lapis: '<path d="M4 20h4L20 8l-4-4L4 16v4z"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    chave: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
    escudo: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/>',
    sair: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
    impressora: '<path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    busca: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    baixar: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    cardapio: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/>',
    coracao: '<path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.4 3.7 4.5 6.9 4.5c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.2 0 5.3 2.9 4.1 6.2C19.5 15.4 12 20 12 20z"/>',
    balao: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.4A8.5 8.5 0 1 1 20.5 11.5z"/>',
    repost: '<path d="M17 3.5 20 6.5 17 9.5"/><path d="M4 11.5V9.5a3 3 0 0 1 3-3h13"/><path d="M7 20.5 4 17.5 7 14.5"/><path d="M20 12.5v2a3 3 0 0 1-3 3H4"/>',
    aviao: '<path d="M21 3 3 10.5l7 2.5 2.5 7L21 3z"/><path d="m10 13 4.5-4.5"/>',
    salvar: '<path d="M6 3.5h12v17l-6-4.5-6 4.5v-17z"/>'
  };
  const icone = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || IC.prato}</svg>`;

  // ---------- Aparência e mascote ----------
  function aparencia() {
    const raiz = document.documentElement;
    let anim = 'on', masc = 'on';
    try {
      anim = localStorage.getItem('2kclick.animacoes') || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
      masc = localStorage.getItem('2kclick.mascote') || 'on';
    } catch { /* padrão */ }
    raiz.dataset.animacoes = anim; raiz.dataset.mascote = masc;
    let v = {}; try { v = JSON.parse(localStorage.getItem('2kclick.visual') || '{}'); } catch { v = {}; }
    // Sem escolha salva (instalação nova): abre no padrão K'INFOR Claro. Quem já escolheu um visual continua com o dele.
    aplicarVisual(v);
  }
  // Modelos de visual do painel: cores (tema), menu no topo ou na lateral, formato dos botões e densidade.
  const VISUAL = {
    tema: [['kclaro', 'K\'INFOR Claro', 'Padrão K\'INFOR: claro, texto escuro, lê bem com luz forte'], ['espacial', 'K\'INFOR Espacial', 'A marca no escuro: preto espacial e roxo neon'], ['mosaico', 'K\'INFOR clássico', 'O roxo do Mosaico de antes'], ['grafite', 'Grafite', 'Escuro neutro, azul nos destaques'], ['oceano', 'Oceano', 'Azul-marinho'], ['claro', 'Claro', 'Fundo branco, para ambiente iluminado']],
    layout: [['topo', 'Menu no topo', 'As abas em cima, como hoje'], ['lateral', 'Menu lateral', 'As abas numa coluna à esquerda (computador)']],
    botoes: [['padrao', 'Botões padrão', 'Cantos levemente arredondados'], ['redondos', 'Botões redondos', 'Formato de pílula'], ['retos', 'Botões retos', 'Cantos retos, visual sóbrio']],
    densidade: [['normal', 'Confortável', 'Mais espaço e letras maiores'], ['compacto', 'Compacto', 'Mais informação na tela']]
  };
  function aplicarVisual(v = {}) {
    const raiz = document.documentElement;
    for (const [k, ops] of Object.entries(VISUAL)) raiz.dataset[k] = ops.some(o => o[0] === v[k]) ? v[k] : ops[0][0];
  }
  function visual(v) {
    const atual = Object.fromEntries(Object.keys(VISUAL).map(k => [k, document.documentElement.dataset[k]]));
    if (!v) return atual;
    const novo = { ...atual, ...v }; aplicarVisual(novo);
    try { localStorage.setItem('2kclick.visual', JSON.stringify(novo)); } catch { /* sem armazenamento */ }
    return novo;
  }
  function alternar(pref) {
    const raiz = document.documentElement, novo = raiz.dataset[pref] === 'on' ? 'off' : 'on';
    raiz.dataset[pref] = novo;
    try { localStorage.setItem('2kclick.' + pref, novo); } catch { /* ignora */ }
    return novo;
  }
  function mascote(falas) {
    const m = document.createElement('div');
    m.className = 'mascote'; m.setAttribute('aria-hidden', 'true');
    m.innerHTML = '<span class="fala" hidden></span><img src="assets/mascote.png" alt="" width="223" height="190" draggable="false">';
    document.body.append(m);
    const fala = m.querySelector('.fala');
    let i = 0, t;
    const falar = (texto, ms = 6000) => { fala.textContent = texto; fala.hidden = false; clearTimeout(t); t = setTimeout(() => { fala.hidden = true; }, ms); };
    m.addEventListener('click', () => {
      m.classList.remove('pulando'); void m.offsetWidth; m.classList.add('pulando');
      if (falas && falas.length) falar(falas[i++ % falas.length]);
    });
    if (falas && falas.length) setTimeout(() => falar(falas[i++]), 900);
    return { falar };
  }

  // Marca "2kClick" oficial v3: wordmark sem placa (versão branca, para os fundos escuros do sistema).
  const marca = (sub = 'Catálogo digital K\'INFOR', href = 'index.html') => `<a class="marca" href="${href}" aria-label="2Kclick"><span><img class="marca-logo" src="assets/logo-topo.png" alt="2Kclick"><small>${esc(sub)}</small></span></a>`;
  const propaganda = (titulo = 'Precisa de PDV, NFC-e, TEF e estoque?', texto = 'A K\'INFOR tem a 2kStore e o 2KPDV, ligados ao 2Kclick: o pedido do cardápio cai direto no caixa.') =>
    `<a class="propaganda" href="${SUPORTE.site}" target="_blank" rel="noopener"><img src="assets/kinfor-banner.jpg" alt="K'INFOR Sistema PDV e Delivery"><div><b>${esc(titulo)}</b><span>${esc(texto)}</span></div><span class="btn prim" style="color:#fff">Conheça</span></a>`;
  const rodape = () => `<footer class="rodape-kinfor"><img src="assets/logo-rodape.png" alt="">
    <span>2Kclick ${VERSAO} · K'INFOR SISTEMA PDV · ${SUPORTE.telefone} · <a href="${SUPORTE.site}" target="_blank" rel="noopener">kinfor.com.br</a></span></footer>
    <div class="suporte">Suporte K'INFOR ${SUPORTE.horario} · <a href="https://wa.me/${SUPORTE.whatsapp}?text=${encodeURIComponent('Olá! Preciso de ajuda com o 2Kclick.')}" target="_blank" rel="noopener">Chamar no WhatsApp</a></div>`;
  // Rodapé discreto da loja do cliente final: propaganda gratuita em cada pedido.
  const rodapeLoja = () => `<footer class="rodape-kinfor"><img src="assets/logo-rodape-loja.png" alt=""><span>Loja feita com <b>2Kclick</b> · <a href="${SUPORTE.site}" target="_blank" rel="noopener">K'INFOR Sistema PDV e Delivery</a> · quer uma loja assim? <a href="https://wa.me/${SUPORTE.vendasZap}?text=${encodeURIComponent('Quero uma loja no 2Kclick')}" target="_blank" rel="noopener">${SUPORTE.vendas}</a></span></footer>`;

  // Robô K'INFOR na moto de entrega (acompanhamento do pedido e página do motoboy). As rodas giram com a classe "anda".
  const roda = (cx) => `<g class="roda" style="transform-origin:${cx}px 62px"><circle cx="${cx}" cy="62" r="12" fill="#1d1d29"/><circle cx="${cx}" cy="62" r="7" fill="#e7e7f0"/><path d="M${cx - 7} 62h14M${cx} 55v14M${cx - 5} 57l10 10M${cx + 5} 57l-10 10" stroke="#8a8d9c" stroke-width="1.2"/><circle cx="${cx}" cy="62" r="2" fill="#1d1d29"/></g>`;
  const motoRobo = () => `<div class="moto-robo"><svg viewBox="0 0 124 80" aria-hidden="true"><g class="vento"><path d="M0 40h14M4 50h12M2 60h10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".45"/></g>
    <rect x="12" y="18" width="30" height="26" rx="5" fill="var(--cor1,#5b0fa0)"/><rect x="12" y="18" width="30" height="7" rx="3" fill="rgba(255,255,255,.25)"/><text x="27" y="38" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" font-family="Arial">2K</text>
    <path d="M30 56c4-12 14-16 30-16h18l8 10c5 0 10 2 12 6H30z" fill="var(--cor2,#e91e8c)"/><path d="M52 40h24l6 8H50z" fill="#2b2b3a"/>
    <path d="M86 50 96 60" stroke="#2b2b3a" stroke-width="4" stroke-linecap="round"/><path d="M84 28h10" stroke="#2b2b3a" stroke-width="4" stroke-linecap="round"/><path d="M88 28l-4 22" stroke="#2b2b3a" stroke-width="3"/>
    <circle cx="101" cy="46" r="3.5" fill="#ffd200"/>${roda(28)}${roda(98)}</svg><img src="assets/mascote.png" alt=""></div>`;
  return { VERSAO, SUPORTE, brl, esc, param, $, $$, iniciais, hora, dataHora, minutos, reais, aviso, janela, copiar, ErroApi, mostrarErro, reportar,
    api, tentar, icone, aparencia, alternar, visual, VISUAL, mascote, marca, propaganda, rodape, rodapeLoja, motoRobo };
})();

// Reduz a foto no navegador antes de enviar (lado maior até "max" px, JPEG), para economizar internet do lojista e espaço.
KC.reduzirFoto = async (arquivo, max = 1000) => {
  if (!arquivo || !/^image\//.test(arquivo.type)) throw new KC.ErroApi('Escolha um arquivo de imagem (JPG, PNG ou WebP).', 400, 'uso');
  if (arquivo.size > 25 * 1024 * 1024) throw new KC.ErroApi('A imagem é grande demais (mais de 25 MB). Escolha outra.', 400, 'uso');
  let img;
  try { img = await createImageBitmap(arquivo); } catch { throw new KC.ErroApi('Não foi possível abrir essa imagem. Tente outra (JPG ou PNG).', 400, 'uso'); }
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
};
// Abre o seletor de arquivo, reduz e envia a foto. Devolve o endereço da foto no servidor.
KC.enviarFoto = (q = '') => new Promise((ok, falha) => {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'image/*';
  i.onchange = async () => {
    try {
      KC.aviso('Enviando a foto…', 10000);
      const imagem = await KC.reduzirFoto(i.files[0]);
      const r = await KC.api('POST', '/api/painel/fotos' + q, { imagem });
      KC.aviso('Foto enviada.');
      ok(r.url);
    } catch (e) { falha(e); }
  };
  i.click();
});
// Várias fotos de uma vez (galeria do produto). Envia uma por uma e devolve os endereços.
KC.enviarFotos = (q = '', max = 10) => new Promise((ok, falha) => {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
  i.onchange = async () => {
    const arquivos = [...i.files].slice(0, max), urls = [];
    try {
      for (const [n, a] of arquivos.entries()) {
        KC.aviso(`Enviando foto ${n + 1} de ${arquivos.length}…`, 15000);
        urls.push((await KC.api('POST', '/api/painel/fotos' + q, { imagem: await KC.reduzirFoto(a) })).url);
      }
      KC.aviso(arquivos.length > 1 ? `${arquivos.length} fotos enviadas.` : 'Foto enviada.');
      ok(urls);
    } catch (e) { if (urls.length) ok(urls); falha(e); }
  };
  i.click();
});
// Registra o service worker para o painel e a vitrine de cada loja poderem ser instalados como app (tela inicial do celular).
if ('serviceWorker' in navigator && !location.pathname.startsWith('/m/')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
