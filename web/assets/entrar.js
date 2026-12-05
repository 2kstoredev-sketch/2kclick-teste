// 2Kclick — tela de entrada. Leva cada usuário ao seu painel.
'use strict';
(() => {
  const { $ } = KC;
  KC.aparencia();
  $('#marca').innerHTML = KC.marca();
  $('#propaganda').innerHTML = KC.propaganda('K\'INFOR Sistema PDV e Delivery', 'Suporte todos os dias, das 7h às 23h40.');
  const destino = u => {
    const volta = KC.param('volta');
    if (volta && volta.startsWith('/') && !volta.startsWith('//')) return volta;
    return u.papel === 'revenda' ? 'revenda.html' : 'painel.html';
  };
  // Já entrou? Vai direto.
  fetch('/api/eu', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(d => { if (d) location.href = destino(d.usuario); }).catch(() => {});
  $('#form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const email = $('#email').value.trim(), senha = $('#senha').value;
    if (!email || !senha) { KC.aviso('Preencha o e-mail e a senha.'); return; }
    const b = $('#entrar'); b.disabled = true; b.textContent = 'Entrando…';
    try {
      const r = await KC.api('POST', '/api/entrar', { email, senha });
      location.href = destino(r.usuario);
    } catch (e) {
      b.disabled = false; b.textContent = 'Entrar';
      if (e.tipo === 'uso') { KC.aviso(e.message, 5000); $('#senha').select(); } else KC.mostrarErro(e);
    }
  });
  // Nesta tela, quem recebe o usuário é o Assistente K'Zinho (assets/kzinho.js,
  // padrão da casa) — ele substitui a chamada simples do mascote (KC.mascote).
})();
