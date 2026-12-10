// 2Kclick — Visão geral do painel do lojista (estilo dashboard, o mesmo da 2kStore e da 2Kcloud): vendas do período com a
// variação em relação ao período anterior, pedidos por hora ou por dia, formas de pagamento, mais pedidos, tipos de pedido,
// fidelidade e cupons, avaliação e os últimos pedidos. Usa o mesmo relatório da aba Relatórios.
'use strict';
(() => {
  const { $, $$, esc, brl } = KC;
  const st = { per: 'hoje', cache: {} };
  const dia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const soma = (s, n) => { const [a, m, d] = s.split('-').map(Number); return dia(new Date(a, m - 1, d + n)); };
  const inicioDe = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  function periodo() {
    const hoje = dia(new Date());
    const [de, ate] = st.per === 'ontem' ? [soma(hoje, -1), soma(hoje, -1)] : st.per === '7' ? [soma(hoje, -6), hoje] : st.per === 'mes' ? [hoje.slice(0, 8) + '01', hoje] : [hoje, hoje];
    return { de, ate };
  }
  async function buscar(de, ate) {
    const k = de + '|' + ate; if (st.cache[k] && Date.now() - st.cache[k].em < 30000) return st.cache[k].d;
    const { q } = KC.painelCtx, ini = inicioDe(de).toISOString(), fim = inicioDe(soma(ate, 1)).toISOString();
    const d = await KC.api('GET', `/api/painel/relatorio${q ? q + '&' : '?'}de=${encodeURIComponent(ini)}&ate=${encodeURIComponent(fim)}`);
    st.cache[k] = { em: Date.now(), d }; return d;
  }
  function numeros(d) {
    const val = d.pedidos.filter(p => p.status !== 'cancelado'), canc = d.pedidos.filter(p => p.status === 'cancelado');
    const porHora = Array(24).fill(0), porDia = {}, tipos = {}, itens = {};
    for (const p of val) {
      const t = new Date(p.criado); porHora[t.getHours()] += p.total; const k = dia(t); porDia[k] = (porDia[k] || 0) + p.total;
      tipos[p.tipo] = (tipos[p.tipo] || 0) + 1;
      for (const i of p.itens || []) { const x = itens[i.nome] ??= { nome: i.nome, qtd: 0, v: 0 }; x.qtd += i.qtd || 1; x.v += i.total || 0; }
    }
    return { fat: d.resumo.faturamento, qtd: val.length, ticket: d.resumo.ticketMedio, canc: canc.length, valorCanc: canc.reduce((s, p) => s + p.total, 0),
      descontos: val.reduce((s, p) => s + (p.desconto || 0), 0), fid: val.filter(p => p.fidelidade).length, cupons: val.filter(p => p.cupom).length,
      clientes: d.clientes.length, novos: d.clientes.filter(c => c.primeiro >= d.de).length, nota: d.resumo.notaMedia, notas: d.resumo.qtdNotas,
      formas: Object.entries(d.resumo.porForma).map(([nome, v]) => ({ nome, v })), itens: Object.values(itens).sort((a, b) => b.v - a.v),
      porHora, porDia, tipos, ultimos: [...d.pedidos].sort((a, b) => String(b.criado).localeCompare(String(a.criado))).slice(0, 6) };
  }
  const TIPOS = { entrega: '🛵 Entrega', retirada: '🥡 Retirada', mesa: '🍽 Mesa' };
  const STATUS = { novo: 'Novo', preparo: 'Em preparo', saiu: 'Saiu', pronto: 'Pronto', entregue: 'Concluído', cancelado: 'Cancelado' };
  KC.telaVisao = () => `<div id="visaoArea"><p class="sub">Carregando a visão geral…</p></div>`;
  KC.ligarVisao = async () => {
    const alvo = $('#visaoArea'); if (!alvo) return;
    const { loja } = KC.painelCtx, l = loja(), P = periodo(), ant = PM.anterior(P.de, P.ate), umDia = P.de === P.ate;
    let d, a;
    try { [d, a] = await Promise.all([buscar(P.de, P.ate), buscar(ant.de, ant.ate)]); } catch (e) { alvo.innerHTML = ''; KC.mostrarErro(e); return; }
    if (!$('#visaoArea')) return;
    const x = numeros(d), y = numeros(a);
    const rot = { hoje: ['Hoje', 'Ontem'], ontem: ['Ontem', 'Anteontem'], 7: ['Últimos 7 dias', '7 dias antes'], mes: ['Este mês', 'Mesmo período antes'] }[st.per];
    const pontos = umDia ? PM.horas(x.porHora, y.porHora, 10, 23)
      : (() => { const ds = PM.diasDe(P.de, P.ate), da = PM.diasDe(ant.de, ant.ate); return ds.map((k, i) => ({ rot: k.slice(8) + '/' + k.slice(5, 7), v: x.porDia[k] || 0, ant: y.porDia[da[i]] || 0 })); })();
    const kpi = (r, v, f, cur, prev, inv, extra = '') => `<div class="pm-kpi"><span class="pm-k-rot">${r}</span><b data-pm-num="${v}" data-pm-fmt="${f}">${f === 'moeda' ? brl(v) : PM.fmtN(v)}</b>${PM.delta(cur, prev, inv)}${extra}</div>`;
    const pil = (v, r) => `<button type="button" class="pm-pil ${st.per === v ? 'sel' : ''}" data-vper="${v}">${r}</button>`;
    const top = x.itens[0], maxI = Math.max(1, ...x.itens.slice(0, 6).map(i => i.v)), totTipos = Object.values(x.tipos).reduce((s, n) => s + n, 0);
    const fidAtiva = !!(l.config.fidelidade || {}).ativo;
    alvo.innerHTML = `<section class="pm">
      <div class="pm-topo"><div><h2 class="pm-ola">${PM.saudacao((KC.painelCtx.eu && KC.painelCtx.eu()?.nome) || '')} 👋</h2><p class="pm-sub">${esc(l.nome)} · ${umDia ? P.de.split('-').reverse().join('/') : P.de.split('-').reverse().join('/') + ' a ' + P.ate.split('-').reverse().join('/')}</p></div>
        <div class="pm-filtros">${pil('hoje', 'Hoje')}${pil('ontem', 'Ontem')}${pil('7', '7 dias')}${pil('mes', 'Este mês')}<a class="pm-pil pm-exp" href="#relatorios">📊 Relatórios</a></div></div>
      <div class="pm-grade">
        <div class="pm-cartao pm-heroi"><span class="pm-k-rot">Vendas</span><b class="pm-grande" data-pm-num="${x.fat}" data-pm-fmt="moeda">${brl(x.fat)}</b>
          <span class="pm-linha-d">${PM.delta(x.fat, y.fat)} <small>vs ${rot[1].toLowerCase()} (${brl(y.fat)})</small></span>
          <span class="pm-mini"><span>Clientes <b>${PM.fmtN(x.clientes)}</b></span><span>Novos <b>${PM.fmtN(x.novos)}</b></span><span>Descontos <b>${brl(x.descontos)}</b></span>${x.nota ? `<span>Nota <b>★ ${String(x.nota).replace('.', ',')}</b> (${x.notas})</span>` : ''}</span>
          <a class="pm-ver" href="#pedidos">Ver os pedidos ›</a></div>
        <div class="pm-kpis">${kpi('Pedidos', x.qtd, 'int', x.qtd, y.qtd)}${kpi('Ticket médio', x.ticket, 'moeda', x.ticket, y.ticket)}
          <div class="pm-kpi"><span class="pm-k-rot">Tipos de pedido</span>${totTipos ? Object.entries(x.tipos).sort((p, q) => q[1] - p[1]).map(([t, n]) => `<small class="pm-tipo">${TIPOS[t] || esc(t)} <strong>${PM.fmtN(n)}</strong> (${PM.fmtN(n / totTipos * 100, 0)}%)</small>`).join('') : '<small>Nenhum pedido ainda.</small>'}</div>
          ${kpi('Cancelados', x.canc, 'int', x.canc, y.canc, true, `<small>${brl(x.valorCanc)}</small>`)}</div>
        <div class="pm-cartao pm-destaque"><span class="pm-k-rot">${fidAtiva ? '⭐ Programa de fidelidade' : '🏆 Mais pedido'}</span>${fidAtiva
          ? `<b class="pm-dest-nome">${PM.fmtN(x.fid)} prêmio${x.fid === 1 ? '' : 's'} usado${x.fid === 1 ? '' : 's'}</b><span class="pm-dest-val">${PM.fmtN(x.clientes)} clientes</span><small>${(l.config.fidelidade.modo === 'pontos') ? `1 ponto a cada ${brl(l.config.fidelidade.cada)} · prêmio com ${l.config.fidelidade.meta} pontos` : `A cada ${l.config.fidelidade.pedidos} pedidos`} · ${l.config.fidelidade.pct}% de desconto</small>`
          : top ? `<b class="pm-dest-nome">${esc(top.nome)}</b><span class="pm-dest-val">${brl(top.v)}</span><span class="pm-barra"><i data-pm-w="${x.fat ? Math.round(top.v / x.fat * 100) : 0}"></i></span><small>${PM.fmtN(top.qtd)} vendidos · ${x.fat ? PM.fmtN(top.v / x.fat * 100, 1) : 0}% das vendas</small>` : '<b class="pm-dest-nome">Sem pedidos ainda</b>'}
          <span class="pm-chips"><a href="#loja">🎟️ ${PM.fmtN(x.cupons)} com cupom</a><a href="#pedidos">🧾 ${PM.fmtN(x.qtd)} pedidos</a></span></div>
      </div>
      <div class="pm-grade2">
        <div class="pm-cartao"><div class="pm-c-cab"><h3>${umDia ? 'Vendas por hora' : 'Vendas por dia'}</h3><span class="pm-sub">${rot[0]} × ${rot[1].toLowerCase()}</span></div>${PM.linha(pontos, { rotAtual: rot[0], rotAnterior: rot[1] })}</div>
        <div class="pm-cartao"><div class="pm-c-cab"><h3>Formas de pagamento</h3></div>${PM.rosca(x.formas, { centro: 'Vendido' })}</div>
      </div>
      <div class="pm-grade2">
        <div class="pm-cartao"><div class="pm-c-cab"><h3>Mais pedidos</h3><a class="pm-ver" href="#cardapio">Cardápio ›</a></div><div class="pm-ranking">${x.itens.slice(0, 6).map((i, n) => `<div class="pm-rk"><span class="pm-pos">${n + 1}</span><span class="pm-rk-n"><b>${esc(i.nome)}</b><span class="pm-barra"><i data-pm-w="${Math.round(i.v / maxI * 100)}"></i></span><small>${PM.fmtN(i.qtd)} vendidos</small></span><span class="pm-rk-v"><b>${brl(i.v)}</b></span></div>`).join('') || '<p class="pm-vazio">Sem pedidos no período.</p>'}</div></div>
        <div class="pm-cartao"><div class="pm-c-cab"><h3>Últimos pedidos</h3><a class="pm-ver" href="#pedidos">Ver todos ›</a></div><div class="pm-atividade">${x.ultimos.map(p => `<div class="pm-at"><span class="pm-at-ic">${p.tipo === 'entrega' ? '🛵' : p.tipo === 'mesa' ? '🍽' : '🥡'}</span><span><b>${esc(p.cliente)}</b><small>nº ${p.numero} · ${new Date(p.criado).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${STATUS[p.status] || esc(p.status)}</small></span><b>${brl(p.total)}</b></div>`).join('') || '<p class="pm-vazio">Sem pedidos no período.</p>'}</div></div>
      </div></section>`;
    PM.animarNumeros(alvo); PM.larguras(alvo);
    $$('[data-vper]', alvo).forEach(b => b.onclick = () => { st.per = b.dataset.vper; KC.ligarVisao(); });
  };
})();
