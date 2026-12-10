// K'zinho, o robô mascote da K'INFOR, para as páginas do cliente além da vitrine (agenda, acompanhamento).
// Brinca (pirueta, giro, aceno, dancinha), fala em balão e em voz alta (com botão para tirar o som), comemora, mostra a página
// em um passeio guiado, ouve pelo microfone e pode ser minimizado ou escondido. Respeita "sem animações" e o reduzir movimento.
'use strict';
window.KZ = (() => {
  const { $, $$, esc } = KC;
  const ACOES = ['kz-pirueta', 'kz-giro', 'kz-aceno', 'kz-danca'];
  const Ouvir = window.SpeechRecognition || window.webkitSpeechRecognition;
  function iniciar({ chave = 'geral', ajudante = 'o seu ajudante', opcoes = () => [], tour = () => [], fimTour = 'Pronto! Agora é com você. 😉' } = {}) {
    const ch = k => `2kclick.kz${k}.${chave}`;
    const ler = (k, p) => { try { const v = localStorage.getItem(ch(k)); return v === null ? p : v; } catch { return p; } };
    const gravar = (k, v) => { try { localStorage.setItem(ch(k), v); } catch { /* sem armazenamento */ } };
    const nulo = { falar() {}, festa() {}, acao() {}, tour() {}, ouvir() {}, ligado: false, tourFeito: () => true, gravar };
    try { if (localStorage.getItem('2kclick.semkz.' + chave)) return nulo; } catch { /* segue */ }
    const anima = () => document.documentElement.dataset.animacoes !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const voz = {
      pode: 'speechSynthesis' in window, ligada: () => ler('som', '1') === '1',
      dizer(texto) {
        if (!this.pode || !this.ligada() || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return;
        const limpo = String(texto).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/K'zinho/g, 'Kazinho').replace(/\s+/g, ' ').trim(); if (!limpo) return;
        try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(limpo); u.lang = 'pt-BR'; u.rate = 1.06; u.pitch = 1.45; const v = speechSynthesis.getVoices().find(x => /pt[-_]BR/i.test(x.lang)); if (v) u.voice = v; speechSynthesis.speak(u); } catch { /* sem voz */ }
      },
      calar() { try { if (this.pode) speechSynthesis.cancel(); } catch { /* ignora */ } }
    };
    const el = document.createElement('div'); el.className = 'kzinho';
    el.innerHTML = `<div class="kz-fala" hidden role="status" aria-live="polite"><span class="kz-txt"></span><span class="kz-bts"></span></div>
      <div class="kz-ctrl"><button type="button" class="kz-som"></button><button type="button" class="kz-min" aria-label="Minimizar o K'zinho">–</button></div>
      <button type="button" class="kz-corpo" aria-label="K'zinho: ajuda"><img src="assets/mascote.png" alt="" draggable="false"></button>`;
    document.body.append(el);
    const fala = $('.kz-fala', el), txt = $('.kz-txt', el), bts = $('.kz-bts', el), som = $('.kz-som', el);
    let t; const ditas = new Set();
    const mini = () => el.classList.contains('kz-mini');
    const pintarSom = () => { const on = voz.ligada(); som.textContent = on ? '🔊' : '🔇'; som.setAttribute('aria-label', on ? "Tirar o som do K'zinho" : "Ligar a voz do K'zinho"); som.hidden = !voz.pode; };
    const api = { ligado: true, gravar, voz };
    api.acao = nome => { if (!anima() || mini()) return; el.classList.remove(...ACOES, 'kz-pulo'); void el.offsetWidth; el.classList.add(nome || ACOES[Math.floor(Math.random() * ACOES.length)]); };
    el.addEventListener('animationend', e => { if (/^kzA/.test(e.animationName)) el.classList.remove(...ACOES); });
    api.falar = (texto, ms = 7000, uma, botoes) => {
      if (uma && ditas.has(uma)) return; if (uma) ditas.add(uma);
      if (mini()) { el.classList.add('kz-novidade'); return; }
      txt.textContent = texto; bts.innerHTML = '';
      (botoes || []).forEach(([rot, fn, cls]) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls || ''; b.textContent = rot; b.onclick = e => { e.stopPropagation(); fala.hidden = true; fn(); }; bts.append(b); });
      fala.hidden = false; el.classList.remove('kz-pulo'); void el.offsetWidth; el.classList.add('kz-pulo'); voz.dizer(texto);
      clearTimeout(t); if (ms) t = setTimeout(() => { fala.hidden = true; }, ms);
    };
    api.festa = texto => { api.acao('kz-pirueta'); if (texto) api.falar(texto, 5000); };
    api.tourFeito = () => ler('tour', '') === '1';
    // Passeio guiado: destaca cada parte da página e explica.
    api.tour = () => {
      gravar('tour', '1');
      const passos = tour().filter(([s]) => { const e = $(s); return e && e.offsetParent !== null; }); let n = 0;
      const limpar = () => $$('.kz-destaque').forEach(e => e.classList.remove('kz-destaque'));
      const ir = () => { limpar(); if (n >= passos.length) { api.falar(fimTour, 5000); return; }
        const [sel, texto] = passos[n], alvo = $(sel); alvo.classList.add('kz-destaque'); if (!sel.startsWith('.kzinho')) alvo.scrollIntoView({ behavior: anima() ? 'smooth' : 'auto', block: 'center' }); n++;
        api.falar(texto, 0, null, [[n < passos.length ? 'Próximo ›' : 'Entendi!', ir, 'kz-sim'], ['Sair', () => { limpar(); api.falar('Tudo bem! Estou aqui se precisar. 😉', 3500); }]]); };
      ir();
    };
    // Ouvir pelo microfone: devolve a frase para quem chamou.
    api.podeOuvir = !!Ouvir;
    api.ouvir = (aoOuvir, aoErro) => {
      if (!Ouvir) return; voz.calar();
      const rec = new Ouvir(); rec.lang = 'pt-BR'; rec.interimResults = false; rec.maxAlternatives = 1;
      api.falar('Pode falar, estou ouvindo… 🎤', 0); api.acao('kz-aceno');
      rec.onresult = ev => { fala.hidden = true; aoOuvir(ev.results[0][0].transcript); };
      rec.onerror = ev => { fala.hidden = true; if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') KC.aviso("Libere o microfone no navegador para falar com o K'zinho."); if (aoErro) aoErro(ev.error); };
      try { rec.start(); } catch { /* já ouvindo */ }
    };
    // Menu de ajuda ao tocar no K'zinho.
    const ajuda = () => {
      const ops = [...opcoes(), ['tour', '🧭', 'Me mostra como funciona', () => setTimeout(api.tour, 250)],
        voz.pode ? ['som', voz.ligada() ? '🔇' : '🔊', voz.ligada() ? 'Tirar a minha voz' : 'Ligar a minha voz', () => som.click()] : null,
        ['minimizar', '➖', "Encolher o K'zinho", () => $('.kz-min', el).click()],
        ['esconder', '🙈', "Esconder o K'zinho", () => { try { localStorage.setItem('2kclick.semkz.' + chave, '1'); } catch { /* ignora */ } voz.calar(); el.remove(); Object.assign(api, nulo); KC.aviso("K'zinho escondido."); }]].filter(Boolean);
      KC.janela(`<div class="corpo kz-ajuda"><div class="kz-topo"><img src="assets/mascote.png" alt="" class="kz-topo-img"><div><h2>Como posso ajudar?</h2><p class="sub">Sou o K'zinho, ${esc(ajudante)}.</p></div></div>
        <div class="kz-ops">${ops.map((o, i) => `<button type="button" data-kzop="${i}"><span>${o[1]}</span>${esc(o[2])}</button>`).join('')}</div></div>`, (j, fechar) => {
        $$('[data-kzop]', j).forEach(b => b.onclick = () => { fechar(); ops[+b.dataset.kzop][3](); });
      });
    };
    $('.kz-corpo', el).addEventListener('click', () => { if (mini()) { el.classList.remove('kz-mini', 'kz-novidade'); gravar('min', '0'); api.acao('kz-aceno'); api.falar('Voltei! 👋 Precisando, é só tocar em mim.', 4000); return; } api.acao('kz-giro'); ajuda(); });
    fala.addEventListener('click', e => { if (!e.target.closest('button')) fala.hidden = true; });
    som.addEventListener('click', () => { const on = !voz.ligada(); gravar('som', on ? '1' : '0'); pintarSom(); if (on) api.falar('Voz ligada! 🔊', 2500); else { voz.calar(); api.falar('Tudo bem, fico só no balãozinho. 🤫', 3000); } });
    $('.kz-min', el).addEventListener('click', () => { voz.calar(); fala.hidden = true; el.classList.add('kz-mini'); gravar('min', '1'); });
    pintarSom(); if (ler('min', '0') === '1') el.classList.add('kz-mini');
    const brincar = () => setTimeout(() => { if (!$('.fundo-janela') && document.visibilityState === 'visible') api.acao(); brincar(); }, 14000 + Math.random() * 12000);
    brincar();
    return api;
  }
  return { iniciar };
})();
