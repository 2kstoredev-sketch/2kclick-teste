# 2Kclick — roteiro de construção

Cada fase só avança quando a anterior roda bem com clientes reais.

## Fase 0 — Demonstração (feita, 0.1.0)
- [x] Loja do cliente com tamanhos, adicionais obrigatórios, grade de roupas, sacola, entrega por bairro, cupom e acompanhamento
- [x] Painel do lojista com quadro de pedidos, aviso sonoro, cardápio, loja e relatórios
- [x] Painel da revenda com status, planos, checagem de cadastro e nova loja por modelo
- [x] Identidade K'INFOR (paleta Mosaico e robô mascote)

## Fase 1 — Vitrine (passa quando: pilotos aprovados)
- [x] Servidor com banco de dados e API (0.2.0)
- [x] Login de revenda e de lojista, com permissões (0.2.0)
- [x] Lojas criadas pela revenda a partir de modelo por segmento; categorias e itens pelo painel (0.2.0)
- [x] Painel de pedidos em tempo real e acompanhamento do cliente (0.2.0)
- [x] Registro de erros com copiar, orientação de uso, backup 2 vezes ao dia, segurança, propaganda K'INFOR (0.2.0)
- [x] WhatsApp: status para o cliente e entrega para o motoboy com mapa e contato do cliente, pela API oficial ou modo manual (0.3.0)
- [x] Editor completo de tamanhos e grupos de adicionais no painel, ordem do cardápio (0.4.0)
- [x] Fotos com redução automática de tamanho; logo e capa da loja (0.4.0)
- [x] QR Code para imprimir (0.4.0)
- [x] Editor de cores, tamanhos e estoque de roupas e calçados, com foto por cor (0.5.0)
- [x] Várias fotos por produto e galeria na loja (0.5.0)
- [ ] Domínio próprio da loja
- [ ] Instalar na VPS e rodar com as lojas piloto

## Fase 2 — Delivery (passa quando: lojas do B2Food migradas)
- [x] Áreas de entrega por bairro e por raio em km com faixas (0.31.0); mapa ainda não
- [ ] Pix online com baixa automática (intermediário a escolher)
- [x] Horário por dia com 2 turnos abrindo e fechando sozinho, aceite automático, previsão com cor por atraso, formas de pagamento por loja (0.8.0)
- [x] Pausa rápida da loja, pedido agendado, frete grátis, cupom em R$ com mínimo e validade (0.9.0)
- [x] Feriados e pausa programada de item (0.31.0)
- [x] Comanda 80 mm com impressão automática (navegador) e caixa com acerto de motoboy (0.7.0)
- [x] Fechamento de caixa completo com cancelamentos e estatísticas; opções da comanda (letra grande, sem adicionais, agrupada) (0.8.0)
- [ ] Impressoras por setor (cozinha, caixa) pelo 2K Service
- [x] API de integração v1 para PDV e ERP: eventos com cursor, confirmação sem duplicar, status, cardápio e webhooks assinados (0.11.0)
- [ ] Ligação com 2KPDV e 2kStore pelo 2K Service usando a API (cardápio sai do cadastro de produtos)
- [ ] Bloqueio e liberação pelo painel de chaves (KPix)

## Fase 3 — Crescimento (passa quando: integrações estáveis)
- [ ] iFood e 99Food no mesmo quadro de pedidos
- [x] Fidelidade por pedidos concluídos e avaliação do pedido (0.9.0)
- [x] Cashback: ganha ao concluir, usa na sacola, cancelamento devolve (0.32.0)
- [ ] Disparos no WhatsApp (clientes sumidos, aniversariantes, promoção do dia)
- [x] Mesa e comanda por QR Code
- [x] Relatório de pedidos com período e busca, pedidos por cliente e planilha CSV (0.8.0)
- [x] Relatórios em PDF, gerados no navegador (0.32.0)

## Fase 4 — Varejo e extras
- [ ] Catálogo de varejo ligado ao estoque da 2kStore
- [ ] Gestão de entregadores e roteirização
- [ ] Atendente com IA no WhatsApp
- [ ] Domínio próprio e app instalável com a marca da loja
