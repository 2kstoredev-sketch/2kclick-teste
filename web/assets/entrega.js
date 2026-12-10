// 2Kclick — página do motoboy (link que chega no WhatsApp): dados da entrega, rota, contato do cliente,
// "Iniciar entrega" (o cliente passa a ver a moto ao vivo) e "Entreguei". Sem aplicativo e sem cadastro.
// Limite do navegador: a localização só é enviada com esta página aberta e a tela ligada (por isso pedimos para não bloquear).
'use strict';
(() => {
  const { $, brl, esc, icone } = KC;
  const token = (location.pathname.match(/^\/e\/([A-Za-z0-9_-]+)/) || [])[1] || '';
  const app = $('#app');
  let e = null, vigia = null, ultimoEnvio = 0, ultimaPos = null, trava = null, enviados = 0, erroGps = '';
  const zap = n => `https://wa.me/55${String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}`;
  const tel = n => `tel:+55${String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}`;
  const rota = () => e.destino ? `https://www.google.com/maps/dir/?api=1&destination=${e.destino.lat},${e.destino.lng}&travelmode=driving`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([e.endereco, e.bairro, e.cidade].filter(Boolean).join(', '))}&travelmode=driving`;
  const api = (m, c, corpo) => KC.api(m, `/api/publico/entrega/${token}${c}`, corpo);

  function desenhar() {
    document.body.style.setProperty('--cor1', e.loja.cor1); document.body.style.setProperty('--cor2', e.loja.cor2);
    document.title = `Entrega nº ${e.numero} · ${e.loja.nome}`;
    const fim = ['entregue', 'cancelado'].includes(e.status), andando = e.status === 'saiu';
    app.innerHTML = `<div class="ent-topo"><div class="ent-moto ${andando && vigia !== null ? 'anda' : ''}">${KC.motoRobo()}</div>
      <div><small>${esc(e.loja.nome)}</small><h1>Entrega nº ${e.numero}</h1><span class="ent-sit ${e.status}">${{ novo: 'Aguardando a loja aceitar', preparo: 'Em preparo', pronto: 'Pronto para sair', saiu: vigia !== null ? 'Em rota · cliente acompanhando' : 'Saiu para entrega', entregue: 'Entregue', cancelado: 'Cancelado' }[e.status] || e.status}</span></div></div>
      <div class="conteudo ent-corpo">
        <div class="ent-cartao"><b>${esc(e.cliente)}</b><p>${esc(e.endereco)}${e.bairro ? ' · ' + esc(e.bairro) : ''}</p>${e.obs ? `<p class="ent-obs">Obs.: ${esc(e.obs)}</p>` : ''}
          <div class="ent-bts"><a class="btn-loja" target="_blank" rel="noopener" href="${esc(rota())}">${icone('link')} Abrir rota</a><a class="btn-loja btn-sec" href="${esc(tel(e.whatsapp))}">Ligar</a><a class="btn-loja btn-sec" target="_blank" rel="noopener" href="${esc(zap(e.whatsapp))}">${icone('zap')} WhatsApp</a></div></div>
        <div class="ent-cartao"><div class="resumo total"><span>Receber</span><span>${brl(e.total)}</span></div><p style="margin:4px 0 8px">${esc(e.pagamento)}</p>
          ${e.itens.map(i => `<div class="resumo"><span>${i.qtd}× ${esc(i.nome)}${i.detalhe ? `<br><small style="color:#6b6e80">${esc(i.detalhe)}</small>` : ''}</span></div>`).join('')}</div>
        ${fim ? `<div class="alerta" style="background:#eefaf3;color:#14532d">${e.status === 'entregue' ? 'Entrega concluída. Obrigado!' : 'Este pedido foi cancelado pela loja.'}</div>` : `
        <div class="ent-cartao">${vigia === null
          ? `<button class="btn-loja ent-grande" id="iniciar">${icone('aviao')} ${andando ? 'Compartilhar minha localização' : 'Iniciar entrega'}</button>
             <p class="sub">O cliente passa a ver a moto chegando, como no iFood. Deixe esta página aberta e a tela ligada durante a entrega.</p>`
          : `<p class="ent-gps"><i></i> Localização ao vivo ligada · ${enviados} envio(s)${ultimaPos ? ` · precisão ${Math.round(ultimaPos.precisao)} m` : ''}</p><p class="sub">Não feche esta página nem bloqueie a tela até entregar.</p>`}
          ${erroGps ? `<div class="alerta">${esc(erroGps)}</div>` : ''}
          ${andando ? '<button class="btn-loja btn-ok ent-grande" id="entreguei">✓ Entreguei</button>' : ''}</div>`}
        <a class="btn-loja btn-sec" style="margin-top:10px" target="_blank" rel="noopener" href="${esc(zap(e.loja.whatsapp))}">${icone('zap')} Falar com a loja</a>
      </div>${KC.rodapeLoja()}`;
    const ini = $('#iniciar'); if (ini) ini.onclick = KC.tentar(iniciar);
    const ok = $('#entreguei'); if (ok) ok.onclick = KC.tentar(async () => {
      if (!confirm('Confirmar que o pedido foi entregue ao cliente?')) return;
      e = await api('POST', '/entregue'); parar(); desenhar(); KC.aviso('Entrega concluída.');
    });
  }
  async function enviarPos(p) {
    ultimaPos = { lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy };
    if (Date.now() - ultimoEnvio < 8000) return; // no máximo a cada 8 segundos
    ultimoEnvio = Date.now();
    try { await api('POST', '/posicao', ultimaPos); enviados++; erroGps = ''; } catch (x) { if (x.status === 409) { e = await api('GET', ''); parar(); } else erroGps = 'Sem internet agora; a localização volta a ser enviada sozinha.'; }
    const g = $('.ent-gps'); if (g) g.innerHTML = `<i></i> Localização ao vivo ligada · ${enviados} envio(s) · precisão ${Math.round(ultimaPos.precisao)} m`; else desenhar();
  }
  async function iniciar() {
    if (!('geolocation' in navigator)) { erroGps = 'Este celular não libera a localização para o navegador. A entrega segue normal, só sem o mapa ao vivo.'; }
    if (e.status !== 'saiu') e = await api('POST', '/iniciar');
    if ('geolocation' in navigator) {
      vigia = navigator.geolocation.watchPosition(enviarPos, x => {
        erroGps = x.code === 1 ? 'A localização foi bloqueada. Toque no cadeado ao lado do endereço e libere "Localização" para o cliente ver a moto.' : 'Procurando o sinal do GPS…';
        desenhar();
      }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
      try { trava = await navigator.wakeLock?.request('screen'); } catch { trava = null; } // tela ligada durante a entrega
    }
    desenhar();
  }
  function parar() { if (vigia !== null) navigator.geolocation.clearWatch(vigia); vigia = null; try { trava?.release(); } catch { /* ignora */ } trava = null; }
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && vigia !== null && !trava) { try { trava = await navigator.wakeLock?.request('screen'); } catch { /* ignora */ } } });

  (async () => {
    try { e = await api('GET', ''); desenhar(); }
    catch (x) { app.innerHTML = `<div class="conteudo" style="padding-top:40px"><h1>Entrega não encontrada</h1><p>${esc(x.message)}</p></div>`; }
  })();
})();
