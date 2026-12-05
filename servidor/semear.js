// 2Kclick — coloca as lojas de exemplo no banco (para testes e apresentações).
// Uso: node servidor/semear.js   — só funciona com o banco sem lojas, para não misturar com clientes reais.
'use strict';
const path = require('node:path');
const bd = require('./bd');
const { exemplos } = require('./modelos');

const db = bd.abrir(process.env.BANCO || path.join(__dirname, '..', 'dados', '2kclick.db'));
if (db.prepare('SELECT COUNT(*) n FROM lojas').get().n > 0) {
  console.log('O banco já tem lojas. As de exemplo não foram incluídas.');
  process.exit(0);
}
bd.transacao(db, () => {
  for (const l of exemplos.lojas) {
    const id = bd.inserirLoja(db, l);
    l.pedidos.forEach((p, i) => db.prepare(`INSERT INTO pedidos (loja_id,numero,token,criado,status,cliente,whatsapp,tipo,bairro,endereco,pagamento,itens,subtotal,taxa,desconto,cupom,total)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, p.numero, `exemplo-${id}-${i}`, p.criado, p.status, p.cliente, p.whatsapp, p.tipo, p.bairro || '',
      p.endereco || '', p.pagamento, JSON.stringify(p.itens), p.subtotal, p.taxa, p.desconto, p.cupom || null, p.total));
    console.log(`Loja de exemplo: ${l.nome} (/loja/${l.slug})`);
  }
});
db.close();
