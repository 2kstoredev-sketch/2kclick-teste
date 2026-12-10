// Testes das regras de funcionamento do 2Kclick (horário automático, configuração e previsão).
// Uso: node testes/t_regras.js
'use strict';
const assert = require('node:assert/strict');
const R = require('../servidor/regras');

const cfg = { ...R.CONFIG_PADRAO, horarioAuto: true,
  semana: [[], [{ ini: '18:00', fim: '02:00' }], [], [], [], [], [{ ini: '11:00', fim: '14:00' }, { ini: '18:00', fim: '00:00' }]] };
const em = s => R.dentroDoHorario(cfg, new Date(s));
// Segunda 30/11/2026: turno 18:00 às 02:00 passa para a terça
assert.equal(em('2026-11-30T17:59:00-03:00'), false);
assert.equal(em('2026-11-30T18:00:00-03:00'), true);
assert.equal(em('2026-12-01T01:59:00-03:00'), true);
assert.equal(em('2026-12-01T02:00:00-03:00'), false);
// Sábado 05/12/2026: dois turnos, o segundo até a meia-noite
assert.equal(em('2026-12-05T10:59:00-03:00'), false);
assert.equal(em('2026-12-05T12:00:00-03:00'), true);
assert.equal(em('2026-12-05T15:00:00-03:00'), false);
assert.equal(em('2026-12-05T23:59:00-03:00'), true);
assert.equal(em('2026-12-06T00:00:00-03:00'), false);
// 24 horas: 00:00 às 00:00
assert.equal(R.dentroDoHorario({ ...cfg, semana: Array(7).fill([{ ini: '00:00', fim: '00:00' }]) }, new Date('2026-12-02T23:59:30-03:00')), true);
// Fuso: 21:00 UTC é 18:00 em Fortaleza/São Paulo
assert.equal(em('2026-11-30T21:00:00Z'), true);

const l = { config: cfg, horario: '18h às 23h', aberta: false };
assert.equal(R.proximaAbertura(l, new Date('2026-12-05T15:00:00-03:00')), 'hoje às 18:00');
assert.equal(R.proximaAbertura(l, new Date('2026-12-02T10:00:00-03:00')), 'sábado às 11:00');
assert.equal(R.proximaAbertura(l, new Date('2026-12-06T10:00:00-03:00')), 'amanhã às 18:00');
assert.equal(R.horarioTexto(l, new Date('2026-12-05T15:00:00-03:00')), 'Hoje: 11:00 às 14:00 e 18:00 às 00:00');
assert.equal(R.horarioTexto({ ...l, config: { ...cfg, horarioAuto: false } }), '18h às 23h');

// Validação com mensagens que explicam como corrigir
const erro = (b, txt) => assert.throws(() => R.validarConfig({}, b), e => e instanceof R.ErroRegra && e.message.includes(txt));
erro({ horarioAuto: true }, 'preencha o horário de pelo menos um dia');
erro({ semana: [[{ ini: '18:00', fim: '' }], [], [], [], [], [], []] }, 'Domingo, 1º turno');
erro({ semana: [[], [{ ini: '18:00', fim: '18:00' }], [], [], [], [], []] }, 'estão iguais');
erro({ semana: [[], [], [{ ini: '08:00', fim: '10:00' }, { ini: '11:00', fim: '12:00' }, { ini: '13:00', fim: '14:00' }], [], [], [], []] }, 'no máximo 2 turnos');
erro({ pagamentos: [] }, 'pelo menos uma forma');
erro({ tempoEntrega: 2 }, 'de 5 a 240 minutos');
// Ficha fiscal da loja (padrão da casa): CNPJ com DV conferido, CEP e UF saneados
erro({ fiscal: { cnpj: '11222333000184' } }, 'CNPJ com dígitos inválidos');
erro({ fiscal: { cnpj: '123' } }, 'CNPJ da loja incompleto');
erro({ fiscal: { cep: '123' } }, 'CEP da loja incompleto');
erro({ fiscal: { uf: 'CEX' } }, 'UF da loja inválida');
const okFiscal = R.validarConfig({}, { fiscal: { cnpj: '11.222.333/0001-81', razaoSocial: 'Empresa Teste LTDA', nomeFantasia: 'Teste', ie: '123456789', cep: '60000-000', logradouro: 'Rua A', numero: '10', complemento: '', bairro: 'Centro', cidade: 'Fortaleza', uf: 'ce' } });
assert.equal(okFiscal.fiscal.cnpj, '11222333000181');
assert.equal(okFiscal.fiscal.cep, '60000000');
assert.equal(okFiscal.fiscal.uf, 'CE');
assert.equal(okFiscal.fiscal.nomeFantasia, 'Teste');
assert.deepEqual(R.validarConfig({}, {}).fiscal, R.CONFIG_PADRAO.fiscal);

const ok = R.validarConfig({}, { pagamentos: ['Dinheiro', 'Pix', 'Bitcoin'], aceiteAuto: 1, tempoRetirada: 15 });
assert.deepEqual(ok.pagamentos, ['Pix', 'Dinheiro']);
assert.equal(ok.aceiteAuto, true);
assert.equal(ok.tempoRetirada, 15);
assert.equal(ok.tempoEntrega, 45);

// Pedido: forma de pagamento da loja e minutos da previsão
const loja = { status: 'ativa', aberta: true, horario: '', pedidoMinimo: 0, cupons: [], grupos: {}, areas: [{ bairro: 'Centro', taxa: 500, tempo: '' }],
  categorias: [{ id: 'c', nome: 'C', itens: [{ id: 'x', nome: 'X', preco: 1000 }] }], config: { pagamentos: ['Pix'], tempoEntrega: 50 } };
const base = { itens: [{ id: 'x', qtd: 1 }], tipo: 'entrega', bairro: 'Centro', endereco: 'Rua A, 10', nome: 'Ana', whatsapp: '85999990000' };
assert.equal(R.montarPedido(loja, { ...base, pagamento: 'Pix' }).previsaoMin, 50);
assert.equal(R.montarPedido(loja, { ...base, tipo: 'retirada', pagamento: 'Pix' }).previsaoMin, 20);
assert.throws(() => R.montarPedido(loja, { ...base, pagamento: 'Dinheiro' }), /formas de pagamento da loja/);
assert.throws(() => R.montarPedido({ ...loja, aberta: false, config: { ...loja.config, ...cfg } }, { ...base, pagamento: 'Pix' }), /fechada agora\. Abre /);

// 0.9.0: meio a meio, documento da nota, troco e frete grátis
assert.equal(R.nomesDoGrupo({ fracao: true }, ['Calabresa', 'Frango']), '½ Calabresa + ½ Frango');
assert.equal(R.nomesDoGrupo({ fracao: true }, ['A', 'B', 'C']), '⅓ A + ⅓ B + ⅓ C');
assert.equal(R.nomesDoGrupo({}, ['A', 'B']), 'A / B');
assert.equal(R.documentoValido('52998224725'), true);
assert.equal(R.documentoValido('11111111111'), false);
assert.equal(R.documentoValido('11222333000181'), true);
assert.equal(R.documentoValido('11222333000180'), false);
assert.equal(R.centavosDe('100'), 10000);
assert.equal(R.centavosDe('R$ 1.000,50'), 100050);
const pz = { ...loja, grupos: { s: { nome: 'Sabores', min: 1, max: 2, fracao: true, cobranca: 'maior', opcoes: [{ nome: 'Calabresa', preco: 0 }, { nome: 'Camarão', preco: 1200 }] } },
  categorias: [{ id: 'c', nome: 'C', itens: [{ id: 'p', nome: 'Pizza', preco: 4000, grupos: ['s'] }] }], config: { pagamentos: ['Dinheiro'], freteGratisAcima: 5000 } };
const ped = R.montarPedido(pz, { ...base, itens: [{ id: 'p', qtd: 1, sel: { s: [0, 1] } }], pagamento: 'Dinheiro', troco: '60' }).pedido;
assert.equal(ped.itens[0].total, 5200); // vale o sabor mais caro
assert.equal(ped.itens[0].detalhe, '½ Calabresa + ½ Camarão');
assert.equal(ped.taxa, 0); // frete grátis a partir de R$ 50
assert.match(ped.pagamento, /troco para R\$\s60,00 · levar R\$\s8,00/);
assert.deepEqual(ped.itens[0].escolha, { id: 'p', qtd: 1, sel: { s: [0, 1] } });
assert.throws(() => R.montarPedido(pz, { ...base, itens: [{ id: 'p', qtd: 1, sel: { s: [0] } }], pagamento: 'Dinheiro', troco: '10' }), /menor que o total/);

// 0.10.0: reajuste em massa, cópia entre lojas e bloqueio
const F = require('../servidor/ferramentas');
assert.equal(F.arredondar(1612, '90'), 1690);
assert.equal(F.arredondar(1695, '90'), 1790);
assert.equal(F.arredondar(1600, '00'), 1600);
assert.equal(F.arredondar(1601, '00'), 1700);
const lj = { id: 1, grupos: { b: { nome: 'Borda', min: 0, max: 1, opcoes: [{ nome: 'Sem borda', preco: 0 }, { nome: 'Catupiry', preco: 800 }] } },
  categorias: [{ id: 'p', nome: 'Pizzas', itens: [{ id: 'x', nome: 'Pizza', tamanhos: [{ nome: 'M', preco: 4000 }, { nome: 'G', preco: 5000 }], grupos: ['b'] }] },
    { id: 'b', nome: 'Bebidas', itens: [{ id: 'y', nome: 'Refri', preco: 800 }] }] };
let rj = F.reajustar(lj, { tipo: 'valor', valor: 200, produtos: true, adicionais: true });
assert.deepEqual(rj.categorias[0].itens[0].tamanhos.map(t => t.preco), [4200, 5200]);
assert.equal(rj.categorias[1].itens[0].preco, 1000);
assert.deepEqual(rj.grupos.b.opcoes.map(o => o.preco), [0, 1000]); // opção grátis continua grátis
assert.equal(rj.mudancas.length, 4);
assert.equal(lj.categorias[1].itens[0].preco, 800); // não mexe no original
rj = F.reajustar(lj, { tipo: 'pct', valor: 10, produtos: true, categorias: ['b'], arredondar: '90' });
assert.equal(rj.categorias[1].itens[0].preco, 890);
assert.equal(rj.categorias[0].itens[0].tamanhos[0].preco, 4000);
assert.throws(() => F.reajustar(lj, { tipo: 'valor', valor: -900, produtos: true }), /zerado ou negativo/);
assert.throws(() => F.reajustar(lj, { tipo: 'valor', valor: 0, produtos: true }), /Informe o valor/);
const dest = { id: 2, grupos: { b: { nome: 'Outro grupo', min: 0, max: 1, opcoes: [{ nome: 'A', preco: 0 }] } }, categorias: [{ id: 'k', nome: 'Destaques', itens: [] }] };
const cp = F.copiarEntreLojas(lj, dest, { tipo: 'item', item: 'x', categoriaDestino: 'k' });
const copiado = cp.categorias[0].itens[0];
assert.notEqual(copiado.id, 'x');
assert.notEqual(copiado.grupos[0], 'b'); // id do grupo já existia no destino com outro conteúdo: ganhou id novo
assert.equal(cp.grupos[copiado.grupos[0]].nome, 'Borda');
assert.equal(cp.grupos.b.nome, 'Outro grupo');
const tudo = F.copiarEntreLojas(lj, { ...dest, grupos: { z: lj.grupos.b } }, { tipo: 'tudo' });
assert.equal(tudo.categorias.length, 3);
assert.deepEqual(tudo.categorias[1].itens[0].grupos, ['z']); // grupo igual é reaproveitado
const dif = F.diferencas(lj, { ...rj, categorias: [...rj.categorias, { id: 'n', nome: 'Nova', itens: [{ id: 'z', nome: 'Novo', preco: 100 }] }] });
assert.deepEqual(dif.precos.map(x => [x.nome, x.agora, x.volta]), [['Refri', 890, 800]]);
assert.deepEqual(dif.saem, ['Novo']);
const cfgB = R.configDa({ config: { bloqueados: [{ whatsapp: '85988887777', modo: 'bloquear', motivo: 'Trote' }] } });
assert.equal(R.bloqueioDe(cfgB, '5585988887777').motivo, 'Trote');
assert.throws(() => R.montarPedido({ ...loja, config: { ...loja.config, bloqueados: cfgB.bloqueados } }, { ...base, whatsapp: '(85) 98888-7777', pagamento: 'Pix' }), /Fale com a loja/);

// 0.11.0: API de integração — proteção contra SSRF e formato do pagamento
const I = require('../servidor/integracao');
assert.equal(I.ipInterno('169.254.169.254'), true);
assert.equal(I.ipInterno('10.0.0.8'), true);
assert.equal(I.ipInterno('::ffff:192.168.1.1'), true);
assert.equal(I.ipInterno('200.147.3.157'), false);
assert.deepEqual(I.pagamentoDe('Dinheiro (troco para R$ 100,00 · levar R$ 39,19)', 6081), { forma: 'Dinheiro', texto: 'Dinheiro (troco para R$ 100,00 · levar R$ 39,19)', trocoPara: 10000, troco: 3919 });
(async () => {
  for (const u of ['http://exemplo.com.br/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://169.254.169.254/latest', 'https://a:b@exemplo.com.br', 'https://10.1.1.1:8443/x'])
    await assert.rejects(I.urlSegura(u), e => e instanceof R.ErroRegra, u);
  console.log('OK: API de integração (SSRF, pagamento)');
})();

// ---------- Limites dos planos (P1/P2) ----------
const P = require('../servidor/planos');
assert.deepEqual(P.limites('vitrine'), { produtos: 100, pedidosDia: 200, faturamentoMes: 1500000 });
assert.deepEqual(P.limites('delivery'), { produtos: 500, pedidosDia: 1000, faturamentoMes: 7500000 });
assert.deepEqual(P.limites('completo'), { produtos: 2000, pedidosDia: 5000, faturamentoMes: 30000000 });
assert.equal(P.proximo('vitrine'), 'delivery');
assert.equal(P.proximo('delivery'), 'completo');
assert.equal(P.proximo('completo'), null);
assert.equal(P.contarProdutos([{ itens: [1, 2] }, { itens: [1] }, {}]), 3);
assert.equal(P.contarProdutos(null), 0);
const r80 = P.resumir('vitrine', { produtos: 80, pedidosHoje: 10, faturamentoMes: 100 });
assert.equal(r80.metricas.produtos.nivel, 'atencao');
assert.equal(r80.alerta, 'produtos');
const rLim = P.resumir('vitrine', { produtos: 100, pedidosHoje: 250, faturamentoMes: 2000000 });
assert.equal(rLim.metricas.produtos.nivel, 'limite');
assert.equal(rLim.metricas.pedidosHoje.nivel, 'limite');
assert.equal(rLim.metricas.faturamentoMes.nivel, 'limite');
assert.equal(rLim.proximoPlano, 'delivery');
const rOk = P.resumir('completo', { produtos: 10, pedidosHoje: 10, faturamentoMes: 10 });
assert.equal(rOk.alerta, null);
assert.equal(rOk.proximoPlano, null);
console.log('OK: limites dos planos, contagem de produtos e níveis de alerta');

console.log('OK: regras de horário, configuração, previsão, meio a meio, troco, frete grátis, documento da nota, reajuste, cópia entre lojas e bloqueio');
