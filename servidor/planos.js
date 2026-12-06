// 2kclick — limites quantitativos dos planos e leitura do uso de cada loja.
// A referência é o plano Vitrine: 100 produtos, 200 pedidos por dia e R$ 15.000 de faturamento por mês.
// Produtos são a única barreira de cadastro novo; pedidos e faturamento geram aviso e convite de upgrade.
'use strict';

const PLANOS = {
  vitrine: { limites: { produtos: 100, pedidosDia: 200, faturamentoMes: 1500000 } },
  delivery: { limites: { produtos: 500, pedidosDia: 1000, faturamentoMes: 7500000 } },
  completo: { limites: { produtos: 2000, pedidosDia: 5000, faturamentoMes: 30000000 } }
};
const ORDEM = Object.keys(PLANOS);
const CHAVES = {
  produtos: 'produtos',
  pedidosHoje: 'pedidosDia',
  faturamentoMes: 'faturamentoMes'
};

const limites = plano => ({ ...(PLANOS[plano] || PLANOS.vitrine).limites });
const proximo = plano => ORDEM[ORDEM.indexOf(plano) + 1] || null;

function contarProdutos(categorias) {
  return (Array.isArray(categorias) ? categorias : []).reduce((total, categoria) =>
    total + (categoria && Array.isArray(categoria.itens) ? categoria.itens.length : 0), 0);
}

function resumir(plano, uso = {}) {
  const lim = limites(plano);
  const metricas = {};
  for (const [chaveUso, chaveLimite] of Object.entries(CHAVES)) {
    const usado = Math.max(0, Number(uso[chaveUso]) || 0);
    const teto = lim[chaveLimite];
    const percentual = teto > 0 ? Math.min(100, Math.floor(usado / teto * 100)) : 100;
    metricas[chaveUso] = {
      uso: usado,
      limite: teto,
      percentual,
      nivel: usado >= teto ? 'limite' : percentual >= 80 ? 'atencao' : 'ok'
    };
  }
  const alerta = Object.entries(metricas)
    .filter(([, metrica]) => metrica.percentual >= 80)
    .sort((a, b) => (b[1].uso / b[1].limite) - (a[1].uso / a[1].limite))[0]?.[0] || null;
  return {
    uso: {
      produtos: metricas.produtos.uso,
      pedidosHoje: metricas.pedidosHoje.uso,
      faturamentoMes: metricas.faturamentoMes.uso
    },
    limites: lim,
    metricas,
    alerta,
    usoMaximo: Math.max(...Object.values(metricas).map(metrica => metrica.percentual)),
    proximoPlano: proximo(plano)
  };
}

module.exports = { PLANOS, ORDEM, limites, proximo, contarProdutos, resumir };
