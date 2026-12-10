'use strict';
// Painel moderno (visão geral estilo dashboard): saudação, variação em relação ao período anterior, gráfico de linhas,
// rosca e números que sobem. Só gera HTML/SVG (sem estilo embutido) e usa as classes de painel-moderno no CSS de cada tela.
// Usado pela 2Kcloud e pela retaguarda da 2kStore (e copiado no 2Kclick).
const PM = (() => {
 const escP = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
 const fmtN = (n, d = 0) => new Intl.NumberFormat('pt-BR', {maximumFractionDigits:d, minimumFractionDigits:d}).format(Number(n) || 0);
 const moeda = c => new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format((Number(c) || 0) / 100);
 const curto = c => { const v = (Number(c) || 0) / 100; return Math.abs(v) >= 1e6 ? 'R$ ' + fmtN(v / 1e6, 1) + ' mi' : Math.abs(v) >= 1e4 ? 'R$ ' + fmtN(v / 1e3, 1) + ' mil' : moeda(c); };

 // "Bom dia / Boa tarde / Boa noite" no fuso da loja.
 function saudacao(nome, fuso = 'America/Fortaleza') {
  const h = Number(new Intl.DateTimeFormat('en-US', {timeZone:fuso, hour:'2-digit', hourCycle:'h23'}).format(new Date()));
  return `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${nome ? ', ' + escP(String(nome).split(' ')[0]) : ''}`;
 }
 // Variação em % em relação ao período anterior (▲ verde, ▼ vermelho). "inverso": subir é ruim (ex.: cancelamentos).
 function delta(atual, anterior, inverso = false) {
  if (!anterior) return atual ? '<span class="pm-delta novo">novo</span>' : '<span class="pm-delta">—</span>';
  const p = (atual - anterior) / Math.abs(anterior) * 100, bom = inverso ? p <= 0 : p >= 0;
  return `<span class="pm-delta ${Math.abs(p) < .05 ? '' : bom ? 'sobe' : 'desce'}" title="Período anterior: ${escP(String(anterior))}">${p >= 0 ? '▲' : '▼'} ${fmtN(Math.abs(p), 1)}%</span>`;
 }
 // Período anterior do mesmo tamanho, logo antes (ex.: hoje → ontem; últimos 7 dias → os 7 dias antes).
 function anterior(de, ate) {
  const d = x => new Date(x + 'T12:00:00Z'), dias = Math.round((d(ate) - d(de)) / 864e5) + 1;
  const fim = new Date(d(de).getTime() - 864e5), ini = new Date(fim.getTime() - (dias - 1) * 864e5);
  return {de:ini.toISOString().slice(0, 10), ate:fim.toISOString().slice(0, 10), dias};
 }
 // Lista de dias do período (para o gráfico não pular dia sem venda).
 function diasDe(de, ate, max = 92) {
  const l = []; for (let x = new Date(de + 'T12:00:00Z'); x <= new Date(ate + 'T12:00:00Z') && l.length < max; x.setUTCDate(x.getUTCDate() + 1)) l.push(x.toISOString().slice(0, 10));
  return l;
 }
 // Curva suave passando pelos pontos.
 const caminho = p => p.length < 2 ? (p.length ? `M${p[0][0]} ${p[0][1]}` : '') : p.reduce((s, [x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [x0, y0] = p[i - 1], cx = (x0 + x) / 2; return `${s} C${cx} ${y0} ${cx} ${y} ${x} ${y}`;
 }, '');
 // Gráfico de linhas: período atual (com área) e anterior (tracejado). pontos: [{rot, v, ant}]
 function linha(pontos, {fmt = moeda, rotAtual = 'Este período', rotAnterior = 'Período anterior', mostrarAnterior = true} = {}) {
  const W = 640, H = 220, ml = 26, mr = 26, mt = 14, mb = 26, n = pontos.length;
  if (!n) return '<p class="pm-vazio">Sem vendas no período.</p>';
  const max = Math.max(1, ...pontos.map(p => Math.max(p.v || 0, mostrarAnterior ? p.ant || 0 : 0))) * 1.1;
  const X = i => ml + (n === 1 ? (W - ml - mr) / 2 : i * (W - ml - mr) / (n - 1)), Y = v => mt + (H - mt - mb) * (1 - (v || 0) / max);
  const at = pontos.map((p, i) => [Math.round(X(i) * 10) / 10, Math.round(Y(p.v) * 10) / 10]), an = pontos.map((p, i) => [Math.round(X(i) * 10) / 10, Math.round(Y(p.ant) * 10) / 10]);
  const passo = Math.max(1, Math.ceil(n / 12));
  const grade = [0.25, 0.5, 0.75].map(f => `<line class="pm-gl" x1="${ml}" x2="${W - mr}" y1="${mt + (H - mt - mb) * f}" y2="${mt + (H - mt - mb) * f}"/>`).join('');
  const rots = pontos.map((p, i) => i % passo && i !== n - 1 ? '' : `<text class="pm-rot" x="${X(i)}" y="${H - 6}" text-anchor="middle">${escP(p.rot)}</text>`).join('');
  const area = n > 1 ? `${caminho(at)} L${at[n - 1][0]} ${H - mb} L${at[0][0]} ${H - mb} Z` : '';
  const pts = pontos.map((p, i) => `<circle class="pm-ponto" cx="${at[i][0]}" cy="${at[i][1]}" r="3.5"><title>${escP(p.rot)}: ${escP(fmt(p.v))}${mostrarAnterior ? ' · anterior ' + escP(fmt(p.ant)) : ''}</title></circle>`).join('');
  return `<svg class="pm-linha" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escP(rotAtual)}">
   <defs><linearGradient id="pmArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="pm-area-a"/><stop offset="1" class="pm-area-b"/></linearGradient></defs>
   ${grade}${area ? `<path class="pm-area" d="${area}"/>` : ''}${mostrarAnterior ? `<path class="pm-ant" pathLength="1" d="${caminho(an)}"/>` : ''}<path class="pm-atual" pathLength="1" d="${caminho(at)}"/>${pts}${rots}</svg>
   <div class="pm-legenda"><span><i class="pm-l-atual"></i>${escP(rotAtual)}</span>${mostrarAnterior ? `<span><i class="pm-l-ant"></i>${escP(rotAnterior)}</span>` : ''}</div>`;
 }
 // Rosca (ex.: formas de pagamento) com o total no meio e legenda com %.
 function rosca(itens, {fmt = moeda, centro = 'Total', max = 6} = {}) {
  let l = itens.filter(i => i.v > 0).sort((a, b) => b.v - a.v);
  if (l.length > max) l = [...l.slice(0, max - 1), {nome:'Outros', v:l.slice(max - 1).reduce((s, i) => s + i.v, 0)}];
  const tot = l.reduce((s, i) => s + i.v, 0);
  if (!tot) return '<p class="pm-vazio">Sem valores no período.</p>';
  const R = 52, C = 2 * Math.PI * R; let ac = 0;
  const seg = l.map((i, k) => { const f = i.v / tot, s = `<circle class="pm-seg pm-c${k}" cx="70" cy="70" r="${R}" stroke-dasharray="${(f * C).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-ac * C).toFixed(2)}"><title>${escP(i.nome)}: ${escP(fmt(i.v))} (${fmtN(f * 100, 1)}%)</title></circle>`; ac += f; return s; }).join('');
  return `<div class="pm-rosca"><svg viewBox="0 0 140 140" role="img" aria-label="${escP(centro)}"><circle class="pm-trilha" cx="70" cy="70" r="${R}"/><g transform="rotate(-90 70 70)">${seg}</g>
   <text x="70" y="66" text-anchor="middle" class="pm-r-rot">${escP(centro)}</text><text x="70" y="84" text-anchor="middle" class="pm-r-val">${escP(curto(tot))}</text></svg>
   <ul>${l.map((i, k) => `<li><i class="pm-c${k}"></i><span>${escP(i.nome)}</span><b>${fmtN(i.v / tot * 100, 1)}%</b></li>`).join('')}</ul></div>`;
 }
 // Números que sobem (data-pm-num="valor" data-pm-fmt="moeda|int|dec1"). Sem animação: escreve o valor final.
 function animarNumeros(raiz = document) {
  const anim = document.documentElement.dataset.animacoes !== 'off';
  for (const el of raiz.querySelectorAll('[data-pm-num]')) {
   const fim = Number(el.dataset.pmNum) || 0, f = {moeda, int:v => fmtN(Math.round(v)), dec1:v => fmtN(v, 1)}[el.dataset.pmFmt || 'int'] || (v => fmtN(v));
   if (!anim || !fim) { el.textContent = f(fim); continue; }
   const t0 = performance.now(), dur = 900, passo = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = f(el.dataset.pmFmt === 'moeda' ? Math.round(fim * e) : fim * e); if (k < 1) requestAnimationFrame(passo); };
   requestAnimationFrame(passo);
  }
 }
 // Pontos por hora sem buracos: do menor entre "ini" e a 1ª hora com venda até o maior entre "fim" e a última.
 function horas(atual, ant, ini = 8, fim = 22) {
  const tem = h => (atual[h] || 0) || (ant[h] || 0), com = [...Array(24).keys()].filter(tem);
  const a = Math.min(ini, com.length ? com[0] : ini), b = Math.max(fim, com.length ? com[com.length - 1] : fim);
  return [...Array(b - a + 1).keys()].map(k => ({rot:(a + k) + 'h', v:atual[a + k] || 0, ant:ant[a + k] || 0}));
 }
 // Barras de ranking: largura em % via JS (a página não aceita estilo embutido).
 function larguras(raiz = document) { for (const b of raiz.querySelectorAll('[data-pm-w]')) b.style.width = Math.max(2, Number(b.dataset.pmW) || 0) + '%'; }
 return {saudacao, horas, delta, anterior, diasDe, linha, rosca, animarNumeros, larguras, moeda, curto, fmtN};
})();
if (typeof module !== 'undefined') module.exports = PM;
