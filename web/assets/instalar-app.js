'use strict';
// Instalar o sistema como app no celular, tablet ou computador (ícone da marca na tela inicial, abre em tela cheia).
// Android, Chrome e Edge: abre o pedido de instalação do próprio aparelho.
// iPhone e iPad (Safari): mostra o passo a passo (Compartilhar › Adicionar à Tela de Início), porque a Apple não deixa o site instalar sozinho.
// Uso: qualquer botão com data-instalar-app vira o botão "Instalar app" e some quando o app já está instalado.
// O mesmo arquivo é usado nos painéis do 2Kclick e no 2Kcloud (cópia em cloud/web). Estilos: classes ia-* (kc.css / app.css).
(() => {
  let pedido = null;
  const ua = navigator.userAgent || '';
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = ios && !/crios|fxios|edgios|opios|gsa\//i.test(ua);
  const android = /android/i.test(ua);
  const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const nome = () => (document.querySelector('meta[name="apple-mobile-web-app-title"]') || {}).content || document.title || 'o app';
  const icone = () => (document.querySelector('link[rel="apple-touch-icon"]') || {}).href || '';
  const SVG_COMP = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
  const SVG_MAIS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function atualizarBotoes() {
    document.querySelectorAll('[data-instalar-app]').forEach(b => {
      // Botão aparece quando dá para instalar: pedido do aparelho pronto, iPhone/iPad, Android ou computador (passo a passo).
      b.hidden = instalado();
      if (!b.dataset.iaLigado) { b.dataset.iaLigado = '1'; b.addEventListener('click', e => { e.preventDefault(); abrir(); }); }
    });
  }
  function fechar() { const f = document.getElementById('iaFundo'); if (f) f.remove(); }
  function janela(corpo) {
    fechar();
    const f = document.createElement('div'); f.id = 'iaFundo'; f.className = 'ia-fundo';
    f.innerHTML = `<div class="ia-janela" role="dialog" aria-modal="true" aria-labelledby="iaTit">
      <div class="ia-cab">${icone() ? `<img src="${esc(icone())}" alt="" class="ia-ico">` : ''}<div><b id="iaTit">Instalar ${esc(nome())}</b><small>Ícone na tela inicial, abre em tela cheia, sem loja de aplicativos.</small></div>
      <button type="button" class="ia-x" aria-label="Fechar">✕</button></div>${corpo}</div>`;
    f.addEventListener('click', e => { if (e.target === f || e.target.closest('.ia-x') || e.target.closest('[data-ia-ok]')) fechar(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { fechar(); document.removeEventListener('keydown', esc); } });
    document.body.append(f);
    return f;
  }
  const passos = lista => `<ol class="ia-passos">${lista.map(([ic, t]) => `<li><span class="ia-n">${ic}</span><span>${t}</span></li>`).join('')}</ol>`;
  async function abrir() {
    if (instalado()) return;
    if (pedido) {
      const p = pedido; pedido = null;
      try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'accepted') setTimeout(atualizarBotoes, 800); } catch { /* o aparelho recusou */ }
      return;
    }
    if (ios && safari) {
      janela(passos([
        [SVG_COMP, 'Toque em <b>Compartilhar</b> na barra do Safari (o quadrado com a seta para cima; no iPhone fica embaixo, no iPad em cima).'],
        [SVG_MAIS, 'Role a lista e toque em <b>Adicionar à Tela de Início</b>.'],
        ['3', `Toque em <b>Adicionar</b>. O ícone de ${esc(nome())} aparece na tela inicial. Abra sempre por ele.`]
      ]) + '<div class="ia-seta" aria-hidden="true">⬇</div><button type="button" class="ia-btn" data-ia-ok>Entendi</button>');
    } else if (ios) {
      janela(`<p class="ia-txt">No iPhone e no iPad, a instalação é pelo <b>Safari</b>. Copie o endereço, abra no Safari e toque em Compartilhar › <b>Adicionar à Tela de Início</b>.</p>
        <button type="button" class="ia-btn" id="iaCopiar">Copiar endereço</button>`);
      document.getElementById('iaCopiar').onclick = async () => { try { await navigator.clipboard.writeText(location.href); document.getElementById('iaCopiar').textContent = 'Endereço copiado ✓'; } catch { /* sem área de transferência */ } };
    } else if (android) {
      janela(passos([
        ['⋮', 'Toque no <b>menu</b> do navegador (os três pontinhos).'],
        [SVG_MAIS, 'Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.'],
        ['3', `Confirme. O ícone de ${esc(nome())} aparece junto com os outros apps.`]
      ]) + '<button type="button" class="ia-btn" data-ia-ok>Entendi</button>');
    } else {
      janela(passos([
        ['1', 'Use o <b>Google Chrome</b> ou o <b>Microsoft Edge</b>.'],
        [SVG_MAIS, 'Clique no ícone de <b>instalar</b> no fim da barra de endereço (ou no menu › <b>Instalar</b>).'],
        ['3', `Pronto: ${esc(nome())} abre na própria janela, com atalho na área de trabalho e na barra de tarefas.`]
      ]) + '<button type="button" class="ia-btn" data-ia-ok>Entendi</button>');
    }
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedido = e; atualizarBotoes(); });
  addEventListener('appinstalled', () => { pedido = null; fechar(); atualizarBotoes(); });
  const iniciar = () => {
    atualizarBotoes();
    let pend = false;
    new MutationObserver(() => { if (!pend) { pend = true; requestAnimationFrame(() => { pend = false; atualizarBotoes(); }); } }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
  window.InstalarApp = { abrir, instalado, ios, safari };
})();
