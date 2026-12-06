# Camada social e fidelidade — desenho

## O que já está no ar (neste pacote)

**Curtidas reais na vitrine** (`/loja/<slug>`): coração na loja e em cada produto, mais os botões
**Mensagem** (abre o WhatsApp da loja com texto pronto, geral ou do produto) e **Compartilhar**
(`navigator.share`; sem ele, janela com WhatsApp e "copiar link"; o link do produto abre a vitrine
já naquele item, `?item=<id>`).

- Uma curtida por visitante, **sem cadastro**: o navegador guarda um token anônimo
  (`localStorage`) e o servidor guarda **só o hash** dele. Tocar de novo desfaz.
- Tabela `curtidas (loja_id, produto, visitante, criado)` — `produto = ''` é a curtida na loja;
  `UNIQUE (loja_id, produto, visitante)` impede repetição. Limites contra abuso: teto por IP
  nas rotas públicas (o mesmo mecanismo dos pedidos/cupons) e teto de toques por visitante.
- Endpoints: `GET /api/publico/lojas/:slug/curtidas?v=<token>` (contadores + as minhas),
  `POST /api/publico/lojas/:slug/curtidas` (`{produto, visitante}` → `{curtida, total}`) e
  `GET /api/painel/curtidas` (lojista).
- **Painel do lojista › Relatórios › Curtidas e aceitação**: total de curtidas da loja, total em
  produtos, quantos produtos já foram curtidos e o ranking de produtos por curtidas — o termômetro
  de aceitação do cardápio, junto das métricas de vendas que já existiam. Os limites do plano
  (Política) não mudam: curtida não conta como produto, pedido nem faturamento.

## Fidelidade (cashback, pontos e histórico por cliente) — DESENHO, não implementado

Decisão pendente (sessão de segunda-feira). O que segue é a proposta para decidir em cima.

### Ideia em uma frase

O cliente da loja acumula **pontos** a cada pedido concluído e troca por **desconto ou crédito
(cashback)** em pedidos futuros na mesma loja; o lojista vê o histórico de cada cliente
(pedidos, total gasto, pontos) e o cliente vê o próprio saldo na vitrine.

### Modelo de dados proposto

- Reaproveitar o que já existe: `pedidos` já guarda `whatsapp`, `cliente`, `total` e `status` —
  o **histórico por cliente e o total gasto já saem daí** (a visão "Pedidos por cliente" dos
  Relatórios já agrega isso). Não criar tabela de clientes separada.
- Nova tabela `fidelidade_pontos (id, loja_id, whatsapp, pedido_id, tipo, pontos, criado, expira)`:
  livro-razão de pontos (`tipo` em `ganho`, `resgate`, `expiracao`, `ajuste`). Saldo = soma das
  linhas. `pedido_id` único para `ganho` (um ganho por pedido, sem duplicar em retentativa).
- Configuração por loja dentro de `lojas.config.fidelidade` (já existe o esqueleto de selos):
  estender com `modo: 'selos' | 'pontos' | 'cashback'`, `pontosPorReal`, `valorPonto` (centavos),
  `minimoResgate`, `validadeMeses` e o teto da Política para resgate por pedido (ex.: 20% do total).
- Cashback = pontos com `valorPonto` fixo mostrados ao cliente como "R$ de volta"; é crédito da
  loja, não dinheiro — sem saque, sem transferência entre lojas.

### Regras propostas

- Ganho só em pedido `entregue` (nunca em cancelado); estorno automático se o pedido for
  cancelado depois (linha `ajuste` negativa ligada ao mesmo `pedido_id`).
- Resgate na sacola, antes de fechar: mostra o saldo, aplica como desconto (entra no campo
  `desconto` do pedido com o cupom/motivo `FIDELIDADE`), respeitando o mínimo e o teto.
- Identificação do cliente = **WhatsApp do pedido** (o mesmo que já recebe o andamento).
  Participar é **opt-in separado** do aviso de pedido: caixa de aceite na finalização
  ("Quero juntar pontos nesta loja") gravada por loja+número; sem aceite, não acumula.
- Expiração configurável (ex.: 12 meses) com aviso no WhatsApp antes de vencer (modelo novo
  na fila de notificações, mesmo caminho dos avisos de status).

### Telas

- **Vitrine**: selo de pontos no cabeçalho quando a fidelidade está ativa; saldo e barra de
  progresso na sacola (evolução do bloco de selos atual); saldo também na tela de acompanhamento.
- **Painel**: aba **Fidelidade** (ao lado de Relatórios) — regras da loja, clientes por pontos e
  por total gasto (reaproveita a visão por cliente), resgates do período e pontos a vencer.
- **Revenda**: nada de cliente — só agregados (ver LGPD abaixo).

### O que a revenda (e a K'infor) enxerga — LGPD

- **Somente agregados anonimizados por loja**: total de clientes participantes, pontos emitidos
  e resgatados no mês, ticket médio de quem participa × quem não participa, taxa de retorno.
  Nenhum nome, WhatsApp ou histórico individual sai da loja para a revenda.
- Grupo pequeno não vira relatório: agregado só é calculado com **pelo menos 5 clientes**
  participantes na loja; abaixo disso, mostra "amostra insuficiente".
- Base legal: consentimento (opt-in) para a fidelidade; os dados ficam na base da própria loja,
  com a mesma retenção dos pedidos. O cliente pede exclusão à loja, que apaga pontos e
  desvincula o número (o histórico de pedidos segue a retenção fiscal/contábil normal).
- As curtidas seguem a mesma linha: token anônimo com hash, sem IP guardado, sem perfil —
  servem só para contar e para o ranking da própria loja.

### Decisões para a sessão de segunda-feira

1. Modo único por loja ou os três (selos, pontos, cashback) convivem?
2. Valores padrão: pontos por real, valor do ponto, mínimo de resgate, teto por pedido, validade.
3. Fidelidade entra em todos os planos ou é recurso dos planos pagos (Delivery/Completo)?
4. Aviso de pontos a vencer por WhatsApp: entra na cota de mensagens da loja?
5. Migração dos selos atuais (`fidelidade` nos pedidos) para o livro-razão de pontos.
