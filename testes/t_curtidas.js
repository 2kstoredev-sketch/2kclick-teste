// Testes de integração da camada social da vitrine: curtidas reais (loja e produtos),
// uma por visitante anônimo, e a visão "Curtidas e aceitação" do painel do lojista.
// Sobe o servidor de verdade com um banco em memória: Uso: node testes/t_curtidas.js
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '2kclick-curtidas-'));
  const categorias = [{ id: 'c1', nome: 'Geral', itens: [
    { id: 'i1', nome: 'Pizza Calabresa', preco: 5000, icone: 'pizza' },
    { id: 'i2', nome: 'Pizza Frango', preco: 5200, icone: 'pizza' },
    { id: 'i3', nome: 'Refrigerante 2L', preco: 1200, icone: 'bebida' }] }];
  const lojaId = bd.inserirLoja(db, {
    nome: 'Loja Curtidas', slug: 'loja-curtidas', segmento: 'Pizzaria', cor1: '#123456', cor2: '#654321',
    whatsapp: '85999990000', cidade: 'Fortaleza', plano: 'vitrine', vencimento: '2027-12-31',
    status: 'ativa', aberta: 1, categorias, grupos: {}, config: {}
  });
  db.prepare("INSERT INTO usuarios (nome,email,senha,papel,loja_id) VALUES ('Lojista','loja@teste.local',?,'lojista',?)").run(seg.gerarHash('SenhaForte123'), lojaId);

  const app = criarApp(db, { log: () => {}, pastaBackup: path.join(tmp, 'backups'), pastaFotos: path.join(tmp, 'fotos'), whatsapp: {}, email: {} });
  const srv = http.createServer(app);
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  async function chamar(metodo, caminho, corpo, cookie) {
    const r = await fetch(base + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
    return { status: r.status, dados: await r.json().catch(() => ({})), cookie: r.headers.get('set-cookie') };
  }
  const A = 'visitanteA-0123456789abcdef', B = 'visitanteB-0123456789abcdef';
  const curtir = (produto, visitante) => chamar('POST', '/api/publico/lojas/loja-curtidas/curtidas', { produto, visitante });
  try {
    // Começa tudo zerado, sem curtidas de ninguém.
    let r = await chamar('GET', '/api/publico/lojas/loja-curtidas/curtidas?v=' + A);
    assert.equal(r.status, 200);
    assert.deepEqual(r.dados, { loja: 0, produtos: {}, minhas: [] });

    // Curtir a loja: entra, aparece nas "minhas" e o segundo toque desfaz.
    r = await curtir('', A);
    assert.deepEqual(r.dados, { curtida: true, total: 1 });
    r = await chamar('GET', '/api/publico/lojas/loja-curtidas/curtidas?v=' + A);
    assert.equal(r.dados.loja, 1);
    assert.deepEqual(r.dados.minhas, ['']);
    r = await curtir('', A);
    assert.deepEqual(r.dados, { curtida: false, total: 0 });

    // Produtos: dois visitantes no mesmo item contam dois; visitantes não se misturam.
    r = await curtir('i1', A); assert.deepEqual(r.dados, { curtida: true, total: 1 });
    r = await curtir('i1', B); assert.deepEqual(r.dados, { curtida: true, total: 2 });
    r = await curtir('i2', A); assert.deepEqual(r.dados, { curtida: true, total: 1 });
    r = await chamar('GET', '/api/publico/lojas/loja-curtidas/curtidas?v=' + B);
    assert.deepEqual(r.dados.minhas, ['i1']);
    assert.equal(r.dados.produtos.i1, 2);
    r = await chamar('GET', '/api/publico/lojas/loja-curtidas/curtidas');
    assert.deepEqual(r.dados.minhas, [], 'sem token, ninguém vê curtidas como suas');

    // O banco guarda só o hash do visitante, nunca o token.
    const guardado = db.prepare('SELECT DISTINCT visitante FROM curtidas').all().map(x => x.visitante);
    assert.ok(guardado.length >= 2 && guardado.every(v => v !== A && v !== B), 'visitante guardado só como hash');

    // Erros: produto que não existe, token curto demais e loja que não existe.
    r = await curtir('zzz', A); assert.equal(r.status, 404);
    r = await curtir('i1', 'curto'); assert.equal(r.status, 400);
    r = await chamar('POST', '/api/publico/lojas/nao-existe/curtidas', { produto: '', visitante: A }); assert.equal(r.status, 404);

    // Painel do lojista: sem login não entra; com login vê total e ranking.
    r = await chamar('GET', '/api/painel/curtidas');
    assert.equal(r.status, 401);
    const login = await chamar('POST', '/api/entrar', { email: 'loja@teste.local', senha: 'SenhaForte123' });
    assert.equal(login.status, 200);
    r = await chamar('GET', '/api/painel/curtidas', undefined, login.cookie.split(';')[0]);
    assert.equal(r.status, 200);
    assert.equal(r.dados.loja, 0);
    assert.equal(r.dados.totalProdutos, 3);
    assert.equal(r.dados.produtosCurtidos, 2);
    assert.equal(r.dados.produtosNoCatalogo, 3);
    assert.deepEqual(r.dados.ranking.map(i => [i.id, i.curtidas]), [['i1', 2], ['i2', 1]]);
    assert.equal(r.dados.ranking[0].nome, 'Pizza Calabresa');

    // Curtida não mexe nos limites do plano: o uso continua contando só os produtos do cardápio.
    r = await chamar('GET', '/api/painel/loja', undefined, login.cookie.split(';')[0]);
    assert.equal(r.dados.usoPlano.uso.produtos, 3);
    assert.deepEqual(r.dados.usoPlano.limites, { produtos: 100, pedidosDia: 200, faturamentoMes: 1500000 });

    console.log('OK: curtidas da loja e dos produtos, um voto por visitante, ranking no painel e plano intacto');
  } finally {
    srv.close();
    if (srv.closeAllConnections) srv.closeAllConnections();
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
