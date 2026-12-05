'use strict';
// Assistente K'Zinho — ajudante animado e falante da K'INFOR (padrão da casa).
// Extensão do piloto (2kStore/KFood/KPix) para a tela de ENTRAR do 2kclick
// (ambiente de TESTE). Mesmo comportamento e regras do padrão: convite
// "Toque aqui que eu te ajudo!" (o toque aceita a ajuda e destrava a voz,
// que os navegadores só liberam após interação); emotes expressivos estilo
// "winks" modernos (transformações CSS sobre o mascote oficial, sem vídeo
// embutido); dicas próprias do 2kclick (login da loja/revenda, demonstração,
// pedido de teste); "Chamar o suporte" tenta a dica correspondente antes de
// abrir o WhatsApp da K'INFOR com a mensagem pronta (sistema/versão, tela,
// e-mail digitado — nunca a senha); no erro de login, oferece copiar o erro
// (sempre limpo por kzLimpar()), enviar ao suporte ou gerar o "cartão do
// erro" (print montado na hora via canvas, com prévia — nada é enviado
// automaticamente).
// Nesta tela, os erros de uso do login chegam pelo aviso (.toast) do KC — é
// ele que o K'Zinho vigia. Os erros de sistema abrem a janela do próprio
// 2kclick, que JÁ traz "Copiar erro" e "Enviar ao suporte" (padrão da casa):
// com a janela aberta, o K'Zinho fica quieto, atrás dela, sem duplicar.
// LIMITAÇÃO deste ambiente de teste: o login completo depende do servidor
// do 2kclick (o GitHub Pages não tem /api) — o assistente atua na camada
// visual/demonstração da tela de entrar.
// Desempenho: animações só com transform/opacity; aba oculta = tudo pausa;
// desligar a AJUDA para o assistente por completo (sem timers nem
// observadores rodando). MINIMIZAR encolhe para um selo discreto ("ajuda
// aqui"), para animação/voz/timers, mas continua visível — um toque
// restaura tudo; o estado PERSISTE no aparelho, junto dos três controles:
//   ajuda    -> localStorage '2kclick.kzinho.ajuda'
//   voz      -> localStorage '2kclick.kzinho.voz'
//   animação -> localStorage '2kclick.kzinho.animacao' (respeita o ajuste
//               global do 2kclick, data-animacoes, e prefers-reduced-motion)
//   minimizado -> localStorage '2kclick.kzinho.minimizado'
(() => {
const kzVersao = (window.KC && KC.VERSAO) || '0.15.0';
const kzChaves = {ajuda:'2kclick.kzinho.ajuda', voz:'2kclick.kzinho.voz', animacao:'2kclick.kzinho.animacao', minimizado:'2kclick.kzinho.minimizado'};
const kzLerPref = (chave, padrao) => { try { return localStorage.getItem(chave) || padrao; } catch { return padrao; } };
const kzGravarPref = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch {} };
const kzAnimPadrao = () => (document.documentElement.dataset.animacoes === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) ? 'off' : 'on';
const kzPrefs = {
 ajuda: kzLerPref(kzChaves.ajuda, 'on'),
 voz: kzLerPref(kzChaves.voz, 'on'),
 animacao: kzLerPref(kzChaves.animacao, null) || kzAnimPadrao()
};
const kzAnimLigada = () => kzPrefs.animacao === 'on' && document.documentElement.dataset.animacoes !== 'off';

// Página atual: 'entrar' (login), 'painel' (lojista) ou 'revenda'.
// Nos painéis, o K'Zinho roda em MODO GLOBAL (contexto por aba, sem
// rotação automática de dicas) — ver o bloco global no fim do arquivo.
// A vitrine do cliente final (loja.html) NÃO carrega este arquivo: ela
// terá o ajudante próprio dela (Modo Vitrine, em definição).
const kzPagina = /painel\.html/.test(location.pathname) ? 'painel' : /revenda\.html/.test(location.pathname) ? 'revenda' : 'entrar';
const kzGlobal = kzPagina !== 'entrar';

const kzDicas = [
 {t:'Oi! Eu sou o K’Zinho, seu ajudante! Toque em mim que eu te mostro os caminhos.', emote:'aceno'},
 {t:'Entre com o e-mail e a senha que a K’INFOR passou para você.', emote:'apontar', alvo:'#email'},
 {t:'É a revenda K’INFOR ou a sua loja? Os dois entram por aqui — depois do login, eu levo você ao painel certo.', emote:'pensar'},
 {t:'Esqueceu a senha? Peça uma nova ao suporte K’INFOR pelo WhatsApp (85) 98765-3651.', emote:'apontar', alvo:'#senha'},
 {t:'Ainda não tem a sua loja? Na página inicial, toque em “Quero uma loja” e fale com a K’INFOR.', emote:'rir'},
 {t:'Quer ver como funciona? Na demonstração você faz um pedido de teste e vê ele chegar no painel da loja — igualzinho ao pedido de verdade!', emote:'comemorar'},
 {t:'Travou em alguma coisa? Toque em “Chamar o suporte” aqui embaixo que eu já levo a mensagem prontinha para a K’Infor.', emote:'comemorar'}
];
const kzProblemas = [
 {id:'entrar', rotulo:'Não consigo entrar', dica:'Confere comigo: o e-mail é o mesmo que a K’INFOR cadastrou para a sua loja ou revenda? E veja se o Caps Lock está ligado, porque a senha diferencia maiúsculas de minúsculas!'},
 {id:'senha', rotulo:'Esqueci a senha', dica:'A senha nova é com o suporte K’INFOR: chama no WhatsApp (85) 98765-3651 que a equipe gera outra para você.'},
 {id:'demo', rotulo:'Quero ver a demonstração', dica:'Na demonstração você monta um pedido de teste no cardápio e vê ele cair no painel da loja, igual ao pedido de verdade. Quer abrir agora?', demo:true},
 {id:'outro', rotulo:'Outro problema', dica:''}
];

let kzIdx = 0, kzModo = 'convite', kzRodando = false, kzInteragiu = false;
let kzTimerDica = null, kzTimerEmote = null, kzTimerBalao = null, kzTimerEmoteCls = null, kzDestaqueEl = null, kzTimerErro = null;
let kzUltimoErro = '', kzProblemaAtual = '';
let kzObsErro = null, kzErroUltimoTexto = '';
let kzMinimizado = kzLerPref(kzChaves.minimizado, 'off') === 'on';

const kzEl = id => document.getElementById(id);

// ---------- voz ----------
// ---------- voz CORRIGIDA (padrão da casa, igual ao 2kStore global) ----------
// A lista de vozes carrega de forma assíncrona (voiceschanged) e, no iOS,
// só depois da primeira interação: recarrega no início, no evento e a cada
// interação. Prefere voz pt-BR LOCAL (as de rede podem falhar em silêncio);
// resume() antes de falar; cancel() só quando algo está falando/enfileirado
// (no iOS, cancelar logo antes de falar engole a frase); se a fala falhar,
// tenta 1x sem forçar a voz; se o aparelho não tiver síntese de voz, avisa
// UMA vez por sessão no balão — nunca falha em silêncio. A voz é a
// instalada no aparelho/navegador do usuário.
let kzVozes = [], kzVozEscolhida = null, kzVozAvisou = false;
function kzCarregarVozes() {
 if (!('speechSynthesis' in window)) return;
 let vs = [];
 try { vs = speechSynthesis.getVoices() || []; } catch { vs = []; }
 if (vs.length) kzVozes = vs;
 kzVozEscolhida = kzVozes.find(v => /pt[-_]BR/i.test(v.lang) && v.localService)
  || kzVozes.find(v => /pt[-_]BR/i.test(v.lang))
  || kzVozes.find(v => /^pt/i.test(v.lang)) || null;
}
function kzVozBR() { if (!kzVozes.length) kzCarregarVozes(); return kzVozEscolhida; }
if ('speechSynthesis' in window) { kzCarregarVozes(); try { speechSynthesis.addEventListener('voiceschanged', kzCarregarVozes); } catch {} }
function kzAvisarSemVoz() {
 if (kzVozAvisou) return;
 kzVozAvisou = true;
 if (kzPrefs.ajuda === 'on' && !kzMinimizado) kzMostrarBalao('Neste aparelho o navegador não tem voz em português — por aqui eu falo só por texto, tá? As dicas continuam no balão!');
}
function kzPararFala() { if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch {} } }
function kzFalar(texto, tentativa = 0) {
 if (kzPrefs.voz !== 'on' || kzPrefs.ajuda !== 'on' || !kzInteragiu) return;
 if (!('speechSynthesis' in window)) { kzAvisarSemVoz(); return; }
 try {
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  if (speechSynthesis.resume) speechSynthesis.resume();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR';
  if (!tentativa) { const v = kzVozBR(); if (v) u.voice = v; }
  u.rate = 1.03;
  u.onerror = () => { if (!tentativa) kzFalar(texto, 1); else kzAvisarSemVoz(); };
  speechSynthesis.speak(u);
 } catch { if (!tentativa) kzFalar(texto, 1); }
}
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { kzInteragiu = true; kzCarregarVozes(); }, {capture:true}));

// ---------- emotes ----------
const kzMapa = {pulo:'kz-pulo', giro:'kz-giro', aceno:'kz-aceno', rir:'kz-rir', pensar:'kz-pensar', apontar:'kz-apontar', convite:'kz-convite', comemorar:'kz-pulo'};
const kzDur = {'kz-pulo':1000, 'kz-giro':1000, 'kz-aceno':900, 'kz-rir':1100, 'kz-pensar':1700, 'kz-apontar':1100, 'kz-convite':0};
function kzLimparEmote() {
 const bot = kzEl('kzBot');
 if (bot) for (const c of Object.values(kzMapa)) bot.classList.remove(c);
 clearTimeout(kzTimerEmoteCls);
}
function kzEmote(nome) {
 const bot = kzEl('kzBot');
 if (!bot || kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 if (!kzAnimLigada() && nome !== 'convite') return;
 const cls = kzMapa[nome]; if (!cls) return;
 kzLimparEmote();
 void bot.offsetWidth;
 bot.classList.add(cls);
 if (nome === 'comemorar') kzParticulas();
 const d = kzDur[cls];
 if (d) kzTimerEmoteCls = setTimeout(() => bot.classList.remove(cls), d);
}
function kzParticulas() {
 const camada = document.querySelector('#kzinho .kz-particulas');
 if (!camada || !kzAnimLigada()) return;
 const simbolos = ['♥', '★', '✦'], cores = ['#ff3ea5', '#ffd200', '#1fcf7a', '#b13cff'];
 for (let i = 0; i < 7; i++) {
  const s = document.createElement('i');
  s.textContent = simbolos[i % simbolos.length];
  s.style.setProperty('--dx', `${Math.round(Math.random() * 90 - 45)}px`);
  s.style.left = `${18 + Math.random() * 64}%`;
  s.style.color = cores[i % cores.length];
  s.style.fontSize = `${13 + Math.round(Math.random() * 10)}px`;
  camada.appendChild(s);
  setTimeout(() => s.remove(), 1250);
 }
}

// ---------- balão e dicas ----------
function kzMostrarBalao(html, manter = false) {
 const balao = kzEl('kzBalao');
 if (!balao || kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 balao.innerHTML = html;
 balao.hidden = false;
 clearTimeout(kzTimerBalao);
 if (!manter) kzTimerBalao = setTimeout(() => { balao.hidden = true; }, 9000);
}
function kzDestaque(seletor) {
 if (kzDestaqueEl) { kzDestaqueEl.classList.remove('kz-destaque'); kzDestaqueEl = null; }
 if (!seletor) return;
 const alvo = document.querySelector(seletor);
 if (alvo) {
  alvo.classList.add('kz-destaque');
  kzDestaqueEl = alvo;
  setTimeout(() => { alvo.classList.remove('kz-destaque'); if (kzDestaqueEl === alvo) kzDestaqueEl = null; }, 3600);
 }
}
function kzMostrarDica(i, falar = false) {
 const d = kzDicas[i % kzDicas.length];
 kzModo = 'dicas';
 kzMostrarBalao(d.t);
 if (d.emote) kzEmote(d.emote);
 kzDestaque(d.alvo);
 if (falar) kzFalar(d.t);
}
function kzProxima(falar = false) { kzIdx = (kzIdx + 1) % kzDicas.length; kzMostrarDica(kzIdx, falar); }
function kzConvite() {
 if (kzGlobal) return; // nos painéis, quem convida é a apresentação da aba
 if (kzPrefs.ajuda !== 'on' || !kzEl('kzBalao') || kzMinimizado) return;
 kzModo = 'convite';
 kzMostrarBalao('Toque aqui que eu te ajudo!', true);
 kzEmote('convite');
 clearTimeout(kzTimerBalao);
 kzTimerBalao = setTimeout(() => { if (kzModo === 'convite') { const b = kzEl('kzBalao'); if (b) b.hidden = true; kzLimparEmote(); } }, 14000);
}
function kzComecar() {
 if (kzRodando) return;
 kzRodando = true;
 kzInteragiu = true;
 kzLimparEmote();
 kzMostrarDica(0, true);
}

// ---------- Chamar o suporte ----------
function kzLimpar(txt) {
 if (!txt) return '';
 return String(txt)
  .replace(/(senha|password|passwd|pwd)(\s*[:=]\s*)\S+/gi, '$1$2•••')
  .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, 'CPF •••')
  .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, 'CNPJ •••')
  .replace(/\b\d{13,19}\b/g, '••••')
  .replace(/(token|chave de acesso|api[-_ ]?key)(\s*[:=]\s*)\S+/gi, '$1$2•••')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, 'e-mail •••');
}
function kzContexto(problema, erro) {
 const linhas = ['Olá, suporte K’Infor! Preciso de ajuda.',
  `• Sistema: 2Kclick — versão ${kzVersao}`,
  `• Tela: ${kzNomeTelaKC()}`];
 if (kzGlobal) {
  const marca = (document.querySelector('#marca')?.textContent || '').trim().replace(/\s+/g, ' ');
  linhas.push(`• ${kzPagina === 'revenda' ? 'Revenda' : 'Loja'}: ${marca ? kzLimpar(marca) : '(não identificada)'}`);
 } else {
  const email = (kzEl('email')?.value || '').trim();
  linhas.push(`• E-mail digitado: ${email || '(não informado)'}`);
 }
 linhas.push(`• Problema: ${kzLimpar(problema)}`);
 if (erro) linhas.push(`• Mensagem de erro: ${kzLimpar(erro)}`);
 return linhas.join('\n');
}
function kzMensagemSuporte(problema, erro) {
 return 'https://wa.me/5585987653651?text=' + encodeURIComponent(kzContexto(problema, erro));
}
function kzAbrirSuporte() {
 if (kzPrefs.ajuda !== 'on') { kzPrefs.ajuda = 'on'; kzGravarPref(kzChaves.ajuda, 'on'); kzAplicarPrefs(); }
 kzRodando = true;
 kzModo = 'suporte';
 kzListaProblemas = kzProblemasAtuaisKC();
 const botoes = kzListaProblemas.map(p => `<button type="button" data-kz-prob="${p.id}">${p.rotulo}</button>`).join('');
 kzMostrarBalao(`Poxa, vamos resolver! O que está acontecendo?<span class="kz-opcoes">${botoes}</span>`, true);
 kzEmote('pensar');
 kzLigarOpcoes();
}
function kzLigarOpcoes() {
 const balao = kzEl('kzBalao'); if (!balao) return;
 for (const b of balao.querySelectorAll('[data-kz-prob]')) b.onclick = () => kzEscolheuProblema(b.dataset.kzProb);
 const w = balao.querySelector('[data-kz-whats]'); if (w) w.onclick = () => window.open(w.getAttribute('data-kz-whats'), '_blank');
 const copiar = balao.querySelector('[data-kz-copiar]'); if (copiar) copiar.onclick = () => kzCopiar(kzContexto(kzProblemaAtual, kzUltimoErro));
 const pr = balao.querySelector('[data-kz-print]'); if (pr) pr.onclick = () => kzGerarPrint();
 const ok = balao.querySelector('[data-kz-ok]'); if (ok) ok.onclick = () => { kzVoltarDicaKC(); kzEmote('comemorar'); };
}
function kzEscolheuProblema(id) {
 const p = (kzListaProblemas || kzProblemas).find(x => x.id === id); if (!p) return;
 kzProblemaAtual = p.rotulo;
 const link = kzMensagemSuporte(p.rotulo, kzUltimoErro);
 const demoBtn = p.demo ? '<a class="kz-btn" href="../demo/">Abrir a demonstração</a>' : '';
 const html = `${p.dica ? p.dica + '<br><br>' : ''}${demoBtn ? '<span class="kz-opcoes">' + demoBtn + '</span>' : ''}Se ainda precisar, eu já deixo a mensagem prontinha para o suporte (sem a sua senha, fique tranquilo):<span class="kz-opcoes"><button type="button" data-kz-whats="${link}">Chamar no WhatsApp</button>${kzUltimoErro ? '<button type="button" class="kz-sec" data-kz-copiar="1">Copiar o erro</button><button type="button" class="kz-sec" data-kz-print="1">Gerar print</button>' : ''}<button type="button" class="kz-sec" data-kz-ok="1">Já resolvi, obrigado!</button></span>`;
 kzMostrarBalao(html, true);
 if (p.dica) kzFalar(p.dica);
 kzEmote('apontar');
 kzLigarOpcoes();
}

// ---------- erro de login: copiar ou enviar (sempre por escolha do usuário) ----------
function kzCopiar(texto) {
 const feito = () => { kzMostrarBalao('Erro copiado! Agora é só colar onde você quiser.'); kzEmote('comemorar'); };
 const falhou = () => { kzMostrarBalao('Não consegui copiar automaticamente neste navegador — mas o botão “Enviar ao suporte” já leva o erro na mensagem.'); };
 if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto).then(feito, falhou); return; }
 try {
  const ta = document.createElement('textarea');
  ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  ok ? feito() : falhou();
 } catch { falhou(); }
}
function kzOferecerErro(msg) {
 kzUltimoErro = msg;
 if (kzPrefs.ajuda !== 'on' || kzModo === 'suporte' || kzMinimizado) return;
 if (document.querySelector('.fundo-janela')) return; // a janela do sistema já cuida deste erro
 const limpa = kzLimpar(msg);
 const html = `Ops, deu um erro: “${limpa}”<br>Quer que eu te ajude com ele?<span class="kz-opcoes"><button type="button" data-kz-copiar-erro="1">Copiar o erro</button><button type="button" data-kz-enviar-erro="1">Enviar ao suporte</button><button type="button" data-kz-print-erro="1">Gerar print do erro</button><button type="button" class="kz-sec" data-kz-depois="1">Agora não</button></span>`;
 kzMostrarBalao(html, true);
 kzEmote('pensar');
 const balao = kzEl('kzBalao'); if (!balao) return;
 const copiar = balao.querySelector('[data-kz-copiar-erro]'); if (copiar) copiar.onclick = () => kzCopiar(kzContexto(kzGlobal ? 'Erro na tela' : 'Erro no login', msg));
 const enviar = balao.querySelector('[data-kz-enviar-erro]'); if (enviar) enviar.onclick = () => window.open(kzMensagemSuporte(kzGlobal ? 'Erro na tela' : 'Erro no login', msg), '_blank');
 const printBtn = balao.querySelector('[data-kz-print-erro]'); if (printBtn) printBtn.onclick = () => kzGerarPrint();
 const depois = balao.querySelector('[data-kz-depois]'); if (depois) depois.onclick = () => kzVoltarDicaKC();
}

// ---------- print do erro: cartão montado na hora, neste aparelho ----------
function kzQuebrar(g, txt, max) {
 const palavras = String(txt).split(/\s+/), linhas = [];
 let atual = '';
 for (const p of palavras) {
  const t = atual ? atual + ' ' + p : p;
  if (g.measureText(t).width > max && atual) { linhas.push(atual); atual = p; } else atual = t;
 }
 if (atual) linhas.push(atual);
 return linhas.length ? linhas : [''];
}
function kzGerarPrint() {
 try {
  const email = (kzEl('email')?.value || '').trim();
  const cv = document.createElement('canvas');
  const g = cv.getContext && cv.getContext('2d');
  if (!g) throw new Error('sem canvas');
  g.font = '17px system-ui, sans-serif';
  const erroLinhas = kzQuebrar(g, kzLimpar(kzUltimoErro || '(sem mensagem)'), 780);
  cv.width = 880; cv.height = 330 + erroLinhas.length * 24;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#603bd1'; g.fillRect(0, 0, cv.width, 86);
  g.fillStyle = '#ffffff'; g.font = 'bold 28px system-ui, sans-serif'; g.fillText('K’INFOR — Suporte', 28, 38);
  g.font = '19px system-ui, sans-serif'; g.fillText('Print do erro — gerado pelo Assistente K’Zinho', 28, 68);
  g.fillStyle = '#241843'; g.font = '17px system-ui, sans-serif';
  let y = 126;
  const linhas = [`Sistema: 2Kclick — versão ${kzVersao}`, `Tela: ${kzNomeTelaKC()}`, `Data e hora: ${new Date().toLocaleString('pt-BR')}`, kzGlobal ? `${kzPagina === 'revenda' ? 'Revenda' : 'Loja'}: ${kzLimpar((document.querySelector('#marca')?.textContent || '').trim().replace(/\s+/g, ' ')) || '(não identificada)'}` : `E-mail digitado: ${email || '(não informado)'}`, `Problema: ${kzProblemaAtual || 'Erro'}`];
  for (const l of linhas) { g.fillText(l, 28, y); y += 26; }
  y += 6; g.font = 'bold 17px system-ui, sans-serif'; g.fillText('Mensagem de erro:', 28, y); y += 26; g.font = '17px system-ui, sans-serif';
  for (const l of erroLinhas) { g.fillText(l, 28, y); y += 24; }
  y += 14; g.fillStyle = '#635f76'; g.font = '14px system-ui, sans-serif';
  g.fillText('A senha nunca entra neste print. Confira a imagem antes de enviar — ela fica só no seu aparelho.', 28, y);
  const url = cv.toDataURL('image/png');
  kzMostrarBalao(`Aqui está o print do erro — confira a imagem antes de baixar. Ele é gerado aqui no seu aparelho e NÃO é enviado sozinho: você baixa e anexa na conversa do WhatsApp com o suporte, se quiser.<img class="kz-print-img" alt="Print do erro de login" src="${url}"><span class="kz-opcoes"><button type="button" data-kz-baixar-print="1">Baixar o print</button><button type="button" class="kz-sec" data-kz-voltar-erro="1">Voltar</button></span>`, true);
  const balao = kzEl('kzBalao'); if (!balao) return;
  const b = balao.querySelector('[data-kz-baixar-print]');
  if (b) b.onclick = () => { try { const a = document.createElement('a'); a.href = url; a.download = 'erro-login-2kclick.png'; document.body.appendChild(a); a.click(); a.remove(); } catch {} kzMostrarBalao('Print baixado! Agora é só anexar na conversa do WhatsApp com o suporte.'); };
  const v = balao.querySelector('[data-kz-voltar-erro]');
  if (v) v.onclick = () => { if (kzUltimoErro) kzOferecerErro(kzUltimoErro); };
 } catch {
  kzMostrarBalao('Neste navegador eu não consegui gerar o print — mas o botão “Copiar o erro” leva o texto completo do erro, sem a sua senha.');
 }
}

// ---------- timers e observador com freio de desempenho ----------
// Os erros de uso do login aparecem no aviso (.toast) do KC; é ele que o
// K'Zinho vigia. Erros de sistema abrem a janela do próprio 2kclick (que já
// oferece copiar/enviar) — nesse caso o K'Zinho não se mete.
function kzObservarErro() {
 if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; }
 if (kzPrefs.ajuda !== 'on') return;
 kzObsErro = new MutationObserver(() => {
  const toast = document.querySelector('.toast');
  if (!toast || toast.hidden) return;
  const txt = (toast.textContent || '').trim();
  if (!txt || txt === kzErroUltimoTexto) return;
  kzErroUltimoTexto = txt;
  clearTimeout(kzTimerErro);
  kzTimerErro = setTimeout(() => kzOferecerErro(txt), 700);
 });
 kzObsErro.observe(document.body, {childList:true, characterData:true, subtree:true});
}
function kzTickDica() { if (kzRodando && kzModo === 'dicas' && kzPrefs.ajuda === 'on' && !document.hidden) kzProxima(false); }
function kzTickEmote() {
 if (!kzRodando || kzModo !== 'dicas' || kzPrefs.ajuda !== 'on' || !kzAnimLigada() || document.hidden) return;
 if (Math.random() < 0.55) return;
 const es = ['rir', 'pensar', 'aceno', 'giro'], e = es[Math.floor(Math.random() * es.length)];
 if (e === 'pensar') {
  const balao = kzEl('kzBalao');
  if (balao && !balao.hidden) { const atual = balao.innerHTML; balao.textContent = 'Hmm… deixa eu pensar numa dica boa…'; setTimeout(() => { if (kzModo === 'dicas' && balao.isConnected) balao.innerHTML = atual; }, 1800); }
 }
 kzEmote(e);
}
function kzIniciarTimers() {
 if (kzGlobal) return; // nos painéis não há rotação automática de dicas
 if (kzTimerDica || kzTimerEmote) return;
 if (kzPrefs.ajuda !== 'on' || document.hidden || kzMinimizado || !kzEl('kzinho')) return;
 kzTimerDica = setInterval(kzTickDica, 11000);
 kzTimerEmote = setInterval(kzTickEmote, 7000);
}
function kzPararTimers() {
 clearInterval(kzTimerDica); clearInterval(kzTimerEmote);
 kzTimerDica = kzTimerEmote = null;
 clearTimeout(kzTimerBalao); clearTimeout(kzTimerErro);
}
document.addEventListener('visibilitychange', () => {
 const caixa = kzEl('kzinho');
 if (document.hidden) { kzPararTimers(); if (caixa) caixa.classList.add('kz-oculto'); }
 else { if (caixa) caixa.classList.remove('kz-oculto'); kzIniciarTimers(); }
});

// ---------- minimizar ----------
function kzMinimizar() {
 if (kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 kzMinimizado = true;
 kzGravarPref(kzChaves.minimizado, 'on');
 kzPararTimers();
 kzPararFala();
 kzLimparEmote();
 const balao = kzEl('kzBalao'); if (balao) balao.hidden = true;
 const caixa = kzEl('kzinho'); if (caixa) caixa.classList.add('kzinho-min');
 const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = false;
 const mb = kzEl('kzMinBtn'); if (mb) mb.textContent = 'Restaurar';
 kzSincronizarPainelKC();
 kzAgendarPulsoKC();
}
function kzRestaurar() {
 if (!kzMinimizado) return;
 kzMinimizado = false;
 kzGravarPref(kzChaves.minimizado, 'off');
 const caixa = kzEl('kzinho'); if (caixa) caixa.classList.remove('kzinho-min');
 const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = true;
 const mb = kzEl('kzMinBtn'); if (mb) mb.textContent = 'Minimizar';
 kzInteragiu = true;
 kzPararPulsoKC();
 kzSincronizarPainelKC();
 kzIniciarTimers();
 if (kzGlobal) { kzDicaContextoKC(false); kzFalar('Voltei!'); return; }
 kzMostrarBalao('Voltei! Toque em mim que eu te ajudo!');
 kzEmote('aceno');
}

// ---------- controles e montagem ----------
function kzAplicarPrefs() {
 const caixa = kzEl('kzinho');
 if (caixa) {
  caixa.hidden = kzPrefs.ajuda !== 'on';
  caixa.classList.toggle('kz-parado', !kzAnimLigada());
  caixa.classList.toggle('kzinho-min', kzMinimizado);
 }
 for (const [id, valor] of [['kzAjudaBtn', kzPrefs.ajuda], ['kzVozBtn', kzPrefs.voz], ['kzAnimBtn', kzPrefs.animacao]]) {
  const b = kzEl(id); if (!b) continue;
  b.setAttribute('aria-pressed', valor === 'on' ? 'true' : 'false');
  b.classList.toggle('off', valor !== 'on');
 }
 const vozBtn = kzEl('kzVozBtn'), animBtn = kzEl('kzAnimBtn');
 if (vozBtn) vozBtn.disabled = kzPrefs.ajuda !== 'on';
 if (animBtn) animBtn.disabled = kzPrefs.ajuda !== 'on';
 if (kzPrefs.ajuda !== 'on' || kzPrefs.voz !== 'on') kzPararFala();
 if (kzPrefs.ajuda !== 'on') { const balao = kzEl('kzBalao'); if (balao) balao.hidden = true; kzLimparEmote(); kzPararTimers(); if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; } }
 else { kzObservarErro(); kzIniciarTimers(); }
 kzSincronizarPainelKC();
}
function kzMontar() {
 if (kzEl('kzinho')) return;
 const caixa = document.createElement('div');
 caixa.className = 'kzinho';
 caixa.id = 'kzinho';
 caixa.innerHTML = `<div class="kzinho-balao" id="kzBalao" role="status" hidden></div>
   <div class="kz-painel" id="kzPainel" hidden><span class="kz-painel-titulo">Assistente K’Zinho</span>
   <button type="button" class="kz-chip" id="kzDicaBtnP">Dica desta tela</button>
   <button type="button" class="kz-chip" id="kzAjudaBtnP">Ajuda</button>
   <button type="button" class="kz-chip" id="kzVozBtnP">Voz</button>
   <button type="button" class="kz-chip" id="kzAnimBtnP">Animação</button>
   <button type="button" class="kz-chip" id="kzMinBtnP">Minimizar</button>
   <button type="button" class="kz-chip kz-suporte" id="kzSuporteBtnP">Chamar o suporte</button></div>
   <button type="button" class="kzinho-bot" id="kzBot" aria-label="K’Zinho, assistente da K’INFOR. Toque para ouvir a próxima dica."><img src="assets/mascote.png" alt="" draggable="false"><span class="kz-particulas" aria-hidden="true"></span></button>
   <button type="button" class="kzinho-mini-rotulo" id="kzMiniRotulo" hidden>K’Zinho · ajuda aqui</button>
   <button type="button" class="kz-engrenagem" id="kzGear" aria-label="Opções do Assistente K’Zinho" title="Assistente K’Zinho — opções">⚙</button>`;
 document.body.appendChild(caixa);
 const form = kzEl('form');
 if (form) {
  const controles = document.createElement('div');
  controles.className = 'kzinho-controles';
  controles.innerHTML = `<span class="kzinho-titulo">Assistente K’Zinho</span>
   <button type="button" class="kz-chip" id="kzAjudaBtn" aria-pressed="true" title="Mostrar ou esconder o K’Zinho">Ajuda</button>
   <button type="button" class="kz-chip" id="kzVozBtn" aria-pressed="true" title="O K’Zinho fala as dicas em voz alta">Voz</button>
   <button type="button" class="kz-chip" id="kzAnimBtn" aria-pressed="true" title="O K’Zinho se mexe e faz emotes">Animação</button>
   <button type="button" class="kz-chip" id="kzMinBtn" title="Minimizar o K’Zinho: ele fica quietinho num cantinho, sem animação nem voz — um toque e ele volta">Minimizar</button>
   <button type="button" class="kz-chip kz-suporte" id="kzSuporteBtn" title="Pedir ajuda ao suporte da K’INFOR no WhatsApp">Chamar o suporte</button>`;
  form.appendChild(controles);
 }
 kzEl('kzBot').onclick = () => {
  if (kzPrefs.ajuda !== 'on') return;
  if (kzMinimizado) { kzRestaurar(); return; }
  if (kzGlobal) { kzCliqueGlobalKC(); return; }
  if (!kzRodando) { kzComecar(); return; }
  if (kzModo === 'suporte') { kzMostrarDica(kzIdx); return; }
  kzProxima(true);
 };
 const ligarChip = (id, fn) => { const b = kzEl(id); if (b) b.onclick = fn; };
 ligarChip('kzAjudaBtn', () => { kzPrefs.ajuda = kzPrefs.ajuda === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.ajuda, kzPrefs.ajuda); kzAplicarPrefs(); if (kzPrefs.ajuda === 'on') kzConvite(); else kzRodando = false; });
 ligarChip('kzVozBtn', () => { kzPrefs.voz = kzPrefs.voz === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.voz, kzPrefs.voz); kzAplicarPrefs(); if (kzPrefs.voz === 'on') { kzInteragiu = true; kzFalar('Voz ligada! Agora eu falo as dicas em voz alta.'); } });
 ligarChip('kzAnimBtn', () => { kzPrefs.animacao = kzPrefs.animacao === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.animacao, kzPrefs.animacao); kzAplicarPrefs(); if (kzPrefs.animacao !== 'on') kzLimparEmote(); });
 ligarChip('kzSuporteBtn', () => kzAbrirSuporte());
 ligarChip('kzMinBtn', () => { if (kzMinimizado) kzRestaurar(); else kzMinimizar(); });
 kzEl('kzMiniRotulo').onclick = () => kzRestaurar();
 const gearKC = kzEl('kzGear');
 if (gearKC) gearKC.onclick = () => { const p = kzEl('kzPainel'); if (p) { p.hidden = !p.hidden; kzSincronizarPainelKC(); } };
 const ligarChipP = (id, fn) => { const b = kzEl(id); if (b) b.onclick = fn; };
 ligarChipP('kzDicaBtnP', () => { kzEl('kzPainel').hidden = true; kzInteragiu = true; if (kzGlobal) kzDicaContextoKC(true); else if (!kzRodando) kzComecar(); else kzProxima(true); });
 ligarChipP('kzAjudaBtnP', () => { kzPrefs.ajuda = kzPrefs.ajuda === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.ajuda, kzPrefs.ajuda); kzAplicarPrefs(); if (kzPrefs.ajuda === 'on') kzConvite(); else { kzRodando = false; kzEl('kzPainel').hidden = true; } });
 ligarChipP('kzVozBtnP', () => { kzPrefs.voz = kzPrefs.voz === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.voz, kzPrefs.voz); kzAplicarPrefs(); if (kzPrefs.voz === 'on') { kzInteragiu = true; kzFalar('Voz ligada! Agora eu falo as dicas em voz alta.'); } });
 ligarChipP('kzAnimBtnP', () => { kzPrefs.animacao = kzPrefs.animacao === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.animacao, kzPrefs.animacao); kzAplicarPrefs(); if (kzPrefs.animacao !== 'on') kzLimparEmote(); });
 ligarChipP('kzMinBtnP', () => { kzEl('kzPainel').hidden = true; if (kzMinimizado) kzRestaurar(); else kzMinimizar(); });
 ligarChipP('kzSuporteBtnP', () => { kzEl('kzPainel').hidden = true; kzAbrirSuporte(); });
 if (kzMinimizado) { const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = false; const mb0 = kzEl('kzMinBtn'); if (mb0) mb0.textContent = 'Restaurar'; const mbP0 = kzEl('kzMinBtnP'); if (mbP0) mbP0.textContent = 'Restaurar'; }
 kzAplicarPrefs();
 kzConvite();
 kzObservarErro();
 kzIniciarTimers();
 if (kzGlobal) kzInstalarKC();
}

// =====================================================================
// K'ZINHO GLOBAL — PAINÉIS DO LOJISTA E DA REVENDA (fase global,
// ambiente de TESTE). O mesmo componente do login acompanha o lojista
// e a revenda por TODAS as abas do painel: apresentação na PRIMEIRA
// visita a cada aba, dicas da aba no toque e triagem de suporte
// própria de cada aba. A troca de aba do painel é por location.hash +
// classe .ativo em #abas — é isso que ele observa (mais o clique).
// Sem rotação automática de dicas nos painéis. A senha NUNCA é lida:
// o contexto do suporte leva a aba atual e o nome da loja/revenda
// (#marca, o mesmo que o topo do painel já mostra). Minimizado pulsa
// discreto a cada ~4 min (só transform, sem som); aba densa/pequena
// encolhe o mascote (kz-denso). A VITRINE do cliente final
// (loja.html) NÃO recebe este assistente: ela terá o ajudante próprio
// (Modo Vitrine, com a identidade de cada loja, em definição).
// Visitas -> '2kclick.kzinho.visitas'.
// =====================================================================
const kzContextosKC = {
 painel:{
  pedidos:{nome:'Pedidos',apres:'Aqui é Pedidos: tudo que o cliente pede na sua vitrine cai aqui — pedido novo aparece na hora! Toque em mim para dicas.',
   dicas:[
    {t:'Aceite o pedido rapidinho: cliente esperando é cliente que cancela.',emote:'apontar'},
    {t:'Imprima a comanda para a cozinha e ande o status conforme prepara: aceito → preparando → saiu para entrega.',emote:'apontar'},
    {t:'Pedido de teste da demonstração se comporta igual ao de verdade — ótimo para treinar a equipe.',emote:'rir'}],
   problemas:[
    {id:'naochega',rotulo:'Pedido não chega no painel',dica:'Confira em Minha loja se a loja está ABERTA e se este aparelho está com internet. Pedido feito com a loja fechada não entra.'},
    {id:'impressora',rotulo:'Comanda não imprime',dica:'Confira se a impressora está ligada e com papel, e se o navegador não bloqueou a janela de impressão.'},
    {id:'status',rotulo:'Status do pedido travado',dica:'Atualize a página do painel (F5): os pedidos voltam ao status real. Se um pedido específico não anda, abra ele e confira os botões de ação.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  cardapio:{nome:'Cardápio',apres:'Cardápio: é aqui que você monta o que o cliente vê na vitrine — produtos, preços, fotos e adicionais.',
   dicas:[
    {t:'Foto boa vende: produto com foto vende bem mais que sem. Capriche nas principais.',emote:'comemorar'},
    {t:'Acabou um item? Pause ele aqui em vez de excluir — quando voltar, é só despausar.',emote:'apontar'},
    {t:'Adicionais e tamanhos (borda, ponto da carne, tamanho da pizza) se configuram no próprio produto.',emote:'pensar'}],
   problemas:[
    {id:'naoaparece',rotulo:'Item não aparece na vitrine',dica:'Confira se o item está ATIVO e dentro de uma categoria visível. Item pausado some da vitrine de propósito.'},
    {id:'preco',rotulo:'Preço errado na vitrine',dica:'Corrija o preço aqui no Cardápio e salve. A vitrine mostra o preço salvo — se o cliente ainda vê o antigo, peça para ele atualizar a página.'},
    {id:'foto',rotulo:'Foto não carrega',dica:'Use foto JPG ou PNG de até poucos MB. Foto muito pesada demora e pode falhar no envio — reduza e envie de novo.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  loja:{nome:'Minha loja',apres:'Minha loja: nome, horários, entrega e o link da sua vitrine — é aqui que a loja abre e fecha para pedidos.',
   dicas:[
    {t:'Fora do horário de funcionamento, a vitrine mostra a loja fechada e não recebe pedidos.',emote:'apontar'},
    {t:'Divulgue o link e o QR Code da vitrine no Instagram e no balcão — é por eles que o cliente pede.',emote:'comemorar'},
    {t:'Taxa e área de entrega bem configuradas evitam pedido que você não consegue entregar.',emote:'pensar'}],
   problemas:[
    {id:'fechada',rotulo:'Loja aparece fechada',dica:'Confira o horário de funcionamento desta aba e o relógio do aparelho. Feriado e pausa manual também fecham a loja.'},
    {id:'link',rotulo:'Link da vitrine não abre',dica:'Copie o link de novo aqui da aba e teste numa janela anônima. Se abriu para você, o cliente pode estar com o link antigo.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  caixa:{nome:'Caixa',apres:'Caixa: abertura e fechamento do caixa do painel, com o movimento do dia por forma de pagamento.',
   dicas:[
    {t:'Abra o caixa no começo do dia: pedido sem caixa aberto pode ficar de fora do fechamento.',emote:'apontar'},
    {t:'No fechamento, confira o total por forma de pagamento (Pix, cartão, dinheiro) antes de confirmar.',emote:'pensar'}],
   problemas:[
    {id:'naoabre',rotulo:'Caixa não abre',dica:'Se o caixa de ontem ficou aberto, feche ele primeiro — o sistema não abre dois caixas no mesmo dia.'},
    {id:'naobate',rotulo:'Fechamento não bate',dica:'Confira os pedidos cancelados e os pagos “por fora” (dinheiro no balcão). A diferença quase sempre mora aí.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  relatorios:{nome:'Relatórios',apres:'Relatórios: suas vendas por período e por canal — vitrine, balcão e delivery num raio-x só.',
   dicas:[
    {t:'Compare semanas do mesmo tamanho: segunda a domingo contra segunda a domingo.',emote:'apontar'},
    {t:'O produto mais vendido merece o topo do cardápio e a melhor foto.',emote:'comemorar'}],
   problemas:[
    {id:'vazio',rotulo:'Relatório vazio',dica:'Confira o período escolhido: sem pedidos fechados no intervalo, o relatório vem vazio mesmo. Amplie as datas e gere de novo.'},
    {id:'diferenca',rotulo:'Total não bate com o caixa',dica:'O relatório conta pedidos FECHADOS; o caixa conta o que foi RECEBIDO. Pedido fiado ou cancelado explica a diferença.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  integracoes:{nome:'Integrações',apres:'Integrações: a ponte do 2Kclick com o PDV 2kStore e com os canais de venda — é daqui que o pedido cai no caixa da loja.',
   dicas:[
    {t:'Com a integração ativa, o pedido da vitrine entra no 2kStore como venda — sem redigitar nada.',emote:'comemorar'},
    {t:'Confira o status da conexão aqui quando um pedido não cair no PDV.',emote:'apontar'}],
   problemas:[
    {id:'naocai',rotulo:'Pedido não cai no PDV',dica:'Confira se a integração está ATIVA aqui e se o serviço do 2kStore está rodando no computador da loja. Reinicie o serviço e faça um pedido de teste.'},
    {id:'desconectada',rotulo:'Integração desconectada',dica:'Reconecte seguindo o passo a passo desta aba. Se pedir código de pareamento, ele aparece no 2kStore da loja.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  conta:{nome:'Conta',apres:'Conta: os dados da sua conta no 2Kclick e os ajustes do painel.',
   dicas:[
    {t:'Mantenha o WhatsApp da loja atualizado: é nele que chegam os avisos importantes.',emote:'apontar'},
    {t:'O ajuste global de animações do 2Kclick também me deixa mais quietinho, se preferir.',emote:'pensar'}],
   problemas:[
    {id:'senha',rotulo:'Quero trocar a senha',dica:'A troca de senha da conta é feita com o suporte K’Infor pelo WhatsApp (85) 98765-3651 — a equipe gera uma nova para você.'},
    {id:'dados',rotulo:'Dados da conta errados',dica:'Anote o que está errado e chame o suporte com o contexto daqui — dados de cadastro da conta são ajustados pela K’Infor.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]}
 },
 revenda:{
  lojas:{nome:'Lojas',apres:'Lojas da revenda: as lojas que você atende, com o status de cada uma. Toque em mim para dicas!',
   dicas:[
    {t:'Loja nova entra por aqui: cadastre, ative e acompanhe o primeiro pedido de teste dela.',emote:'apontar'},
    {t:'Status parado há dias costuma ser loja fechada ou sem internet — vale uma mensagem no WhatsApp dela.',emote:'pensar'}],
   problemas:[
    {id:'naoativa',rotulo:'Loja não ativa',dica:'Confira se o cadastro da loja está completo (nome, WhatsApp e cidade). Faltando dado, a ativação não conclui.'},
    {id:'some',rotulo:'Loja sumiu da lista',dica:'Confira o filtro de busca desta aba — com filtro ativo, parte das lojas some da lista sem ter sumido do sistema.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  erros:{nome:'Erros',apres:'Erros: os problemas que as suas lojas registraram, já com o contexto junto — é a matéria-prima do seu suporte de primeiro nível.',
   dicas:[
    {t:'Erro com o botão de copiar da própria janela do 2Kclick já vai com tudo que a K’Infor precisa.',emote:'apontar'},
    {t:'Veja se o mesmo erro se repete em várias lojas: padrão repetido é bug, não é o usuário.',emote:'pensar'}],
   problemas:[
    {id:'repete',rotulo:'O mesmo erro se repete',dica:'Junte dois ou três registros do mesmo erro (loja, dia e hora) e escale para a K’Infor com o contexto — repetição é o que mais ajuda a corrigir.'},
    {id:'naoentendo',rotulo:'Não entendo o erro',dica:'Chame o suporte daqui mesmo: eu já levo a tela e a loja na mensagem, e a equipe traduz o erro para você.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  whatsapp:{nome:'WhatsApp',apres:'WhatsApp: o canal de atendimento das lojas da revenda — conexão e mensagens de pedido.',
   dicas:[
    {t:'Número desconectado não avisa sozinho: confira a conexão aqui de tempos em tempos.',emote:'apontar'},
    {t:'A mensagem de pedido chega no WhatsApp da LOJA, não no seu — confira o número de cada loja no cadastro dela.',emote:'pensar'}],
   problemas:[
    {id:'desconectado',rotulo:'WhatsApp desconectado',dica:'Reconecte lendo o QR Code de novo com o aparelho da loja. Se cai toda hora, o aparelho pode estar sem internet estável.'},
    {id:'naochega',rotulo:'Mensagem não chega',dica:'Confira se o número da loja está com o DDD certo no cadastro e se a conexão aqui está verde.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  backups:{nome:'Backups',apres:'Backups: as cópias de segurança das lojas da revenda — quem tem backup dorme tranquilo.',
   dicas:[
    {t:'Confira a DATA do último backup de cada loja: backup velho é quase não ter backup.',emote:'apontar'},
    {t:'Loja trocou de computador? O backup é o que leva os dados dela para a máquina nova.',emote:'comemorar'}],
   problemas:[
    {id:'atrasado',rotulo:'Backup atrasado',dica:'Abra o painel da loja e gere um backup manual agora. Se o automático parou, anote desde quando e escale para a K’Infor.'},
    {id:'restaurar',rotulo:'Preciso restaurar um backup',dica:'Restaurar substitui os dados atuais pelos do arquivo — confirme a loja e a data ANTES. Na dúvida, fale com a K’Infor antes de restaurar.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]},
  conta:{nome:'Conta',apres:'Conta da revenda: seus dados e os ajustes do seu painel.',
   dicas:[
    {t:'Mantenha seu WhatsApp atualizado: é por ele que a K’Infor fala com a revenda.',emote:'apontar'}],
   problemas:[
    {id:'senha',rotulo:'Quero trocar a senha',dica:'A troca de senha é feita com o suporte K’Infor pelo WhatsApp (85) 98765-3651 — a equipe gera uma nova para você.'},
    {id:'dados',rotulo:'Dados da conta errados',dica:'Anote o que está errado e chame o suporte com o contexto daqui.'},
    {id:'outro',rotulo:'Outro problema',dica:''}]}
 }
};
let kzAbaKC = '', kzCtxKC = null, kzIdxCtxKC = {}, kzListaProblemas = null;
let kzVisitasKC = {};
try { kzVisitasKC = JSON.parse(localStorage.getItem('2kclick.kzinho.visitas') || '{}') || {}; } catch { kzVisitasKC = {}; }
const kzSalvarVisitasKC = () => { try { localStorage.setItem('2kclick.kzinho.visitas', JSON.stringify(kzVisitasKC)); } catch {} };
let kzPulsoTimerKC = null;

function kzNomeTelaKC() {
 if (!kzGlobal || !kzCtxKC) return 'Entrar (login da loja/revenda)';
 return (kzPagina === 'revenda' ? 'Painel da revenda — ' : 'Painel do lojista — ') + kzCtxKC.nome;
}
function kzProblemasAtuaisKC() { return (kzCtxKC && kzCtxKC.problemas) || kzProblemas; }
function kzAbaAtualKC() {
 const b = document.querySelector('#abas button.ativo');
 if (b && b.dataset.aba) return b.dataset.aba;
 const h = (location.hash || '').replace('#', '');
 return h || 'pedidos';
}
function kzChecarDensidadeKC() {
 const caixa = kzEl('kzinho'); if (!caixa) return;
 let denso = false;
 const app = kzEl('app');
 if (app) { try { if (app.querySelectorAll('input,select,textarea,button').length > 30) denso = true; } catch {} }
 if (window.innerHeight && window.innerHeight < 480) denso = true;
 caixa.classList.toggle('kz-denso', denso);
}
function kzAoMudarAbaKC(aba) {
 kzAbaKC = aba;
 const mapa = kzContextosKC[kzPagina] || {};
 kzCtxKC = mapa[aba] || null;
 kzChecarDensidadeKC();
 if (kzPrefs.ajuda !== 'on' || kzMinimizado || !kzCtxKC) return;
 const chaveVisita = kzPagina + ':' + aba;
 if (kzVisitasKC[chaveVisita]) return;
 kzApresentarCtxKC(0);
}
function kzApresentarCtxKC(tent) {
 if (kzPrefs.ajuda !== 'on' || kzMinimizado || !kzCtxKC) return;
 if (document.querySelector('.fundo-janela')) { if (tent < 6) setTimeout(() => kzApresentarCtxKC(tent + 1), 800); return; }
 if (tent > 0 && kzInteragiu) { const b = kzEl('kzBalao'); if (b && !b.hidden && b.textContent !== kzCtxKC.apres) return; }
 const chaveVisita = kzPagina + ':' + kzAbaKC;
 if (!kzVisitasKC[chaveVisita]) { kzVisitasKC[chaveVisita] = 1; kzSalvarVisitasKC(); }
 kzRodando = true; kzModo = 'dicas';
 kzMostrarBalao(kzCtxKC.apres);
 kzEmote('aceno');
}
function kzDicaContextoKC(falar) {
 if (!kzCtxKC) return;
 kzRodando = true; kzModo = 'dicas';
 const lista = kzCtxKC.dicas;
 const i = (kzIdxCtxKC[kzAbaKC] || 0) % lista.length;
 kzIdxCtxKC[kzAbaKC] = i + 1;
 const d = lista[i];
 kzMostrarBalao(d.t);
 if (d.emote) kzEmote(d.emote);
 kzDestaque(d.alvo);
 if (falar) kzFalar(d.t);
}
function kzVoltarDicaKC() {
 if (kzGlobal) kzDicaContextoKC(false);
 else kzMostrarDica(kzIdx);
}
function kzCliqueGlobalKC() {
 kzInteragiu = true;
 if (!kzRodando) {
  kzRodando = true;
  if (kzCtxKC) { kzMostrarBalao(kzCtxKC.apres); kzEmote('aceno'); kzFalar(kzCtxKC.apres); }
  return;
 }
 if (kzModo === 'suporte') { kzDicaContextoKC(false); return; }
 kzDicaContextoKC(true);
}
function kzSincronizarKC() {
 const aba = kzAbaAtualKC();
 if (aba !== kzAbaKC) kzAoMudarAbaKC(aba);
 else { kzChecarDensidadeKC(); const chaveVisita = kzPagina + ':' + kzAbaKC; if (kzCtxKC && !kzVisitasKC[chaveVisita] && kzPrefs.ajuda === 'on' && !kzMinimizado && !document.querySelector('.fundo-janela')) kzApresentarCtxKC(0); }
}
function kzPararPulsoKC() {
 if (kzPulsoTimerKC) { clearTimeout(kzPulsoTimerKC); kzPulsoTimerKC = null; }
 const caixa = kzEl('kzinho'); if (caixa) caixa.classList.remove('kz-pulso');
}
function kzAgendarPulsoKC() {
 kzPararPulsoKC();
 if (!kzMinimizado || kzPrefs.ajuda !== 'on') return;
 kzPulsoTimerKC = setTimeout(() => {
  kzPulsoTimerKC = null;
  if (!kzMinimizado || kzPrefs.ajuda !== 'on') return;
  const caixa = kzEl('kzinho');
  if (!document.hidden && caixa && kzAnimLigada()) {
   caixa.classList.add('kz-pulso');
   setTimeout(() => caixa.classList.remove('kz-pulso'), 1900);
  }
  kzAgendarPulsoKC();
 }, 240000);
}
function kzSincronizarPainelKC() {
 const painel = kzEl('kzPainel'); if (!painel) return;
 for (const [id, valor] of [['kzAjudaBtnP', kzPrefs.ajuda], ['kzVozBtnP', kzPrefs.voz], ['kzAnimBtnP', kzPrefs.animacao]]) {
  const b = kzEl(id); if (!b) continue;
  b.setAttribute('aria-pressed', valor === 'on' ? 'true' : 'false');
  b.classList.toggle('off', valor !== 'on');
 }
 const mb = kzEl('kzMinBtnP'); if (mb) mb.textContent = kzMinimizado ? 'Restaurar' : 'Minimizar';
 const vb = kzEl('kzVozBtnP'), ab = kzEl('kzAnimBtnP');
 if (vb) vb.disabled = kzPrefs.ajuda !== 'on';
 if (ab) ab.disabled = kzPrefs.ajuda !== 'on';
}
function kzInstalarKC() {
 let t = null;
 const agendar = () => { clearTimeout(t); t = setTimeout(kzSincronizarKC, 150); };
 const abas = kzEl('abas');
 if (abas && window.MutationObserver) new MutationObserver(agendar).observe(abas, {attributes:true, attributeFilter:['class'], subtree:true});
 window.addEventListener('hashchange', agendar);
 kzSincronizarKC();
 if (kzMinimizado) kzAgendarPulsoKC();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kzMontar);
else kzMontar();
})();
