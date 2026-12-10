// 2Kagenda — página do cliente: escolhe o serviço, o profissional (com nota, especialidades e portfólio), o dia e o horário,
// informa nome e WhatsApp e agenda. Depois acompanha pelo link (?ag=…): sinal por Pix, cancelar, levar para a agenda do celular e avaliar.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  const slug = (location.pathname.match(/^\/agenda\/([a-z0-9-]+)/) || [])[1] || document.querySelector('meta[name="kc-slug"]')?.content || '';
  const app = $('#app');
  const st = { servicos: [], profissional: '', dia: '', hora: '', dias: [], horarios: null, carregando: false };
  let L = null, cliente = {}, kz = { falar() {}, festa() {}, acao() {}, tourFeito: () => true };
  try { cliente = JSON.parse(localStorage.getItem('2kclick.cliente') || '{}'); } catch { cliente = {}; }
  const durTxt = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
  const iniciais = n => n.split(' ').filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const partes = dia => { const [a, m, d] = dia.split('-').map(Number), w = new Date(Date.UTC(a, m - 1, d)).getUTCDay(); return { sem: SEMANA[w], d, mes: MES[m - 1] }; };
  const tema = t => { document.body.className = 'ag tema-' + (t || 'escuro'); };
  const TITULOS = { escuro: ['Pronto para um', 'novo estilo?'], rose: ['Seu momento de', 'cuidar de você'], tattoo: ['Sua próxima', 'arte começa aqui'], claro: ['Agende o seu', 'horário em segundos'] };
  const ICONES = { tesoura: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.5 20 18M8.5 15.5 20 6"/>', navalha: '<path d="M3 14 14 3l3 3L6 17z"/><path d="M14 9l7 7-3 3-7-7"/>',
    barba: '<path d="M5 9c0 6 3 11 7 11s7-5 7-11"/><path d="M8 13h8"/><path d="M9 6c1 1 5 1 6 0"/>', pente: '<rect x="3" y="9" width="18" height="5" rx="1"/><path d="M5 14v5M8 14v5M11 14v5M14 14v5M17 14v5"/>',
    secador: '<circle cx="9" cy="10" r="6"/><path d="M15 10h6M9 16v5h4"/>', unha: '<path d="M8 21V10a4 4 0 0 1 8 0v11"/><path d="M10 10a2 2 0 0 1 4 0v3h-4z"/>',
    olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', agulha: '<path d="M4 20 16 8"/><path d="M14 4l6 6-3 3-6-6z"/><path d="M4 20l2-5"/>',
    flor: '<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5C10 5 14 5 12 9.5M12 14.5c-2 4.5 2 4.5 0 0M9.5 12C5 10 5 14 9.5 12M14.5 12c4.5-2 4.5 2 0 0"/>', estrela: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>' };
  const iconeServ = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] || ICONES.estrela}</svg>`;
  const escolhidos = () => L.servicos.filter(s => st.servicos.includes(s.id));
  const fazTodos = p => escolhidos().every(s => p.servicos.includes(s.id));
  const api = (m, c, b) => KC.api(m, c, b);
  const q = () => `servicos=${st.servicos.join(',')}${st.profissional ? '&profissional=' + st.profissional : ''}`;

  // ---------- tela de agendar ----------
  function desenhar() {
    const ss = escolhidos(), dur = ss.reduce((t, s) => t + s.duracao, 0), tot = ss.reduce((t, s) => t + s.preco, 0), [t1, t2] = L.titulo ? [L.titulo, L.frase || ''] : TITULOS[L.tema] || TITULOS.escuro;
    const cat = [...new Set(L.servicos.map(s => s.categoria || ''))];
    app.innerHTML = `<header class="ag-topo"${L.capa ? ` style="--capa:url('${esc(L.capa)}')"` : ''}><div class="ag-marca">${L.logo ? `<img src="${esc(L.logo)}" alt="">` : `<span>${esc(iniciais(L.nome))}</span>`}<div><small>${esc(L.segmento || '')}</small><b>${esc(L.nome)}</b></div></div>
        <p class="ag-ola">${cliente.nome ? 'Olá, ' + esc(cliente.nome.split(' ')[0]) : 'Bem-vindo'}</p><h1>${esc(t1)}<em>${esc(t2)}</em></h1>${L.endereco ? `<p class="ag-end">📍 ${esc(L.endereco)}${L.cidade ? ' · ' + esc(L.cidade) : ''}</p>` : ''}</header>
      ${!L.ativo ? `<div class="ag-aviso">A agenda online está fechada no momento. Fale com a ${esc(L.nome)} pelo <a href="https://wa.me/55${esc(L.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>.</div>` : `
      <section class="ag-sec"><h2>Serviços <small>toque para escolher (pode mais de um)</small></h2>
        ${cat.map(c => `${c && cat.length > 1 ? `<h3 class="ag-cat">${esc(c)}</h3>` : ''}<div class="ag-servs">${L.servicos.filter(s => (s.categoria || '') === c).map(s => `<button type="button" class="ag-serv ${st.servicos.includes(s.id) ? 'sel' : ''}" data-serv="${s.id}" aria-pressed="${st.servicos.includes(s.id)}">
          <span class="ag-ic">${s.foto ? `<img src="${esc(s.foto)}" alt="">` : iconeServ(s.icone)}</span><b>${esc(s.nome)}</b><span class="ag-preco">${brl(s.preco)}</span><small>${durTxt(s.duracao)}</small><i class="ag-check">✓</i></button>`).join('')}</div>`).join('')}</section>
      <section class="ag-sec ${ss.length ? '' : 'apagada'}"><h2>Profissional</h2><div class="ag-profs">
        <button type="button" class="ag-prof qualquer ${st.profissional === '' ? 'sel' : ''}" data-prof=""><span class="ag-foto"><span>✦</span></span><span><b>Qualquer profissional</b><small>o primeiro horário livre</small></span></button>
        ${L.profissionais.map(p => { const ok = !ss.length || fazTodos(p); return `<button type="button" class="ag-prof ${String(st.profissional) === String(p.id) ? 'sel' : ''}" data-prof="${p.id}" ${ok ? '' : 'disabled title="Não faz todos os serviços escolhidos"'}>
          <span class="ag-foto">${p.foto ? `<img src="${esc(p.foto)}" alt="">` : `<span>${esc(iniciais(p.nome))}</span>`}</span>
          <span class="ag-pinfo">${p.especialidades[0] ? `<small class="ag-cargo">${esc(p.especialidades[0])}</small>` : ''}<b>${esc(p.nome)}</b>${p.nota ? `<span class="ag-nota">${'★'.repeat(Math.round(p.nota))}<em>${String(p.nota).replace('.', ',')} (${p.notas})</em></span>` : ''}
          <span class="ag-tags">${p.especialidades.slice(1, 4).map(e => `<i>${esc(e)}</i>`).join('')}</span></span>${p.portfolio.length ? `<span class="ag-port" data-port="${p.id}" role="button" tabindex="0">${p.portfolio.slice(0, 3).map(f => `<img src="${esc(f)}" alt="">`).join('')}<em>ver trabalhos</em></span>` : ''}</button>`; }).join('')}</div></section>
      <section class="ag-sec ${ss.length ? '' : 'apagada'}"><h2>Data</h2><div class="ag-dias" id="dias">${st.dias.length ? st.dias.map(d => { const x = partes(d.dia); return `<button type="button" class="ag-dia ${d.dia === st.dia ? 'sel' : ''} ${d.livres ? '' : 'cheio'}" data-dia="${d.dia}" ${d.livres ? '' : 'disabled'}><small>${x.sem}</small><b>${x.d}</b><small>${x.mes}</small></button>`; }).join('') : `<p class="ag-dica">${ss.length ? 'Procurando os dias livres…' : 'Escolha um serviço para ver os dias.'}</p>`}</div></section>
      <section class="ag-sec ${st.dia ? '' : 'apagada'}"><h2>Horário</h2><div class="ag-horas">${!st.dia ? '<p class="ag-dica">Escolha o dia.</p>' : !st.horarios ? '<p class="ag-dica">Carregando os horários…</p>' : st.horarios.horarios.length ? st.horarios.horarios.map(h => `<button type="button" class="ag-hora ${h.hora === st.hora ? 'sel' : ''}" data-hora="${h.hora}" ${h.livre ? '' : 'disabled'}>${h.hora}</button>`).join('') : '<p class="ag-dica">Sem horários neste dia.</p>'}</div></section>
      <section class="ag-sec ${st.hora ? '' : 'apagada'}"><h2>Seus dados</h2><div class="ag-form">
        <label>Nome<input id="agNome" maxlength="60" autocomplete="name" value="${esc(cliente.nome || '')}"></label>
        <label>WhatsApp com DDD<input id="agZap" inputmode="tel" maxlength="16" autocomplete="tel" value="${esc(cliente.zap || '')}" placeholder="(85) 99999-9999"></label>
        <label class="largo">Observação (opcional)<input id="agObs" maxlength="200" placeholder="Ex.: degradê baixo, alergia a esmalte, referência da tatuagem"></label></div>
        <p class="ag-dica">A confirmação e o lembrete chegam no seu WhatsApp.${L.sinalPct ? ` Para segurar o horário, a loja pede um sinal de ${L.sinalPct}% por Pix (${L.sinalMinutos} min para pagar).` : ''}${L.cancelarHoras ? ` Cancelamento ou remarcação até ${L.cancelarHoras} h antes.` : ''}</p></section>
      <div class="ag-barra"><div><b>${ss.length ? esc(ss.map(s => s.nome).join(' + ')) : 'Escolha o serviço'}</b><small>${ss.length ? `${durTxt(dur)} · ${brl(tot)}${st.dia && st.hora ? ` · ${partes(st.dia).sem} ${partes(st.dia).d}/${String(st.dia.slice(5, 7))} às ${st.hora}` : ''}` : 'e depois o dia e o horário'}</small></div>
        <button type="button" class="ag-btn" id="agendar" ${ss.length && st.dia && st.hora ? '' : 'disabled'}>Agendar</button></div>`}
      ${KC.rodapeLoja()}`;
  }
  async function carregarDias() {
    st.dias = []; st.dia = ''; st.hora = ''; st.horarios = null; desenhar();
    if (!st.servicos.length) return;
    try { st.dias = await api('GET', `/api/publico/agenda/${slug}/dias?${q()}`); } catch (e) { KC.mostrarErro(e); return; }
    const primeiro = st.dias.find(d => d.livres); if (primeiro) { st.dia = primeiro.dia; await carregarHoras(false); } else desenhar();
  }
  async function carregarHoras(redesenhar = true) {
    st.hora = ''; st.horarios = null; if (redesenhar) desenhar();
    try { st.horarios = await api('GET', `/api/publico/agenda/${slug}/horarios?${q()}&dia=${st.dia}`); } catch (e) { KC.mostrarErro(e); }
    desenhar(); $(`[data-dia="${st.dia}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function portfolio(p) {
    KC.janela(`<div class="ag-galeria"><h2>${esc(p.nome)}</h2><p class="sub">${esc(p.bio || p.especialidades.join(' · '))}</p><div class="ag-gal">${p.portfolio.map(f => `<img src="${esc(f)}" alt="Trabalho de ${esc(p.nome)}" loading="lazy">`).join('')}</div>
      <button class="ag-btn" data-fechar style="width:100%;margin-top:12px">Fechar</button></div>`);
  }
  function ligar() {
    app.addEventListener('click', async e => {
      const b = e.target.closest('button,[data-port]'); if (!b || !L || !L.ativo || $('.ag-ok')) return;
      if (b.dataset.port) { e.stopPropagation(); portfolio(L.profissionais.find(p => String(p.id) === b.dataset.port)); return; }
      if (b.dataset.serv) { const id = +b.dataset.serv; st.servicos = st.servicos.includes(id) ? st.servicos.filter(x => x !== id) : [...st.servicos, id];
        if (st.profissional && !fazTodos(L.profissionais.find(p => String(p.id) === String(st.profissional)))) st.profissional = ''; await carregarDias();
        if (st.servicos.includes(id)) { kz.acao('kz-pulo'); kz.falar('Ótima escolha! ✂️ Agora escolha o profissional e o dia.', 5000, 'serv'); } return; }
      if ('prof' in b.dataset) { st.profissional = b.dataset.prof; if (st.servicos.length) await carregarDias(); else desenhar(); return; }
      if (b.dataset.dia) { st.dia = b.dataset.dia; await carregarHoras(); kz.falar('Agora é só escolher o horário. ⏰', 4000, 'dia'); return; }
      if (b.dataset.hora) { st.hora = b.dataset.hora; desenhar(); kz.acao('kz-danca'); kz.falar(`Quase lá! ${st.hora} está livre. Confira seus dados e toque em Agendar. ✨`, 6000, 'hora'); $('#agNome')?.closest('.ag-sec')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (b.id === 'agendar') agendar(b);
    });
  }
  async function agendar(b) {
    const nome = $('#agNome').value.trim(), zap = $('#agZap').value.replace(/\D/g, '');
    if (nome.length < 2) { KC.aviso('Informe seu nome.'); kz.falar('Falta só o seu nome aqui. 😉', 4000); $('#agNome').focus(); return; }
    if (zap.length < 10) { KC.aviso('Informe o WhatsApp com DDD.'); kz.falar('Coloca o WhatsApp com DDD: a confirmação chega por lá. 📱', 5000); $('#agZap').focus(); return; }
    cliente = { ...cliente, nome, zap }; try { localStorage.setItem('2kclick.cliente', JSON.stringify(cliente)); } catch { /* ignora */ }
    b.disabled = true; b.textContent = 'Agendando…';
    try {
      const r = await api('POST', `/api/publico/agenda/${slug}`, { servicos: st.servicos, profissional: st.profissional, dia: st.dia, hora: st.hora, nome, whatsapp: zap, obs: $('#agObs').value });
      history.replaceState(null, '', `/agenda/${slug}?ag=${encodeURIComponent(r.token)}`); acompanhar(r.token, true);
    } catch (e) { KC.mostrarErro(e); if (e.status === 409) await carregarHoras(); else { b.disabled = false; b.textContent = 'Agendar'; } }
  }

  // ---------- acompanhamento do agendamento ----------
  const ics = a => {
    const f = iso => iso.replace(/[-:]/g, '').replace(/\.\d+/, ''), txt = t => String(t).replace(/[,;\\]/g, m => '\\' + m).replace(/\n/g, '\\n');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KINFOR//2Kagenda//PT', 'BEGIN:VEVENT', `UID:${a.token}@2kagenda`, `DTSTAMP:${f(new Date().toISOString())}`, `DTSTART:${f(a.inicio)}`, `DTEND:${f(a.fim)}`,
      `SUMMARY:${txt(a.servicos.map(s => s.nome).join(' + ') + ' · ' + a.loja.nome)}`, `LOCATION:${txt([a.loja.endereco, a.loja.cidade].filter(Boolean).join(', '))}`, `DESCRIPTION:${txt('Com ' + a.profissional + '. ' + location.href)}`,
      'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Lembrete', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  };
  let relogio = null;
  async function acompanhar(token, novo = false) {
    let a; try { a = await api('GET', '/api/publico/agendamentos/' + encodeURIComponent(token)); } catch (e) { KC.mostrarErro(e); history.replaceState(null, '', `/agenda/${slug}`); return carregar(); }
    tema(a.loja.tema); document.body.style.setProperty('--cor1', a.loja.cor1); document.body.style.setProperty('--cor2', a.loja.cor2); document.title = `Agendamento nº ${a.numero} · ${a.loja.nome}`;
    const quando = new Date(a.inicio).toLocaleString('pt-BR', { timeZone: a.loja.fuso, weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(',', '').replace(',', ' às');
    const pix = a.status === 'aguardando_sinal' && a.loja.pix ? (() => { try { return PIX.copiaECola({ chave: a.loja.pix.chave, tipo: a.loja.pix.tipo, nome: a.loja.pix.titular || a.loja.nome, cidade: a.loja.cidade, valor: a.sinal, txid: 'AGENDA' + a.numero }); } catch { return ''; } })() : '';
    const SIT = { confirmado: ['Horário confirmado', 'ok'], aguardando_sinal: ['Falta o sinal para confirmar', 'espera'], concluido: ['Atendimento concluído', 'ok'], cancelado: ['Agendamento cancelado', 'cancel'], faltou: ['Não compareceu', 'cancel'] }[a.status];
    app.innerHTML = `<div class="ag-ok"><div class="ag-selo ${SIT[1]} ${novo ? 'novo' : ''}">${SIT[1] === 'ok' ? '✓' : SIT[1] === 'espera' ? '⏳' : '×'}</div><h1>${SIT[0]}</h1><p class="ag-num">Agendamento nº ${a.numero} · ${esc(a.loja.nome)}</p>
      <div class="ag-cartao"><div class="ag-linha"><span>Quando</span><b>${esc(quando)}</b></div><div class="ag-linha"><span>Com</span><b>${esc(a.profissional || 'profissional da loja')}</b></div>
        ${a.servicos.map(s => `<div class="ag-linha"><span>${esc(s.nome)} · ${durTxt(s.duracao)}</span><b>${brl(s.preco)}</b></div>`).join('')}<div class="ag-linha total"><span>Total</span><b>${brl(a.total)}</b></div>
        ${a.sinal ? `<div class="ag-linha"><span>Sinal ${a.sinalPago ? '(pago)' : ''}</span><b>${brl(a.sinal)}</b></div>` : ''}${a.motivo && a.status === 'cancelado' ? `<p class="ag-dica">${esc(a.motivo)}</p>` : ''}</div>
      ${a.status === 'aguardando_sinal' ? `<div class="ag-cartao ag-pix"><b>Pague o sinal de ${brl(a.sinal)} por Pix</b>${a.expira ? `<p class="ag-dica" id="agPrazo"></p>` : ''}
        ${pix ? `<img src="${QR.png(pix, 420)}" alt="QR Code do Pix com o valor do sinal"><button class="ag-btn sec" id="agCopia">Copiar Pix copia e cola</button>` : ''}
        ${a.loja.pix ? `<p>Chave ${esc(a.loja.pix.tipo)}: <b>${esc(a.loja.pix.chave)}</b><br><small>${esc(a.loja.pix.titular)}${a.loja.pix.banco ? ' · ' + esc(a.loja.pix.banco) : ''}</small></p>` : ''}
        <a class="ag-btn" target="_blank" rel="noopener" href="https://wa.me/55${esc(a.loja.whatsapp)}?text=${encodeURIComponent(`Olá! Segue o comprovante do sinal do agendamento nº ${a.numero} (${brl(a.sinal)}).`)}">${icone('zap')} Enviar comprovante</a>
        <p class="ag-dica">A loja confere o pagamento e o horário fica confirmado.</p></div>` : ''}
      ${a.status === 'concluido' ? (a.nota ? `<div class="ag-cartao">Você avaliou com ${'★'.repeat(a.nota)}. Obrigado!${a.loja.linkGoogle ? ` <a target="_blank" rel="noopener" href="${esc(a.loja.linkGoogle)}">Conte também no Google</a>` : ''}</div>`
        : `<div class="ag-cartao ag-avaliar"><b>Como foi o atendimento com ${esc(a.profissional)}?</b><div class="ag-estrelas">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-nota="${n}" aria-label="${n} estrela(s)">★</button>`).join('')}</div>
          <textarea id="agComent" rows="2" maxlength="300" placeholder="Conte o que achou (opcional)"></textarea><button class="ag-btn" id="agNota" disabled>Enviar avaliação</button></div>`) : ''}
      <div class="ag-acoes">${['confirmado', 'aguardando_sinal'].includes(a.status) ? `<button class="ag-btn sec" id="agIcs">📅 Pôr na agenda do celular</button>` : ''}
        ${a.loja.endereco && ['confirmado', 'aguardando_sinal'].includes(a.status) ? `<a class="ag-btn sec" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([a.loja.endereco, a.loja.cidade].filter(Boolean).join(', '))}">📍 Como chegar</a>` : ''}
        <a class="ag-btn sec" target="_blank" rel="noopener" href="https://wa.me/55${esc(a.loja.whatsapp)}?text=${encodeURIComponent(`Olá! Sobre o meu agendamento nº ${a.numero}.`)}">${icone('zap')} Falar com a loja</a>
        ${a.podeCancelar ? `<button class="ag-btn sec perigo" id="agRemarcar">Remarcar</button><button class="ag-btn sec perigo" id="agCancelar">Cancelar</button>` : ['confirmado', 'aguardando_sinal'].includes(a.status) && a.loja.cancelarHoras ? `<p class="ag-dica">Para cancelar ou remarcar com menos de ${a.loja.cancelarHoras} h, fale com a loja.</p>` : ''}
        <a class="ag-btn" href="/agenda/${esc(a.loja.slug)}">${['confirmado', 'aguardando_sinal'].includes(a.status) ? 'Agendar outro serviço' : 'Agendar de novo'}</a></div></div>${KC.rodapeLoja()}`;
    const ic = $('#agIcs'); if (ic) ic.onclick = () => { const u = URL.createObjectURL(new Blob([ics(a)], { type: 'text/calendar' })), l = document.createElement('a'); l.href = u; l.download = `agendamento-${a.numero}.ics`; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); };
    const cp = $('#agCopia'); if (cp) cp.onclick = () => KC.copiar(pix, 'Pix copia e cola copiado. Cole no app do seu banco.');
    const cancelar = async remarcar => { if (!confirm(remarcar ? 'Remarcar: este horário é cancelado e você escolhe outro. Continuar?' : 'Cancelar este agendamento?')) return;
      try { await api('POST', `/api/publico/agendamentos/${encodeURIComponent(token)}/cancelar`); if (remarcar) { st.servicos = a.servicos.map(s => s.id); history.replaceState(null, '', `/agenda/${slug}`); await carregar(); await carregarDias(); } else acompanhar(token); } catch (e) { KC.mostrarErro(e); } };
    const cc = $('#agCancelar'); if (cc) cc.onclick = () => cancelar(false);
    const rm = $('#agRemarcar'); if (rm) rm.onclick = () => cancelar(true);
    let nota = 0; $$('[data-nota]').forEach(b => b.onclick = () => { nota = +b.dataset.nota; $$('[data-nota]').forEach(x => x.classList.toggle('sel', +x.dataset.nota <= nota)); $('#agNota').disabled = false; });
    const en = $('#agNota'); if (en) en.onclick = KC.tentar(async () => { en.disabled = true; await api('POST', `/api/publico/agendamentos/${encodeURIComponent(token)}/avaliacao`, { nota, comentario: $('#agComent').value }); KC.aviso('Obrigado pela avaliação!'); acompanhar(token); });
    clearInterval(relogio);
    if (a.status === 'aguardando_sinal' && a.expira) { const tick = () => { const s = Math.max(0, Math.round((Date.parse(a.expira) - Date.now()) / 1000)), el = $('#agPrazo'); if (!el) return clearInterval(relogio); el.textContent = s ? `Pague em até ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} para não perder o horário.` : 'O prazo do sinal acabou. Atualize a página.'; if (!s) clearInterval(relogio); }; tick(); relogio = setInterval(tick, 1000); }
    if (a.status === 'aguardando_sinal') setTimeout(() => { if (location.search.includes(token)) acompanhar(token); }, 30000); // a loja confirma o sinal no painel
    ligarKz(a.loja);
    if (novo && a.status === 'confirmado') kz.festa(`Agendado! 🎉 Te espero ${quando}. O lembrete chega no seu WhatsApp.`);
    else if (novo && a.status === 'aguardando_sinal') kz.festa('Horário reservado! 🎉 Falta só o sinal por Pix para confirmar: copie o código aqui embaixo. 💸');
    else if (a.status === 'concluido' && !a.nota) kz.falar('E aí, gostou do atendimento? Deixa as estrelinhas aqui! ⭐', 7000, 'aval');
  }

  async function carregar() {
    if (!slug) { app.innerHTML = '<p class="ag-carregando">Agenda não encontrada.</p>'; return; }
    try { L = await api('GET', '/api/publico/agenda/' + slug); } catch (e) { app.innerHTML = `<p class="ag-carregando">${esc(e.message)}</p>`; return; }
    tema(L.tema); document.title = `${L.nome} · Agende online`;
    document.body.style.setProperty('--cor1', L.cor1); document.body.style.setProperty('--cor2', L.cor2);
    const pre = KC.param('servico'); if (pre && L.servicos.some(s => String(s.id) === pre)) st.servicos = [+pre];
    desenhar();
    if (st.servicos.length) carregarDias();
    ligarKz(L);
    setTimeout(() => {
      const nome = (cliente.nome || '').split(' ')[0]; kz.acao('kz-aceno');
      if (!L.ativo) kz.falar(`A agenda online da ${L.nome} está fechada agora. Fale com eles pelo WhatsApp! 📱`, 8000, 'oi');
      else if (!kz.tourFeito()) kz.falar(`Oi${nome ? ', ' + nome : ''}! Eu sou o K'zinho 🤖 Vou te ajudar a marcar o seu horário. Quer que eu mostre como?`, 14000, 'oi',
        [['Mostrar', () => kz.tour(), 'kz-sim'], ['Agora não', () => { kz.gravar('tour', '1'); kz.falar('Beleza! Se precisar, é só tocar em mim. 😉', 4000); }]]);
      else kz.falar(`Oi${nome ? ', ' + nome : ''}! Escolha o serviço que eu te ajudo com o resto. ✂️`, 6000, 'oi');
    }, 1500);
  }
  // ---------- K'zinho na agenda: dicas a cada passo, passeio guiado, microfone ("quero corte e barba amanhã") ----------
  function ligarKz(loja) {
    if (kz.ligado || !window.KZ) return;
    const zap = String(loja.whatsapp || '').replace(/\D/g, '');
    kz = KZ.iniciar({ chave: 'ag.' + slug, ajudante: `o ajudante da ${loja.nome}`, fimTour: 'Pronto! Agora é com você. Até já! 😉',
      tour: () => [['.ag-servs', 'Primeiro escolha o serviço. Pode escolher mais de um! ✂️'], ['.ag-profs', 'Depois o profissional. Toque nas fotos para ver os trabalhos. 💈'], ['#dias', 'Aqui você escolhe o dia. 📅'],
        ['.ag-horas', 'E aqui aparecem os horários livres. ⏰'], ['.ag-form', 'Seu nome e WhatsApp: a confirmação e o lembrete chegam por lá. 📱'], ['#agendar', 'Por fim, toque em Agendar! ✨'],
        ['.kzinho .kz-corpo', 'E eu fico aqui! Toque em mim para ajuda ou para falar no microfone. 🎤 Para tirar o som use o 🔊, e para me encolher, o –.']],
      opcoes: () => [
        L && L.ativo && !$('.ag-ok') && KZ && kz.podeOuvir ? ['ouvir', '🎤', 'Falar o que eu quero', ouvirKz] : null,
        L && !$('.ag-ok') ? ['servicos', '✂️', 'Ver os serviços', () => $('.ag-servs')?.scrollIntoView({ behavior: 'smooth', block: 'center' })] : null,
        zap.length >= 10 ? ['zap', '📱', 'Falar com a loja no WhatsApp', () => window.open(`https://wa.me/55${zap}?text=${encodeURIComponent(`Olá, ${loja.nome}! Preciso de uma ajuda para agendar.`)}`, '_blank', 'noopener')] : null].filter(Boolean) });
  }
  // Entende "quero corte e barba amanhã com o João" e já marca serviço, profissional e dia.
  function ouvirKz() {
    kz.ouvir(async frase => {
      const sa = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), f = sa(frase);
      const servs = L.servicos.filter(s => sa(s.nome).split(/\s+/).some(w => w.length > 3 && f.includes(w)));
      const prof = L.profissionais.find(p => f.includes(sa(p.nome.split(' ')[0])));
      if (!servs.length) { kz.falar(`Ouvi "${frase}", mas não achei esse serviço. Tenta de novo ou toque nele na lista. 🤔`, 6000); return; }
      st.servicos = servs.map(s => s.id); if (prof && fazTodos(prof)) st.profissional = String(prof.id);
      await carregarDias();
      const hoje = new Date(), dia = n => { const d = new Date(hoje.getTime() + n * 864e5); return d.toLocaleDateString('sv-SE', { timeZone: L.fuso || 'America/Sao_Paulo' }); };
      const quer = /depois de amanha/.test(f) ? dia(2) : /amanha/.test(f) ? dia(1) : /\bhoje\b/.test(f) ? dia(0) : '';
      if (quer && st.dias.some(d => d.dia === quer && d.livres)) { st.dia = quer; await carregarHoras(); }
      kz.festa(`Marquei ${servs.map(s => s.nome).join(' + ')}${prof && st.profissional ? ' com ' + prof.nome.split(' ')[0] : ''}! Agora escolha o horário. ⏰`);
      $('.ag-horas')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
  ligar();
  const tk = KC.param('ag');
  if (tk) acompanhar(tk); else carregar();
})();
