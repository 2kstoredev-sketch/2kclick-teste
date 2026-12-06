// Testes de integração dos limites por plano (P1/P2) e das métricas da revenda (P12).
// Sobe o servidor de verdade com um banco em memória: Uso: node testes/t_planos.js
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bd = require('../servidor/bd');
const seg = require('../servidor/seguranca');
const { criarApp } = require('../servidor/servidor');

(async () => {
  const db = bd.abrir(':memory:');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '2kclick-planos-'));
  const categorias = n => [{ id: 'c1', nome: 'Geral', itens: Array.from({ length: n }, (_, i) => ({ id: 'i' + (i + 1), nome: 'Produto ' + (i + 1), preco: 1000, icone: 'prato' })) }];
  const lojaId = bd.inserirLoja(db, {
    nome: 'Loja Limite', slug: 'loja-limite', segmento: 'Pizzaria', cor1: '#123456', cor2: '#654321',
    whatsapp: '85999990000', cidade: 'Fortaleza', endereco: 'Rua Teste, 1', plano: 'vitrine', vencimento: '2027-12-31',
    status: 'ativa', aberta: 1, categorias: categorias(100), grupos: {}, config: {}
  });
  db.prepare("INSERT INTO usuarios (nome,email,senha,papel,loja_id) VALUES ('Revenda','revenda@teste.local',?,'revenda',NULL)").run(seg.gerarHash('SenhaForte123'));
  db.prepare("INSERT INTO usuarios (nome,email,senha,papel,loja_id) VALUES ('Lojista','loja@teste.local',?,'lojista',?)").run(seg.gerarHash('SenhaForte123'), lojaId);
  // 200 pedidos hoje, R$ 100,00 cada: pedidos/dia e faturamento do mês acima dos limites do Vitrine.
  const agora = new Date().toISOString();
  const ins = db.prepare("INSERT INTO pedidos (loja_id,numero,token,criado,status,cliente,whatsapp,tipo,pagamento,itens,subtotal,taxa,desconto,total) VALUES (?,?,?,?,?,'Cliente','85999990000','retirada','Pix','[]',10000,0,0,10000)");
  for (let n = 1; n <= 200; n++) ins.run(lojaId, n, 'tok' + n, agora, 'entregue');
  ins.run(lojaId, 201, 'tok201', agora, 'cancelado'); // cancelado não conta em nenhuma métrica

  const app = criarApp(db, { log: () => {}, pastaBackup: path.join(tmp, 'backups'), pastaFotos: path.join(tmp, 'fotos'), whatsapp: {}, email: {} });
  const srv = http.createServer(app);
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  async function chamar(metodo, caminho, corpo, cookie) {
    const r = await fetch(base + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
    return { status: r.status, dados: await r.json().catch(() => ({})), cookie: r.headers.get('set-cookie') };
  }
  const login = async email => {
    const r = await chamar('POST', '/api/entrar', { email, senha: 'SenhaForte123' });
    assert.equal(r.status, 200, 'login de ' + email);
    return r.cookie.split(';')[0];
  };
  try {
    const ckLoja = await login('loja@teste.local');
    let r = await chamar('GET', '/api/painel/loja', undefined, ckLoja);
    assert.equal(r.status, 200);
    assert.equal(r.dados.usoPlano.plano.id, 'vitrine');
    assert.deepEqual(r.dados.usoPlano.limites, { produtos: 100, pedidosDia: 200, faturamentoMes: 1500000 });
    assert.equal(r.dados.usoPlano.uso.produtos, 100);
    assert.equal(r.dados.usoPlano.uso.pedidosHoje, 200);
    assert.equal(r.dados.usoPlano.uso.faturamentoMes, 2000000);
    assert.equal(r.dados.usoPlano.metricas.produtos.nivel, 'limite');
    assert.ok(r.dados.usoPlano.alerta, 'há alerta de upgrade');
    assert.equal(r.dados.usoPlano.plano.proximo.id, 'delivery');
    assert.equal(r.dados.usoPlano.plano.proximo.limites.produtos, 500);

    // Barreira dura: produto novo (criar e duplicar) com o plano cheio.
    r = await chamar('POST', '/api/painel/itens', { categoria: 'c1', nome: 'Produto novo', preco: 1000 }, ckLoja);
    assert.equal(r.status, 409);
    assert.match(r.dados.erro, /100 produtos/);
    r = await chamar('POST', '/api/painel/itens/c1/i1/duplicar', {}, ckLoja);
    assert.equal(r.status, 409);

    // Pedidos e faturamento NÃO bloqueiam: o pedido 201 entra mesmo acima dos dois limites.
    r = await chamar('POST', '/api/painel/pedidos', { itens: [{ id: 'i1', qtd: 1 }], tipo: 'retirada', nome: 'Cliente', whatsapp: '85999990000', pagamento: 'Pix', concluido: true }, ckLoja);
    assert.equal(r.status, 201, 'pedido acima do limite de pedidos/faturamento entra');

    // Abaixo do limite, cadastrar volta a funcionar.
    const l = bd.lojaDeLinha(db.prepare('SELECT * FROM lojas WHERE id = ?').get(lojaId));
    l.categorias[0].itens.pop();
    bd.atualizarLoja(db, lojaId, { categorias: l.categorias });
    r = await chamar('POST', '/api/painel/itens', { categoria: 'c1', nome: 'Produto novo', preco: 1000 }, ckLoja);
    assert.equal(r.status, 201, 'cadastro abaixo do limite funciona');

    // Revenda (P12): produtos, pedidos de hoje, faturamento do mês e alerta por loja.
    const ckRev = await login('revenda@teste.local');
    r = await chamar('GET', '/api/revenda/lojas', undefined, ckRev);
    assert.equal(r.status, 200);
    assert.equal(r.dados.planos.vitrine.limites.produtos, 100);
    assert.equal(r.dados.planos.completo.limites.faturamentoMes, 30000000);
    const lojaR = r.dados.lojas.find(x => x.id === lojaId);
    assert.equal(lojaR.produtos, 100);
    assert.equal(lojaR.pedidosHoje, 201);
    assert.equal(lojaR.faturamentoMes, 2001000);
    assert.ok(lojaR.alertaUpgrade, 'revenda vê o alerta de upgrade');
    assert.equal(lojaR.proximoPlano.id, 'delivery');
    console.log('OK: limites no painel, barreira de produto novo, pedidos sem bloqueio e métricas da revenda');
  } finally {
    srv.close();
    if (srv.closeAllConnections) srv.closeAllConnections();
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
