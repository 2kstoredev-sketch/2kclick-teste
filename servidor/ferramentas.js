// 2Kclick — ferramentas do cardápio: reajuste de preços em massa, duplicar categoria e item,
// copiar cardápio (tudo, uma categoria ou um item) de uma loja para outra.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const R = require('./regras');
const seg = require('./seguranca');

const copia = o => JSON.parse(JSON.stringify(o));
const novoId = prefixo => prefixo + seg.token(6);

// Arredonda para cima até terminar em ,90 / ,99 / ,00 (ou não arredonda).
function arredondar(c, modo) {
  const fim = { '90': 90, '99': 99, '00': 0 }[modo];
  if (fim === undefined) return c;
  let v = Math.floor(c / 100) * 100 + fim;
  if (v < c) v += 100;
  return v;
}

// Reajuste em massa. opc: { tipo: 'valor' | 'pct', valor (centavos ou %, pode ser negativo), produtos, adicionais,
//   gratis (mexer nas opções que custam 0), categorias: [ids] (vazio = todas), grupos: [ids] (vazio = todos), arredondar }.
// Devolve o cardápio novo e a lista do que muda (para a prévia), sem gravar.
function reajustar(loja, opc) {
  const tipo = opc.tipo === 'pct' ? 'pct' : 'valor';
  const valor = Number(opc.valor);
  if (!Number.isFinite(valor) || valor === 0) R.falha(tipo === 'pct' ? 'Informe o percentual (ex.: 10 para aumentar 10%, -5 para baixar 5%).' : 'Informe o valor (ex.: 2,00 para aumentar R$ 2,00; -1,50 para baixar).');
  if (tipo === 'pct' && (valor < -90 || valor > 300)) R.falha('O percentual vai de -90% a 300%.');
  if (tipo === 'valor' && Math.abs(valor) > 100000) R.falha('O valor do reajuste está alto demais. Confira (ex.: 2,00).');
  if (!opc.produtos && !opc.adicionais) R.falha('Marque onde aplicar: produtos, adicionais ou os dois.');
  const novo = c => arredondar(tipo === 'pct' ? Math.round(c * (1 + valor / 100)) : c + Math.round(valor), opc.arredondar);
  const categorias = copia(loja.categorias), grupos = copia(loja.grupos), mudancas = [];
  const cats = Array.isArray(opc.categorias) && opc.categorias.length ? opc.categorias : categorias.map(c => c.id);
  const gs = Array.isArray(opc.grupos) && opc.grupos.length ? opc.grupos : Object.keys(grupos);
  const problemas = [];
  const trocar = (obj, campo, onde, nome, minimo) => {
    const antes = obj[campo], depois = novo(antes);
    if (depois === antes) return;
    if (depois < minimo) { problemas.push(`${nome}: ficaria ${R.reais(depois)}`); return; }
    obj[campo] = depois; mudancas.push({ onde, nome, antes, depois });
  };
  if (opc.produtos) for (const c of categorias.filter(c => cats.includes(c.id))) for (const it of c.itens) {
    if (it.tamanhos && it.tamanhos.length) it.tamanhos.forEach(t => trocar(t, 'preco', c.nome, `${it.nome} · ${t.nome}`, 1));
    else if (it.preco > 0) trocar(it, 'preco', c.nome, it.nome, 1);
  }
  if (opc.adicionais) for (const g of gs) {
    const G = grupos[g];
    if (!G) continue;
    G.opcoes.forEach(o => { if (o.preco > 0 || opc.gratis) trocar(o, 'preco', G.nome, o.nome, 0); });
  }
  if (problemas.length) R.falha(`O reajuste deixaria preço zerado ou negativo em ${problemas.length} item(ns), por exemplo ${problemas.slice(0, 3).join('; ')}. Use um valor menor.`);
  if (!mudancas.length) R.falha('Nenhum preço muda com essa escolha. Confira as categorias e os grupos marcados.');
  return { categorias, grupos, mudancas };
}

// Cópia de um item com id novo (dentro da mesma loja os grupos de adicionais continuam os mesmos).
const clonarItem = (it, sufixo = '') => ({ ...copia(it), id: novoId('i'), nome: (it.nome + sufixo).slice(0, 60) });
const clonarCategoria = (c, sufixo = '') => ({ id: novoId('c'), nome: (c.nome + sufixo).slice(0, 40), itens: c.itens.map(i => clonarItem(i)) });

// Copia fotos que estão na pasta da loja de origem para a pasta da loja de destino e troca os endereços.
function levarFotos(obj, deId, paraId, pastaFotos) {
  const re = new RegExp(`^/fotos/${deId}/([A-Za-z0-9_-]+\\.(?:jpg|png|webp))$`);
  const trocar = v => {
    if (typeof v === 'string') {
      const m = re.exec(v);
      if (!m) return v;
      const de = path.join(pastaFotos, String(deId), m[1]), para = path.join(pastaFotos, String(paraId), m[1]);
      try { fs.mkdirSync(path.dirname(para), { recursive: true }); if (fs.existsSync(de) && !fs.existsSync(para)) fs.copyFileSync(de, para); } catch { return v; }
      return `/fotos/${paraId}/${m[1]}`;
    }
    if (Array.isArray(v)) return v.map(trocar);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x)]));
    return v;
  };
  return trocar(obj);
}

// Leva os grupos de adicionais usados pelos itens para a loja de destino. Grupo igual (mesmo nome e opções) é reaproveitado.
function levarGrupos(itens, gruposOrigem, gruposDestino) {
  const mapa = {}, novos = { ...gruposDestino };
  const igual = (a, b) => a.nome === b.nome && JSON.stringify(a.opcoes) === JSON.stringify(b.opcoes) && a.min === b.min && a.max === b.max;
  for (const it of itens) for (const g of it.grupos || []) {
    if (mapa[g] || !gruposOrigem[g]) continue;
    const ja = Object.entries(novos).find(([, G]) => igual(G, gruposOrigem[g]));
    if (ja) { mapa[g] = ja[0]; continue; }
    const id = novos[g] ? novoId('g') : g;
    novos[id] = copia(gruposOrigem[g]); mapa[g] = id;
  }
  itens.forEach(it => { if (it.grupos) it.grupos = it.grupos.filter(g => mapa[g]).map(g => mapa[g]); });
  return novos;
}

// Copia de uma loja para outra: tudo, uma categoria ou um item (para uma categoria escolhida do destino).
function copiarEntreLojas(origem, destino, opc, pastaFotos) {
  let novasCats = [], itensSoltos = [], categoriaDestino = null;
  if (opc.tipo === 'tudo') novasCats = origem.categorias.map(c => clonarCategoria(c));
  else if (opc.tipo === 'categoria') {
    const c = origem.categorias.find(x => x.id === opc.categoria) || R.falha('Categoria de origem não encontrada.');
    novasCats = [clonarCategoria(c)];
  } else if (opc.tipo === 'item') {
    const it = origem.categorias.flatMap(c => c.itens).find(x => x.id === opc.item) || R.falha('Produto de origem não encontrado.');
    categoriaDestino = destino.categorias.find(c => c.id === opc.categoriaDestino) || R.falha('Escolha a categoria da loja de destino.');
    itensSoltos = [clonarItem(it)];
  } else R.falha('Escolha o que copiar: tudo, uma categoria ou um produto.');
  const itens = [...novasCats.flatMap(c => c.itens), ...itensSoltos];
  const grupos = levarGrupos(itens, origem.grupos, destino.grupos);
  const categorias = copia(destino.categorias);
  categorias.push(...novasCats);
  if (categoriaDestino) categorias.find(c => c.id === categoriaDestino.id).itens.push(...itensSoltos);
  const res = { categorias, grupos, copiados: itens.length };
  return pastaFotos ? { ...res, categorias: levarFotos(res.categorias, origem.id, destino.id, pastaFotos) } : res;
}

// Diferenças entre uma versão guardada e o cardápio atual: preços que mudam, itens que voltam e itens que saem.
function precosDe(cardapio) {
  const m = new Map();
  for (const c of cardapio.categorias) for (const it of c.itens) {
    if (it.tamanhos && it.tamanhos.length) it.tamanhos.forEach(t => m.set(`${it.id}|${t.nome}`, { nome: `${it.nome} · ${t.nome}`, preco: t.preco }));
    else m.set(it.id, { nome: it.nome, preco: it.preco });
  }
  for (const [g, G] of Object.entries(cardapio.grupos || {})) G.opcoes.forEach(o => m.set(`g:${g}|${o.nome}`, { nome: `${G.nome} · ${o.nome}`, preco: o.preco }));
  return m;
}
function diferencas(versao, atual) {
  const v = precosDe(versao), a = precosDe(atual);
  const idsV = new Set(versao.categorias.flatMap(c => c.itens.map(i => i.id))), idsA = new Set(atual.categorias.flatMap(c => c.itens.map(i => i.id)));
  const nomes = cardapio => new Map(cardapio.categorias.flatMap(c => c.itens.map(i => [i.id, i.nome])));
  const nV = nomes(versao), nA = nomes(atual);
  const precos = [...v].filter(([k, x]) => a.has(k) && a.get(k).preco !== x.preco).map(([k, x]) => ({ nome: x.nome, agora: a.get(k).preco, volta: x.preco }));
  return { precos, voltam: [...idsV].filter(id => !idsA.has(id)).map(id => nV.get(id)), saem: [...idsA].filter(id => !idsV.has(id)).map(id => nA.get(id)),
    categorias: { versao: versao.categorias.length, atual: atual.categorias.length } };
}

module.exports = { precosDe, diferencas, reajustar, arredondar, clonarItem, clonarCategoria, levarFotos, levarGrupos, copiarEntreLojas };
