# 2Kclick — catálogo e cardápio digital K'INFOR

Loja online própria para restaurantes, pizzarias, hamburguerias, espetarias, açaiterias, marmitarias, lojas de roupas e varejo. Pedido direto no painel e no WhatsApp, **sem comissão por venda**, com painel da revenda para a K'INFOR administrar todas as lojas dos clientes.

Autor: Gleison Forte · K'INFOR SISTEMA PDV · www.kinfor.com.br

## Versão 0.32.0 — Cashback e relatório em PDF
- **Cashback**: a loja define quanto devolve (1% a 30% do pedido, sem a taxa) e quanto do pedido pode ser pago com saldo. O saldo entra quando o pedido é concluído, é identificado pelo WhatsApp do cliente, aparece na sacola ("💚 Usar meu cashback") e volta se o pedido for cancelado. O servidor confere o saldo e o limite; o cliente não consegue alterar o valor.
- **Relatório em PDF**: botão "Baixar PDF" em Relatórios, com resumo do período, formas de pagamento, mais vendidos, bairros e a lista de pedidos (ou de clientes). Gerado no navegador, sem biblioteca.
- Testes novos: `testes/t_cashback.py` (servidor de verdade) e `testes/t_pdf.js`.

## Versão 0.31.0 — Entrega por raio, feriados e pausa programada de item
- **Entrega por raio (km)**: a loja marca onde fica e cadastra faixas (ex.: até 3 km R$ 5, até 8 km R$ 12). Na vitrine o cliente toca em "Usar minha localização" e a taxa sai da faixa, calculada no servidor. Funciona junto com os bairros; fora do raio o pedido é recusado com aviso claro.
- **Feriados e dias especiais**: nessas datas a loja fica fechada o dia todo ou abre no horário escolhido, e o horário automático, "abre amanhã às…" e o limite de pedidos respeitam isso.
- **Pausa programada de item**: o item some da vitrine entre duas datas e volta sozinho (botão ⏸ no cardápio do painel).
- Testes novos em `testes/t_extras.js`, já dentro do `npm run teste`.

## Versão 0.30.0 — K'zinho também na mesa/comanda, no totem, no balcão e na agenda
- **Mesa e comanda (QR Code)**: na tela de atendimento o K'zinho explica garçom, conta e cardápio; no cardápio dá as boas-vindas na mesa, faz o passeio guiado (começando pela faixa da mesa e mostrando o 🔔 Garçom e o WhatsApp), entende "chamar o garçom" e "pedir a conta" no microfone e oferece pedir ajuda no WhatsApp já dizendo a mesa.
- **Totem e balcão**: K'zinho maior no totem, convidando a tocar na tela e ajudando até o fim.
- **Agenda (2Kagenda)**: se apresenta, faz o passeio guiado (serviço, profissional, dia, horário, dados, Agendar), dá dica a cada passo, entende no microfone "quero corte e barba amanhã com o João", comemora com pirueta ao agendar e pede a avaliação depois. Com botão para tirar o som, minimizar e esconder.
- O botão do WhatsApp da mesa foi para a direita, para não ficar em cima do K'zinho.

## Versão 0.29.0 — K'zinho brincando, falando e ouvindo no cardápio
- **Brincadeiras**: de vez em quando o K'zinho dá **pirueta**, **giro**, **aceno** e **dancinha**; acena ao chegar e comemora com pirueta e "**Chegou!** 🎉" quando um produto vai para a sacola.
- **Fala em voz alta** (voz do próprio aparelho, em português, sem ler os emojis), com o botão **🔊/🔇 para tirar o som**; a escolha fica guardada.
- **Ouve o cliente** pelo microfone: "quero dois refrigerante lata" acha o produto com a quantidade e põe na sacola com um toque; "minha sacola", "acompanhar pedido" e "falar com a loja" também funcionam.
- **Passeio guiado** na primeira visita ("Quer que eu te mostre como pedir?"): destaca a busca, as categorias, os produtos, a sacola e o menu do app. Também fica em "Me mostra como funciona".
- **Minimizar** (botão –): vira uma bolinha discreta no canto, com aviso verde quando tem novidade; tocar traz ele de volta. Continua dando para **esconder** de vez ou o lojista desligar em Minha loja › Vitrine.
- Animações respeitam o "reduzir movimento" do aparelho. (Correção: na vitrine o K'zinho não flutuava porque a opção de animações só era lida no painel.)

## Versão 0.28.0 — Instalar como app no celular (Android e iPhone) e no computador
- Botão **📲 Instalar app** no painel do lojista, na revenda e na tela de entrar. O app fica com o **ícone da marca** na tela inicial e abre em tela cheia, sem loja de aplicativos.
- **Android, Chrome e Edge**: abre o pedido de instalação do próprio aparelho. Sem ele (Samsung Internet, Firefox), mostra o caminho pelo menu.
- **iPhone e iPad**: passo a passo do Safari (Compartilhar › Adicionar à Tela de Início › Adicionar). Em outro navegador do iPhone, orienta abrir no Safari e copia o endereço.
- **Vitrine de cada loja**: no iPhone, a faixa "Instale o app" ganhou o botão **Ver como**, com o mesmo passo a passo, o nome e a logo da loja (o app instalado leva o nome e a logo do estabelecimento).
- O botão some quando o sistema já está aberto pelo ícone (instalado).

## Versão 0.27.0 — K'INFOR Claro como padrão e cores dos botões pelo que fazem
- **Novo padrão de instalação dos painéis (lojista, revenda e entrar): K'INFOR Claro**: área clara com texto escuro (lê bem com luz forte, reflexo e monitor simples) e a marca no topo em degradê espacial. O **K'INFOR Espacial** e os outros modelos continuam em Conta › Aparência; quem já escolheu um visual continua com o dele.
- **Cores dos botões pelo que fazem** (temas K'INFOR): **verde** conclui (Aceitar e preparar, Pronto, Saiu, Entregue, Salvar, Atender), **vermelho** recusa/cancela/exclui, **laranja** pede atenção (Pausar pedidos, ajustes) e **azul** consulta. Mesma regra da 2kStore, do 2KPDV e do 2Kcloud.
- **Totem**: Continuar em verde, Cancelar/Recomeçar em vermelho e Pagar no caixa em laranja; o resto segue as cores da loja. A vitrine do cliente continua com as cores de cada estabelecimento.

## Versão 0.26.0 — Identidade visual oficial K'INFOR (tema Espacial)
- **Novo tema padrão "K'INFOR Espacial"** nos painéis (lojista, revenda e tela de entrar) com a paleta oficial: preto espacial `#080810`, azul profundo `#171344`, azul cósmico `#3524A8`, roxo tecnológico `#7028D9`, roxo neon `#A855F7` e lilás luminoso `#C9A7FF`.
- Fundo espacial em degradê com estrelas discretas, topo em vidro com linha neon, cartões com borda holográfica, botão principal em degradê com brilho neon, indicadores com volume (3D leve) e foco lilás nos campos.
- **Animações suaves que podem ser desligadas** (Conta › Animações; também respeita o "reduzir movimento" do aparelho).
- É o **padrão de instalação**: o lojista continua livre para trocar cores, menu, botões e tamanho em Conta › Aparência (K'INFOR Espacial, K'INFOR clássico, Grafite, Oceano, Claro). Quem já tinha escolhido um visual continua com o dele.
- K'zinho (mascote original) e o K em mosaico da marca preservados. A vitrine e o totem de cada loja continuam com as cores do próprio estabelecimento.

## Versão 0.25.0 — Totem de autoatendimento no balcão
- **Modo Totem**: qualquer tablet ou totem com navegador vira um autoatendimento no balcão, pelo link `/totem/<código>` (Minha loja › **Totem de autoatendimento**). Nada para instalar.
- **Tela inicial** com a logo, o nome, as fotos dos produtos passando e **Toque para começar**. Loja fechada: mostra quando abre.
- **Comer aqui ou para levar** (opcional), depois o **cardápio em tela cheia**: fotos grandes, categorias na lateral (tablet em pé: no topo), botões grandes.
- **Fechamento em passos**: sacola com + e −, **"Vai querer acompanhar?"** (bebida, porção, sobremesa: entra com um toque), **nome no teclado da própria tela** e **forma de pagamento**: **Pix pela tela** (QR Code com o valor) ou **pagar no caixa** (cartão ou dinheiro).
- **Senha grande** no fim (o número do pedido), o QR do Pix quando for o caso e a **impressão da senha** (opcional; com `--kiosk-printing` no Chrome sai direto na térmica). Volta sozinho para o início.
- **Parado no meio**: pergunta "Ainda está aí?" com contagem e recomeça com a sacola vazia (tempo ajustável).
- **Área do responsável**: 5 toques no canto de baixo à esquerda e o **PIN** do totem para recarregar o cardápio ou sair.
- No painel o pedido chega como **Totem** (com "COMER AQUI"/"PARA LEVAR" na observação e na comanda); opção de **já ir para a produção**. O totem tem limite de pedidos próprio (não trava em hora de movimento) e o link pode ser trocado a qualquer momento.

## Versão 0.24.0 — Visão geral do lojista (estilo dashboard)

- **Nova aba Visão geral** no painel: saudação, **vendas do período com a variação em % em relação ao período anterior** (▲ verde / ▼ vermelho), clientes, novos clientes, descontos e nota média; cartões de pedidos, ticket médio, **tipos de pedido** (entrega, retirada, mesa, com %) e cancelados; **gráfico de linhas por hora ou por dia** com o período anterior tracejado; **rosca das formas de pagamento**; **mais pedidos**; **últimos pedidos** com o status; cartão colorido do **programa de fidelidade** (prêmios usados, regra de pontos) ou do produto mais pedido, e pedidos com cupom. Filtros em pílulas: Hoje, Ontem, 7 dias e Este mês. Funciona em todas as cores do painel, com números subindo e a linha se desenhando (desliga com as animações).
- Mesmo desenho da 2kStore (Início da retaguarda) e da 2Kcloud (visual Moderno): os arquivos `painel-moderno.js` e `painel-moderno.css` são os mesmos nos três sistemas.
- Teste novo: `testes/t_visao.py`.

## Versão 0.23.1 — escolher o som do chamado (ou sem som)

- **Conta › Sons do painel** (vale para cada aparelho): som do **pedido novo** e do **chamado da mesa**, entre Bip, Campainha, Sino, Ding-dong, Alerta forte ou **Sem som**, com o botão **Testar**, o **volume** e a opção de **tocar de novo a cada 30 segundos** enquanto o chamado não for atendido. Assim o caixa pode tocar e o tablet da cozinha ficar em silêncio.
- Na faixa de chamados, o botão **🔔 Com som / 🔕 Sem som** silencia na hora, sem sair da tela. Sem som, o aviso continua na tela (faixa amarela e robô).

## Versão 0.23.0 — chamar garçom, pedir a conta e vídeo dos produtos

- **Tela da mesa pelo QR Code** ("Como podemos ajudar?"): logo e nome da loja, o número da mesa ou comanda e os botões **🔔 Chamar garçom** (ação principal), **🧾 Pedir a conta**, **📖 Ver o cardápio e pedir**, Instagram, Avaliar no Google e WhatsApp. Funciona também com etiqueta NFC: é o mesmo link do QR.
- **Chamar garçom**: o cliente vê "🙋 Garçom a caminho!" e, quando a equipe atende, "✅ O garçom atendeu", sem recarregar. Tocar de novo não duplica o chamado.
- **Pedir a conta**: mostra o que a mesa pediu pelo celular (desde a última conta, no máximo 8 horas) com o total, a forma de pagamento e **em quantas pessoas dividir** (com o valor de cada um).
- **No painel** (Pedidos): faixa **🔔 Chamados das mesas** com a mesa, o tipo (garçom ou conta, com pagamento, divisão e total), há quanto tempo e o botão **Atender**. Chega na hora, com som, o robô falando e o aviso do Windows com o painel minimizado. Liga e desliga em Minha loja › Mesas e comandas.
- Dentro do cardápio da mesa, o botão **🔔 Garçom** volta para a tela de atendimento.
- **Vídeo do produto**: no Cardápio › Editar, **Enviar vídeo** (MP4, MOV do celular ou WebM, até 25 MB). Na vitrine, o produto ganha o selo ▶ e o vídeo é o primeiro da galeria: toca sozinho, sem som, com o botão do alto-falante. Servido em pedaços, para tocar também no iPhone.
- **Instagram da loja** em Minha loja (aparece na tela da mesa).
- Teste novo: `testes/t_chamado.py`.

## Versão 0.22.0 — lojas de demonstração com fotos e o K'zinho na vitrine

- **9 lojas de demonstração com fotos** (produtos, logo e capa): Pizzaria Bella Massa, Açaí da Praia, **Moda Bela Boutique** (roupas e calçados com cor e tamanho, a foto de cada cor e estoque por combinação: camisetas, vestidos, calça jeans, moletom, bermuda, tênis, sandália e bota), Chapa K Burguer, Espetinho do Zé, **Mercadinho Bom Preço** (vitrine Mercado), **Adega Gelada** (distribuidora de bebidas), **Sorveteria Polar** e **Restaurante Sabor da Casa** (pratos executivos e à la carte). Com preço De/Por, selos, avaliações com resposta da loja e "Mais pedidos" já funcionando.
- As fotos são ilustrações desenhadas pelo próprio sistema (`python3 ferramentas/fotos_demo.py` recria todas em `web/assets/demo/`), com marcas fictícias. O lojista troca pelas fotos reais quando quiser.
- **Servidor que já tem clientes**: `node servidor/semear.js --demos` inclui as lojas de exemplo que faltam e atualiza cardápio, fotos, logo, capa e vitrine das que já existem. Não mexe em loja de cliente (confere o endereço e o WhatsApp do exemplo).
- **Novos segmentos com cardápio pronto**: Mercado, Distribuidora de bebidas, Sorveteria e Restaurante (Varejo usa o modelo do mercadinho). A loja nova já nasce com os produtos, as fotos de exemplo e o modelo de vitrine do segmento.
- **K'zinho na vitrine**: o robô da K'INFOR flutua no canto da loja e conversa com o cliente. Ele se apresenta, avisa quando a loja está fechada (e se dá para agendar), comemora o cupom do link e o primeiro item na sacola, e lembra da sacola parada. Tocando nele, abre a ajuda: **procurar um produto** (busca com foto e preço), ver o que mais sai, ver a sacola, acompanhar o pedido, meus pontos, avaliações, **como faço o pedido** (passo a passo), falar com a loja no WhatsApp e esconder o K'zinho. O lojista liga e desliga em Minha loja › Vitrine.
- A demonstração offline (`/demo/`) também mostra as fotos.
- Teste novo: `testes/t_demos.py`.

## Versão 0.21.0 — vitrine que vende mais: preço De/Por, Mais pedidos, cupom pelo link, avaliações e pontos

- **Preço "De/Por" com a % de desconto**: no item, o campo *Preço "De" riscado* faz a vitrine mostrar ~~R$ 45,90~~ por R$ 39,90 e o selo **-13%** (na foto, nos cartões e na janela do produto). O servidor recusa "De" menor que o preço de agora.
- **Selos no produto**: Novidade, Recomendado, Promoção, 🧊 Bebida gelada, 🌶️ Picante, 🌱 Vegano e **"👥 Serve N pessoas"**. Item pausado aparece como **Esgotado**.
- **🔥 Mais pedidos**: carrossel montado sozinho pelas vendas dos últimos 30 dias, com **"🔥 O favorito!"** no primeiro. Liga e desliga em Minha loja › Vitrine.
- **"+" rápido** nos cartões de Mais pedidos, Destaques e Salvos: produto sem escolhas vai direto para a sacola (e soma se tocar de novo); com tamanho ou adicionais, abre o produto.
- **Cupom pelo link**: `…/loja/sua-loja?cupom=PRIMEIRO_PEDIDO` mostra a faixa "Cupom ativado" e o desconto já vem aplicado na sacola. Cupom vencido ou inexistente é avisado e ignorado.
- **Faixas no topo**: aviso do lojista (ex.: "Entrega grátis hoje · Pix na entrega") e, com a loja fechada ou pausada, a faixa vermelha **"Loja fechada agora · abre às…"**, com o cardápio ainda à vista.
- **Avaliações públicas**: o cliente dá nota ao **pedido** e, na entrega, também à **entrega**. A vitrine mostra a nota da loja no topo ("★ 4,6 · 320 avaliações") e abre a tela com a média, as barras de 5 a 1 estrela, as notas de pedido e entrega e os comentários com o nome abreviado. **A loja responde pelo painel** (Relatórios › Avaliações) e a resposta aparece embaixo do comentário. Dá para esconder as avaliações da vitrine.
- **Fidelidade por pontos** (além do cartão de selos por pedido): 1 ponto a cada R$ X em produtos; ao juntar a meta, o próximo pedido ganha o desconto. Sem cadastro, pelo WhatsApp. O cliente vê no topo da vitrine, no Perfil e na sacola quantos pontos tem, **quanto falta** e quanto o pedido vai valer.
- **Montagem da pizza**: aviso de como o preço é calculado (média, sabor mais caro ou soma), contador de sabores, **busca de sabor** quando há mais de 8 opções e **ingredientes de cada sabor** (novo campo na opção do grupo).
- **Menu ☰ de categorias**, com a quantidade de itens, e botão fixo **"Dúvidas?" no WhatsApp** (pode desligar).
- **App da loja**: cada vitrine tem o seu manifest (nome, cor e logo da loja). No Android aparece "Instale o app da loja" com um toque; no iPhone, a dica de "Adicionar à Tela de Início".
- Teste novo: `testes/t_vitrine_vendas.py`.

## Versão 0.20.0 — vitrine Clássico, último pedido por tipo e barra de aplicativo

- **Vitrine Clássico** (4º modelo em Minha loja › Vitrine): cardápio só de texto, sem foto, com o nome em negrito, os ingredientes em maiúsculas e o preço à direita ("a partir de" quando tem tamanhos). Para pizzaria, esfiharia e lanchonete que não têm foto dos produtos.
- **Último pedido por tipo** (Minha loja, com o horário automático): minutos antes de fechar para entrega e para retirada (ex.: fecha à meia-noite → entrega até 23:40, retirada até 23:50). A vitrine mostra os tempos e os limites ("Entrega ~45 min · pedidos até 23:40", "Retirada ~20 min · até 23:50") e o servidor recusa depois do limite, dizendo se ainda dá para retirar ou agendar. Funciona com horário que passa da meia-noite.
- **Endereço da loja com link para o mapa** no topo da vitrine.
- **Barra inferior de aplicativo** na loja: **Cardápio**, **Meus pedidos** (os pedidos feitos neste celular, com o status, **Acompanhar** e **Pedir de novo**, que refaz a sacola com o preço e a disponibilidade de hoje e avisa o que saiu do cardápio) e **Perfil** (nome, WhatsApp, CPF da nota e endereços usados, guardados só no celular, com a opção de apagar). Na sacola, os endereços salvos aparecem para escolher com um toque.

## Versão 0.19.0 — modelos de visual à escolha do cliente

- **Painel › Conta › Aparência**: o lojista escolhe, vendo a prévia de cada um, **as cores** (K'INFOR roxo, Grafite, Oceano ou Claro), **o menu** (no topo ou na lateral, no computador), **os botões** (padrão, redondos ou retos) e **o tamanho** (confortável ou compacto). Muda na hora e fica salvo na loja: o painel abre no mesmo visual em qualquer aparelho.
- **Vitrine em 3 modelos** (Minha loja › Vitrine, com prévia): **Lista**, **Grade de fotos** e o novo **Mercado** (distribuidora, conveniência, mercadinho): busca de produtos no topo, categorias em bolinhas com foto, 3 produtos por linha no celular (5 no computador) e a quantidade de itens de cada seção.

## Versão 0.18.0 — 2Kagenda: agendamento para barbearia, salão, estética e studios

- **Novos segmentos**: Barbearia, Salão de beleza, Estética, Studio de tatuagem, Cílios e sobrancelhas, Manicure e pedicure. Essas lojas ganham a aba **Agenda** no painel (outras lojas também, se ligarem a agenda).
- **Página do cliente** `/agenda/<loja>` em 4 visuais (escuro e dourado, rosé, preto e vermelho para tatuagem, claro com as cores da loja): serviços em cartões com ícone, preço e duração (vários de uma vez, a duração soma), **profissionais com foto, cargo, nota ★ e especialidades** e **portfólio** de trabalhos, "Qualquer profissional", faixa de datas (dias cheios apagados) e grade de horários (ocupados riscados). Depois de agendar: confirmação, **pôr na agenda do celular** (.ics), como chegar, cancelar ou remarcar (até X horas antes, regra da loja), falar com a loja e **avaliar** o atendimento.
- **Sinal por Pix** (opcional, % do valor): QR Code com o valor e prazo para pagar; sem pagamento no prazo o horário volta a ficar livre; a loja confirma em "Sinal recebido".
- **WhatsApp**: confirmação, aviso do sinal, **lembrete 24 h e 2 h antes**, cancelamento e pedido de avaliação. Com a API oficial saem sozinhos (modelo `agenda_aviso`, uma variável com o texto); sem ela, cada agendamento tem o botão com a mensagem pronta.
- **Painel › Agenda**: dia por profissional (horário de cada um, bloqueios e cartões por status), sinais para conferir, **novo agendamento** (balcão, WhatsApp, telefone), **remarcar**, **bloquear horário** (almoço, curso, folga; de um profissional ou da loja toda), cadastro de **profissionais** (foto, especialidades, comissão, jornada com intervalo, portfólio de até 30 fotos) e de **serviços** (preço, duração, ícone, quem faz, retorno, se entra no sinal), **serviços de exemplo** por segmento, **comissões** do período (produção, % e valor, faltas e nota de cada profissional) e configuração (visual, títulos, grade de horários, antecedência, até quantos dias, sinal, prazo e regra de cancelamento).
- Dois clientes nunca pegam o mesmo horário do mesmo profissional: a vaga é conferida de novo dentro da transação. Os horários são calculados no fuso da loja.
- A vitrine da loja mostra **Agendar horário** quando a agenda está ligada.

## Versão 0.17.1 — contatos da K'INFOR

- Contatos corrigidos: **suporte (85) 98765-3651** (rodapé, "esqueceu a senha", aviso de erro, comprovantes e QR), **financeiro (85) 98590-9766** (mensalidade) e **vendas (85) 99677-8287** ("quer uma loja assim?" e "Quero uma loja" da página inicial); e-mail kinforsistema@gmail.com. O número (85) 99698-9287, que estava errado, saiu de todas as telas.

## Versão 0.17.0 — rastreio ao vivo, vitrine em grade e puxar para atualizar

- **Rastreio ao vivo da entrega**: o motoboy recebe no WhatsApp (junto com a entrega) o link `/e/…`, abre no celular, sem aplicativo, e toca em **Iniciar entrega**. O pedido passa para "saiu para entrega" e o celular dele envia a localização a cada ~8 segundos. O cliente vê, na tela de acompanhamento, o **robô K'INFOR na moto andando pela rota** até a casa, o tempo ("Chega em ~6 min"), a distância, "atualizado agora", a barra de progresso e o botão **Ver no mapa** (Google Maps na posição do motoboy). O motoboy tem **Abrir rota**, **Ligar** e **WhatsApp** do cliente e o botão **Entreguei**.
  - Na sacola, o cliente pode tocar em **Usar minha localização**: com ela o tempo e a distância são calculados (linha reta × 1,3 e moto a 22 km/h). Sem ela, a moto anda pela previsão de entrega.
  - O painel ganhou **Link do motoboy** no pedido (copiar, mandar no WhatsApp ou gerar outro se o link for parar com a pessoa errada).
  - **Limite do navegador:** a localização só é enviada com a página do motoboy aberta e a tela ligada (pedimos para manter a tela ligada). O mapa da tela do cliente é ilustrado; a posição real abre no Google Maps.
- **Acompanhamento animado** em cada etapa: lupa procurando no mapa (enviando para a loja), robô cozinhando com vapor (em preparo), robô acenando (pronto) e robô com o selo de entregue e confete (concluído).
- **Vitrine em grade** (Minha loja › Vitrine): fotos grandes em 2 colunas (3 no computador), **coração no próprio cartão** (curte sem abrir o produto) e a **nota ★** de cada produto, tirada das avaliações dos pedidos. As abas de categoria mostram a foto ou o ícone do primeiro produto.
- **Faixa de promoção** no topo da vitrine (título, texto menor e o produto ou a categoria que ela abre).
- **Puxar para atualizar** no celular: o braço do robô K'INFOR desce, "pega" o cardápio e atualiza.

## Versão 0.16.0 — curtir, comentar, enviar e compartilhar produtos

- **Na janela do produto**, como no Instagram: **curtir** (coração; toque duplo na foto também curte), **comentar**, **compartilhar** (a janela de compartilhar do celular ou o link copiado), **enviar para um amigo** no WhatsApp com o link do produto e **salvar para depois**. Sem cadastro: o aparelho do cliente ganha um código aleatório que guarda as curtidas e os salvos.
- Os cartões da vitrine mostram as curtidas e os comentários; a loja ganha a linha **"Salvos por você"** com o que o cliente guardou.
- **Link do produto com prévia**: quem recebe o link vê a foto, o nome e o preço do produto (WhatsApp, Instagram, Facebook) e cai direto no produto.
- **Comentários** com o nome do cliente; link, e-mail, @perfil e telefone são recusados (contra propaganda e golpe), com limite por aparelho. A loja pode **aprovar antes de aparecer**, **ocultar** e **responder** (a resposta aparece embaixo, com o nome da loja). O robô do painel avisa quando chega comentário.
- **Painel › Relatórios › Curtidas e comentários**: visualizações, curtidas, salvos, compartilhados (por canal) e comentários do período, ranking dos produtos de que os clientes mais gostam, com pedidos e **conversão** (pedidos ÷ vezes que o produto foi aberto), e a moderação dos comentários. Liga e desliga ali mesmo (social, comentários, aprovação).
- API pública: `GET /api/publico/lojas/:slug/social`, `POST .../itens/:item/curtir|salvar|evento|comentarios` e `GET .../itens/:item/comentarios`; painel: `GET /api/painel/social` e `PATCH /api/painel/comentarios/:id`.

## Versão 0.12.0 — PDV online

- **Lançar pedido** (Painel › Pedidos): a própria vitrine em modo balcão, com tamanhos, meio a meio e adicionais. Para quem não tem o 2KPDV ou para o pedido que chega fora do cardápio digital.
- Quatro modos: **venda no balcão** (já entra como entregue e paga, direto no caixa), **retirada**, **entrega** (bairro da lista ou outro bairro com a taxa digitada) e **agendar** (dia e hora, para buscar ou entregar).
- Origem do pedido: balcão, WhatsApp, telefone, mesa ou outro. Cliente e WhatsApp opcionais (com WhatsApp, o cliente recebe o resumo e o andamento). Qualquer forma de pagamento, troco, desconto na hora, observação e CPF na nota. Funciona com a loja fechada ou pausada e fica registrado quem lançou.
- Cartão do pedido e comanda mostram a origem; o **fechamento de caixa** separa por origem (cardápio digital, balcão, WhatsApp, telefone). A API de integração envia a origem.
- Correção: trocar de aba enquanto o painel ainda carregava mostrava "Algo deu errado".

## Versão 0.11.1 — ligação com a 2kStore (2K Service)

- **2kStore / 2KPDV ligados ao 2Kclick nos dois sentidos** pelo 2K Service 1.3.0 (repositório 2kStore, `servico-2k/conectores/2kclick.js`): os pedidos chegam na 2kStore completos, vão para a produção por setor e o KDS, e o status volta para cá; preço e disponibilidade dos produtos da 2kStore vêm para o cardápio pelo código do produto.
- API: `PATCH /api/v1/cardapio/itens` (vários itens de uma vez, uma só cópia no histórico) e campo `codigo` no item (vínculo com o produto do PDV; código repetido é recusado).
- Correção: a mudança de preço pela API guardava no histórico o cardápio já alterado; agora guarda o de antes.

## Versão 0.11.0 — API de integração (PDV, ERP e outros sistemas)

- **API v1** para outros sistemas captarem os pedidos (documentação completa em `docs/API.md`, também em `/docs/api` no servidor).
- **Eventos com cursor** (`GET /api/v1/eventos?desde=`): cada mudança de pedido ganha um número de sequência; o sistema integrado pega tudo o que mudou, na ordem, sem perder nada mesmo se ficar fora do ar.
- **Pedido completo e estruturado**: cliente, CPF/CNPJ da nota, entrega, itens com **código do PDV** (novo campo no item), tamanho, cor e tamanho da grade, observação, cada adicional com grupo e preço, fração do meio a meio, valores, cupom, fidelidade, pagamento com troco calculado, agendamento, previsão e avaliação.
- **Confirmação idempotente** com código externo: repetir não duplica; outro código para o mesmo pedido é recusado (o problema "query did not return a unique result" visto no KStore com o B2Food).
- **Status pela API** com a mesma regra do painel (o cliente recebe no WhatsApp), **cardápio** para leitura e **disponibilidade e preço** pelo id ou pelo código do PDV (com cópia no histórico antes de mudar preço).
- **Webhooks** (aviso na hora) assinados com HMAC-SHA256 e carimbo de tempo, 6 tentativas com espera crescente, histórico de envios e botão Reenviar.
- **Segurança**: chave por loja mostrada uma vez (no banco só o hash), permissões por chave, IPs permitidos, revogação, limite de 120 chamadas por minuto; webhook só em HTTPS e nunca para endereço interno (proteção contra SSRF), sem seguir redirecionamento.
- Painel › **Integrações**: criar e revogar chaves, cadastrar e testar webhooks, ver os últimos envios.

## Versão 0.10.1 — histórico do cardápio

- **Histórico do cardápio** (Cardápio › Histórico): o sistema guarda uma cópia do cardápio inteiro (itens, preços, tamanhos, adicionais, fotos) **antes de cada mudança grande**: reajuste de preços, exclusão de item, categoria ou grupo de adicionais, cópia vinda de outra loja e restauração. O lojista ou a revenda também podem **salvar uma cópia agora** antes de mexer. Ficam as 60 mais recentes de cada loja.
- **Restaurar** mostra antes o que muda (preços que voltam, itens que voltam e itens que saem) e guarda o cardápio de agora no histórico, então dá para voltar de novo.
- Fora isso, o banco inteiro continua com backup automático 2 vezes ao dia (Revenda › Backups).

## Versão 0.10.0 — reajuste de preços, bloqueio de cliente e cópia de cardápio

Novidades da 0.10.0
- **Reajuste de preços em massa** (Cardápio › Reajustar preços): soma ou tira R$ (ex.: +2,00) ou percentual, nos produtos (com todos os tamanhos) e nos adicionais e opcionais, em todas ou só em algumas categorias e grupos. Opções grátis continuam grátis (a não ser que marque). Arredonda para ,90, ,99 ou ,00 se quiser. Mostra a **prévia** (antes e depois) e só aplica quando confirmar; dá para **desfazer** por 48 horas.
- **Duplicar categoria** (com todos os itens) e **duplicar item**, para só renomear e ajustar (ex.: nova categoria de pizzas copiando a que já existe).
- **Bloquear cliente** (botão ⛔ no pedido ou em Minha loja › Clientes bloqueados, pelo número): **Bloquear** impede novos pedidos (ele só vê "fale com a loja pelo WhatsApp"); **Só revisar** deixa pedir, mas o pedido nunca entra no aceite automático e chega com aviso vermelho. Dá para desbloquear quando quiser.
- **Revenda › Duplicar loja**: nova unidade com o mesmo cardápio, adicionais, fotos, cores, áreas, cupons e configuração; nasce fechada e em implantação.
- **Revenda › Copiar cardápio para outra loja**: o cardápio inteiro, uma categoria ou um produto (para a categoria escolhida do destino). Os adicionais vão junto (grupo igual é reaproveitado) e as fotos são copiadas.

## Versão 0.9.0 — resumo no WhatsApp, Pix da loja, agendamento, fidelidade e segurança

Novidades da 0.9.0
- **Resumo completo do pedido no WhatsApp** (como o B2Food): modo, data, previsão, endereço com mapa, itens com os adicionais, observação, pagamento, subtotal, taxa, desconto e total. No modo manual sai com uma linha por item; pela API oficial usa o modelo `pedido_resumo` (ver `docs/WHATSAPP.md`).
- **Chave Pix da loja** (tipo, chave, titular e banco, conferidos): o cliente que paga por Pix vê a chave com **Copiar** e **Enviar comprovante**, e a mensagem de aceite leva a chave.
- **Endereço da loja** com mapa para quem vai retirar.
- **Troco claro**: "troco para R$ 100,00 · levar R$ 50,01"; troco menor que o total é recusado com a explicação.
- **Meio a meio**: grupo marcado como "sabores de pizza" mostra "½ Calabresa + ½ Frango" e cobra pela soma, pelo sabor mais caro ou pela média.
- **Pedido agendado** (encomendas): dia e hora dentro do horário da loja, com antecedência mínima; funciona com a loja fechada. No painel o agendado fica azul até chegar perto da hora.
- **Pausa rápida**: "Pausar pedidos" por 15, 30 ou 60 minutos; a loja volta sozinha.
- **Fidelidade**: a cada N pedidos concluídos o cliente ganha X% no pedido seguinte; a sacola mostra os pedidos que ele já tem.
- **Avaliação do pedido** (1 a 5 estrelas e comentário) na tela de acompanhamento; nota média e comentários em Relatórios; quem dá 4 ou 5 estrelas vê o link de avaliação no Google.
- **Cupons**: desconto em R$, pedido mínimo e validade. **Frete grátis** a partir de um valor.
- **Observação para a loja e CPF/CNPJ na nota** (com dígito conferido) no pedido, no painel e na comanda.
- **Pedir de novo**: o cliente refaz o último pedido com um toque. A sacola fica guardada no aparelho.
- **Prévia do link da loja** no WhatsApp e no Instagram (título, descrição e logo).
- **Cores do tempo iguais às do KStore** (até 15 min cinza, 15 a 30 verde, 30 a 45 amarelo, acima de 45 vermelho) e **aviso do Windows** com o painel minimizado, com o título da aba piscando.
- **Busca no Cardápio** do painel, para pausar ou mudar o preço rápido (também pelo celular).
- **Segurança**: limite de pedidos, cupons, avaliações e login por IP; sessão guardada só como hash; HSTS e cabeçalhos de proteção; planilha CSV protegida contra fórmulas; Nginx com limite de requisições e tamanho certo para as fotos. Ver `docs/SEGURANCA.md`.

## Versão 0.8.0 — funcionamento da loja, fechamento de caixa e relatórios

Novidades da 0.8.0
- **Aceitar pedidos automaticamente** (Minha loja): o pedido já entra em preparo, o cliente recebe o aviso "aceito" e a comanda sai sozinha conforme a preferência de impressão.
- **Previsão de entrega e de retirada**: tempo de entrega e de retirada configuráveis. O cliente vê "previsão de entrega até 11:12" e cada pedido do painel mostra o tempo desde que chegou, com a **cor por atraso** (até 15 min verde, 15 a 30 amarelo, 30 a 45 laranja, mais de 45 vermelho) e "atrasado X min" quando passa da previsão.
- **Horário por dia com dois turnos** (almoço e noite, turno que passa da meia-noite): a loja **abre e fecha sozinha**; o botão "Fechar agora" continua valendo até a próxima virada. A vitrine fechada mostra "abre hoje às 18:00".
- **Formas de pagamento por loja**: Pix, cartão de crédito, cartão de débito, dinheiro e vale-refeição, marcadas em Minha loja. O servidor só aceita as formas marcadas.
- **Fechamento de caixa completo** (aba Caixa): formas de pagamento, produtos, taxas, descontos, total, produtos vendidos, **cancelamentos com o motivo** e **estatísticas** (recebidos, efetivados e cancelados em %, ticket médio, entregas e retiradas), com **impressão em 80 mm**. Recusar ou cancelar um pedido pede o motivo.
- **Relatórios com período e busca** (nº, cliente, telefone, bairro ou produto): resumo, lista de pedidos (toque para ver e imprimir de novo) e **pedidos por cliente** (quem mais compra, total, ticket médio, último pedido e botão para chamar no WhatsApp). Baixa planilha CSV que abre no Excel.
- **Opções da comanda**: letra grande para a cozinha, imprimir ou não os adicionais (a observação do cliente sempre sai) e **impressão agrupada** de itens iguais.

## Versão 0.7.0 — comanda 80 mm e caixa com acerto de motoboy

Novidades da 0.7.0
- **Comanda para impressora térmica 80 mm**: botão de impressora em cada pedido. Sai com loja, número grande, data, ENTREGA ou RETIRADA em destaque, cliente, telefone, endereço, bairro, motoboy, itens com adicionais e observações, produtos, taxa, desconto do cupom, total, forma de pagamento e **"LEVAR TROCO"** calculado.
- **Impressão automática** (painel › Conta, vale para o aparelho): ao chegar o pedido, ao aceitar, ou só no botão; 1 a 3 cópias; comanda de teste. Para sair sem a janela de confirmação, abrir o painel no Chrome com `--kiosk-printing` no computador do balcão.
- **Aba Caixa**: escolhe o dia e vê o recebido dos pedidos concluídos, quantidade, pedidos em andamento, taxas de entrega e o total **por forma de pagamento** (Pix, cartão, dinheiro).
- **Acerto do motoboy**: para cada motoboy, entregas concluídas e em rota, **dinheiro a devolver**, troco que levou e **valor a pagar ao motoboy** (valor fixo por entrega definido em Minha loja, ou a soma das taxas de entrega). Botão **Fechar acerto** (marca as entregas como acertadas) e **impressão do acerto** em 80 mm com linha de assinatura.

## Versão 0.6.1 — pedidos no celular do balcão

Novidades da 0.6.1
- **Painel do lojista no celular**: as colunas do quadro de pedidos viram abas com a contagem (Novos, Em preparo, Pronto ou saiu, Concluídos, Recusados) e cada pedido ocupa a largura da tela, com botões grandes de Aceitar e Recusar.
- Abre na aba que tem trabalho (Novos, depois Em preparo). Quando chega pedido novo, vai sozinho para a aba Novos, toca o aviso e o robô avisa; a aba Novos pisca se houver pedidos esperando.
- Os pontos para corrigir ficam recolhidos no celular, para sobrar espaço para os pedidos. No computador o quadro continua com as 5 colunas.

## Versão 0.6.0 — suporte pelo celular

Novidades da 0.6.0 (pensadas no suporte do dia a dia feito pelo celular)
- **Instala como app** no celular (tela inicial, ícone do robô K'INFOR, abre sem a barra do navegador), no Android e no iPhone.
- **Lista de lojas compacta**: uma linha por loja com logo, número, pedidos de hoje ou hora do último pedido, aberta/fechada e pontos para corrigir. Nada de rolar cartões grandes.
- **Busca fixa no topo** (nome, número, cidade, WhatsApp, sem ligar para acento) e **filtros com contagem**: Todas, Fixadas, Recentes, Ativas, Em implantação, Para corrigir, Inadimplentes, Suspensas, Canceladas.
- **Fixadas** (estrela) sobem para o topo; **Recentes** lembra as últimas lojas abertas neste aparelho.
- **Ações da loja em botões grandes com nome**: Ver loja, Pedidos, Cardápio (direto, sem passar por lista de catálogos), Dados da loja, WhatsApp do lojista (mensagem do suporte K'INFOR pronta), Link e QR Code, Acesso e Status e plano.
- Indicadores do dia no topo: lojas ativas, pedidos de hoje, receita mensal e lojas para corrigir.

## Versão 0.5.0 — várias fotos por produto e grade de roupas e calçados

Novidades da 0.5.0
- **Até 10 fotos por produto** (roupas, calçados, eletrodomésticos como geladeira e micro-ondas, ou qualquer item): envia várias de uma vez, muda a ordem com as setas e escolhe a capa (a primeira).
- **Galeria na loja do cliente**: arrasta com o dedo, setas, contador (1/3) e miniaturas para tocar. Na lista aparece "3 fotos".
- **Grade de cor e tamanho no painel** (Editar › "Produto com grade"): cores e tamanhos separados por vírgula, estoque de cada combinação (0 = esgotado) e a **foto de cada cor**. Na loja, ao escolher a cor, a galeria vai para a foto daquela cor e os tamanhos esgotados ficam riscados.

## Versão 0.4.0 — editor do cardápio, fotos e QR Code

Novidades da 0.4.0
- **Editor de item completo** (Cardápio › Editar): foto, nome, descrição, categoria, preço ou **tamanhos** (P/M/G, 300 ml/500 ml… cada um com seu preço) e os **adicionais** que valem para o item. Excluir item com confirmação.
- **Grupos de adicionais** (Cardápio › Adicionais): sabores da pizza, borda, complementos do açaí, ponto da carne, molhos… com mínimo e máximo de escolhas (0 = opcional) e preço por opção (0 = grátis). Um grupo serve para vários itens.
- **Ordem do cardápio**: setas para subir e descer categorias e itens; renomear e excluir categoria vazia.
- **Fotos dos produtos**: o lojista escolhe a foto no celular ou no computador; o navegador reduz para até 1000 px antes de enviar e o servidor confere se é mesmo imagem. A vitrine mostra a foto na lista, nos destaques e na janela do item.
- **Logo e capa da loja** (Minha loja).
- **QR Code para imprimir** (Minha loja ou Revenda › Link): folha A4 com 1, 2 ou 4 placas por folha, nome e cor da loja, passo a passo para o cliente e a marca K'INFOR; também baixa em PNG. O gerador de QR Code é próprio (sem biblioteca) e foi conferido com leitor de QR.

## Versão 0.3.0 — WhatsApp para o cliente e para o motoboy

Novidades da 0.3.0
- **Avisos ao cliente final no WhatsApp** em cada etapa: recebido, aceito e em preparo, saiu para entrega (com o nome do motoboy), pronto para retirar, entregue e recusado, com o link para acompanhar. O cliente escolhe receber ou não na finalização do pedido.
- **Motoboys da loja** (Minha loja › WhatsApp e motoboys). Ao sair para entrega o painel pede o motoboy; ele recebe no WhatsApp o endereço, o **link do Google Maps**, os itens, o valor a receber com a forma de pagamento e o contato do cliente (telefone e link do WhatsApp dele). Dá para trocar o motoboy depois.
- **API oficial do WhatsApp Business (Cloud API da Meta)** com modelos de mensagem da categoria Utilidade. Sem a API configurada, o painel mostra os botões "Cliente" e "Motoboy" com a mensagem pronta (modo manual).
- Situação de cada aviso no cartão do pedido (enviado, na fila, não enviado), novas tentativas automáticas e falhas no registro de erros com o código da Meta.
- **Revenda › WhatsApp**: situação da API, contagem dos últimos 7 dias, textos dos modelos para copiar e aprovar na Meta e envio de teste.
- Passo a passo em `docs/WHATSAPP.md`.

## Versão 0.2.0 — servidor de verdade

Novidades da 0.2.0
- **Servidor com banco de dados** (Node.js + SQLite embutido, sem pacotes para instalar).
- **Login** da revenda e do lojista. A revenda cria o acesso de cada loja e a senha provisória aparece uma vez só, pronta para copiar e mandar.
- **Pedidos em tempo real**: o pedido do cliente aparece no painel na hora, com aviso sonoro; o cliente acompanha o status sem recarregar a página.
- **Preço calculado no servidor**: o cliente escolhe item, tamanho e opções; o valor que vale é o do servidor (não dá para mexer no preço pelo navegador).
- **Registro de erros** (painel da revenda › Erros): falha do sistema, falha na tela e engano de uso, com data, loja, usuário e detalhe técnico. Botões **Copiar** e **Copiar todos** para mandar para análise e correção.
- **Engano de uso explica como corrigir**: a janela "Atenção" diz o que está errado e o que fazer (ex.: "WhatsApp incompleto: use DDD + número"). Falha do sistema mostra o código (E-123) e os botões **Copiar erro** e **Enviar ao suporte**.
- **Backup automático 2 vezes por dia** (12h e 23h), guarda os últimos 60 (30 dias). Backup manual e download no painel da revenda › Backups.
- **Segurança**: senhas com scrypt, bloqueio de 15 minutos após 8 senhas erradas, troca de senha que desconecta os outros aparelhos, cookies protegidos, política de segurança de conteúdo nas páginas.
- **Propaganda e suporte K'INFOR**: banner nos relatórios, na revenda, na entrada e na página inicial; rodapé com suporte (todos os dias, das 7h às 23h40) e botão do WhatsApp; rodapé "Loja feita com 2Kclick" na loja de cada cliente.
- A demonstração offline continua em `demo/` e também abre em `/demo/` no servidor.

## Endereços

| Endereço | Para quem |
| --- | --- |
| `/` | Página inicial do 2Kclick |
| `/entrar` | Entrada da revenda e dos lojistas |
| `/revenda` | Lojas, acessos, erros, backups e segurança (revenda K'INFOR) |
| `/painel` | Painel do lojista: pedidos, cardápio, loja, relatórios e conta |
| `/loja/nome-da-loja` | Loja do cliente final |
| `/qr?loja=nome-da-loja` | QR Code da loja para imprimir |
| `/demo/` | Demonstração que funciona só no navegador |

## Rodar no computador

Precisa do Node.js 22.13 ou mais novo. Não precisa `npm install`.

```
node servidor/admin.js seu-email@kinfor.com.br "Seu nome" SuaSenhaForte
node servidor/semear.js            # opcional: lojas de exemplo
node servidor/servidor.js          # abre em http://localhost:3000
```

## Instalar na VPS

1. Instale o Node.js 22 e o Nginx. Copie o projeto para `/opt/2kclick`.
2. Crie o usuário da revenda: `node servidor/admin.js email@kinfor.com.br "Nome"` (sem senha, ele gera uma provisória).
3. Copie `deploy/2kclick.service` para `/etc/systemd/system/`, ajuste o usuário e os caminhos e rode `sudo systemctl enable --now 2kclick`.
4. Copie `deploy/nginx-2kclick.conf` para o Nginx, troque o domínio e gere o certificado com `sudo certbot --nginx`.
5. Confira em Revenda › Backups se o primeiro backup saiu. Copie os backups também para fora da VPS.

As fotos ficam na pasta `dados/fotos` (variável `FOTOS`). O backup automático copia o banco; copie também a pasta de fotos na rotina de cópia para fora da VPS.

Variáveis: `URL_PUBLICA` (endereço usado nos links do WhatsApp), `WA_TOKEN` e `WA_TELEFONE_ID` (WhatsApp automático, ver `docs/WHATSAPP.md`), `EMAIL_BREVO_CHAVE` e `EMAIL_DE` (envio do fechamento de caixa por e-mail aos administradores das lojas), `PORTA` (3000), `HOST`, `BANCO` (dados/2kclick.db), `BACKUPS` (pasta), `BACKUP_HORAS` (12,23), `BACKUP_MANTER` (60), `HTTPS=1` com certificado, `PROXY=1` atrás do Nginx.

**Restaurar um backup:** pare o serviço, troque o arquivo do banco pelo backup escolhido e inicie de novo.

## Testes

- `python3 testes/t_servidor.py` — revenda cria o acesso, lojista entra e cadastra o motoboy, avisos de WhatsApp para o cliente e o motoboy (com uma API da Meta de mentira), editor do cardápio com grupo de adicionais, foto e tamanhos (preço conferido no servidor), produto de grade com 3 fotos e foto por cor (galeria e estoque na loja), QR Code lido por um leitor de QR, cliente faz o pedido, o pedido chega no painel em tempo real, o cliente vê o status mudar, engano de uso mostra orientação e fica registrado, backup manual, loja inadimplente sai do ar, lojista não entra na área da revenda e revenda no celular (busca, fixar, ações, app instalável), comanda impressa e acerto do motoboy no caixa, tempo e previsão no cartão do pedido, recusa com motivo e fechamento de caixa impresso, relatório com busca, pedidos por cliente e planilha, opções da comanda (letra grande, sem adicionais, agrupada), aceite automático, formas de pagamento da loja e horário automático abrindo e fechando a loja; resumo do pedido no WhatsApp, Pix com copiar, pedido agendado, troco, CPF, observação, cupom em R$ com mínimo e validade, fidelidade, avaliação, pedir de novo, pausa rápida, busca no cardápio e prévia do link; reajuste com prévia e desfazer, duplicar categoria e item, bloquear e revisar cliente, duplicar loja e copiar produto entre lojas; API de integração (chave, permissões, revogação, eventos com cursor, webhook assinado, confirmação sem duplicar, status, cardápio pelo código do PDV).
- `node testes/t_regras.js` — regras do horário automático (dois turnos, turno depois da meia-noite, fuso), validação da configuração, previsão, meio a meio, troco, frete grátis e CPF/CNPJ da nota.
- `python3 testes/t_demo.py` — a demonstração offline.

## Estrutura
- `servidor/servidor.js`: rotas da API, tempo real (SSE), registro de erros, arquivos das telas.
- `servidor/cardapio.js`: validação do editor do cardápio (item, tamanhos, grupos) e gravação das fotos.
- `web/assets/qrcode.js`: gerador de QR Code. `web/qr.html`: folha para imprimir.
- `servidor/whatsapp.js`: mensagens do cliente e do motoboy, fila com novas tentativas, envio pela API oficial e modo manual.
- `servidor/bd.js`: banco SQLite e migrações. `servidor/regras.js`: preço, validação do pedido, checagem de cadastro. `servidor/seguranca.js`: senhas e sessões. `servidor/backup.js`: backups. `servidor/modelos.js`: cardápio modelo por segmento.
- `servidor/admin.js` e `servidor/semear.js`: usuário da revenda e lojas de exemplo.
- `web/`: telas ligadas ao servidor. `web/assets/base.js`: chamadas, erros (ver, copiar, orientar), mascote, propaganda e suporte.
- `demo/`: demonstração offline. `deploy/`: serviço do Linux e Nginx. `docs/`: visão e roteiro.

## Próximos passos
Ver `docs/ROTEIRO.md`: Pix online com baixa automática, impressoras por setor e ligação com o 2KPDV/2kStore pelo 2K Service, domínio próprio e instalação na VPS.

## Direitos
Copyright © 2026 K'INFOR SISTEMA PDV. Todos os direitos reservados. Ver `LICENSE`.
