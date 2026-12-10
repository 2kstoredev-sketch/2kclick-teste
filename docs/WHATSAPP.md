# 2Kclick — WhatsApp

O 2Kclick manda dois tipos de aviso pelo WhatsApp:

| Para quem | Quando | O que vai na mensagem |
| --- | --- | --- |
| Cliente final | Pedido recebido, aceito e em preparo, saiu para entrega (com o nome do motoboy), pronto para retirar, entregue, recusado | Nome, número do pedido, loja, situação e link para acompanhar |
| Motoboy | Quando é colocado na rota do pedido (ao sair para entrega ou ao trocar de motoboy) | Número do pedido, loja, nome e telefone do cliente com link do WhatsApp dele, endereço, link do Google Maps, itens e valor a receber com a forma de pagamento |

## Dois modos

1. **Automático (recomendado):** API oficial do WhatsApp Business, a Cloud API da Meta. As mensagens saem sozinhas, por modelos aprovados pela Meta.
2. **Manual (padrão enquanto a API não estiver configurada):** em cada pedido o painel mostra os botões "Cliente" e "Motoboy" que abrem o WhatsApp com a mensagem pronta. É só tocar e enviar.

Não usamos bibliotecas que imitam o WhatsApp Web (whatsapp-web.js, Baileys e parecidas): são contra os termos do WhatsApp e o número pode ser banido.

## Regras do WhatsApp que o 2Kclick segue

- **Aceite do cliente:** na finalização do pedido há a opção "Quero receber o andamento do pedido no WhatsApp", marcada por padrão. Quem desmarca não recebe avisos.
- **Modelos aprovados:** fora da janela de 24 horas depois da última mensagem do cliente, a Meta só aceita modelos de mensagem aprovados. Por isso todo aviso automático sai por modelo, na categoria **Utilidade** (avisos de pedido), nunca Marketing.
- **Sem quebra de linha nas variáveis:** a Meta recusa variáveis com quebra de linha; o 2Kclick troca por " · " automaticamente.
- **O motoboy também precisa aceitar:** combine com o motoboy que ele vai receber as entregas pelo WhatsApp da loja ou da K'INFOR.

## Como ligar o envio automático

1. Crie (ou use) o **Gerenciador de Negócios da Meta** (business.facebook.com) da K'INFOR e faça a verificação da empresa.
2. Em **developers.facebook.com**, crie um app do tipo Negócios e adicione o produto **WhatsApp**.
3. Cadastre o número que vai enviar os avisos. Ele não pode estar em uso no aplicativo WhatsApp comum ao mesmo tempo.
4. Gere um **token de acesso permanente** (usuário do sistema com permissão `whatsapp_business_messaging`).
5. Anote o **ID do número de telefone** (Phone number ID).
6. Em **WhatsApp Manager › Modelos de mensagem**, crie os dois modelos abaixo, categoria **Utilidade**, idioma **Português (BR)**, e espere a aprovação.
7. No servidor, coloque no serviço (`deploy/2kclick.service`):

```
Environment=WA_TOKEN=token-permanente
Environment=WA_TELEFONE_ID=id-do-numero
Environment=URL_PUBLICA=https://2kclick.com.br
```

Opcionais: `WA_API` (padrão `https://graph.facebook.com/v26.0`), `WA_IDIOMA` (padrão `pt_BR`), `WA_MODELO_STATUS`, `WA_MODELO_RESUMO` e `WA_MODELO_ENTREGA` se usar outros nomes de modelo.

8. Reinicie o serviço e use **Revenda › WhatsApp › Enviar teste**.

## Modelos para cadastrar na Meta

**Nome:** `pedido_resumo` · **Categoria:** Utilidade · **Idioma:** Português (BR) · primeira mensagem de cada pedido, com o resumo completo

```
Olá, {{1}}! Seu pedido nº {{2}} na {{3}}: {{4}}. Modo: {{5}}. Previsão: {{6}}. Itens: {{7}}. Pagamento: {{8}}. Acompanhe aqui: {{9}}
```
Exemplos para a Meta: {{1}} Maria · {{2}} 1043 · {{3}} Pizzaria Bella Massa · {{4}} recebemos seu pedido e já vamos confirmar · {{5}} Entrega em Rua das Flores, 200 - Aldeota · {{6}} até 19:45 (45 min) · {{7}} 1x Pizza Grande (½ Calabresa + ½ Frango) • 1x Refrigerante 2L · {{8}} Dinheiro (troco para R$ 100,00 · levar R$ 30,10) · Total R$ 69,90, taxa R$ 6,00 · {{9}} https://2kclick.com.br/loja/bella-massa?pedido=abc123

A Meta não aceita quebra de linha dentro das variáveis, por isso os itens vão separados por "•". No modo manual (botão do WhatsApp no painel) a mensagem sai completa, com uma linha por item, endereço com mapa, subtotal, taxa, desconto e total. Quando o pagamento é Pix e a loja cadastrou a chave em Minha loja, a mensagem de aceite leva a chave, o titular e o pedido do comprovante.

**Nome:** `pedido_status` · **Categoria:** Utilidade · **Idioma:** Português (BR)

```
Olá, {{1}}! Seu pedido nº {{2}} na {{3}}: {{4}}. Acompanhe aqui: {{5}}
```
Exemplos para a Meta: {{1}} Maria · {{2}} 1043 · {{3}} Pizzaria Bella Massa · {{4}} pedido aceito e em preparo · {{5}} https://2kclick.com.br/loja/bella-massa?pedido=abc123

**Nome:** `entrega_motoboy` · **Categoria:** Utilidade · **Idioma:** Português (BR)

```
Nova entrega nº {{1}} da {{2}}. Cliente: {{3}}. Contato: {{4}}. Endereço: {{5}}. Mapa: {{6}}. Itens: {{7}}. Receber: {{8}}.
```
Exemplos para a Meta: {{1}} 1043 · {{2}} Pizzaria Bella Massa · {{3}} Maria · {{4}} (85) 99999-8888 (WhatsApp: wa.me/5585999998888) · {{5}} Rua das Flores, 200 - Aldeota · {{6}} https://www.google.com/maps/search/?api=1&query=Rua%20das%20Flores · {{7}} 1x Pizza Grande · {{8}} R$ 60,81 · Pix

## Acompanhamento e falhas

- No painel, cada pedido mostra "Cliente ✓ enviado" e "Motoboy ✓ enviado". Se falhar, aparece o botão para enviar à mão.
- Falhas temporárias (internet, limite da Meta) são tentadas de novo até 4 vezes. Falhas definitivas (número sem WhatsApp, modelo não aprovado) vão para **Revenda › Erros** com o código da Meta, prontas para copiar.
- Revenda › WhatsApp mostra quantas mensagens saíram, estão na fila, foram manuais ou falharam nos últimos 7 dias.

## Custos

A Meta cobra por mensagem de modelo entregue, com valor por categoria e país. Confira a tabela atual na página de preços da plataforma do WhatsApp Business antes de definir o preço do plano com envio automático.

## Próximos passos possíveis

- Número próprio de cada loja (hoje um número central da K'INFOR envia para todas as lojas, com o nome da loja na mensagem).
- Receber a confirmação de entrega e leitura pelos webhooks da Meta.
- Botão de resposta rápida no modelo do motoboy ("Peguei o pedido", "Entreguei").


## Link de rastreio do motoboy (0.17.0)

No modo manual a mensagem do motoboy ganha a linha "Iniciar a entrega (o cliente acompanha ao vivo): https://…/e/…". No modelo oficial `entrega` o link vai no mesmo parâmetro do mapa ("<mapa> · Iniciar entrega: <link>"), então o modelo aprovado na Meta não precisa mudar.


## 2Kagenda (0.18.0)

Os avisos da agenda (confirmação, sinal, lembrete de 24 h e de 2 h, cancelamento e pedido de avaliação) usam o modelo `agenda_aviso`, com **uma variável** que recebe o texto pronto. Cadastre e aprove esse modelo na Meta (categoria Utilidade). Para usar outro nome, informe `modeloAgenda` na configuração do WhatsApp.
