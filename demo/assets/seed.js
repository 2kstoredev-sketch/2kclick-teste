// 2Kclick — dados de exemplo da demonstração. Valores em centavos.
'use strict';
(() => {
  const min = m => new Date(Date.now() - m * 60000).toISOString();
  const areasFortaleza = [
    { bairro: 'Centro', taxa: 500, tempo: '30–40 min' },
    { bairro: 'Aldeota', taxa: 600, tempo: '35–45 min' },
    { bairro: 'Meireles', taxa: 700, tempo: '35–45 min' },
    { bairro: 'Benfica', taxa: 400, tempo: '25–35 min' },
    { bairro: 'Montese', taxa: 600, tempo: '30–40 min' },
    { bairro: 'Bom Jardim', taxa: 800, tempo: '40–55 min' }
  ];

  window.KC_SEED = {
    versao: 1,
    planos: {
      vitrine: { nome: 'Vitrine', mensal: 5990 },
      delivery: { nome: 'Delivery', mensal: 12990 },
      completo: { nome: 'Completo', mensal: 18990 }
    },
    lojas: [
      {
        id: 101, slug: 'bella-massa', nome: 'Pizzaria Bella Massa', segmento: 'Pizzaria',
        cor1: '#c62828', cor2: '#ffb300', status: 'ativa', plano: 'completo', vencimento: '2026-12-10',
        whatsapp: '85987650001', cidade: 'Fortaleza/CE', aberta: true, horario: '18:00 às 23:30',
        pedidoMinimo: 3000, areas: areasFortaleza,
        cupons: [{ codigo: 'BEMVINDO10', tipo: 'pct', valor: 10 }, { codigo: 'FRETEGRATIS', tipo: 'frete', valor: 0 }],
        grupos: {
          sabores: { nome: 'Escolha os sabores', min: 1, max: 2, fracao: true, cobranca: 'maior', opcoes: [
            { nome: 'Calabresa', preco: 0 }, { nome: 'Mussarela', preco: 0 }, { nome: 'Frango com catupiry', preco: 0 },
            { nome: 'Portuguesa', preco: 0 }, { nome: 'Quatro queijos', preco: 600 }, { nome: 'Camarão', preco: 1200 }] },
          borda: { nome: 'Borda recheada', min: 0, max: 1, opcoes: [
            { nome: 'Catupiry', preco: 800 }, { nome: 'Cheddar', preco: 800 }, { nome: 'Chocolate', preco: 1000 }] },
          refri: { nome: 'Refrigerante do combo', min: 1, max: 1, opcoes: [
            { nome: 'Coca-Cola 2L', preco: 0 }, { nome: 'Guaraná 2L', preco: 0 }, { nome: 'Coca-Cola Zero 2L', preco: 200 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Combos', itens: [
            { id: 'i1', nome: 'Combo Família', desc: 'Pizza GG com até 2 sabores + refrigerante 2L.', preco: 7990, icone: 'pizza', destaque: true, grupos: ['sabores', 'borda', 'refri'] }
          ] },
          { id: 'c2', nome: 'Pizzas', itens: [
            { id: 'i2', nome: 'Pizza: monte a sua', desc: 'Escolha o tamanho e até 2 sabores (meio a meio). Vale o preço do tamanho.', preco: 4490, icone: 'pizza', destaque: true,
              tamanhos: [{ nome: 'Média (6 fatias)', preco: 4490 }, { nome: 'Grande (8 fatias)', preco: 5490 }, { nome: 'Gigante (12 fatias)', preco: 6990 }], grupos: ['sabores', 'borda'] },
            { id: 'i3', nome: 'Calabresa acebolada', desc: 'Molho, mussarela, calabresa e cebola roxa.', preco: 4290, icone: 'pizza',
              tamanhos: [{ nome: 'Média', preco: 4290 }, { nome: 'Grande', preco: 5290 }], grupos: ['borda'] },
            { id: 'i4', nome: 'Camarão com catupiry', desc: 'Camarão refogado, catupiry e cheiro-verde.', preco: 6490, icone: 'pizza', destaque: true,
              tamanhos: [{ nome: 'Média', preco: 6490 }, { nome: 'Grande', preco: 7990 }], grupos: ['borda'] }
          ] },
          { id: 'c3', nome: 'Bebidas', itens: [
            { id: 'i5', nome: 'Refrigerante 2L', desc: 'Coca-Cola, Guaraná ou Fanta.', preco: 1400, icone: 'bebida' },
            { id: 'i6', nome: 'Refrigerante lata 350ml', desc: '', preco: 600, icone: 'bebida' },
            { id: 'i7', nome: 'Suco de laranja 1L', desc: 'Natural, feito na hora.', preco: 1200, icone: 'bebida', indisponivel: true }
          ] }
        ],
        pedidos: [
          { numero: 1041, criado: min(42), status: 'saiu', cliente: 'Marina', whatsapp: '85999990001', tipo: 'entrega', bairro: 'Aldeota', endereco: 'Rua A, 120', pagamento: 'Pix', itens: [{ nome: 'Combo Família', qtd: 1, total: 7990, detalhe: 'Calabresa / Portuguesa · Coca-Cola 2L' }], subtotal: 7990, taxa: 600, desconto: 0, total: 8590 },
          { numero: 1042, criado: min(18), status: 'preparo', cliente: 'João Paulo', whatsapp: '85999990002', tipo: 'retirada', pagamento: 'Cartão na retirada', itens: [{ nome: 'Pizza: monte a sua', qtd: 1, total: 5490, detalhe: 'Grande · Mussarela / Frango com catupiry' }, { nome: 'Refrigerante 2L', qtd: 1, total: 1400 }], subtotal: 6890, taxa: 0, desconto: 0, total: 6890 },
          { numero: 1040, criado: min(95), status: 'entregue', cliente: 'Carla', whatsapp: '85999990003', tipo: 'entrega', bairro: 'Benfica', endereco: 'Av. 13 de Maio, 900', pagamento: 'Dinheiro (troco para R$ 100,00)', itens: [{ nome: 'Camarão com catupiry', qtd: 1, total: 7990, detalhe: 'Grande' }], subtotal: 7990, taxa: 400, desconto: 0, total: 8390 },
          { numero: 1039, criado: min(130), status: 'entregue', cliente: 'Rafael', whatsapp: '85999990004', tipo: 'entrega', bairro: 'Centro', endereco: 'Rua B, 45', pagamento: 'Pix', itens: [{ nome: 'Calabresa acebolada', qtd: 2, total: 8580, detalhe: 'Média' }, { nome: 'Refrigerante lata 350ml', qtd: 2, total: 1200 }], subtotal: 9780, taxa: 500, desconto: 978, total: 9302 }
        ]
      },
      {
        id: 102, slug: 'acai-da-praia', nome: 'Açaí da Praia', segmento: 'Açaiteria',
        cor1: '#6a1b9a', cor2: '#7cb342', status: 'ativa', plano: 'delivery', vencimento: '2026-12-05',
        whatsapp: '85987650002', cidade: 'Fortaleza/CE', aberta: true, horario: '14:00 às 23:00',
        pedidoMinimo: 1500, areas: areasFortaleza.slice(0, 4),
        cupons: [{ codigo: 'ACAI5', tipo: 'pct', valor: 5 }],
        grupos: {
          gratis: { nome: 'Complementos grátis', min: 0, max: 3, opcoes: [
            { nome: 'Granola', preco: 0 }, { nome: 'Leite em pó', preco: 0 }, { nome: 'Banana', preco: 0 }, { nome: 'Paçoca', preco: 0 }, { nome: 'Leite condensado', preco: 0 }] },
          pagos: { nome: 'Adicionais', min: 0, max: 5, opcoes: [
            { nome: 'Creme de avelã', preco: 500 }, { nome: 'Morango', preco: 300 }, { nome: 'Kiwi', preco: 300 }, { nome: 'Chocolate granulado', preco: 200 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Açaí', itens: [
            { id: 'i1', nome: 'Açaí no copo', desc: 'Açaí puro batido na hora. Até 3 complementos grátis.', preco: 1490, icone: 'copo', destaque: true,
              tamanhos: [{ nome: '300 ml', preco: 1490 }, { nome: '500 ml', preco: 1990 }, { nome: '700 ml', preco: 2590 }], grupos: ['gratis', 'pagos'] },
            { id: 'i2', nome: 'Barca de açaí (1 kg)', desc: 'Para dividir: açaí, frutas e 3 complementos.', preco: 4990, icone: 'copo', destaque: true, grupos: ['gratis', 'pagos'] }
          ] },
          { id: 'c2', nome: 'Sorvetes e sobremesas', itens: [
            { id: 'i3', nome: 'Sorvete 2 bolas', desc: 'Sabores do dia.', preco: 1200, icone: 'doce' },
            { id: 'i4', nome: 'Milk-shake 400 ml', desc: 'Chocolate, morango ou ovomaltine.', preco: 1690, icone: 'copo' }
          ] }
        ],
        pedidos: [
          { numero: 311, criado: min(6), status: 'novo', cliente: 'Bianca', whatsapp: '85999990005', tipo: 'entrega', bairro: 'Centro', endereco: 'Rua C, 77', pagamento: 'Pix', itens: [{ nome: 'Açaí no copo', qtd: 2, total: 3980, detalhe: '500 ml · Granola, Banana' }], subtotal: 3980, taxa: 500, desconto: 0, total: 4480 }
        ]
      },
      {
        id: 103, slug: 'moda-bela', nome: 'Moda Bela Boutique', segmento: 'Loja de roupas',
        cor1: '#ad1457', cor2: '#f8bbd0', status: 'implantacao', plano: 'vitrine', vencimento: '2026-12-20',
        whatsapp: '85987650003', cidade: 'Fortaleza/CE', aberta: true, horario: '09:00 às 19:00',
        pedidoMinimo: 0, areas: areasFortaleza.slice(0, 3).map(a => ({ ...a, tempo: 'mesmo dia' })),
        cupons: [], grupos: {},
        categorias: [
          { id: 'c1', nome: 'Novidades', itens: [
            { id: 'i1', nome: 'Camiseta básica algodão', desc: 'Malha 100% algodão, modelagem reta.', preco: 4990, icone: 'camisa', destaque: true,
              variacoes: { cores: ['Preto', 'Branco', 'Azul'], tamanhos: ['P', 'M', 'G', 'GG'], estoque: { 'Preto|P': 2, 'Preto|M': 4, 'Preto|G': 0, 'Preto|GG': 1, 'Branco|P': 3, 'Branco|M': 0, 'Branco|G': 2, 'Branco|GG': 0, 'Azul|P': 0, 'Azul|M': 1, 'Azul|G': 3, 'Azul|GG': 2 } } },
            { id: 'i2', nome: 'Vestido midi floral', desc: 'Viscose com forro, alça regulável.', preco: 12990, icone: 'vestido', destaque: true,
              variacoes: { cores: ['Floral azul', 'Floral rosa'], tamanhos: ['P', 'M', 'G'], estoque: { 'Floral azul|P': 1, 'Floral azul|M': 2, 'Floral azul|G': 0, 'Floral rosa|P': 0, 'Floral rosa|M': 3, 'Floral rosa|G': 1 } } }
          ] },
          { id: 'c2', nome: 'Calçados', itens: [
            { id: 'i3', nome: 'Tênis casual', desc: 'Solado de borracha, palmilha macia.', preco: 18990, icone: 'tenis',
              variacoes: { cores: ['Branco', 'Preto'], tamanhos: ['35', '36', '37', '38', '39'], estoque: { 'Branco|35': 1, 'Branco|36': 2, 'Branco|37': 0, 'Branco|38': 2, 'Branco|39': 1, 'Preto|35': 0, 'Preto|36': 1, 'Preto|37': 3, 'Preto|38': 0, 'Preto|39': 0 } } }
          ] }
        ],
        pedidos: []
      },
      {
        id: 104, slug: 'chapa-k-burguer', nome: 'Chapa K Burguer', segmento: 'Hamburgueria',
        cor1: '#ef6c00', cor2: '#3e2723', status: 'ativa', plano: 'delivery', vencimento: '2026-12-02',
        whatsapp: '85', cidade: 'Fortaleza/CE', aberta: false, horario: '18:30 às 00:00',
        pedidoMinimo: 2000, areas: areasFortaleza.slice(1, 5),
        cupons: [], grupos: {
          ponto: { nome: 'Ponto da carne', min: 1, max: 1, opcoes: [{ nome: 'Ao ponto', preco: 0 }, { nome: 'Bem passada', preco: 0 }, { nome: 'Mal passada', preco: 0 }] },
          extras: { nome: 'Turbine seu burger', min: 0, max: 4, opcoes: [{ nome: 'Bacon', preco: 400 }, { nome: 'Cheddar', preco: 300 }, { nome: 'Ovo', preco: 200 }, { nome: 'Carne extra 150g', preco: 900 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Burgers', itens: [
            { id: 'i1', nome: 'K Burguer', desc: 'Pão brioche, blend 150g, queijo, alface, tomate e molho da casa.', preco: 2890, icone: 'burger', destaque: true, grupos: ['ponto', 'extras'] },
            { id: 'i2', nome: 'Duplo cheddar', desc: '', preco: 3590, icone: 'burger', grupos: ['ponto', 'extras'] }
          ] },
          { id: 'c2', nome: 'Acompanhamentos', itens: [
            { id: 'i3', nome: 'Batata frita', desc: 'Crocante, com sal e orégano.', preco: 1490, icone: 'prato', tamanhos: [{ nome: 'Individual', preco: 1490 }, { nome: 'Para dividir', preco: 2290 }] }
          ] }
        ],
        pedidos: []
      },
      {
        id: 105, slug: 'espetinho-do-ze', nome: 'Espetinho do Zé', segmento: 'Espetaria',
        cor1: '#4e342e', cor2: '#ff7043', status: 'inadimplente', plano: 'delivery', vencimento: '2026-11-20',
        whatsapp: '85987650005', cidade: 'Caucaia/CE', aberta: true, horario: '17:00 às 23:00',
        pedidoMinimo: 1500, areas: [{ bairro: 'Centro de Caucaia', taxa: 400, tempo: '30–40 min' }],
        cupons: [], grupos: {},
        categorias: [
          { id: 'c1', nome: 'Espetos', itens: [
            { id: 'i1', nome: 'Espeto de carne', desc: 'Com farofa e vinagrete.', preco: 900, icone: 'prato' },
            { id: 'i2', nome: 'Espeto de frango', desc: 'Com farofa e vinagrete.', preco: 800, icone: 'prato' },
            { id: 'i3', nome: 'Espeto de linguiça', desc: '', preco: 0, icone: 'prato' }
          ] }
        ],
        pedidos: []
      }
    ]
  };
})();
