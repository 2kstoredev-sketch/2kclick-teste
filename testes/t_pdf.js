// O gerador de PDF cria um arquivo válido (cabeçalho, xref coerente, acentos em WinAnsi, várias páginas).
'use strict';
const assert = require('node:assert/strict');
const { pdf, cod } = require('../web/assets/pdf.js');
(async () => {
  assert.equal(cod('Açaí (grande) \\ R$ 5,00 — ok'), 'A\\347a\\355 \\(grande\\) \\\\ R$ 5,00 - ok');
  const linhas = Array.from({ length: 120 }, (_, i) => [String(i + 1), 'Cliente ' + i, 'R$ ' + i + ',00']);
  const blob = pdf({ titulo: 'Relatório de teste', subtitulo: 'Período', blocos: [{ titulo: 'Pedidos', cabecalho: ['Nº', 'Cliente', 'Total'], larguras: [1, 4, 2], alinhaDireita: [2], linhas }, { titulo: 'Vazio', linhas: [] }], rodape: 'teste' });
  const txt = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.ok(txt.startsWith('%PDF-1.4') && txt.trimEnd().endsWith('%%EOF'));
  const paginas = (txt.match(/\/Type \/Page /g) || []).length;
  assert.ok(paginas >= 3, 'muitas linhas viram várias páginas: ' + paginas);
  // cada deslocamento do xref aponta para "N 0 obj"
  const xr = Number(/startxref\n(\d+)/.exec(txt)[1]), tabela = txt.slice(xr).split('\n').slice(3).filter(l => /^\d{10} 00000 n/.test(l));
  assert.equal(tabela.length, 4 + paginas * 2);
  tabela.forEach((l, i) => assert.ok(txt.slice(Number(l.slice(0, 10))).startsWith(`${i + 1} 0 obj`), 'xref do objeto ' + (i + 1)));
  require('node:fs').writeFileSync(process.env.PDF_SAIDA || '/tmp/t_pdf.pdf', Buffer.from(txt, 'latin1'));
  console.log('t_pdf: tudo certo (' + paginas + ' páginas)');
})();
