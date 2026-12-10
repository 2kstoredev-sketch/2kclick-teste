// Feriados, entrega por raio (km) e pausa programada de item (regras do servidor).
'use strict';
const assert = require('node:assert/strict');
const R = require('../servidor/regras');
const cfgBase = R.configDa({ config: { horarioAuto: true, fuso: 'America/Sao_Paulo', semana: [[], [{ ini: '18:00', fim: '23:00' }], [{ ini: '18:00', fim: '23:00' }], [{ ini: '18:00', fim: '23:00' }], [{ ini: '18:00', fim: '23:00' }], [{ ini: '18:00', fim: '23:00' }], [{ ini: '18:00', fim: '23:00' }]] } });
// 08/12/2026 é terça-feira. 21:00 em Brasília = 00:00Z do dia seguinte.
const terca21 = new Date('2026-12-09T00:00:00Z');
assert.equal(R.dentroDoHorario(cfgBase, terca21), true, 'terça 21h abre');
// feriado fechado
const fechado = R.validarConfig(cfgBase, { feriados: [{ data: '2026-12-08', nome: 'Feriado', fechado: true }] });
assert.equal(R.dentroDoHorario(fechado, terca21), false, 'feriado fechado');
assert.equal(R.dentroDoHorario(fechado, new Date('2026-12-10T00:00:00Z')), true, 'quarta continua abrindo');
assert.match(R.horarioTexto({ config: fechado, horario: '' }, terca21), /fechado \(Feriado\)/);
// feriado com horário próprio (só até 20h)
const curto = R.validarConfig(cfgBase, { feriados: [{ data: '2026-12-08', fechado: false, turnos: [{ ini: '12:00', fim: '20:00' }] }] });
assert.equal(R.dentroDoHorario(curto, terca21), false, '21h fora do turno do feriado');
assert.equal(R.dentroDoHorario(curto, new Date('2026-12-08T18:00:00Z')), true, '15h dentro');
assert.throws(() => R.validarConfig(cfgBase, { feriados: [{ data: '2026-13-40', fechado: true }] }), /data inválida/);
assert.throws(() => R.validarConfig(cfgBase, { feriados: [{ data: '2026-12-08', fechado: true }, { data: '2026-12-08', fechado: true }] }), /repetida/);
assert.throws(() => R.validarConfig(cfgBase, { feriados: [{ data: '2026-12-08', fechado: false, turnos: [] }] }), /informe o horário/);
// próxima abertura pula o feriado
const antes = new Date('2026-12-08T13:00:00Z'); // terça 10h, ainda fechada
assert.match(R.proximaAbertura({ config: fechado }, antes), /amanhã às 18:00/);
// raio
const raio = R.validarConfig(cfgBase, { entregaRaio: { ativo: true, lat: -3.7319, lng: -38.5267, maxKm: 8, tempo: '40 a 60 min', faixas: [{ ate: 3, taxa: 500 }, { ate: 8, taxa: 1200 }] } });
const perto = R.taxaPorRaio(raio, -3.7400, -38.5300);
assert.equal(perto.taxa, 500); assert.ok(perto.km < 3);
const medio = R.taxaPorRaio(raio, -3.7319, -38.5267 + 0.0487); // ~5,4 km a leste
assert.equal(medio.taxa, 1200);
assert.throws(() => R.taxaPorRaio(raio, -3.7319, -38.5267 + 0.2), /entrega vai até 8 km/);
assert.throws(() => R.taxaPorRaio(raio, 'x', 2), /localização/);
assert.throws(() => R.validarConfig(cfgBase, { entregaRaio: { ativo: true, lat: -3, lng: -38, maxKm: 8, faixas: [{ ate: 12, taxa: 500 }] } }), /passa do limite de 8 km/);
assert.throws(() => R.taxaPorRaio(R.configDa({}), -3, -38), /não entrega por raio/);
assert.throws(() => R.validarConfig(cfgBase, { entregaRaio: { ativo: true, lat: null, lng: null, maxKm: 8, faixas: [{ ate: 3, taxa: 500 }] } }), /marque a localização/);
assert.throws(() => R.validarConfig(cfgBase, { entregaRaio: { ativo: true, lat: -3, lng: -38, maxKm: 8, faixas: [] } }), /pelo menos uma faixa/);
assert.ok(Math.abs(R.distanciaKm(-23.5505, -46.6333, -22.9068, -43.1729) - 360) < 5, 'SP-RJ ~360 km');
// pedido de entrega por raio: a taxa vem da faixa, no servidor
const loja = { id: 1, nome: 'Teste', aberta: true, areas: [], grupos: {}, cupons: [], pedidoMinimo: 0, config: raio,
  categorias: [{ id: 'c1', nome: 'Lanches', itens: [{ id: 'i1', nome: 'X-Burger', preco: 2500 }] }] };
const ped = R.montarPedido(loja, { itens: [{ id: 'i1', qtd: 1 }], tipo: 'entrega', bairro: '', lat: -3.7400, lng: -38.5300, endereco: 'Rua A, 10', nome: 'Ana', whatsapp: '85999990000', pagamento: 'Pix' });
assert.equal(ped.pedido.taxa ?? ped.taxa, 500, 'taxa pela faixa de 3 km');
assert.throws(() => R.montarPedido(loja, { itens: [{ id: 'i1', qtd: 1 }], tipo: 'entrega', bairro: '', lat: -3.7319, lng: -38.2, endereco: 'Rua A, 10', nome: 'Ana', whatsapp: '85999990000', pagamento: 'Pix' }), /km da loja/);
// pausa programada de item
const agora = Date.now(), h = n => new Date(agora + n * 3600000).toISOString();
const lojaP = { ...loja, categorias: [{ id: 'c1', nome: 'L', itens: [{ id: 'i1', nome: 'X-Burger', preco: 2500, pausaDe: h(-1), pausaAte: h(2) }, { id: 'i2', nome: 'X-Salada', preco: 2800, pausaDe: h(1), pausaAte: h(3) }, { id: 'i3', nome: 'X-Bacon', preco: 3000, pausaDe: h(-3), pausaAte: h(-1) }] }] };
const pedido = it => R.montarPedido(lojaP, { itens: [{ id: it, qtd: 1 }], tipo: 'retirada', nome: 'Ana', whatsapp: '85999990000', pagamento: 'Pix' });
assert.throws(() => pedido('i1'), /em pausa até/);
assert.ok(pedido('i2'), 'pausa futura ainda não vale'); assert.ok(pedido('i3'), 'pausa que já acabou volta sozinha');
const pub = R.lojaPublica(lojaP).categorias[0].itens;
assert.equal(pub.find(i => i.id === 'i1').indisponivel, true); assert.ok(!pub.find(i => i.id === 'i3').indisponivel);
// cashback: usa saldo limitado a % dos produtos, só com whatsapp e só se a loja ligou
const cb = R.validarConfig(R.configDa({}), { cashback: { ativo: true, pct: 5, maxUso: 40 } });
assert.deepEqual(cb.cashback, { ativo: true, pct: 5, maxUso: 40 });
assert.throws(() => R.validarConfig(R.configDa({}), { cashback: { ativo: true, pct: 50, maxUso: 40 } }), /1% a 30%/);
const lojaC = { id: 1, nome: 'T', aberta: true, areas: [], grupos: {}, cupons: [], pedidoMinimo: 0, config: cb, categorias: [{ id: 'c1', nome: 'L', itens: [{ id: 'i1', nome: 'X', preco: 2500 }] }] };
const pc = (extra, b = {}) => R.montarPedido(lojaC, { itens: [{ id: 'i1', qtd: 2 }], tipo: 'retirada', nome: 'Ana', whatsapp: '85999990000', pagamento: 'Pix', usarCashback: true, ...b }, extra).pedido;
assert.equal(pc({ cashback: 10000 }).cashbackUsado, 2000, 'limite de 40% de R$ 50,00');
assert.equal(pc({ cashback: 700 }).cashbackUsado, 700, 'usa só o saldo que tem');
assert.equal(pc({ cashback: 700 }).total, 5000 - 700);
assert.equal(pc({ cashback: 0 }).cashbackUsado, 0);
assert.equal(pc({ cashback: 700 }, { usarCashback: false }).cashbackUsado, 0, 'só usa se o cliente marcou');
assert.equal(R.lojaPublica(lojaC).cashback.maxUso, 40);
console.log('t_extras: tudo certo');
