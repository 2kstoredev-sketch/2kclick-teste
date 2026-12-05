// 2Kclick — QR Code da loja para imprimir em A4 (1, 2 ou 4 por folha) e baixar em PNG.
'use strict';
(() => {
  const { $, esc } = KC;
  const slug = KC.param('loja'), soMesas = KC.param('mesas'), painel = KC.param('painel');
  let loja = null, mesas = [];
  const foneDa = n => { const d = String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : ''; };
  const endereco = () => `${location.origin}/loja/${slug}`;
  // Placa de uma mesa/comanda (QR com o token dela) ou da loja (link da vitrine). A logo da loja vai em cima do nome.
  const placa = m => { const url = m ? `${location.origin}/m/${m.token}` : endereco();
    return `<section class="placa" style="--cor:${esc(loja.cor1)}">
      <div class="topo-placa">${loja.logo ? `<img class="logo-placa" src="${esc(loja.logo)}" alt="">` : ''}<h1>${esc(loja.nome)}</h1></div>
      ${m ? `<div class="mesa-placa">${m.tipo === 'comanda' ? 'COMANDA' : 'MESA'} ${esc(m.numero)}</div>` : ''}
      <p class="chamada">${!m ? 'Peça pelo celular: aponte a câmera aqui' : m.tipo === 'comanda' ? 'Sua comanda: aponte a câmera e peça' : 'Peça daqui mesmo: aponte a câmera'}</p>
      <div class="qr">${QR.svg(url)}</div>
      <div class="passos-qr"><span>1. Abra a câmera</span><span>2. Toque no link</span><span>3. Escolha e peça</span></div>
      ${m ? `<div class="link">${m.tipo === 'comanda' ? 'Guarde esta comanda e entregue no caixa ao pagar' : 'Sem garçom: o pedido vai direto para a cozinha'}</div>` : `<div class="link">${esc(url.replace(/^https?:\/\//, ''))}</div>`}
      ${foneDa(loja.whatsapp) ? `<div class="contato-placa">Ajuda, dúvidas ou chamar o atendente: <b>WhatsApp ${esc(foneDa(loja.whatsapp))}</b></div>` : ''}
      <div class="kinfor"><img src="assets/kinfor-banner.jpg" alt="K'INFOR"><span>Cardápio digital 2Kclick · K'INFOR ${esc(KC.SUPORTE.telefone)}</span></div>
    </section>`; };
  function desenhar() {
    const n = +$('#copias').value, f = $('#folha');
    f.className = 'folha c' + n;
    f.innerHTML = soMesas ? mesas.map(placa).join('') : placa(null).repeat(n);
    // Mais placas do que cabem numa folha: quebra em folhas (cada uma com n placas).
    document.querySelectorAll('.folha:not(#folha)').forEach(x => x.remove());
    if (soMesas && mesas.length > n) { const ps = [...f.children]; let ant = f;
      for (let i = n; i < ps.length; i += n) { const fo = document.createElement('main'); fo.className = 'folha c' + n; fo.append(...ps.slice(i, i + n)); ant.after(fo); ant = fo; } }
  }

  $('#copias').onchange = desenhar;
  $('#imprimir').onclick = () => window.print();
  $('#baixar').onclick = () => {
    const a = document.createElement('a');
    a.href = QR.png(soMesas && mesas[0] ? `${location.origin}/m/${mesas[0].token}` : endereco(), 1200); a.download = soMesas && mesas[0] ? `qrcode-${mesas[0].tipo}-${mesas[0].numero}.png` : `qrcode-${slug}.png`;
    document.body.append(a); a.click(); a.remove();
  };
  $('#voltar').onclick = () => (history.length > 1 ? history.back() : location.assign('painel.html'));

  (async () => {
    if (!slug) { $('#folha').innerHTML = '<p style="padding:20px">Informe a loja.</p>'; return; }
    try { loja = await KC.api('GET', '/api/publico/lojas/' + encodeURIComponent(slug)); }
    catch (e) { KC.mostrarErro(e); return; }
    if (soMesas) {
      try { const l = await KC.api('GET', '/api/painel/mesas' + (painel ? '?loja=' + encodeURIComponent(painel) : '')); mesas = l.filter(m => m.ativa && (soMesas === '1' || soMesas === m.tipo || String(m.id) === soMesas)); }
      catch (e) { KC.mostrarErro(e); return; }
      const nome = soMesas === 'comanda' ? 'comanda' : 'mesa';
      if (!mesas.length) { $('#folha').innerHTML = `<p style="padding:20px">Nenhuma ${nome} ligada. Crie as ${nome}s no painel (Minha loja › Mesas e comandas).</p>`; return; }
      // Comanda é cartão que o cliente leva: 8 por folha (cortar e plastificar).
      $('#copias').value = mesas.length === 1 ? '1' : mesas.every(m => m.tipo === 'comanda') ? '8' : '4'; $('#baixar').hidden = mesas.length > 1;
    }
    document.title = `QR Code · ${loja.nome}`;
    desenhar();
  })();
})();
