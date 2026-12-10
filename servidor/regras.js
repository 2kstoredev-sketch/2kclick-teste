// 2Kclick — regras de negócio. O preço do pedido é sempre calculado aqui, no servidor:
// o que vem da tela é só a escolha do cliente (item, tamanho, opções, quantidade).
'use strict';

class ErroRegra extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}
const falha = (msg, status) => { throw new ErroRegra(msg, status); };

const STATUS_LOJA = ['implantacao', 'ativa', 'suspensa', 'inadimplente', 'cancelada'];
const BLOQUEADA = ['suspensa', 'inadimplente', 'cancelada'];
// Formas de pagamento que a loja pode aceitar (escolhidas em Minha loja).
const FORMAS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Vale-refeição'];
const PAGAMENTOS = FORMAS;
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// Configuração do funcionamento da loja. "semana": um item por dia (0 = domingo), cada um com até 2 turnos.
const CONFIG_PADRAO = { aceiteAuto: false, tempoEntrega: 45, tempoRetirada: 20, pagamentos: ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro'],
  horarioAuto: false, semana: [[], [], [], [], [], [], []], fuso: 'America/Sao_Paulo',
  endereco: '', pix: { tipo: '', chave: '', titular: '', banco: '' }, freteGratisAcima: 0,
  // Ficha cadastral da loja (padrão da casa): preenchida à mão ou pelas consultas de CNPJ/CEP do painel.
  fiscal: { cnpj: '', razaoSocial: '', nomeFantasia: '', ie: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' },
  agendamento: false, antecedencia: 60, diasAgenda: 7, fidelidade: { ativo: false, pedidos: 10, pct: 10 }, linkGoogle: '', pausaAte: null, bloqueados: [],
  // Autoatendimento na mesa/comanda pelo QR Code: sem garçom, a taxa de serviço é opcional.
  autoatendimento: { ativo: false, taxaServico: false, taxaPct: 10, entregaNaMesa: true, zapObrigatorio: false, aceiteAuto: true },
  // Caixa (fechamento): modelo e o que sai, impressão, caixa cego e para quem vai o fechamento.
  caixa: { modelo: 'kstore', secoes: {}, imprimir: 'auto', copias: 1, cego: false, zaps: '', emails: '', telegramToken: '', telegramChats: '', enviar: { whatsapp: false, telegram: false, email: false } } };
const TIPOS_PIX = ['CPF', 'CNPJ', 'Celular', 'E-mail', 'Chave aleatória'];
const configDa = l => {
  const c = { ...CONFIG_PADRAO, ...(l.config || {}) };
  if (!Array.isArray(c.semana) || c.semana.length !== 7) c.semana = CONFIG_PADRAO.semana;
  if (!Array.isArray(c.pagamentos) || !c.pagamentos.length) c.pagamentos = CONFIG_PADRAO.pagamentos;
  c.pix = { ...CONFIG_PADRAO.pix, ...(c.pix || {}) };
  c.fiscal = { ...CONFIG_PADRAO.fiscal, ...(c.fiscal || {}) };
  c.fidelidade = { ...CONFIG_PADRAO.fidelidade, ...(c.fidelidade || {}) };
  c.autoatendimento = { ...CONFIG_PADRAO.autoatendimento, ...(c.autoatendimento || {}) };
  c.caixa = { ...CONFIG_PADRAO.caixa, ...(c.caixa || {}), enviar: { ...CONFIG_PADRAO.caixa.enviar, ...((c.caixa || {}).enviar || {}) } };
  if (!Array.isArray(c.bloqueados)) c.bloqueados = [];
  return c;
};
// Minutos do dia de "HH:MM"; fim "00:00" vale como meia-noite (fim do dia).
const minutosDe = (h, fim) => { const [a, b] = h.split(':').map(Number); const m = a * 60 + b; return fim && m === 0 ? 1440 : m; };
// Dia da semana (0 = domingo) e minutos do dia no fuso da loja.
function agoraNoFuso(data, fuso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(data).map(x => [x.type, x.value]));
  return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: Number(p.hour) * 60 + Number(p.minute) };
}
// A loja está dentro do horário? Turno que passa da meia-noite (ex.: 18:00 às 02:00) continua no dia seguinte.
function dentroDoHorario(cfg, data = new Date()) {
  const { dia, min } = agoraNoFuso(data, cfg.fuso);
  const hoje = cfg.semana[dia] || [], ontem = cfg.semana[(dia + 6) % 7] || [];
  return hoje.some(t => { const i = minutosDe(t.ini), f = minutosDe(t.fim, true); return i < f ? min >= i && min < f : min >= i; })
    || ontem.some(t => { const i = minutosDe(t.ini), f = minutosDe(t.fim, true); return i > f && min < f; });
}
const turnosTxt = ts => ts.map(t => `${t.ini} às ${t.fim}`).join(' e ');
// Texto do horário para a vitrine: com horário automático, mostra o de hoje.
function horarioTexto(l, data = new Date()) {
  const cfg = configDa(l);
  if (!cfg.horarioAuto) return l.horario;
  const { dia } = agoraNoFuso(data, cfg.fuso), hoje = cfg.semana[dia];
  return hoje.length ? 'Hoje: ' + turnosTxt(hoje) : 'Hoje não abre';
}
// Quando a loja abre de novo (para a vitrine fechada): "hoje às 18:00", "amanhã às 11:00", "sexta às 18:00".
function proximaAbertura(l, data = new Date()) {
  const cfg = configDa(l);
  if (!cfg.horarioAuto) return '';
  const { dia, min } = agoraNoFuso(data, cfg.fuso);
  for (let n = 0; n < 7; n++) {
    const d = (dia + n) % 7, ts = (cfg.semana[d] || []).filter(t => n > 0 || minutosDe(t.ini) > min).sort((a, b) => minutosDe(a.ini) - minutosDe(b.ini));
    if (ts.length) return `${n === 0 ? 'hoje' : n === 1 ? 'amanhã' : DIAS[d].toLowerCase()} às ${ts[0].ini}`;
  }
  return '';
}
// Número do cliente sem o 55 do Brasil, para comparar com a lista de bloqueio.
const numeroLocal = n => { const d = digitos(n); return (d.length === 12 || d.length === 13) && d.startsWith('55') ? d.slice(2) : d; };
const bloqueioDe = (cfg, whatsapp) => cfg.bloqueados.find(b => b.whatsapp === numeroLocal(whatsapp)) || null;
// Pausa rápida ("Pausar pedidos por 30 min"): a loja fica fechada até a hora marcada e reabre sozinha.
const pausada = (cfg, agora = Date.now()) => !!cfg.pausaAte && Date.parse(cfg.pausaAte) > agora;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
// Confere a configuração enviada pelo painel e devolve só o que vale.
function validarConfig(atual, b) {
  const c = { ...configDa({ config: atual }) };
  if ('aceiteAuto' in b) c.aceiteAuto = !!b.aceiteAuto;
  if ('horarioAuto' in b) c.horarioAuto = !!b.horarioAuto;
  for (const k of ['tempoEntrega', 'tempoRetirada']) if (k in b) {
    c[k] = inteiro(b[k], 5, 240) ?? falha(`Tempo ${k === 'tempoEntrega' ? 'de entrega' : 'de retirada'} inválido. Use de 5 a 240 minutos.`);
  }
  if ('pagamentos' in b) {
    if (!Array.isArray(b.pagamentos)) falha('Formas de pagamento inválidas.');
    c.pagamentos = FORMAS.filter(f => b.pagamentos.includes(f));
    if (!c.pagamentos.length) falha('Marque pelo menos uma forma de pagamento.');
  }
  if ('semana' in b) {
    if (!Array.isArray(b.semana) || b.semana.length !== 7) falha('Horário da semana inválido.');
    c.semana = b.semana.map((ts, d) => {
      if (!Array.isArray(ts) || ts.length > 2) falha(`${DIAS[d]}: no máximo 2 turnos.`);
      return ts.map((t, n) => {
        const ini = String(t && t.ini || ''), fim = String(t && t.fim || '');
        if (!HORA.test(ini) || !HORA.test(fim)) falha(`${DIAS[d]}, ${n + 1}º turno: preencha a hora de abrir e a de fechar (ex.: 18:00 e 23:00).`);
        if (ini === fim && ini !== '00:00') falha(`${DIAS[d]}, ${n + 1}º turno: a hora de abrir e a de fechar estão iguais.`);
        return { ini, fim };
      });
    });
  }
  if (c.horarioAuto && !c.semana.some(ts => ts.length)) falha('Para abrir e fechar sozinha, preencha o horário de pelo menos um dia.');
  if ('endereco' in b) c.endereco = texto(b.endereco, 160);
  if ('fiscal' in b) {
    const x = b.fiscal || {}, cnpj = digitos(x.cnpj), cep = digitos(x.cep), uf = String(x.uf ?? '').replace(/[^A-Za-z]/g, '').toUpperCase();
    if (cnpj && cnpj.length !== 14) falha('CNPJ da loja incompleto: são 14 dígitos.');
    if (cnpj && !documentoValido(cnpj)) falha('CNPJ com dígitos inválidos. Confira o número.');
    if (cep && cep.length !== 8) falha('CEP da loja incompleto: são 8 dígitos.');
    if (uf && !/^[A-Z]{2}$/.test(uf)) falha('UF da loja inválida: use a sigla com 2 letras (ex.: CE).');
    c.fiscal = { cnpj, razaoSocial: texto(x.razaoSocial, 120), nomeFantasia: texto(x.nomeFantasia, 120), ie: texto(x.ie, 20),
      cep, logradouro: texto(x.logradouro, 120), numero: texto(x.numero, 12), complemento: texto(x.complemento, 60),
      bairro: texto(x.bairro, 60), cidade: texto(x.cidade, 60), uf };
  }
  if ('pix' in b) {
    const x = b.pix || {}, tipo = TIPOS_PIX.includes(x.tipo) ? x.tipo : '', chave = texto(x.chave, 100);
    if (chave && !tipo) falha('Escolha o tipo da chave Pix (CPF, CNPJ, celular, e-mail ou aleatória).');
    if (tipo === 'CPF' && digitos(chave).length !== 11) falha('Chave Pix CPF precisa ter 11 números.');
    if (tipo === 'CNPJ' && digitos(chave).length !== 14) falha('Chave Pix CNPJ precisa ter 14 números.');
    if (tipo === 'Celular' && (digitos(chave).length < 10 || digitos(chave).length > 13)) falha('Chave Pix celular: use DDD + número.');
    if (tipo === 'E-mail' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chave)) falha('Chave Pix e-mail inválida.');
    if (chave && texto(x.titular, 80).length < 3) falha('Informe o nome do titular da chave Pix (aparece para o cliente conferir).');
    c.pix = { tipo: chave ? tipo : '', chave, titular: chave ? texto(x.titular, 80) : '', banco: chave ? texto(x.banco, 60) : '' };
  }
  if ('freteGratisAcima' in b) c.freteGratisAcima = inteiro(b.freteGratisAcima, 0, 10000000) ?? falha('Valor do frete grátis inválido. Use 0 para desligar.');
  if ('agendamento' in b) c.agendamento = !!b.agendamento;
  if ('antecedencia' in b) c.antecedencia = inteiro(b.antecedencia, 0, 2880) ?? falha('Antecedência do agendamento inválida (0 a 2880 minutos).');
  if ('diasAgenda' in b) c.diasAgenda = inteiro(b.diasAgenda, 1, 30) ?? falha('Dias para agendar: de 1 a 30.');
  if ('fidelidade' in b) {
    const f = b.fidelidade || {};
    c.fidelidade = { ativo: !!f.ativo, pedidos: inteiro(f.pedidos, 2, 50) ?? falha('Fidelidade: o número de pedidos vai de 2 a 50.'),
      pct: inteiro(f.pct, 1, 50) ?? falha('Fidelidade: o desconto vai de 1% a 50%.') };
  }
  if ('caixa' in b) {
    const x = b.caixa || {}, MOD = ['simples', 'kstore', 'totalizador', 'varejo', 'restaurante', 'padrao', 'blocos', 'grande', 'completo', 'a4kinfor', 'a4'];
    const emails = texto(x.emails, 300), zaps = texto(x.zaps, 200), chats = texto(x.telegramChats, 200), token = texto(x.telegramToken, 80);
    if (emails && emails.split(/[\s,;]+/).filter(Boolean).some(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) falha('Algum e-mail dos administradores está errado. Separe por vírgula.');
    if (zaps && zaps.split(/[\s,;]+/).filter(Boolean).some(z => digitos(z).length < 10 || digitos(z).length > 13)) falha('Algum WhatsApp dos administradores está incompleto (DDD + número).');
    if (token && !/^\d+:[\w-]{20,}$/.test(token)) falha('Token do robô do Telegram inválido (é o que o @BotFather entrega, tipo 123456:ABC...).');
    c.caixa = { modelo: MOD.includes(x.modelo) ? x.modelo : 'kstore', secoes: Object.fromEntries(Object.entries(x.secoes || {}).filter(([k]) => /^[a-z]{3,20}$/.test(k)).map(([k, v]) => [k, !!v])),
      imprimir: ['auto', 'perguntar', 'nao'].includes(x.imprimir) ? x.imprimir : 'auto', copias: inteiro(x.copias ?? 1, 1, 3) ?? 1, cego: !!x.cego, zaps, emails, telegramToken: token, telegramChats: chats,
      enviar: { whatsapp: !!(x.enviar || {}).whatsapp, telegram: !!(x.enviar || {}).telegram, email: !!(x.enviar || {}).email } };
  }
  if ('autoatendimento' in b) {
    const a = b.autoatendimento || {};
    c.autoatendimento = { ativo: !!a.ativo, taxaServico: !!a.taxaServico, taxaPct: inteiro(a.taxaPct ?? 10, 0, 20) ?? falha('Taxa de serviço: de 0% a 20%.'),
      entregaNaMesa: a.entregaNaMesa !== false, zapObrigatorio: !!a.zapObrigatorio, aceiteAuto: a.aceiteAuto !== false };
  }
  if ('linkGoogle' in b) {
    c.linkGoogle = texto(b.linkGoogle, 300);
    if (c.linkGoogle && !/^https:\/\/\S+$/.test(c.linkGoogle)) falha('Link de avaliação do Google precisa começar com https://');
  }
  return c;
}
// De onde veio o pedido. "cardapio" = o próprio cliente pediu na vitrine; o resto foi lançado pelo lojista (PDV online).
const ORIGENS = ['balcao', 'whatsapp', 'telefone', 'mesa', 'outro'];
const NOMES_ORIGEM = { cardapio: 'Cardápio digital', balcao: 'Balcão', whatsapp: 'WhatsApp', telefone: 'Telefone', mesa: 'Mesa', outro: 'Outro' };
const STATUS_PEDIDO = ['novo', 'preparo', 'saiu', 'pronto', 'entregue', 'cancelado'];
// Etapas permitidas a partir de cada status do pedido.
const PROXIMAS = {
  novo: ['preparo', 'cancelado'],
  preparo: ['saiu', 'pronto', 'cancelado'],
  saiu: ['entregue'],
  pronto: ['entregue'],
  entregue: [],
  cancelado: []
};

const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const digitos = v => String(v ?? '').replace(/\D/g, '');
const inteiro = (v, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const itensDe = loja => loja.categorias.flatMap(c => c.itens);

// Meio a meio: "½ Calabresa + ½ Frango com catupiry" (⅓ e ¼ para 3 e 4 sabores).
const FRACAO = { 2: '½', 3: '⅓', 4: '¼' };
const nomesDoGrupo = (G, nomes) => G.fracao && nomes.length > 1 && FRACAO[nomes.length] ? nomes.map(n => `${FRACAO[nomes.length]} ${n}`).join(' + ') : nomes.join(' / ');
// Calcula uma linha da sacola. "usado" acumula o estoque já reservado por linhas anteriores do mesmo pedido.
function calcularLinha(loja, e, usado) {
  const it = itensDe(loja).find(i => i.id === e.id);
  if (!it || it.oculto) falha('Um item da sacola não existe mais no cardápio. Atualize a página.');
  if (it.indisponivel) falha(`${it.nome} ficou indisponível. Remova da sacola para continuar.`);
  const qtd = inteiro(e.qtd, 1, 50) || falha('Quantidade inválida.');
  const partes = [], opcoes = [];
  let unit, tamanho = null;
  if (it.tamanhos && it.tamanhos.length) {
    const t = inteiro(e.tam, 0, it.tamanhos.length - 1);
    if (t === null) falha(`Escolha o tamanho de ${it.nome}.`);
    unit = it.tamanhos[t].preco; partes.push(it.tamanhos[t].nome); tamanho = it.tamanhos[t].nome;
  } else {
    unit = it.preco;
  }
  if (!(unit > 0)) falha(`${it.nome} está sem preço. Avise a loja.`);
  let variacao = null;
  if (it.variacoes) {
    const v = it.variacoes;
    if (!v.cores.includes(e.cor) || !v.tamanhos.includes(e.tamV)) falha(`Escolha cor e tamanho de ${it.nome}.`);
    variacao = e.cor + '|' + e.tamV;
    const disp = (v.estoque[variacao] || 0) - (usado[it.id + '#' + variacao] || 0);
    if (disp < qtd) falha(`${it.nome} ${e.cor} ${e.tamV}: só ${Math.max(0, disp)} em estoque.`);
    usado[it.id + '#' + variacao] = (usado[it.id + '#' + variacao] || 0) + qtd;
    partes.push(e.cor, 'Tam. ' + e.tamV);
  }
  const sel = e.sel && typeof e.sel === 'object' ? e.sel : {};
  for (const g of it.grupos || []) {
    const G = loja.grupos[g];
    if (!G) continue;
    const escolhas = [...new Set(Array.isArray(sel[g]) ? sel[g] : [])].map(k => inteiro(k, 0, G.opcoes.length - 1));
    if (escolhas.includes(null)) falha(`Opção inválida em ${G.nome}.`);
    if (escolhas.length < G.min) falha(`Escolha ${G.min === 1 ? 'uma opção' : G.min + ' opções'} em ${G.nome}.`);
    if (escolhas.length > G.max) falha(`Em ${G.nome} o máximo é ${G.max}.`);
    const precos = escolhas.map(k => G.opcoes[k].preco);
    // Sabores de pizza: cobra a soma (padrão), o sabor mais caro ou a média dos sabores.
    unit += !precos.length ? 0 : G.cobranca === 'maior' ? Math.max(...precos) : G.cobranca === 'media' ? Math.round(precos.reduce((a, b) => a + b, 0) / precos.length) : precos.reduce((a, b) => a + b, 0);
    if (escolhas.length) partes.push(nomesDoGrupo(G, escolhas.map(k => G.opcoes[k].nome)));
    const fr = G.fracao && escolhas.length > 1 ? 1 / escolhas.length : null;
    escolhas.forEach(k => opcoes.push({ grupoId: g, grupo: G.nome, nome: G.opcoes[k].nome, preco: G.opcoes[k].preco, ...(fr ? { fracao: Math.round(fr * 1000) / 1000 } : {}) }));
  }
  const obs = texto(e.obs, 140);
  if (obs) partes.push('Obs.: ' + obs);
  // A escolha fica guardada no pedido para o botão "Pedir de novo".
  const escolha = { id: it.id, qtd, ...(it.tamanhos && it.tamanhos.length ? { tam: e.tam } : {}), ...(it.variacoes ? { cor: e.cor, tamV: e.tamV } : {}),
    sel: Object.fromEntries(Object.entries(sel).filter(([g]) => (it.grupos || []).includes(g))), ...(obs ? { obs } : {}) };
  // "opcoes", "tamanho", "codigo" (código do produto no PDV): o pedido sai estruturado para a API de integração.
  return { id: it.id, nome: it.nome, qtd, unit, total: unit * qtd, detalhe: partes.join(' · '), variacao, escolha,
    codigo: it.codigo || '', tamanho, cor: it.variacoes ? e.cor : null, tamanhoGrade: it.variacoes ? e.tamV : null, obs, opcoes };
}

function cupomValido(loja, codigo, hoje = hojeNoFuso(configDa(loja).fuso)) {
  const c = texto(codigo, 30).toUpperCase();
  const cup = c ? loja.cupons.find(x => x.codigo === c) || null : null;
  if (cup && cup.validade && cup.validade < hoje) falha(`O cupom ${cup.codigo} venceu em ${cup.validade.split('-').reverse().join('/')}.`);
  return cup;
}
const hojeNoFuso = fuso => new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(new Date());
const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// Valor em reais digitado pelo cliente ("100", "100,00", "R$ 1.000,50") em centavos.
const centavosDe = v => { const t = String(v ?? '').replace(/[^\d,.]/g, ''); if (!t) return 0; const n = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t; return Math.round(parseFloat(n) * 100) || 0; };
// CPF ou CNPJ com dígitos verificadores certos.
function documentoValido(d) {
  if (/^(\d)\1+$/.test(d)) return false;
  const dv = (base, pesos) => { const s = base.split('').reduce((a, n, i) => a + n * pesos[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  if (d.length === 11) { const p = [10, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d.slice(0, 9), p) === +d[9] && dv(d.slice(0, 10), [11, ...p]) === +d[10]; }
  if (d.length === 14) { const p = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d.slice(0, 12), p) === +d[12] && dv(d.slice(0, 13), [6, ...p]) === +d[13]; }
  return false;
}

// Monta o pedido completo a partir do que o cliente enviou. Devolve o pedido e as baixas de estoque.
// "extra.selos": pedidos concluídos do cliente desde o último prêmio da fidelidade (contados pelo servidor).
function montarPedido(loja, b, extra = {}) {
  if (BLOQUEADA.includes(loja.status)) falha('Esta loja está fora do ar no momento.', 403);
  const cfg = configDa(loja), agora = extra.agora || Date.now();
  // Agendamento: data e hora escolhidas pelo cliente, dentro do horário da loja.
  let agendado = null;
  if (b.agendado) {
    const t = Date.parse(b.agendado);
    if (isNaN(t)) falha('Data do agendamento inválida. Escolha de novo.');
    // No PDV online o lojista agenda o que combinou com o cliente (sem as travas da vitrine), só não pode ser no passado.
    if (extra.balcao) { if (t < agora - 60000) falha('O agendamento ficou no passado. Escolha outro dia ou hora.'); }
    else {
      if (!cfg.agendamento) falha('Esta loja não aceita pedido agendado. Peça para agora.');
      if (t < agora + cfg.antecedencia * 60000 - 60000) falha(`Agende com pelo menos ${cfg.antecedencia} minutos de antecedência.`);
      if (t > agora + cfg.diasAgenda * 864e5) falha(`Dá para agendar até ${cfg.diasAgenda} dia(s) à frente.`);
      if (cfg.horarioAuto && !dentroDoHorario(cfg, new Date(t))) falha('Nesse horário a loja está fechada. Escolha outro horário de funcionamento.');
    }
    agendado = new Date(t).toISOString();
  }
  const balcao = !!extra.balcao, mesa = extra.mesa || null;
  if (mesa && agendado) falha('Pedido da mesa é para agora.');
  if (!balcao && !agendado && (!loja.aberta || pausada(cfg, agora))) {
    const ab = proximaAbertura(loja), ag = cfg.agendamento ? ' Você pode agendar o pedido.' : '';
    if (loja.aberta) falha(`A loja pausou os pedidos por alguns minutos. Volta às ${new Date(cfg.pausaAte).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: cfg.fuso })}.${ag}`);
    falha(`A loja está fechada agora${ab ? '. Abre ' + ab : '. Horário: ' + horarioTexto(loja)}.${ag}`);
  }
  if (!Array.isArray(b.itens) || !b.itens.length) falha('A sacola está vazia.');
  if (b.itens.length > 30) falha('Muitos itens no mesmo pedido.');
  const usado = {};
  const linhas = b.itens.map(e => calcularLinha(loja, e || {}, usado));
  const tipo = mesa ? 'mesa' : b.tipo === 'retirada' ? 'retirada' : 'entrega';
  let taxa = 0, bairro = '', endereco = '';
  if (tipo === 'entrega') {
    const a = loja.areas.find(x => x.bairro === b.bairro);
    // PDV online: o lojista pode entregar em bairro fora da lista informando a taxa.
    if (balcao && b.taxaManual !== undefined && b.taxaManual !== null && b.taxaManual !== '') {
      taxa = inteiro(b.taxaManual, 0, 100000) ?? falha('Taxa de entrega inválida.'); bairro = texto(b.bairro, 50) || (a ? a.bairro : '');
      if (bairro.length < 2) falha('Informe o bairro da entrega.');
    } else {
      if (!a) falha(balcao ? 'Escolha o bairro da lista ou informe a taxa de entrega.' : 'A loja não entrega nesse bairro. Escolha retirar na loja.');
      taxa = a.taxa; bairro = a.bairro;
    }
    endereco = texto(b.endereco, 160);
    if (endereco.length < 5) falha('Informe o endereço com número.');
  }
  const aa = cfg.autoatendimento, nomeMesa = mesa ? `${mesa.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${mesa.numero}` : '';
  const cliente = texto(b.nome, 60) || (balcao ? 'Cliente balcão' : nomeMesa);
  if (cliente.length < 2) falha('Informe seu nome.');
  const whatsapp = digitos(b.whatsapp);
  if (mesa) { if ((whatsapp || aa.zapObrigatorio) && (whatsapp.length < 10 || whatsapp.length > 13)) falha(aa.zapObrigatorio ? 'Informe o WhatsApp com DDD para receber o aviso do pedido.' : 'WhatsApp incompleto: use DDD + número, ou deixe em branco.'); }
  else if ((!balcao || whatsapp) && (whatsapp.length < 10 || whatsapp.length > 13)) falha(balcao ? 'WhatsApp do cliente incompleto: use DDD + número, ou deixe em branco.' : 'Informe o WhatsApp com DDD.');
  const bloq = bloqueioDe(cfg, whatsapp);
  if (bloq && bloq.modo === 'bloquear') falha('Não foi possível fazer o pedido nesta loja. Fale com a loja pelo WhatsApp.', 403);
  if (!mesa && !(balcao ? FORMAS : cfg.pagamentos).includes(b.pagamento)) falha('Escolha uma das formas de pagamento da loja.');
  const subtotal = linhas.reduce((s, l) => s + l.total, 0);
  // Mesa: a conta é paga no fim, no caixa; a taxa de serviço só entra se a loja ligou para o autoatendimento.
  if (mesa) taxa = aa.taxaServico ? Math.round(subtotal * (Number(aa.taxaPct) || 0) / 100) : 0;
  if (!balcao && !mesa && loja.pedidoMinimo && subtotal < loja.pedidoMinimo) falha(`O pedido mínimo da loja é ${reais(loja.pedidoMinimo)}. Adicione mais itens.`);
  if (tipo === 'entrega' && cfg.freteGratisAcima && subtotal >= cfg.freteGratisAcima) taxa = 0;
  let desconto = 0, cupom = null, fidelidade = false;
  if (b.cupom) {
    const c = cupomValido(loja, b.cupom) || falha('Cupom não encontrado.');
    if (c.minimo && subtotal < c.minimo) falha(`O cupom ${c.codigo} vale para pedidos a partir de ${reais(c.minimo)} em produtos.`);
    cupom = c.codigo;
    desconto = c.tipo === 'pct' ? Math.round(subtotal * c.valor / 100) : c.tipo === 'frete' ? (mesa ? 0 : taxa) : c.tipo === 'valor' ? Math.min(c.valor, subtotal) : 0;
  }
  // Fidelidade: a cada N pedidos concluídos, o próximo ganha o desconto.
  if (cfg.fidelidade.ativo && (extra.selos || 0) >= cfg.fidelidade.pedidos) { fidelidade = true; desconto += Math.round(subtotal * cfg.fidelidade.pct / 100); }
  // PDV online: desconto dado pelo lojista na hora (em centavos).
  if (balcao && b.descontoManual) desconto += inteiro(b.descontoManual, 0, 10000000) ?? falha('Desconto inválido.');
  desconto = Math.min(desconto, subtotal + taxa);
  const total = subtotal + taxa - desconto;
  let pagamento = mesa ? `Na conta da ${mesa.tipo} (paga no caixa)` : b.pagamento;
  if (pagamento === 'Dinheiro' && texto(b.troco, 14)) {
    const t = centavosDe(b.troco);
    if (t && t < total) falha(`O troco para ${reais(t)} é menor que o total do pedido (${reais(total)}). Informe um valor maior ou deixe em branco.`);
    if (t > total) pagamento += ` (troco para ${reais(t)} · levar ${reais(t - total)})`;
  }
  const obs = texto(b.obs, 200), cpf = digitos(b.cpf);
  if (cpf && !documentoValido(cpf)) falha('CPF ou CNPJ da nota inválido. Confira os números ou deixe em branco.');
  return {
    previsaoMin: tipo === 'entrega' ? cfg.tempoEntrega : cfg.tempoRetirada, agendado, mesa,
    pedido: { status: 'novo', cliente, whatsapp, tipo, bairro, endereco, pagamento, obs, cpf, agendado, fidelidade,
      origem: balcao ? (ORIGENS.includes(b.origem) ? b.origem : 'balcao') : mesa ? 'mesa' : 'cardapio',
      itens: linhas.map(({ id, nome, qtd, unit, total, detalhe, escolha, codigo, tamanho, cor, tamanhoGrade, obs, opcoes }) =>
        ({ id, nome, qtd, unit, total, detalhe, escolha, codigo, tamanho, cor, tamanhoGrade, obs, opcoes })),
      subtotal, taxa, desconto, cupom, total },
    baixas: linhas.filter(l => l.variacao).map(l => ({ id: l.id, variacao: l.variacao, qtd: l.qtd }))
  };
}

// Pontos que a revenda precisa corrigir antes de o cliente final sentir.
function problemas(l, hoje = new Date().toISOString().slice(0, 10)) {
  const p = [];
  if (digitos(l.whatsapp).length < 10) p.push('WhatsApp incompleto: o cliente não consegue falar com a loja.');
  const itens = itensDe(l);
  const semPreco = itens.filter(i => !(i.tamanhos && i.tamanhos.length) && !(i.preco > 0));
  if (semPreco.length) p.push(`${semPreco.length} item(ns) sem preço: ${semPreco.map(i => i.nome).join(', ')}.`);
  const semDesc = itens.filter(i => !i.desc);
  if (semDesc.length) p.push(`${semDesc.length} item(ns) sem descrição.`);
  if (l.categorias.some(c => !c.itens.length)) p.push('Há categoria sem itens.');
  if (l.plano !== 'vitrine' && !l.areas.length) p.push('Nenhuma área de entrega cadastrada.');
  if (l.vencimento < hoje && l.status === 'ativa') p.push('Mensalidade vencida em ' + l.vencimento.split('-').reverse().join('/') + '.');
  return p;
}

function publicoDaConfig(l) {
  const c = configDa(l), pausa = pausada(c);
  return { pagamentos: c.pagamentos, tempoEntrega: c.tempoEntrega, tempoRetirada: c.tempoRetirada, endereco: c.endereco, freteGratisAcima: c.freteGratisAcima,
    agendamento: c.agendamento, antecedencia: c.antecedencia, diasAgenda: c.diasAgenda, semana: c.horarioAuto ? c.semana : null, fuso: c.fuso,
    fidelidade: c.fidelidade.ativo ? { pedidos: c.fidelidade.pedidos, pct: c.fidelidade.pct } : null, pausaAte: pausa ? c.pausaAte : null,
    autoatendimento: c.autoatendimento.ativo ? { taxaServico: !!c.autoatendimento.taxaServico, taxaPct: c.autoatendimento.taxaPct, entregaNaMesa: !!c.autoatendimento.entregaNaMesa, zapObrigatorio: !!c.autoatendimento.zapObrigatorio } : null,
    ...(pausa ? { aberta: false } : {}) };
}
// Versão da loja que vai para o público: sem cupons (são conferidos um a um) e sem estoque exato.
function lojaPublica(l) {
  const bloqueada = BLOQUEADA.includes(l.status);
  const base = { slug: l.slug, nome: l.nome, segmento: l.segmento, cor1: l.cor1, cor2: l.cor2, whatsapp: l.whatsapp, cidade: l.cidade,
    aberta: l.aberta, horario: horarioTexto(l), abreAs: l.aberta ? '' : proximaAbertura(l), pedidoMinimo: l.pedidoMinimo, logo: l.logo || '', capa: l.capa || '', bloqueada,
    ...publicoDaConfig(l) };
  if (bloqueada) return { ...base, areas: [], grupos: {}, categorias: [] };
  return { ...base, areas: l.areas, grupos: l.grupos, temCupom: l.cupons.length > 0,
    categorias: l.categorias.map(c => ({ ...c, itens: c.itens.filter(i => !i.oculto).map(i => i.variacoes
      ? { ...i, variacoes: { ...i.variacoes, estoque: Object.fromEntries(Object.entries(i.variacoes.estoque).map(([k, q]) => [k, Math.min(q, 9)])) } }
      : i) })).filter(c => c.itens.length) };
}

const slugDe = nome => nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'loja';
const corValida = c => /^#[0-9a-fA-F]{6}$/.test(c);

module.exports = { ORIGENS, NOMES_ORIGEM, STATUS_PEDIDO, ErroRegra, falha, STATUS_LOJA, BLOQUEADA, PAGAMENTOS, FORMAS, TIPOS_PIX, numeroLocal, bloqueioDe, pausada, nomesDoGrupo, documentoValido, centavosDe, reais, hojeNoFuso, DIAS, CONFIG_PADRAO, configDa, validarConfig, dentroDoHorario, horarioTexto, proximaAbertura, agoraNoFuso, PROXIMAS, texto, digitos, inteiro, itensDe,
  montarPedido, cupomValido, problemas, lojaPublica, slugDe, corValida };
