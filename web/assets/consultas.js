// 2Kclick — consultas cadastrais (padrão da casa, item 13): CEP no ViaCEP, CNPJ na BrasilAPI
// e inscrição estadual na CNPJ.ws. É ajuda de preenchimento, nunca trava: sem internet ou com a
// fonte fora do ar, o cadastro continua manual. A busca NUNCA sobrescreve um campo já digitado
// e documento com dígitos verificadores errados nem é consultado (avisa na hora).
'use strict';

// Só os números de um texto (CPF, CNPJ, CEP, telefone…).
KC.digitos = v => String(v ?? '').replace(/\D/g, '');

// Dígitos verificadores de CPF (11) e CNPJ (14) — mesmo cálculo do servidor (regras.documentoValido).
KC.documentoValido = v => {
  const d = KC.digitos(v);
  if (/^(\d)\1+$/.test(d)) return false;
  const dv = (base, pesos) => { const s = base.split('').reduce((a, n, i) => a + n * pesos[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  if (d.length === 11) { const p = [10, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d.slice(0, 9), p) === +d[9] && dv(d.slice(0, 10), [11, ...p]) === +d[10]; }
  if (d.length === 14) { const p = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d.slice(0, 12), p) === +d[12] && dv(d.slice(0, 13), [6, ...p]) === +d[13]; }
  return false;
};

// GET com tempo limite: fonte lenta ou fora do ar vira erro amigável, não tela travada.
async function buscarJson(url, ms = 12000) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), ms);
  try {
    const r = await fetch(url, { credentials: 'omit', signal: controle.signal });
    if (!r.ok) throw new Error('fonte respondeu ' + r.status);
    return await r.json();
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'A consulta demorou demais. Confira a internet e tente de novo, ou preencha à mão.' : 'Não deu para consultar agora (sem internet ou fonte fora do ar). Preencha à mão.');
  } finally { clearTimeout(timer); }
}

// CEP → ViaCEP. Devolve { cep, logradouro, bairro, cidade, uf } ou lança erro explicando.
KC.consultarCep = async cepBruto => {
  const cep = KC.digitos(cepBruto);
  if (cep.length !== 8) throw new Error('Informe um CEP com 8 dígitos.');
  const d = await buscarJson('https://viacep.com.br/ws/' + cep + '/json/');
  if (d.erro) throw new Error('CEP não encontrado. Confira os números ou preencha o endereço à mão.');
  return { cep: d.cep || cep, logradouro: d.logradouro || '', bairro: d.bairro || '', cidade: d.localidade || '', uf: d.uf || '' };
};

// CNPJ → BrasilAPI: ficha completa (razão, fantasia e endereço). Só CNPJ numérico, com DV
// conferido ANTES de consultar — DV errado nem sai do aparelho.
KC.consultarCnpj = async cnpjBruto => {
  const cnpj = KC.digitos(cnpjBruto);
  if (cnpj.length !== 14) throw new Error('Informe um CNPJ com 14 dígitos.');
  if (!KC.documentoValido(cnpj)) throw new Error('CNPJ com dígitos inválidos. Confira o número.');
  const d = await buscarJson('https://brasilapi.com.br/api/cnpj/v1/' + cnpj);
  const logradouro = [d.descricao_tipo_de_logradouro, d.logradouro].map(p => String(p ?? '').trim()).filter(Boolean)
    .filter((p, i, ps) => !(i === 0 && ps.length === 2 && ps[1].toLowerCase().startsWith(p.toLowerCase() + ' '))).join(' ');
  return { razaoSocial: d.razao_social || '', nomeFantasia: d.nome_fantasia || '', logradouro,
    numero: d.numero || '', complemento: d.complemento || '', bairro: d.bairro || '',
    cidade: d.municipio || '', uf: d.uf || '', cep: KC.digitos(d.cep) };
};

// Inscrição estadual → CNPJ.ws (complemento da consulta de CNPJ: se falhar, os demais dados
// continuam valendo, por isso NUNCA lança erro — devolve null). O serviço público limita a
// 3 requisições por minuto por IP: cache na sessão + consultas iguais em voo se juntam +
// trava de 3 por 60s no navegador (mesmo modelo do KFood).
const ieCache = new Map(), ieVoos = new Map();
KC.consultarIe = (cnpjBruto, uf) => {
  const cnpj = KC.digitos(cnpjBruto);
  const chave = cnpj + '|' + (uf || '');
  if (ieCache.has(chave)) return Promise.resolve(ieCache.get(chave));
  if (ieVoos.has(chave)) return ieVoos.get(chave);
  const voo = (async () => {
    try {
      let tempos = [];
      try { tempos = JSON.parse(localStorage.getItem('2kclick-ie-times') || '[]').filter(t => Date.now() - t < 60000); } catch { tempos = []; }
      if (tempos.length >= 3) return null; // limite da fonte: sem IE automática desta vez
      try { localStorage.setItem('2kclick-ie-times', JSON.stringify([...tempos, Date.now()])); } catch { /* sem localStorage, segue */ }
      const d = await buscarJson('https://publica.cnpj.ws/cnpj/' + cnpj, 10000).catch(() => null);
      const lista = d && d.estabelecimento && Array.isArray(d.estabelecimento.inscricoes_estaduais) ? d.estabelecimento.inscricoes_estaduais : [];
      const ativas = lista.filter(i => i && i.ativo === true && i.inscricao_estadual);
      const daUf = ativas.filter(i => i.estado && i.estado.sigla === uf);
      const escolhida = daUf.length === 1 ? daUf[0] : (!daUf.length && ativas.length === 1 ? ativas[0] : null);
      return escolhida ? String(escolhida.inscricao_estadual) : null;
    } catch { return null; }
  })();
  ieVoos.set(chave, voo);
  return voo.then(v => { ieVoos.delete(chave); if (v) ieCache.set(chave, v); return v; });
};

// Preenche os campos vazios a partir de um mapa { idDoInput: valor }: o que o lojista já
// digitou nunca é sobrescrito. Devolve quantos campos foram preenchidos.
KC.preencherVazios = mapa => {
  let n = 0;
  for (const [id, valor] of Object.entries(mapa)) {
    const campo = document.getElementById(id);
    if (campo && !campo.value.trim() && valor != null && String(valor).trim()) { campo.value = String(valor).trim(); n++; }
  }
  return n;
};
