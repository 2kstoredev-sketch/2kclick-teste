// 2kclick — curtidas da vitrine (camada social): coração na loja e em cada produto.
// Uma curtida por visitante, sem cadastro: o navegador guarda um token anônimo e o servidor
// guarda só o hash dele — não dá para saber quem é a pessoa, só contar e impedir repetição.
'use strict';
const seg = require('./seguranca');

const hashVisitante = token => seg.hashSessao('visitante:' + String(token || ''));

// Curte ou descurte (o mesmo toque desfaz). Devolve o estado e o total atual daquele alvo.
function alternar(db, lojaId, produto, token) {
  const v = hashVisitante(token);
  const existe = db.prepare('SELECT id FROM curtidas WHERE loja_id = ? AND produto = ? AND visitante = ?').get(lojaId, produto, v);
  if (existe) db.prepare('DELETE FROM curtidas WHERE id = ?').run(existe.id);
  else db.prepare('INSERT INTO curtidas (loja_id, produto, visitante) VALUES (?,?,?)').run(lojaId, produto, v);
  const total = db.prepare('SELECT COUNT(*) n FROM curtidas WHERE loja_id = ? AND produto = ?').get(lojaId, produto).n;
  return { curtida: !existe, total };
}

// Contadores públicos da vitrine: total da loja e total por produto.
function contagem(db, lojaId) {
  const r = { loja: 0, produtos: {} };
  db.prepare('SELECT produto, COUNT(*) n FROM curtidas WHERE loja_id = ? GROUP BY produto').all(lojaId)
    .forEach(l => { if (l.produto === '') r.loja = l.n; else r.produtos[l.produto] = l.n; });
  return r;
}

// Alvos que este visitante já curtiu ('' = a loja), para a vitrine pintar os corações.
function minhas(db, lojaId, token) {
  if (!token) return [];
  return db.prepare('SELECT produto FROM curtidas WHERE loja_id = ? AND visitante = ?').all(lojaId, hashVisitante(token)).map(l => l.produto);
}

// Visão do lojista: total da loja e ranking de produtos por curtidas (aceitação do cardápio).
function ranking(db, loja) {
  const c = contagem(db, loja.id);
  const nomes = {};
  (loja.categorias || []).forEach(cat => (cat.itens || []).forEach(i => { nomes[i.id] = i.nome; }));
  const itens = Object.entries(c.produtos)
    .map(([id, n]) => ({ id, nome: nomes[id] || '(produto removido do cardápio)', curtidas: n }))
    .sort((a, b) => b.curtidas - a.curtidas || a.nome.localeCompare(b.nome));
  return { loja: c.loja, totalProdutos: itens.reduce((s, i) => s + i.curtidas, 0),
    produtosCurtidos: itens.length, produtosNoCatalogo: Object.keys(nomes).length, ranking: itens };
}

module.exports = { alternar, contagem, minhas, ranking, hashVisitante };
