// 2Kclick — dados de exemplo da demonstração. Valores em centavos.
'use strict';
(() => {
  const min = m => new Date(Date.now() - m * 60000).toISOString();
  // Fotos ilustradas das lojas de demonstração (geradas por ferramentas/fotos_demo.py).
  const F = n => (typeof location !== 'undefined' && location.hostname.endsWith('github.io') ? '../web/assets/demo/' : '/assets/demo/') + n + '.jpg';
  const fotos = (...n) => ({ foto: F(n[0]), fotos: n.map(F) });
  // Grade de cor e tamanho com a foto de cada cor e estoque variado.
  const grade = (cores, tamanhos, fotoDe, semEstoque = []) => ({ cores: cores.map(c => c[0]), tamanhos,
    estoque: Object.fromEntries(cores.flatMap((c, i) => tamanhos.map((t, j) => [c[0] + '|' + t, semEstoque.includes(c[0] + '|' + t) ? 0 : 1 + ((i * 3 + j * 2) % 5)]))),
    fotoDaCor: Object.fromEntries(cores.map(c => [c[0], F(fotoDe + '-' + c[1])])) });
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
        logo: F('logo-bella'), capa: F('capa-bella'), config: { vitrine: { layout: 'lista', aviso: 'Pizza grande + refri 2L no Combo Família · Pix na entrega' } },
        cupons: [{ codigo: 'BEMVINDO10', tipo: 'pct', valor: 10 }, { codigo: 'FRETEGRATIS', tipo: 'frete', valor: 0 }],
        grupos: {
          sabores: { nome: 'Escolha os sabores', min: 1, max: 2, fracao: true, cobranca: 'maior', opcoes: [
            { nome: 'Calabresa', preco: 0, desc: 'Molho, mussarela, calabresa e cebola' }, { nome: 'Mussarela', preco: 0, desc: 'Molho, mussarela, tomate e azeitona' },
            { nome: 'Frango com catupiry', preco: 0, desc: 'Frango desfiado, catupiry e milho' }, { nome: 'Portuguesa', preco: 0, desc: 'Presunto, ovos, cebola e azeitona' },
            { nome: 'Quatro queijos', preco: 600, desc: 'Mussarela, provolone, parmesão e catupiry' }, { nome: 'Camarão', preco: 1200, desc: 'Camarão refogado e catupiry' },
            { nome: 'Nordestina', preco: 400, desc: 'Carne de sol, queijo coalho e cebola' }, { nome: 'Bacon', preco: 0, desc: 'Mussarela, bacon crocante e milho' },
            { nome: 'Marguerita', preco: 0, desc: 'Mussarela, tomate e manjericão' }] },
          borda: { nome: 'Borda recheada', min: 0, max: 1, opcoes: [
            { nome: 'Catupiry', preco: 800 }, { nome: 'Cheddar', preco: 800 }, { nome: 'Chocolate', preco: 1000 }] },
          refri: { nome: 'Refrigerante do combo', min: 1, max: 1, opcoes: [
            { nome: 'Coca-Cola 2L', preco: 0 }, { nome: 'Guaraná 2L', preco: 0 }, { nome: 'Coca-Cola Zero 2L', preco: 200 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Combos', itens: [
            { id: 'i1', nome: 'Combo Família', desc: 'Pizza GG com até 2 sabores + refrigerante 2L.', preco: 7990, icone: 'pizza', destaque: true, grupos: ['sabores', 'borda', 'refri'], ...fotos('combo-familia'), precoDe: 8990, selos: ['promocao'], serve: 4 }
          ] },
          { id: 'c2', nome: 'Pizzas', itens: [
            { id: 'i2', nome: 'Pizza: monte a sua', desc: 'Escolha o tamanho e até 2 sabores (meio a meio). Vale o preço do tamanho.', preco: 4490, icone: 'pizza', destaque: true, ...fotos('pizza-meio', 'pizza-calabresa'),
              tamanhos: [{ nome: 'Média (6 fatias)', preco: 4490 }, { nome: 'Grande (8 fatias)', preco: 5490 }, { nome: 'Gigante (12 fatias)', preco: 6990 }], grupos: ['sabores', 'borda'] },
            { id: 'i3', nome: 'Calabresa acebolada', desc: 'Molho, mussarela, calabresa e cebola roxa.', preco: 4290, icone: 'pizza', ...fotos('pizza-calabresa'),
              tamanhos: [{ nome: 'Média', preco: 4290 }, { nome: 'Grande', preco: 5290 }], grupos: ['borda'] },
            { id: 'i4', nome: 'Camarão com catupiry', desc: 'Camarão refogado, catupiry e cheiro-verde.', preco: 6490, icone: 'pizza', destaque: true, ...fotos('pizza-camarao'), selos: ['recomendado'],
              tamanhos: [{ nome: 'Média', preco: 6490 }, { nome: 'Grande', preco: 7990 }], grupos: ['borda'] },
            { id: 'i8', nome: 'Mussarela', desc: 'Molho de tomate, mussarela, tomate e azeitona.', preco: 3790, icone: 'pizza', ...fotos('pizza-mussarela'),
              tamanhos: [{ nome: 'Média', preco: 3790 }, { nome: 'Grande', preco: 4690 }], grupos: ['borda'] },
            { id: 'i9', nome: 'Frango com catupiry', desc: 'Frango desfiado, catupiry, milho e orégano.', preco: 4190, icone: 'pizza', ...fotos('pizza-frango'),
              tamanhos: [{ nome: 'Média', preco: 4190 }, { nome: 'Grande', preco: 5190 }], grupos: ['borda'] },
            { id: 'i10', nome: 'Portuguesa', desc: 'Presunto, ovos, cebola, ervilha e azeitona.', preco: 4290, icone: 'pizza', ...fotos('pizza-portuguesa'),
              tamanhos: [{ nome: 'Média', preco: 4290 }, { nome: 'Grande', preco: 5290 }], grupos: ['borda'] },
            { id: 'i11', nome: 'Quatro queijos', desc: 'Mussarela, provolone, parmesão e catupiry.', preco: 4590, icone: 'pizza', ...fotos('pizza-queijos'), selos: ['novidade'],
              tamanhos: [{ nome: 'Média', preco: 4590 }, { nome: 'Grande', preco: 5590 }], grupos: ['borda'] }
          ] },
          { id: 'c4', nome: 'Pizzas doces', itens: [
            { id: 'i12', nome: 'Chocolate com morango', desc: 'Chocolate ao leite, morango e granulado.', preco: 3990, icone: 'pizza', ...fotos('pizza-chocolate'), selos: ['novidade'],
              tamanhos: [{ nome: 'Broto', preco: 2990 }, { nome: 'Média', preco: 3990 }] }
          ] },
          { id: 'c3', nome: 'Bebidas', itens: [
            { id: 'i5', nome: 'Refrigerante 2L', desc: 'Coca-Cola, Guaraná ou Fanta.', preco: 1400, icone: 'bebida', ...fotos('pet-cola', 'pet-guarana') },
            { id: 'i6', nome: 'Refrigerante lata 350ml', desc: '', preco: 600, icone: 'bebida', ...fotos('lata-cola', 'lata-guarana', 'lata-laranja') },
            { id: 'i7', nome: 'Suco de laranja 1L', desc: 'Natural, feito na hora.', preco: 1200, icone: 'bebida', indisponivel: true, ...fotos('suco-laranja') },
            { id: 'i13', nome: 'Água mineral 500 ml', desc: 'Sem gás.', preco: 350, icone: 'bebida', ...fotos('agua') }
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
        logo: F('logo-acai'), capa: F('capa-acai'), config: { vitrine: { layout: 'grade' } },
        cupons: [{ codigo: 'ACAI5', tipo: 'pct', valor: 5 }],
        grupos: {
          gratis: { nome: 'Complementos grátis', min: 0, max: 3, opcoes: [
            { nome: 'Granola', preco: 0 }, { nome: 'Leite em pó', preco: 0 }, { nome: 'Banana', preco: 0 }, { nome: 'Paçoca', preco: 0 }, { nome: 'Leite condensado', preco: 0 }] },
          pagos: { nome: 'Adicionais', min: 0, max: 5, opcoes: [
            { nome: 'Creme de avelã', preco: 500 }, { nome: 'Morango', preco: 300 }, { nome: 'Kiwi', preco: 300 }, { nome: 'Chocolate granulado', preco: 200 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Açaí', itens: [
            { id: 'i1', nome: 'Açaí no copo', desc: 'Açaí puro batido na hora. Até 3 complementos grátis.', preco: 1490, icone: 'copo', destaque: true, ...fotos('acai-copo'), selos: ['recomendado'],
              tamanhos: [{ nome: '300 ml', preco: 1490 }, { nome: '500 ml', preco: 1990 }, { nome: '700 ml', preco: 2590 }], grupos: ['gratis', 'pagos'] },
            { id: 'i2', nome: 'Barca de açaí (1 kg)', desc: 'Para dividir: açaí, frutas e 3 complementos.', preco: 4990, icone: 'copo', destaque: true, grupos: ['gratis', 'pagos'], ...fotos('acai-barca'), precoDe: 5990, serve: 3 }
          ] },
          { id: 'c2', nome: 'Sorvetes e sobremesas', itens: [
            { id: 'i3', nome: 'Sorvete 2 bolas', desc: 'Sabores do dia.', preco: 1200, icone: 'doce', ...fotos('sorvete-copinho') },
            { id: 'i4', nome: 'Milk-shake 400 ml', desc: 'Chocolate, morango ou ovomaltine.', preco: 1690, icone: 'copo', ...fotos('milkshake-chocolate', 'milkshake-morango') },
            { id: 'i5', nome: 'Suco de maracujá 400 ml', desc: 'Polpa da fruta, gelado.', preco: 900, icone: 'copo', ...fotos('suco-maracuja'), selos: ['gelada'] }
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
        logo: F('logo-moda'), capa: F('capa-moda'), config: { vitrine: { layout: 'grade', aviso: 'Troca grátis em até 30 dias · entrega no mesmo dia' } },
        cupons: [], grupos: {},
        categorias: [
          { id: 'c1', nome: 'Novidades', itens: [
            { id: 'i1', nome: 'Camiseta básica algodão', desc: 'Malha 100% algodão, modelagem reta.', preco: 4990, icone: 'camisa', destaque: true, ...fotos('camiseta-preto', 'camiseta-branco', 'camiseta-azul'),
              variacoes: { fotoDaCor: { Preto: F('camiseta-preto'), Branco: F('camiseta-branco'), Azul: F('camiseta-azul') }, cores: ['Preto', 'Branco', 'Azul'], tamanhos: ['P', 'M', 'G', 'GG'], estoque: { 'Preto|P': 2, 'Preto|M': 4, 'Preto|G': 0, 'Preto|GG': 1, 'Branco|P': 3, 'Branco|M': 0, 'Branco|G': 2, 'Branco|GG': 0, 'Azul|P': 0, 'Azul|M': 1, 'Azul|G': 3, 'Azul|GG': 2 } } },
            { id: 'i2', nome: 'Vestido midi floral', desc: 'Viscose com forro, alça regulável.', preco: 12990, icone: 'vestido', destaque: true, ...fotos('vestido-floral-rosa', 'vestido-floral-azul'), precoDe: 15990, selos: ['novidade'],
              variacoes: { fotoDaCor: { 'Floral azul': F('vestido-floral-azul'), 'Floral rosa': F('vestido-floral-rosa') }, cores: ['Floral azul', 'Floral rosa'], tamanhos: ['P', 'M', 'G'], estoque: { 'Floral azul|P': 1, 'Floral azul|M': 2, 'Floral azul|G': 0, 'Floral rosa|P': 0, 'Floral rosa|M': 3, 'Floral rosa|G': 1 } } },
            { id: 'i4', nome: 'Calça jeans reta', desc: 'Jeans com elastano, cintura média.', preco: 15990, icone: 'camisa', ...fotos('calca-azul', 'calca-preta'),
              variacoes: grade([['Azul', 'azul'], ['Preta', 'preta']], ['36', '38', '40', '42', '44'], 'calca', ['Preta|44']) },
            { id: 'i5', nome: 'Moletom canguru', desc: 'Flanelado por dentro, capuz e bolso.', preco: 17990, icone: 'camisa', ...fotos('moletom-cinza', 'moletom-preto', 'moletom-verde'), selos: ['recomendado'],
              variacoes: grade([['Cinza', 'cinza'], ['Preto', 'preto'], ['Verde', 'verde']], ['P', 'M', 'G', 'GG'], 'moletom', ['Verde|P']) },
            { id: 'i6', nome: 'Bermuda de sarja', desc: 'Sarja leve com bolsos.', preco: 8990, icone: 'camisa', ...fotos('bermuda-bege', 'bermuda-azul'), precoDe: 10990,
              variacoes: grade([['Bege', 'bege'], ['Azul', 'azul']], ['38', '40', '42', '44'], 'bermuda') },
            { id: 'i9', nome: 'Camiseta vermelha', desc: 'Malha penteada, gola careca.', preco: 4490, icone: 'camisa', ...fotos('camiseta-vermelho'),
              variacoes: grade([['Vermelho', 'vermelho']], ['P', 'M', 'G', 'GG'], 'camiseta') }
          ] },
          { id: 'c2', nome: 'Calçados', itens: [
            { id: 'i3', nome: 'Tênis casual', desc: 'Solado de borracha, palmilha macia.', preco: 18990, icone: 'tenis', ...fotos('tenis-branco', 'tenis-preto'), selos: ['recomendado'],
              variacoes: { fotoDaCor: { Branco: F('tenis-branco'), Preto: F('tenis-preto') }, cores: ['Branco', 'Preto'], tamanhos: ['35', '36', '37', '38', '39'], estoque: { 'Branco|35': 1, 'Branco|36': 2, 'Branco|37': 0, 'Branco|38': 2, 'Branco|39': 1, 'Preto|35': 0, 'Preto|36': 1, 'Preto|37': 3, 'Preto|38': 0, 'Preto|39': 0 } } },
            { id: 'i7', nome: 'Sandália rasteira', desc: 'Couro sintético, palmilha macia.', preco: 6990, icone: 'tenis', ...fotos('sandalia-caramelo', 'sandalia-preta'), selos: ['novidade'],
              variacoes: grade([['Caramelo', 'caramelo'], ['Preta', 'preta']], ['34', '35', '36', '37', '38', '39'], 'sandalia', ['Preta|34']) },
            { id: 'i8', nome: 'Bota cano curto', desc: 'Couro, salto 4 cm, zíper lateral.', preco: 24990, icone: 'tenis', ...fotos('bota-marrom', 'bota-preta'), precoDe: 29990,
              variacoes: grade([['Marrom', 'marrom'], ['Preta', 'preta']], ['34', '35', '36', '37', '38', '39'], 'bota') },
            { id: 'i10', nome: 'Tênis esportivo azul', desc: 'Leve, cabedal em tela respirável.', preco: 21990, icone: 'tenis', ...fotos('tenis-azul'),
              variacoes: grade([['Azul', 'azul']], ['38', '39', '40', '41', '42', '43'], 'tenis') }
          ] }
        ],
        pedidos: []
      },
      {
        id: 104, slug: 'chapa-k-burguer', nome: 'Chapa K Burguer', segmento: 'Hamburgueria',
        cor1: '#ef6c00', cor2: '#3e2723', status: 'ativa', plano: 'delivery', vencimento: '2026-12-02',
        whatsapp: '85', cidade: 'Fortaleza/CE', aberta: false, horario: '18:30 às 00:00',
        pedidoMinimo: 2000, areas: areasFortaleza.slice(1, 5),
        logo: F('logo-burger'), capa: F('capa-burger'), config: { vitrine: { layout: 'grade' } },
        cupons: [], grupos: {
          ponto: { nome: 'Ponto da carne', min: 1, max: 1, opcoes: [{ nome: 'Ao ponto', preco: 0 }, { nome: 'Bem passada', preco: 0 }, { nome: 'Mal passada', preco: 0 }] },
          extras: { nome: 'Turbine seu burger', min: 0, max: 4, opcoes: [{ nome: 'Bacon', preco: 400 }, { nome: 'Cheddar', preco: 300 }, { nome: 'Ovo', preco: 200 }, { nome: 'Carne extra 150g', preco: 900 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Burgers', itens: [
            { id: 'i1', nome: 'K Burguer', desc: 'Pão brioche, blend 150g, queijo, alface, tomate e molho da casa.', preco: 2890, icone: 'burger', destaque: true, grupos: ['ponto', 'extras'], ...fotos('burger-classico') },
            { id: 'i2', nome: 'Duplo cheddar', desc: '', preco: 3590, icone: 'burger', grupos: ['ponto', 'extras'], ...fotos('burger-duplo') },
            { id: 'i4', nome: 'Bacon K', desc: 'Blend 150g, cheddar, bacon crocante e alface.', preco: 3290, icone: 'burger', grupos: ['ponto', 'extras'], ...fotos('burger-bacon'), precoDe: 3790, selos: ['recomendado'] },
            { id: 'i5', nome: 'Salada K', desc: 'Blend 150g, queijo, tomate, cebola roxa e alface.', preco: 2990, icone: 'burger', grupos: ['ponto', 'extras'], ...fotos('burger-salada') },
            { id: 'i6', nome: 'Chicken crispy', desc: 'Frango empanado, queijo, tomate e maionese verde.', preco: 2790, icone: 'burger', ...fotos('burger-frango') },
            { id: 'i7', nome: 'Smash duplo', desc: '2 smash de 80g, cheddar duplo e cebola na chapa.', preco: 2590, icone: 'burger', ...fotos('burger-smash'), selos: ['novidade'] }
          ] },
          { id: 'c2', nome: 'Acompanhamentos', itens: [
            { id: 'i3', nome: 'Batata frita', desc: 'Crocante, com sal e orégano.', preco: 1490, icone: 'prato', ...fotos('batata-frita'), tamanhos: [{ nome: 'Individual', preco: 1490 }, { nome: 'Para dividir', preco: 2290 }] },
            { id: 'i8', nome: 'Onion rings', desc: 'Anéis de cebola empanados, com molho da casa.', preco: 1890, icone: 'prato', ...fotos('onion-rings') }
          ] },
          { id: 'c3', nome: 'Combos', itens: [
            { id: 'i9', nome: 'Combo K', desc: 'Bacon K + batata individual + refri lata.', preco: 4490, icone: 'burger', ...fotos('combo-burger'), precoDe: 5390, selos: ['promocao'], destaque: true }
          ] },
          { id: 'c4', nome: 'Bebidas', itens: [
            { id: 'i10', nome: 'Refri lata 350 ml', desc: 'Cola, guaraná ou laranja.', preco: 600, icone: 'bebida', ...fotos('lata-cola', 'lata-guarana', 'lata-laranja'), selos: ['gelada'] },
            { id: 'i11', nome: 'Suco de uva 400 ml', desc: 'Integral, gelado.', preco: 900, icone: 'bebida', ...fotos('suco-uva') }
          ] }
        ],
        pedidos: []
      },
      {
        id: 105, slug: 'espetinho-do-ze', nome: 'Espetinho do Zé', segmento: 'Espetaria',
        cor1: '#4e342e', cor2: '#ff7043', status: 'inadimplente', plano: 'delivery', vencimento: '2026-11-20',
        whatsapp: '85987650005', cidade: 'Caucaia/CE', aberta: true, horario: '17:00 às 23:00',
        pedidoMinimo: 1500, areas: [{ bairro: 'Centro de Caucaia', taxa: 400, tempo: '30–40 min' }],
        logo: F('logo-espeto'), capa: F('capa-espeto'), config: { vitrine: { layout: 'lista' } },
        cupons: [], grupos: {},
        categorias: [
          { id: 'c1', nome: 'Espetos', itens: [
            { id: 'i1', nome: 'Espeto de carne', desc: 'Com farofa e vinagrete.', preco: 900, icone: 'prato', ...fotos('espeto-carne') },
            { id: 'i2', nome: 'Espeto de frango', desc: 'Com farofa e vinagrete.', preco: 800, icone: 'prato', ...fotos('espetinhos') },
            { id: 'i3', nome: 'Espeto de linguiça', desc: '', preco: 0, icone: 'prato', ...fotos('espetinhos') }
          ] }
        ],
        pedidos: []
      }
      ,{
        id: 106, slug: 'mercadinho-bom-preco', nome: 'Mercadinho Bom Preço', segmento: 'Mercado',
        cor1: '#1f7a3a', cor2: '#ffd200', status: 'ativa', plano: 'completo', vencimento: '2027-01-10',
        whatsapp: '85987650006', cidade: 'Fortaleza/CE', aberta: true, horario: '07:00 às 21:00',
        pedidoMinimo: 2000, areas: areasFortaleza.slice(0, 5).map(a => ({ ...a, taxa: a.taxa - 100 })),
        logo: F('logo-mercadinho'), capa: F('capa-mercadinho'), config: { vitrine: { layout: 'mercado', aviso: 'Entrega grátis acima de R$ 120 · aceitamos Pix e cartão' }, freteGratisAcima: 12000 },
        cupons: [{ codigo: 'PRIMEIRA', tipo: 'pct', valor: 5 }], grupos: {},
        categorias: [
          { id: 'c1', nome: 'Mercearia', itens: [
            { id: 'i1', nome: 'Arroz tipo 1 · 5 kg', desc: 'Grão longo e fino.', preco: 2690, icone: 'sacola', ...fotos('arroz'), precoDe: 2990, destaque: true },
            { id: 'i2', nome: 'Feijão carioca · 1 kg', desc: 'Safra nova.', preco: 849, icone: 'sacola', ...fotos('feijao') },
            { id: 'i3', nome: 'Açúcar cristal · 2 kg', desc: '', preco: 899, icone: 'sacola', ...fotos('acucar') },
            { id: 'i4', nome: 'Farinha de trigo · 1 kg', desc: '', preco: 549, icone: 'sacola', ...fotos('farinha') },
            { id: 'i5', nome: 'Macarrão espaguete 500 g', desc: '', preco: 449, icone: 'sacola', ...fotos('macarrao'), precoDe: 599 },
            { id: 'i6', nome: 'Café torrado e moído 500 g', desc: 'Tradicional.', preco: 1890, icone: 'sacola', ...fotos('cafe'), selos: ['recomendado'] },
            { id: 'i7', nome: 'Óleo de soja 900 ml', desc: '', preco: 789, icone: 'sacola', ...fotos('oleo') }
          ] },
          { id: 'c2', nome: 'Frios, laticínios e padaria', itens: [
            { id: 'i8', nome: 'Leite integral 1 L', desc: 'Caixa.', preco: 599, icone: 'sacola', ...fotos('leite'), selos: ['promocao'], precoDe: 699 },
            { id: 'i9', nome: 'Ovos brancos · 12 unidades', desc: '', preco: 1190, icone: 'sacola', ...fotos('ovos') },
            { id: 'i10', nome: 'Pão de forma caseiro', desc: 'Feito hoje na padaria.', preco: 990, icone: 'sacola', ...fotos('pao'), selos: ['novidade'] }
          ] },
          { id: 'c3', nome: 'Hortifrúti', itens: [
            { id: 'i11', nome: 'Banana prata · kg', desc: 'Preço por quilo.', preco: 599, icone: 'sacola', ...fotos('banana') },
            { id: 'i12', nome: 'Tomate · kg', desc: 'Preço por quilo.', preco: 749, icone: 'sacola', ...fotos('tomate') }
          ] },
          { id: 'c4', nome: 'Limpeza e higiene', itens: [
            { id: 'i13', nome: 'Papel higiênico folha dupla · 12 rolos', desc: '', preco: 1990, icone: 'sacola', ...fotos('papel-higienico'), destaque: true },
            { id: 'i14', nome: 'Detergente 500 ml', desc: 'Neutro.', preco: 289, icone: 'sacola', ...fotos('detergente') },
            { id: 'i15', nome: 'Sabão em pó 1 kg', desc: '', preco: 1290, icone: 'sacola', ...fotos('sabao') }
          ] },
          { id: 'c5', nome: 'Bebidas', itens: [
            { id: 'i16', nome: 'Refrigerante 2 L', desc: 'Cola ou guaraná.', preco: 899, icone: 'bebida', ...fotos('pet-cola', 'pet-guarana') },
            { id: 'i17', nome: 'Água mineral 500 ml', desc: '', preco: 199, icone: 'bebida', ...fotos('agua') }
          ] }
        ],
        pedidos: [
          { numero: 501, criado: min(300), status: 'entregue', cliente: 'Dona Socorro Lima', whatsapp: '85999991001', tipo: 'entrega', bairro: 'Centro', endereco: 'Rua D, 10', pagamento: 'Pix', itens: [{ id: 'i1', nome: 'Arroz tipo 1 · 5 kg', qtd: 1, total: 2690 }, { id: 'i8', nome: 'Leite integral 1 L', qtd: 6, total: 3594 }, { id: 'i9', nome: 'Ovos brancos · 12 unidades', qtd: 1, total: 1190 }], subtotal: 7474, taxa: 400, desconto: 0, total: 7874, nota: 5, comentario: 'Chegou tudo certinho e rápido!', resposta: 'Obrigado, Dona Socorro! Volte sempre.' },
          { numero: 502, criado: min(900), status: 'entregue', cliente: 'Paulo Henrique', whatsapp: '85999991002', tipo: 'retirada', pagamento: 'Cartão de débito', itens: [{ id: 'i8', nome: 'Leite integral 1 L', qtd: 2, total: 1198 }, { id: 'i1', nome: 'Arroz tipo 1 · 5 kg', qtd: 1, total: 2690 }, { id: 'i6', nome: 'Café torrado e moído 500 g', qtd: 1, total: 1890 }], subtotal: 5778, taxa: 0, desconto: 0, total: 5778, nota: 4, comentario: 'Bom preço mesmo.' },
          { numero: 503, criado: min(2000), status: 'entregue', cliente: 'Ana Clara', whatsapp: '85999991003', tipo: 'entrega', bairro: 'Benfica', endereco: 'Av. Carapinima, 300', pagamento: 'Pix', itens: [{ id: 'i13', nome: 'Papel higiênico folha dupla · 12 rolos', qtd: 1, total: 1990 }, { id: 'i6', nome: 'Café torrado e moído 500 g', qtd: 1, total: 1890 }, { id: 'i8', nome: 'Leite integral 1 L', qtd: 4, total: 2396 }], subtotal: 6276, taxa: 300, desconto: 0, total: 6576, nota: 5, comentario: '' }
        ]
      },
      {
        id: 107, slug: 'adega-gelada', nome: 'Adega Gelada', segmento: 'Distribuidora de bebidas',
        cor1: '#0d47a1', cor2: '#4fc3f7', status: 'ativa', plano: 'delivery', vencimento: '2027-01-10',
        whatsapp: '85987650007', cidade: 'Fortaleza/CE', aberta: true, horario: '10:00 às 02:00',
        pedidoMinimo: 2000, areas: areasFortaleza.map(a => ({ ...a, tempo: '20–30 min' })),
        logo: F('logo-adega'), capa: F('capa-adega'), config: { vitrine: { layout: 'mercado', aviso: '🧊 Tudo trincando de gelado · entrega em até 30 min' } },
        cupons: [], grupos: {},
        categorias: [
          { id: 'c1', nome: 'Cervejas', itens: [
            { id: 'i1', nome: 'Cerveja pilsen lata 350 ml', desc: 'Unidade.', preco: 449, icone: 'bebida', ...fotos('lata-cerveja'), selos: ['gelada'], destaque: true },
            { id: 'i2', nome: 'Fardo pilsen 12 latas', desc: '12 × 350 ml, gelado.', preco: 4790, icone: 'bebida', ...fotos('fardo-cerveja'), precoDe: 5388, selos: ['gelada', 'promocao'], serve: 6, destaque: true },
            { id: 'i3', nome: 'Cerveja long neck 355 ml', desc: '', preco: 699, icone: 'bebida', ...fotos('longneck'), selos: ['gelada'] }
          ] },
          { id: 'c2', nome: 'Refrigerantes e sucos', itens: [
            { id: 'i4', nome: 'Refrigerante cola 2 L', desc: '', preco: 1099, icone: 'bebida', ...fotos('pet-cola'), selos: ['gelada'] },
            { id: 'i5', nome: 'Guaraná 2 L', desc: '', preco: 899, icone: 'bebida', ...fotos('pet-guarana'), selos: ['gelada'] },
            { id: 'i6', nome: 'Refrigerante lata 350 ml', desc: 'Cola, cola zero, guaraná, laranja ou uva.', preco: 499, icone: 'bebida', ...fotos('lata-cola', 'lata-cola-zero', 'lata-guarana', 'lata-laranja', 'lata-uva') },
            { id: 'i7', nome: 'Energético 473 ml', desc: '', preco: 1190, icone: 'bebida', ...fotos('lata-energetico'), selos: ['novidade'] }
          ] },
          { id: 'c3', nome: 'Vinhos', itens: [
            { id: 'i8', nome: 'Vinho tinto seco 750 ml', desc: 'Suave no paladar, ótimo com carnes.', preco: 3990, icone: 'bebida', ...fotos('vinho-tinto'), selos: ['recomendado'] }
          ] },
          { id: 'c4', nome: 'Água, gelo e carvão', itens: [
            { id: 'i9', nome: 'Água mineral galão 20 L', desc: 'Troca do vasilhame.', preco: 1200, icone: 'bebida', ...fotos('agua-galao') },
            { id: 'i10', nome: 'Gelo em cubos 5 kg', desc: '', preco: 1290, icone: 'bebida', ...fotos('gelo') },
            { id: 'i11', nome: 'Carvão 3 kg', desc: '', preco: 1690, icone: 'prato', ...fotos('carvao') }
          ] }
        ],
        pedidos: [
          { numero: 801, criado: min(200), status: 'entregue', cliente: 'Rodrigo Alves', whatsapp: '85999992001', tipo: 'entrega', bairro: 'Aldeota', endereco: 'Rua E, 800', pagamento: 'Pix', itens: [{ id: 'i2', nome: 'Fardo pilsen 12 latas', qtd: 2, total: 9580 }, { id: 'i10', nome: 'Gelo em cubos 5 kg', qtd: 1, total: 1290 }], subtotal: 10870, taxa: 600, desconto: 0, total: 11470, nota: 5, comentario: 'Chegou gelada em 20 minutos!' },
          { numero: 802, criado: min(1500), status: 'entregue', cliente: 'Larissa Gomes', whatsapp: '85999992002', tipo: 'entrega', bairro: 'Meireles', endereco: 'Av. Beira Mar, 1000', pagamento: 'Cartão de crédito', itens: [{ id: 'i2', nome: 'Fardo pilsen 12 latas', qtd: 1, total: 4790 }, { id: 'i10', nome: 'Gelo em cubos 5 kg', qtd: 2, total: 2580 }, { id: 'i11', nome: 'Carvão 3 kg', qtd: 1, total: 1690 }], subtotal: 9060, taxa: 700, desconto: 0, total: 9760, nota: 4, comentario: 'Muito bom, só o carvão veio úmido.', resposta: 'Poxa, Larissa! Já trocamos o fornecedor. Obrigado pelo aviso.' }
        ]
      },
      {
        id: 108, slug: 'sorveteria-polar', nome: 'Sorveteria Polar', segmento: 'Sorveteria',
        cor1: '#0288d1', cor2: '#ff80ab', status: 'ativa', plano: 'delivery', vencimento: '2027-01-10',
        whatsapp: '85987650008', cidade: 'Fortaleza/CE', aberta: true, horario: '13:00 às 22:00',
        pedidoMinimo: 1500, areas: areasFortaleza.slice(0, 4),
        logo: F('logo-sorveteria'), capa: F('capa-sorveteria'), config: { vitrine: { layout: 'grade', aviso: 'Pote de 2 L com 15% off às quartas' } },
        cupons: [], grupos: {
          sabores: { nome: 'Escolha os sabores', min: 1, max: 3, opcoes: [
            { nome: 'Chocolate', preco: 0 }, { nome: 'Morango', preco: 0 }, { nome: 'Creme', preco: 0 }, { nome: 'Flocos', preco: 0 }, { nome: 'Napolitano', preco: 0 },
            { nome: 'Coco', preco: 0 }, { nome: 'Tapioca', preco: 0 }, { nome: 'Cajá', preco: 0 }, { nome: 'Graviola', preco: 0 }, { nome: 'Pistache', preco: 300 }] },
          coberturas: { nome: 'Cobertura', min: 0, max: 2, opcoes: [{ nome: 'Chocolate', preco: 200 }, { nome: 'Caramelo', preco: 200 }, { nome: 'Morango', preco: 200 }, { nome: 'Leite condensado', preco: 250 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Na casquinha e no copo', itens: [
            { id: 'i1', nome: 'Casquinha 2 bolas', desc: 'Casquinha crocante feita aqui.', preco: 900, icone: 'doce', ...fotos('sorvete-casquinha'), grupos: ['sabores', 'coberturas'], destaque: true },
            { id: 'i2', nome: 'Copinho 3 bolas', desc: 'Com cobertura à escolha.', preco: 1400, icone: 'doce', ...fotos('sorvete-copinho'), grupos: ['sabores', 'coberturas'], selos: ['recomendado'] },
            { id: 'i3', nome: 'Sundae', desc: '3 bolas, calda de chocolate e cereja.', preco: 1890, icone: 'doce', ...fotos('sundae'), selos: ['novidade'], destaque: true }
          ] },
          { id: 'c2', nome: 'Picolés', itens: [
            { id: 'i4', nome: 'Picolé de morango', desc: 'Feito com a fruta.', preco: 450, icone: 'doce', ...fotos('picole-morango') },
            { id: 'i5', nome: 'Picolé de chocolate', desc: 'Chocolate ao leite.', preco: 450, icone: 'doce', ...fotos('picole-chocolate') },
            { id: 'i6', nome: 'Picolé de limão', desc: 'Refrescante.', preco: 400, icone: 'doce', ...fotos('picole-limao') }
          ] },
          { id: 'c3', nome: 'Potes para levar', itens: [
            { id: 'i7', nome: 'Pote 2 L flocos', desc: 'Massa cremosa.', preco: 3490, icone: 'doce', ...fotos('pote-flocos'), precoDe: 3990, serve: 8 },
            { id: 'i8', nome: 'Pote 2 L napolitano', desc: 'Chocolate, creme e morango.', preco: 3290, icone: 'doce', ...fotos('pote-napolitano'), serve: 8 }
          ] },
          { id: 'c4', nome: 'Milk-shakes', itens: [
            { id: 'i9', nome: 'Milk-shake 500 ml', desc: 'Chocolate ou morango, com chantilly.', preco: 1990, icone: 'copo', ...fotos('milkshake-chocolate', 'milkshake-morango'),
              tamanhos: [{ nome: '300 ml', preco: 1490 }, { nome: '500 ml', preco: 1990 }] }
          ] }
        ],
        pedidos: [
          { numero: 301, criado: min(400), status: 'entregue', cliente: 'Beatriz Souza', whatsapp: '85999993001', tipo: 'entrega', bairro: 'Centro', endereco: 'Rua F, 20', pagamento: 'Pix', itens: [{ id: 'i7', nome: 'Pote 2 L flocos', qtd: 1, total: 3490 }, { id: 'i4', nome: 'Picolé de morango', qtd: 4, total: 1800 }], subtotal: 5290, taxa: 500, desconto: 0, total: 5790, nota: 5, comentario: 'O de flocos é o melhor da cidade!' },
          { numero: 302, criado: min(1200), status: 'entregue', cliente: 'Lucas Martins', whatsapp: '85999993002', tipo: 'retirada', pagamento: 'Dinheiro', itens: [{ id: 'i4', nome: 'Picolé de morango', qtd: 2, total: 900 }, { id: 'i7', nome: 'Pote 2 L flocos', qtd: 1, total: 3490 }], subtotal: 4390, taxa: 0, desconto: 0, total: 4390, nota: 5, comentario: '' }
        ]
      },
      {
        id: 109, slug: 'sabor-da-casa', nome: 'Restaurante Sabor da Casa', segmento: 'Restaurante',
        cor1: '#5d4037', cor2: '#ffb74d', status: 'ativa', plano: 'completo', vencimento: '2027-01-10',
        whatsapp: '85987650009', cidade: 'Fortaleza/CE', aberta: true, horario: '11:00 às 15:00 e 18:00 às 22:00',
        pedidoMinimo: 2500, areas: areasFortaleza.slice(0, 5),
        logo: F('logo-restaurante'), capa: F('capa-restaurante'), config: { vitrine: { layout: 'lista', aviso: 'Feijoada completa todo sábado' } },
        cupons: [], grupos: {
          acomp: { nome: 'Acompanhamento extra', min: 0, max: 2, opcoes: [{ nome: 'Farofa', preco: 300 }, { nome: 'Vinagrete', preco: 300 }, { nome: 'Batata frita', preco: 600 }, { nome: 'Ovo frito', preco: 250 }] },
          ponto: { nome: 'Ponto da carne', min: 1, max: 1, opcoes: [{ nome: 'Mal passada', preco: 0 }, { nome: 'Ao ponto', preco: 0 }, { nome: 'Bem passada', preco: 0 }] }
        },
        categorias: [
          { id: 'c1', nome: 'Pratos executivos', itens: [
            { id: 'i1', nome: 'Executivo de bife acebolado', desc: 'Arroz, feijão, bife acebolado e salada.', preco: 2690, icone: 'prato', ...fotos('prato-executivo'), grupos: ['ponto', 'acomp'], destaque: true, selos: ['recomendado'] },
            { id: 'i2', nome: 'Executivo de frango grelhado', desc: 'Arroz, feijão, filé de frango e salada.', preco: 2390, icone: 'prato', ...fotos('prato-frango'), grupos: ['acomp'] },
            { id: 'i3', nome: 'Peixe grelhado', desc: 'Filé de pescada, arroz, salada e limão.', preco: 3190, icone: 'prato', ...fotos('prato-peixe'), grupos: ['acomp'] }
          ] },
          { id: 'c2', nome: 'À la carte', itens: [
            { id: 'i4', nome: 'Filé à parmegiana', desc: 'Filé empanado, molho de tomate e queijo gratinado. Arroz e fritas.', preco: 6990, icone: 'prato', ...fotos('prato-parmegiana'), serve: 2, precoDe: 7990, destaque: true },
            { id: 'i5', nome: 'Feijoada completa', desc: 'Feijão preto, carnes nobres, arroz, couve, farofa e laranja.', preco: 7990, icone: 'prato', ...fotos('prato-feijoada'), serve: 2, selos: ['novidade'] },
            { id: 'i6', nome: 'Espaguete ao sugo', desc: 'Molho de tomate da casa e manjericão.', preco: 3490, icone: 'prato', ...fotos('prato-macarrao'), selos: ['vegano'] },
            { id: 'i7', nome: 'Salada da casa', desc: 'Folhas, tomate cereja e molho de mostarda e mel.', preco: 2290, icone: 'prato', ...fotos('prato-salada'), selos: ['vegano'] }
          ] },
          { id: 'c3', nome: 'Bebidas', itens: [
            { id: 'i8', nome: 'Suco natural 400 ml', desc: 'Laranja, maracujá ou uva.', preco: 900, icone: 'bebida', ...fotos('suco-laranja', 'suco-maracuja', 'suco-uva') },
            { id: 'i9', nome: 'Refrigerante lata 350 ml', desc: '', preco: 600, icone: 'bebida', ...fotos('lata-cola', 'lata-guarana'), selos: ['gelada'] }
          ] }
        ],
        pedidos: [
          { numero: 701, criado: min(180), status: 'entregue', cliente: 'Fernanda Costa', whatsapp: '85999994001', tipo: 'entrega', bairro: 'Aldeota', endereco: 'Rua G, 55', pagamento: 'Pix', itens: [{ id: 'i1', nome: 'Executivo de bife acebolado', qtd: 2, total: 5380 }, { id: 'i8', nome: 'Suco natural 400 ml', qtd: 2, total: 1800 }], subtotal: 7180, taxa: 600, desconto: 0, total: 7780, nota: 5, comentario: 'Comida de verdade, tempero caseiro!', resposta: 'Que bom que gostou, Fernanda!' },
          { numero: 702, criado: min(1440), status: 'entregue', cliente: 'Marcos Vinícius', whatsapp: '85999994002', tipo: 'entrega', bairro: 'Centro', endereco: 'Rua H, 99', pagamento: 'Cartão de crédito', itens: [{ id: 'i1', nome: 'Executivo de bife acebolado', qtd: 1, total: 2690 }, { id: 'i8', nome: 'Suco natural 400 ml', qtd: 1, total: 900 }, { id: 'i4', nome: 'Filé à parmegiana', qtd: 1, total: 6990 }], subtotal: 10580, taxa: 500, desconto: 0, total: 11080, nota: 4, comentario: 'Parmegiana enorme, serve 2 tranquilo.' }
        ]
      }
    ]
  };
})();
