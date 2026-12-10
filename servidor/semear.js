// 2Kclick — coloca as lojas de exemplo no banco (para testes, apresentações e demonstração aos clientes).
// Uso: node servidor/semear.js           — só com o banco sem lojas, para não misturar com clientes reais.
//      node servidor/semear.js --demos   — num banco que já tem clientes: inclui as lojas de exemplo que faltam e
//                                          atualiza cardápio, fotos, logo, capa e vitrine das que já existem
//                                          (só lojas de exemplo, conferidas pelo endereço e pelo WhatsApp do exemplo).
'use strict';
const path = require('node:path');
const bd = require('./bd');
const { exemplos } = require('./modelos');

const demos = process.argv.includes('--demos');
const db = bd.abrir(process.env.BANCO || path.join(__dirname, '..', 'dados', '2kclick.db'));
if (!demos && db.prepare('SELECT COUNT(*) n FROM lojas').get().n > 0) {
  console.log('O banco já tem lojas. As de exemplo não foram incluídas. Para incluir ou atualizar só as de exemplo: node servidor/semear.js --demos');
  process.exit(0);
}
// Pedidos de exemplo (alguns com avaliação e resposta da loja, e com o código do item para o "Mais pedidos").
function inserirPedidos(id, l) {
  l.pedidos.forEach((p, i) => db.prepare(`INSERT OR IGNORE INTO pedidos (loja_id,numero,token,criado,status,cliente,whatsapp,tipo,bairro,endereco,pagamento,itens,subtotal,taxa,desconto,cupom,total,nota,comentario,resposta,avaliado)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, p.numero, `exemplo-${id}-${i}`, p.criado, p.status, p.cliente, p.whatsapp, p.tipo, p.bairro || '',
    p.endereco || '', p.pagamento, JSON.stringify(p.itens), p.subtotal, p.taxa, p.desconto, p.cupom || null, p.total,
    p.nota ?? null, p.comentario || '', p.resposta || '', p.nota ? p.criado : null));
}
bd.transacao(db, () => {
  for (const l of exemplos.lojas) {
    const atual = demos ? db.prepare('SELECT id, whatsapp, config FROM lojas WHERE slug = ?').get(l.slug) : null;
    if (atual) {
      if (atual.whatsapp !== l.whatsapp) { console.log(`Pulada: /loja/${l.slug} existe mas não é a loja de exemplo.`); continue; }
      const config = { ...JSON.parse(atual.config || '{}'), ...(l.config || {}) };
      bd.atualizarLoja(db, atual.id, { categorias: l.categorias, grupos: l.grupos, areas: l.areas, cupons: l.cupons, logo: l.logo || '', capa: l.capa || '', config, cor1: l.cor1, cor2: l.cor2, horario: l.horario });
      inserirPedidos(atual.id, l);
      console.log(`Atualizada: ${l.nome} (/loja/${l.slug})`);
      continue;
    }
    const id = bd.inserirLoja(db, l);
    inserirPedidos(id, l);
    console.log(`Loja de exemplo: ${l.nome} (/loja/${l.slug})`);
  }
});
db.close();
