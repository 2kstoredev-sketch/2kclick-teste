// 2Kagenda — aba Agenda do painel: dia por profissional, sinais a confirmar, novo agendamento (balcão/WhatsApp/telefone),
// remarcar, bloquear horário, cadastro de profissionais (jornada, comissão, portfólio) e serviços (preço, duração), comissões e configuração.
'use strict';
(() => {
  const { $, $$, brl, esc, icone } = KC;
  const C = () => KC.painelCtx, q = () => C().q;
  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const soma = (dia, n) => { const [a, m, d] = dia.split('-').map(Number), x = new Date(a, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const SIT = { aguardando_sinal: ['Aguardando sinal', '#e0a400'], confirmado: ['Confirmado', '#2e9e6a'], concluido: ['Concluído', '#4c6ef5'], cancelado: ['Cancelado', '#8a8d9c'], faltou: ['Faltou', '#d64545'] };
  const ICONES = [['tesoura', 'Tesoura'], ['navalha', 'Navalha'], ['barba', 'Barba'], ['pente', 'Pente'], ['secador', 'Secador'], ['unha', 'Unha'], ['olho', 'Cílios/olhos'], ['agulha', 'Tatuagem'], ['flor', 'Estética'], ['estrela', 'Outro']];
  // Serviços de exemplo por segmento (o lojista ajusta preço e duração).
  const MODELOS = {
    barbearia: [['Corte masculino', 4000, 40, 'tesoura'], ['Barba completa', 3000, 30, 'barba'], ['Corte + barba', 6500, 70, 'navalha'], ['Pezinho', 1500, 15, 'pente'], ['Sobrancelha', 1500, 15, 'olho']],
    salao: [['Corte feminino', 8000, 60, 'tesoura'], ['Escova', 5000, 45, 'secador'], ['Coloração', 15000, 120, 'flor'], ['Manicure', 3000, 40, 'unha'], ['Pedicure', 3500, 45, 'unha']],
    estetica: [['Limpeza de pele', 12000, 60, 'flor'], ['Design de sobrancelha', 4000, 30, 'olho'], ['Massagem relaxante', 10000, 60, 'flor'], ['Drenagem linfática', 11000, 60, 'flor']],
    cilios: [['Extensão de cílios (fio a fio)', 15000, 120, 'olho'], ['Volume russo', 18000, 150, 'olho'], ['Manutenção de cílios', 8000, 60, 'olho'], ['Lash lifting', 9000, 60, 'olho']],
    tatuagem: [['Avaliação / orçamento', 0, 30, 'agulha'], ['Sessão de tatuagem (2 h)', 40000, 120, 'agulha'], ['Sessão de tatuagem (4 h)', 70000, 240, 'agulha'], ['Retoque', 10000, 60, 'agulha']]
  };
  const st = { vista: 'dia', dia: hoje(), dados: null, com: null, comDe: hoje().slice(0, 8) + '01', comAte: hoje() };

  KC.telaAgenda = () => `<div class="seg-painel" role="tablist">${[['dia', 'Agenda do dia'], ['profissionais', 'Profissionais'], ['servicos', 'Serviços'], ['comissoes', 'Comissões'], ['config', 'Configurar']].map(([v, t]) => `<button role="tab" data-agv="${v}" class="${st.vista === v ? 'sel' : ''}">${t}</button>`).join('')}</div><div id="agArea"><p class="sub">Carregando a agenda…</p></div>`;
  KC.recarregarAgenda = async () => { st.dados = null; await KC.ligarAgenda(); };
  KC.ligarAgenda = async () => {
    $$('[data-agv]').forEach(b => b.onclick = () => { st.vista = b.dataset.agv; C().desenhar(); });
    try {
      if (!st.dados || st.dados.dia !== st.dia) st.dados = await KC.api('GET', `/api/painel/agenda${q() ? q() + '&' : '?'}dia=${st.dia}`);
      if (st.vista === 'comissoes' && !st.com) st.com = await KC.api('GET', `/api/painel/agenda/comissoes${q() ? q() + '&' : '?'}de=${encodeURIComponent(new Date(st.comDe + 'T00:00:00').toISOString())}&ate=${encodeURIComponent(new Date(soma(st.comAte, 1) + 'T00:00:00').toISOString())}`);
    } catch (e) { KC.mostrarErro(e); return; }
    const area = $('#agArea'); if (!area || C().aba() !== 'agenda') return;
    area.innerHTML = { dia: vistaDia, profissionais: vistaProfs, servicos: vistaServs, comissoes: vistaCom, config: vistaConfig }[st.vista]();
    ({ dia: ligarDia, profissionais: ligarProfs, servicos: ligarServs, comissoes: ligarCom, config: ligarConfig })[st.vista]();
  };
  const recarregar = async () => { st.dados = null; st.com = null; await KC.ligarAgenda(); };
  const api = (m, c, b) => KC.api(m, c + q(), b);

  // ---------- dia ----------
  function cartaoAg(a) {
    const [sit, cor] = SIT[a.status] || [a.status, '#888'], ativo = ['aguardando_sinal', 'confirmado'].includes(a.status);
    return `<div class="ag-p-card" style="border-left-color:${cor}"><div class="linha" style="gap:8px;justify-content:space-between"><b>${hora(a.inicio)}–${hora(a.fim)} · ${esc(a.cliente)}</b><span class="selo" style="background:${cor}">${sit}</span></div>
      <div class="sub" style="margin:2px 0">#${a.numero} · ${esc(a.servicos.map(s => s.nome).join(' + '))} · <b style="color:inherit">${brl(a.total)}</b>${a.sinal ? ` · sinal ${brl(a.sinal)}${a.sinalPago ? ' pago' : ''}` : ''}${a.origem !== 'link' ? ' · ' + esc(a.origem) : ''}${a.obs ? `<br>Obs.: ${esc(a.obs)}` : ''}${a.motivo ? `<br>${esc(a.motivo)}` : ''}${a.nota ? `<br>Avaliação ${'★'.repeat(a.nota)}${a.comentario ? ' “' + esc(a.comentario) + '”' : ''}` : ''}</div>
      <div class="linha" style="gap:6px;flex-wrap:wrap;margin-top:6px">
        ${a.status === 'aguardando_sinal' ? `<button class="btn peq prim" data-ag="${a.id}" data-st="confirmado">Sinal recebido</button>` : ''}
        ${a.status === 'confirmado' ? `<button class="btn peq prim" data-ag="${a.id}" data-st="concluido">Concluir</button><button class="btn peq" data-ag="${a.id}" data-st="faltou">Faltou</button>` : ''}
        ${ativo ? `<button class="btn peq" data-remarcar="${a.id}">Remarcar</button><button class="btn peq" data-ag="${a.id}" data-st="cancelado">Cancelar</button>` : ''}
        ${a.whatsapp && a.mensagem ? `<a class="btn peq" target="_blank" rel="noopener" href="https://wa.me/55${esc(a.whatsapp.replace(/^55/, ''))}?text=${encodeURIComponent(a.mensagem)}">${icone('zap')} ${a.status === 'confirmado' ? 'Lembrete' : 'WhatsApp'}</a>` : ''}</div></div>`;
  }
  function vistaDia() {
    const d = st.dados, profs = d.profissionais.filter(p => p.ativo), vazio = !profs.length || !d.servicos.length;
    const titulo = new Date(st.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    const kpi = (r, v) => `<div class="kpi"><span>${r}</span><b>${v}</b></div>`, ok = d.agendamentos.filter(a => a.status !== 'cancelado');
    return `${!d.config.ativo ? `<div class="alerta" style="margin-bottom:12px"><b>A agenda online está desligada.</b> Os clientes ainda não conseguem marcar pelo link. Ligue em <a href="#agenda" data-agv2="config">Configurar</a>.</div>` : ''}
      ${vazio ? `<div class="cartao" style="margin-bottom:12px"><h3 style="margin-top:0">Vamos montar a sua agenda</h3><p class="sub">1) Cadastre os <b>profissionais</b> (com a jornada de cada um) · 2) Cadastre os <b>serviços</b> com preço e duração · 3) Em <b>Configurar</b>, ligue a agenda online e mande o link para os clientes.</p>
        <div class="linha" style="gap:6px;flex-wrap:wrap">${Object.keys(MODELOS).map(k => `<button class="btn peq" data-modelo="${k}">Serviços de exemplo: ${{ barbearia: 'Barbearia', salao: 'Salão de beleza', estetica: 'Estética', cilios: 'Cílios', tatuagem: 'Tatuagem' }[k]}</button>`).join('')}</div></div>` : ''}
      <div class="cartao" style="margin-bottom:12px"><div class="linha" style="gap:8px;flex-wrap:wrap">
        <button class="btn peq" data-dia="-1" aria-label="Dia anterior">‹</button><input type="date" id="agDia" value="${st.dia}"><button class="btn peq" data-dia="1" aria-label="Próximo dia">›</button><button class="btn peq" data-dia="0">Hoje</button>
        <b style="text-transform:capitalize">${esc(titulo)}</b><span class="espaco"></span>
        <button class="btn peq" id="agLink">${icone('link')} Link da agenda</button><button class="btn peq" id="agBloq">Bloquear horário</button><button class="btn prim" id="agNovo" ${vazio ? 'disabled' : ''}>${icone('mais')} Novo agendamento</button></div></div>
      <div class="grade-kpi">${kpi('Agendamentos', ok.length)}${kpi('Previsto', brl(ok.reduce((s, a) => s + a.total, 0)))}${kpi('Concluídos', d.agendamentos.filter(a => a.status === 'concluido').length)}${kpi('Faltas', d.agendamentos.filter(a => a.status === 'faltou').length)}${kpi('Aguardando sinal', d.pendentes.length)}</div>
      ${d.pendentes.length ? `<div class="cartao" style="margin:12px 0"><h3 style="margin-top:0">Sinais para conferir</h3><p class="sub">Confira o Pix no banco e toque em <b>Sinal recebido</b>. Sem pagamento no prazo, o horário volta a ficar livre sozinho.</p>${d.pendentes.map(cartaoAg).join('')}</div>` : ''}
      <div class="ag-p-cols">${profs.map(p => { const ags = d.agendamentos.filter(a => a.profissionalId === p.id), bl = d.bloqueios.filter(b => !b.profissional_id || b.profissional_id === p.id), jor = p.jornada[new Date(st.dia + 'T12:00:00').getDay()] || [];
        return `<div class="ag-p-col"><div class="ag-p-cab">${p.foto ? `<img src="${esc(p.foto)}" alt="">` : `<span>${esc(p.nome[0])}</span>`}<div><b>${esc(p.nome)}</b><small>${jor.length ? jor.map(t => t.ini + '–' + t.fim).join(', ') : 'folga'}</small></div></div>
          ${bl.map(b => `<div class="ag-p-card bloq"><b>${hora(b.inicio)}–${hora(b.fim)} · Bloqueado</b><div class="sub">${esc(b.motivo || '')}${b.profissional_id ? '' : ' (todos)'}</div><button class="btn peq" data-tirabloq="${b.id}">Liberar</button></div>`).join('')}
          ${ags.map(cartaoAg).join('') || (bl.length ? '' : '<p class="sub">Nenhum agendamento.</p>')}</div>`; }).join('') || '<p class="sub">Cadastre os profissionais para ver a agenda.</p>'}</div>`;
  }
  function ligarDia() {
    $$('[data-agv2]').forEach(a => a.onclick = e => { e.preventDefault(); st.vista = a.dataset.agv2; C().desenhar(); });
    $$('[data-dia]').forEach(b => b.onclick = () => { st.dia = b.dataset.dia === '0' ? hoje() : soma(st.dia, +b.dataset.dia); recarregar(); });
    $('#agDia').onchange = e => { if (e.target.value) { st.dia = e.target.value; recarregar(); } };
    $('#agLink').onclick = () => KC.janela(`<h2>Link da agenda online</h2><p class="sub">Mande para os clientes, ponha na bio do Instagram e no status do WhatsApp. ${st.dados.config.ativo ? '' : '<b>Ligue a agenda em Configurar para o link funcionar.</b>'}</p>
      <input class="busca" readonly value="${esc(st.dados.linkAgenda)}" style="width:100%"><div class="linha" style="margin-top:12px;gap:8px"><a class="btn" target="_blank" rel="noopener" href="${esc(st.dados.linkAgenda)}">Abrir</a><span class="espaco"></span>
      <button class="btn" id="cpLink">Copiar</button><a class="btn prim" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Agende seu horário online: ' + st.dados.linkAgenda)}">${icone('zap')} Enviar</a></div>`, j => { $('#cpLink', j).onclick = () => KC.copiar(st.dados.linkAgenda, 'Link copiado.'); });
    $('#agNovo').onclick = () => escolherHorario({ titulo: 'Novo agendamento', novo: true });
    $('#agBloq').onclick = bloquear;
    $$('[data-modelo]').forEach(b => b.onclick = KC.tentar(async () => {
      for (const [nome, preco, duracao, ic] of MODELOS[b.dataset.modelo]) await api('POST', '/api/painel/agenda/servicos', { nome, preco, duracao, icone: ic });
      if (!st.dados.profissionais.length) await api('POST', '/api/painel/agenda/profissionais', { nome: C().loja().nome.split(' ')[0] + ' (você)', comissao: 0 });
      KC.aviso('Serviços de exemplo criados. Ajuste preços e durações em Serviços.'); recarregar();
    }));
    $$('[data-ag]').forEach(b => b.onclick = KC.tentar(async () => {
      let motivo = '';
      if (b.dataset.st === 'cancelado') { motivo = prompt('Motivo do cancelamento (vai para o cliente):', 'Imprevisto na loja'); if (motivo === null) return; }
      if (b.dataset.st === 'faltou' && !confirm('Marcar que o cliente não compareceu?')) return;
      await api('POST', `/api/painel/agenda/${b.dataset.ag}/status`, { status: b.dataset.st, motivo });
      KC.aviso({ confirmado: 'Sinal recebido: horário confirmado.', concluido: 'Atendimento concluído. O cliente recebe o pedido de avaliação.', faltou: 'Falta registrada.', cancelado: 'Agendamento cancelado.' }[b.dataset.st]); recarregar();
    }));
    $$('[data-remarcar]').forEach(b => b.onclick = () => { const a = [...st.dados.agendamentos, ...st.dados.pendentes].find(x => String(x.id) === b.dataset.remarcar); escolherHorario({ titulo: `Remarcar #${a.numero} · ${a.cliente}`, ag: a }); });
    $$('[data-tirabloq]').forEach(b => b.onclick = KC.tentar(async () => { await api('DELETE', `/api/painel/agenda/bloqueios/${b.dataset.tirabloq}`); recarregar(); }));
  }
  // Janela para escolher serviço, profissional, dia e horário (novo agendamento e remarcar usam a mesma).
  function escolherHorario({ titulo, novo, ag }) {
    const d = st.dados, e = { servicos: ag ? ag.servicos.map(s => s.id) : [], prof: ag ? String(ag.profissionalId || '') : '', dia: st.dia, hora: '' };
    KC.janela(`<h2>${esc(titulo)}</h2>
      ${novo ? `<div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo" style="flex:1">Cliente<input id="nCli" maxlength="60"></label><label class="campo" style="flex:1">WhatsApp (opcional)<input id="nZap" inputmode="tel" maxlength="16"></label>
        <label class="campo">Origem<select id="nOrig"><option value="balcao">Balcão</option><option value="whatsapp">WhatsApp</option><option value="telefone">Telefone</option><option value="outro">Outro</option></select></label></div>
        <p class="sub" style="margin:8px 0 4px">Serviços</p><div class="linha" style="gap:6px;flex-wrap:wrap">${d.servicos.filter(s => s.ativo).map(s => `<label class="chave"><input type="checkbox" data-ns="${s.id}">${esc(s.nome)} · ${brl(s.preco)} · ${s.duracao} min</label>`).join('')}</div>` : ''}
      <div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:8px"><label class="campo" style="flex:1">Profissional<select id="nProf"><option value="">Qualquer um</option>${d.profissionais.filter(p => p.ativo).map(p => `<option value="${p.id}" ${String(p.id) === e.prof ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>
        <label class="campo">Dia<input type="date" id="nDia" value="${e.dia}"></label></div>
      <div id="nHoras" class="ag-p-horas"><p class="sub">Escolha ${novo ? 'os serviços e ' : ''}o dia.</p></div>
      ${novo ? '<label class="campo">Observação<input id="nObs" maxlength="200"></label>' : ''}
      <div class="linha" style="margin-top:12px"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="nOk" disabled>${novo ? 'Agendar' : 'Remarcar'}</button></div>`, (j, fechar) => {
      const horas = async () => {
        e.prof = $('#nProf', j).value; e.dia = $('#nDia', j).value; e.hora = ''; $('#nOk', j).disabled = true;
        if (novo) e.servicos = $$('[data-ns]', j).filter(x => x.checked).map(x => +x.dataset.ns);
        if (!e.servicos.length || !e.dia) { $('#nHoras', j).innerHTML = '<p class="sub">Escolha os serviços e o dia.</p>'; return; }
        try { const h = await KC.api('GET', `/api/painel/agenda/horarios${q() ? q() + '&' : '?'}servicos=${e.servicos.join(',')}&profissional=${e.prof}&dia=${e.dia}`);
          $('#nHoras', j).innerHTML = h.horarios.map(x => `<button type="button" class="btn peq ${x.livre ? '' : 'off'}" data-nh="${x.hora}" ${x.livre ? '' : 'disabled'}>${x.hora}</button>`).join('') || '<p class="sub">Sem horário livre neste dia.</p>';
          $$('[data-nh]', j).forEach(b => b.onclick = () => { e.hora = b.dataset.nh; $$('[data-nh]', j).forEach(x => x.classList.toggle('prim', x === b)); $('#nOk', j).disabled = false; });
        } catch (er) { $('#nHoras', j).innerHTML = `<p class="sub">${esc(er.message)}</p>`; }
      };
      j.addEventListener('change', ev => { if (ev.target.matches('#nProf,#nDia,[data-ns]')) horas(); });
      if (!novo) horas();
      $('#nOk', j).onclick = KC.tentar(async () => {
        if (novo) { const nome = $('#nCli', j).value.trim(); if (nome.length < 2) { KC.aviso('Informe o nome do cliente.'); return; }
          await api('POST', '/api/painel/agenda', { servicos: e.servicos, profissional: e.prof, dia: e.dia, hora: e.hora, nome, whatsapp: $('#nZap', j).value, obs: $('#nObs', j).value, origem: $('#nOrig', j).value });
        } else await api('POST', `/api/painel/agenda/${ag.id}/remarcar`, { profissional: e.prof, dia: e.dia, hora: e.hora });
        fechar(); st.dia = e.dia; KC.aviso(novo ? 'Agendado.' : 'Remarcado. O cliente recebe o novo horário.'); recarregar();
      });
    });
  }
  function bloquear() {
    const d = st.dados;
    KC.janela(`<h2>Bloquear horário</h2><p class="sub">Almoço, curso, médico, folga: ninguém consegue marcar nesse intervalo.</p>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo">Dia<input type="date" id="bDia" value="${st.dia}"></label><label class="campo">Das<input type="time" id="bIni" value="12:00"></label><label class="campo">Até<input type="time" id="bFim" value="13:00"></label></div>
      <label class="campo">Profissional<select id="bProf"><option value="">Todos (loja fechada nesse horário)</option>${d.profissionais.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label>
      <label class="campo">Motivo<input id="bMot" maxlength="80" placeholder="Almoço"></label>
      <div class="linha" style="margin-top:12px"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="bOk">Bloquear</button></div>`, (j, fechar) => {
      $('#bOk', j).onclick = KC.tentar(async () => { await api('POST', '/api/painel/agenda/bloqueios', { dia: $('#bDia', j).value, ini: $('#bIni', j).value, fim: $('#bFim', j).value, profissional: $('#bProf', j).value, motivo: $('#bMot', j).value }); fechar(); KC.aviso('Horário bloqueado.'); recarregar(); });
    });
  }

  // ---------- profissionais ----------
  function vistaProfs() {
    const ps = st.dados.profissionais;
    return `<div class="cartao"><div class="linha"><h3 style="margin:0">Profissionais</h3><span class="espaco"></span><button class="btn prim" id="pNovo">${icone('mais')} Novo profissional</button></div>
      ${ps.map(p => `<div class="item-linha" style="grid-template-columns:52px 1fr auto auto;align-items:center"><span class="ag-p-av">${p.foto ? `<img src="${esc(p.foto)}" alt="">` : esc(p.nome[0])}</span>
        <span><b>${esc(p.nome)}</b>${p.ativo ? '' : ' <span class="sub">(inativo)</span>'}<br><span class="sub">${esc(p.especialidades.join(' · ') || 'sem especialidades')} · comissão ${p.comissao}% · ${p.portfolio.length} foto(s)</span></span>
        <span class="sub">${p.jornada.map((t, d) => t.length ? DIAS[d].slice(0, 3) : '').filter(Boolean).join(' ')}</span><button class="btn peq" data-pedit="${p.id}">${icone('lapis')} Editar</button></div>`).join('') || '<p class="sub">Nenhum profissional ainda.</p>'}</div>`;
  }
  function ligarProfs() { $('#pNovo').onclick = () => editarProf(null); $$('[data-pedit]').forEach(b => b.onclick = () => editarProf(st.dados.profissionais.find(p => String(p.id) === b.dataset.pedit))); }
  function editarProf(p) {
    const x = p ? JSON.parse(JSON.stringify(p)) : { nome: '', foto: '', bio: '', especialidades: [], whatsapp: '', comissao: 40, jornada: [[], ...Array(5).fill(0).map(() => [{ ini: '09:00', fim: '12:00' }, { ini: '13:00', fim: '19:00' }]), [{ ini: '09:00', fim: '14:00' }]], portfolio: [], ativo: true };
    const jornadaHtml = () => x.jornada.map((ts, d) => `<div class="linha" style="gap:6px;align-items:center;margin:3px 0"><b style="width:70px">${DIAS[d]}</b>${[0, 1].map(n => `<input type="time" data-j="${d}-${n}-ini" value="${ts[n]?.ini || ''}"> às <input type="time" data-j="${d}-${n}-fim" value="${ts[n]?.fim || ''}">`).join('<span class="sub">e</span>')}</div>`).join('');
    KC.janela(`<h2>${p ? 'Editar' : 'Novo'} profissional</h2>
      <div class="linha" style="gap:12px;align-items:center"><span class="ag-p-av grande" id="pFotoV">${x.foto ? `<img src="${esc(x.foto)}" alt="">` : '?'}</span><button class="btn peq" id="pFoto">Foto</button></div>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo" style="flex:1">Nome<input id="pNome" maxlength="50" value="${esc(x.nome)}"></label><label class="campo">Comissão (%)<input id="pCom" inputmode="numeric" value="${x.comissao}"></label><label class="campo">WhatsApp<input id="pZap" maxlength="16" value="${esc(x.whatsapp)}"></label></div>
      <label class="campo">Especialidades (separe por vírgula; a primeira vira o "cargo")<input id="pEsp" maxlength="200" value="${esc(x.especialidades.join(', '))}" placeholder="Master barber, Corte clássico, Barba"></label>
      <label class="campo">Sobre (aparece no portfólio)<input id="pBio" maxlength="200" value="${esc(x.bio)}"></label>
      <h4 style="margin:12px 0 4px">Jornada (horário de atendimento)</h4><p class="sub" style="margin:0 0 4px">Deixe em branco o dia de folga. O segundo horário é para quem para no almoço.</p><div id="pJor">${jornadaHtml()}</div>
      <h4 style="margin:12px 0 4px">Portfólio (até 30 fotos)</h4><div class="galeria-editor" id="pPort"></div><button class="btn peq" id="pAddPort">${icone('mais')} Fotos de trabalhos</button>
      <label class="chave chave-grande" style="margin-top:10px"><input type="checkbox" id="pAtivo" ${x.ativo ? 'checked' : ''}>Ativo (aparece para os clientes)</label>
      <div class="linha" style="margin-top:12px"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="pOk">Salvar</button></div>`, (j, fechar) => {
      const port = () => { $('#pPort', j).innerHTML = x.portfolio.map((f, n) => `<div class="mini-foto"><img src="${esc(f)}" alt=""><button type="button" class="btn peq" data-tiraport="${n}">×</button></div>`).join(''); $$('[data-tiraport]', j).forEach(b => b.onclick = () => { x.portfolio.splice(+b.dataset.tiraport, 1); port(); }); };
      port();
      $('#pFoto', j).onclick = KC.tentar(async () => { x.foto = await KC.enviarFoto(q()); $('#pFotoV', j).innerHTML = `<img src="${esc(x.foto)}" alt="">`; });
      $('#pAddPort', j).onclick = KC.tentar(async () => { const n = await KC.enviarFotos(q(), 30 - x.portfolio.length); x.portfolio.push(...n); port(); });
      $('#pOk', j).onclick = KC.tentar(async () => {
        const jornada = x.jornada.map((_, d) => [0, 1].map(n => ({ ini: $(`[data-j="${d}-${n}-ini"]`, j).value, fim: $(`[data-j="${d}-${n}-fim"]`, j).value })).filter(t => t.ini && t.fim));
        const corpo = { nome: $('#pNome', j).value, foto: x.foto, bio: $('#pBio', j).value, especialidades: $('#pEsp', j).value.split(','), whatsapp: $('#pZap', j).value, comissao: parseInt($('#pCom', j).value, 10) || 0, jornada, portfolio: x.portfolio, ativo: $('#pAtivo', j).checked };
        await (p ? api('PUT', `/api/painel/agenda/profissionais/${p.id}`, corpo) : api('POST', '/api/painel/agenda/profissionais', corpo)); fechar(); KC.aviso('Profissional salvo.'); recarregar();
      });
    });
  }

  // ---------- serviços ----------
  function vistaServs() {
    const ss = st.dados.servicos, nomeP = id => st.dados.profissionais.find(p => p.id === id)?.nome || '';
    return `<div class="cartao"><div class="linha"><h3 style="margin:0">Serviços</h3><span class="espaco"></span><button class="btn prim" id="sNovo">${icone('mais')} Novo serviço</button></div>
      ${ss.map(s => `<div class="item-linha" style="grid-template-columns:1fr auto auto auto;align-items:center"><span><b>${esc(s.nome)}</b>${s.ativo ? '' : ' <span class="sub">(inativo)</span>'}${s.categoria ? ` <span class="sub">· ${esc(s.categoria)}</span>` : ''}<br>
        <span class="sub">${s.profissionais.length ? 'Só: ' + esc(s.profissionais.map(nomeP).join(', ')) : 'Todos os profissionais'}${s.retornoDias ? ` · retorno em ${s.retornoDias} dias` : ''}${s.sinal ? ' · pede sinal' : ''}</span></span>
        <b>${brl(s.preco)}</b><span class="sub">${s.duracao} min</span><button class="btn peq" data-sedit="${s.id}">${icone('lapis')} Editar</button></div>`).join('') || '<p class="sub">Nenhum serviço ainda.</p>'}</div>`;
  }
  function ligarServs() { $('#sNovo').onclick = () => editarServ(null); $$('[data-sedit]').forEach(b => b.onclick = () => editarServ(st.dados.servicos.find(s => String(s.id) === b.dataset.sedit))); }
  function editarServ(s) {
    const x = s || { nome: '', descricao: '', preco: 0, duracao: 30, icone: 'tesoura', foto: '', categoria: '', profissionais: [], retornoDias: 0, sinal: false, ativo: true };
    KC.janela(`<h2>${s ? 'Editar' : 'Novo'} serviço</h2>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo" style="flex:2">Nome<input id="sNome" maxlength="60" value="${esc(x.nome)}"></label><label class="campo" style="flex:1">Categoria (opcional)<input id="sCat" maxlength="30" value="${esc(x.categoria)}" placeholder="Cabelo"></label></div>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo">Preço (R$)<input id="sPreco" inputmode="decimal" value="${(x.preco / 100).toFixed(2).replace('.', ',')}"></label><label class="campo">Duração (min)<input id="sDur" inputmode="numeric" value="${x.duracao}"></label>
        <label class="campo">Ícone<select id="sIc">${ICONES.map(([k, n]) => `<option value="${k}" ${x.icone === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="campo">Retorno (dias, 0 = não)<input id="sRet" inputmode="numeric" value="${x.retornoDias}"></label></div>
      <label class="campo">Descrição<input id="sDesc" maxlength="200" value="${esc(x.descricao)}"></label>
      <p class="sub" style="margin:8px 0 4px">Quem faz (nenhum marcado = todos)</p><div class="linha" style="gap:6px;flex-wrap:wrap">${st.dados.profissionais.map(p => `<label class="chave"><input type="checkbox" data-sp="${p.id}" ${x.profissionais.includes(p.id) ? 'checked' : ''}>${esc(p.nome)}</label>`).join('')}</div>
      <label class="chave chave-grande" style="margin-top:8px"><input type="checkbox" id="sSinal" ${x.sinal ? 'checked' : ''}>Este serviço entra no sinal (quando o sinal estiver ligado em Configurar)</label>
      <label class="chave chave-grande"><input type="checkbox" id="sAtivo" ${x.ativo ? 'checked' : ''}>Ativo (aparece para os clientes)</label>
      <div class="linha" style="margin-top:12px"><span class="espaco"></span><button class="btn" data-fechar>Cancelar</button><button class="btn prim" id="sOk">Salvar</button></div>`, (j, fechar) => {
      $('#sOk', j).onclick = KC.tentar(async () => {
        const corpo = { nome: $('#sNome', j).value, categoria: $('#sCat', j).value, preco: KC.reais($('#sPreco', j).value || '0') || 0, duracao: parseInt($('#sDur', j).value, 10), icone: $('#sIc', j).value, retornoDias: parseInt($('#sRet', j).value, 10) || 0,
          descricao: $('#sDesc', j).value, profissionais: $$('[data-sp]', j).filter(c => c.checked).map(c => +c.dataset.sp), sinal: $('#sSinal', j).checked, ativo: $('#sAtivo', j).checked };
        await (s ? api('PUT', `/api/painel/agenda/servicos/${s.id}`, corpo) : api('POST', '/api/painel/agenda/servicos', corpo)); fechar(); KC.aviso('Serviço salvo.'); recarregar();
      });
    });
  }

  // ---------- comissões ----------
  function vistaCom() {
    const c = st.com, t = c.totais, kpi = (r, v) => `<div class="kpi"><span>${r}</span><b>${v}</b></div>`;
    return `<div class="cartao" style="margin-bottom:12px"><div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo" style="flex-direction:row;align-items:center;gap:6px">De <input type="date" id="cDe" value="${st.comDe}"></label>
      <label class="campo" style="flex-direction:row;align-items:center;gap:6px">até <input type="date" id="cAte" value="${st.comAte}"></label></div></div>
      <div class="grade-kpi">${kpi('Atendimentos', t.atendimentos)}${kpi('Faturamento', brl(t.faturamento))}${kpi('Ticket médio', brl(t.ticket))}${kpi('Comissões', brl(t.comissao))}${kpi('Faltas', t.faltas)}${kpi('Cancelados', t.cancelados)}</div>
      <div class="cartao" style="margin-top:12px;overflow-x:auto"><table class="tabela tabela-rel"><thead><tr><th>Profissional</th><th>Atendimentos</th><th>Produção</th><th>%</th><th>Comissão</th><th>Faltas</th><th>Nota</th></tr></thead><tbody>
      ${c.profissionais.map(p => `<tr><td><b>${esc(p.nome)}</b></td><td>${p.atendimentos}</td><td>${brl(p.total)}</td><td>${p.pct}%</td><td><b>${brl(p.comissao)}</b></td><td>${p.faltas}</td><td>${p.nota ? '★ ' + String(p.nota).replace('.', ',') : '–'}</td></tr>`).join('')}</tbody></table>
      <p class="sub">Conta só os atendimentos <b>concluídos</b> no período.</p></div>`;
  }
  function ligarCom() { const r = () => { st.comDe = $('#cDe').value || st.comDe; st.comAte = $('#cAte').value || st.comAte; st.com = null; KC.ligarAgenda(); }; $('#cDe').onchange = $('#cAte').onchange = r; }

  // ---------- configuração ----------
  function vistaConfig() {
    const c = st.dados.config;
    return `<div class="cartao"><label class="chave chave-grande"><input type="checkbox" id="cfAtivo" ${c.ativo ? 'checked' : ''}>Agenda online ligada (clientes marcam pelo link)</label>
      <p class="sub">Link: <a href="${esc(st.dados.linkAgenda)}" target="_blank" rel="noopener">${esc(st.dados.linkAgenda)}</a></p>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo">Visual<select id="cfTema">${[['escuro', 'Escuro e dourado (barbearia)'], ['rose', 'Rosé (salão e estética)'], ['tattoo', 'Preto e vermelho (tatuagem)'], ['claro', 'Claro com as cores da loja']].map(([k, n]) => `<option value="${k}" ${c.tema === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="campo" style="flex:1">Título (opcional)<input id="cfTit" maxlength="50" value="${esc(c.titulo)}" placeholder="Pronto para um"></label><label class="campo" style="flex:1">Destaque do título<input id="cfFrase" maxlength="90" value="${esc(c.frase)}" placeholder="novo estilo?"></label></div>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo">Horários de quantos em quantos minutos<input id="cfGrade" inputmode="numeric" value="${c.grade}"></label><label class="campo">Antecedência mínima (min)<input id="cfAnt" inputmode="numeric" value="${c.antecedencia}"></label>
        <label class="campo">Agendar até quantos dias<input id="cfDias" inputmode="numeric" value="${c.dias}"></label><label class="campo">Cancelar/remarcar até (horas antes)<input id="cfCanc" inputmode="numeric" value="${c.cancelarHoras}"></label></div>
      <h4 style="margin:12px 0 4px">Sinal por Pix (diminui as faltas)</h4>
      <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="campo">Sinal (% do valor · 0 = sem sinal)<input id="cfSinal" inputmode="numeric" value="${c.sinalPct}"></label><label class="campo">Prazo para pagar (min)<input id="cfPrazo" inputmode="numeric" value="${c.sinalMinutos}"></label></div>
      <p class="sub">${st.dados.pix ? 'Usa a chave Pix de Minha loja. O cliente vê o QR Code com o valor e manda o comprovante; você confirma em "Sinal recebido". Sem pagamento no prazo, o horário volta a ficar livre.' : '<b>Cadastre a chave Pix em Minha loja para cobrar sinal.</b>'}
        ${st.dados.whatsappApi ? ' Confirmação e lembretes (24 h e 2 h antes) saem sozinhos pelo WhatsApp oficial.' : ' Sem o WhatsApp oficial ligado, a confirmação e o lembrete ficam no botão "Lembrete" de cada agendamento, com a mensagem pronta.'}</p>
      <p style="margin-top:12px"><button class="btn prim" id="cfOk">${icone('check')} Salvar</button></p></div>`;
  }
  function ligarConfig() {
    $('#cfOk').onclick = KC.tentar(async () => {
      await api('PATCH', '/api/painel/agenda/config', { ativo: $('#cfAtivo').checked, tema: $('#cfTema').value, titulo: $('#cfTit').value, frase: $('#cfFrase').value, grade: parseInt($('#cfGrade').value, 10), antecedencia: parseInt($('#cfAnt').value, 10),
        dias: parseInt($('#cfDias').value, 10), cancelarHoras: parseInt($('#cfCanc').value, 10), sinalPct: parseInt($('#cfSinal').value, 10) || 0, sinalMinutos: parseInt($('#cfPrazo').value, 10) });
      KC.aviso('Agenda configurada.'); recarregar();
    });
  }
})();
