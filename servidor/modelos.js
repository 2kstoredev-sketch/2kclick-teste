// 2Kclick — modelos de loja por segmento. Reaproveita as lojas de exemplo da demonstração
// (demo/assets/seed.js) para que cada loja nova já nasça com um cardápio pronto para ajustar.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function carregarExemplos() {
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'demo', 'assets', 'seed.js'), 'utf8');
  const ctx = { window: {}, Date };
  vm.runInNewContext(codigo, ctx, { filename: 'seed.js' });
  return JSON.parse(JSON.stringify(ctx.window.KC_SEED));
}

const exemplos = carregarExemplos();

// Segmento → modelo. Cardápio vazio para "Outro".
const SEGMENTOS = {
  Pizzaria: 'bella-massa', 'Açaiteria': 'acai-da-praia', 'Loja de roupas': 'moda-bela', Hamburgueria: 'chapa-k-burguer',
  Espetaria: 'espetinho-do-ze', Restaurante: null, Lanchonete: null, Varejo: null, Outro: null
};

function modelo(segmento) {
  const slug = SEGMENTOS[segmento];
  const base = slug && exemplos.lojas.find(l => l.slug === slug);
  if (!base) return { areas: [], cupons: [], grupos: {}, categorias: [{ id: 'c1', nome: 'Cardápio', itens: [] }] };
  return { areas: base.areas, cupons: [], grupos: base.grupos, categorias: base.categorias };
}

module.exports = { exemplos, SEGMENTOS, modelo };
