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
  Espetaria: 'espetinho-do-ze', Restaurante: 'sabor-da-casa', Lanchonete: null, Mercado: 'mercadinho-bom-preco', 'Distribuidora de bebidas': 'adega-gelada',
  Sorveteria: 'sorveteria-polar', Varejo: 'mercadinho-bom-preco',
  // Serviços com hora marcada (2Kagenda): a loja nasce com a aba Agenda e os serviços de exemplo ficam a um toque.
  Barbearia: null, 'Salão de beleza': null, 'Estética': null, 'Studio de tatuagem': null, 'Cílios e sobrancelhas': null, 'Manicure e pedicure': null, Outro: null
};
const SEGMENTOS_AGENDA = ['Barbearia', 'Salão de beleza', 'Estética', 'Studio de tatuagem', 'Cílios e sobrancelhas', 'Manicure e pedicure'];

function modelo(segmento) {
  const slug = SEGMENTOS[segmento];
  const base = slug && exemplos.lojas.find(l => l.slug === slug);
  if (!base) return { areas: [], cupons: [], grupos: {}, categorias: [{ id: 'c1', nome: 'Cardápio', itens: [] }] };
  return { areas: base.areas, cupons: [], grupos: base.grupos, categorias: base.categorias, config: base.config ? { vitrine: { layout: (base.config.vitrine || {}).layout || 'lista' } } : undefined };
}

module.exports = { exemplos, SEGMENTOS, SEGMENTOS_AGENDA, modelo };
