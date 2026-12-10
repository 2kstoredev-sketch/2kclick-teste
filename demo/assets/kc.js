// 2Kclick — núcleo da demonstração: estado, formatação, ícones, mascote e avisos.
// Os dados ficam no navegador (localStorage). Na versão final vêm do servidor.
'use strict';
const KC = (() => {
  const CHAVE = '2kclick.demo.v2'; // v2: lojas de exemplo com fotos
  let memoria = null; // usado quando o navegador não deixa gravar

  const copia = o => JSON.parse(JSON.stringify(o));

  function carregar() {
    try {
      const t = localStorage.getItem(CHAVE);
      if (t) return JSON.parse(t);
    } catch (e) { /* navegador sem armazenamento: segue em memória */ }
    if (!memoria) memoria = copia(window.KC_SEED);
    return memoria;
  }
  function salvar(dados) {
    memoria = dados;
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch (e) { /* sem armazenamento */ }
  }
  function reiniciar() {
    memoria = copia(window.KC_SEED);
    try { localStorage.removeItem(CHAVE); } catch (e) { /* ignora */ }
    return memoria;
  }
  // Avisa quando outra aba (loja ou painel) mudar os dados.
  function aoMudar(fn) {
    window.addEventListener('storage', ev => { if (ev.key === CHAVE) fn(carregar()); });
  }

  const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const param = n => new URLSearchParams(location.search).get(n);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const iniciais = nome => nome.split(/\s+/).filter(p => p.length > 2 || /^[A-Z]/.test(p)).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  const agora = () => new Date().toISOString();
  const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const minutos = iso => Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));

  function aviso(texto, ms = 2600) {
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

  // Ícones de traço fino (24x24), no estilo dos ícones da 2kStore.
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
    mais: '<path d="M12 5v14M5 12h14"/>'
  };
  const icone = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || IC.prato}</svg>`;

  // Preferências de aparência dos painéis (animações e mascote), como na 2kStore.
  function aparencia() {
    const raiz = document.documentElement;
    let anim = 'on', masc = 'on';
    try {
      anim = localStorage.getItem('2kclick.animacoes') || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
      masc = localStorage.getItem('2kclick.mascote') || 'on';
    } catch (e) { /* padrão */ }
    raiz.dataset.animacoes = anim; raiz.dataset.mascote = masc;
  }
  function alternar(pref) {
    const raiz = document.documentElement, novo = raiz.dataset[pref] === 'on' ? 'off' : 'on';
    raiz.dataset[pref] = novo;
    try { localStorage.setItem('2kclick.' + pref, novo); } catch (e) { /* ignora */ }
    return novo;
  }

  // Robô mascote: aparece no canto, fala dicas e pula quando clicado.
  function mascote(falas) {
    const m = document.createElement('div');
    m.className = 'mascote'; m.setAttribute('aria-hidden', 'true');
    m.innerHTML = '<span class="fala" hidden></span><img src="assets/mascote.png" alt="" width="223" height="190" draggable="false">';
    document.body.append(m);
    const fala = m.querySelector('.fala');
    let i = 0, t;
    const falar = (texto, ms = 6000) => {
      fala.textContent = texto; fala.hidden = false;
      clearTimeout(t); t = setTimeout(() => { fala.hidden = true; }, ms);
    };
    m.addEventListener('click', () => {
      m.classList.remove('pulando'); void m.offsetWidth; m.classList.add('pulando');
      if (falas && falas.length) falar(falas[i++ % falas.length]);
    });
    if (falas && falas.length) setTimeout(() => falar(falas[i++]), 900);
    return { falar };
  }

  const rodape = () => `<footer class="rodape-kinfor"><img src="assets/mascote.png" alt="">
    <span>2Kclick · versão de demonstração 0.1.0 · K'INFOR SISTEMA PDV · (85) 98765-3651 · <a href="https://www.kinfor.com.br" target="_blank" rel="noopener">kinfor.com.br</a></span></footer>`;

  // Marca "2Kclick" com o K em mosaico colorido da logomarca K'INFOR (o mesmo desenho da 2kStore).
  const marcaK = `<svg class="marca-k" viewBox="0 0 64 80" aria-hidden="true" focusable="false"><g>
 <polygon class="p1" points="4,0 22,0 4,40" fill="#2f7bff"/><polygon class="p2" points="22,0 22,40 4,40" fill="#19b5fe"/><polygon class="p3" points="4,40 22,40 22,80" fill="#1fcf7a"/><polygon class="p4" points="4,40 22,80 4,80" fill="#0f9d8a"/>
 <polygon class="p5" points="22,26 38,0 64,0" fill="#ff3ea5"/><polygon class="p6" points="22,26 64,0 22,52" fill="#b13cff"/>
 <polygon class="p7" points="30,42 64,80 38,80" fill="#ff7a18"/><polygon class="p8" points="30,42 38,80 22,60" fill="#ffd200"/><polygon class="p9" points="22,60 38,80 22,80" fill="#ff3d3d"/></g></svg>`;
  const marca = (sub = 'Catálogo digital K\'INFOR') => `<a class="marca" href="index.html" aria-label="2Kclick"><span><span class="marca-nome" aria-hidden="true"><span>2</span>${marcaK}<span>click</span></span><small>${esc(sub)}</small></span></a>`;

  return { carregar, salvar, reiniciar, aoMudar, brl, esc, param, $, $$, iniciais, agora, hora, minutos, aviso, janela, icone, aparencia, alternar, mascote, rodape, marca, copia };
})();
