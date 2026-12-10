# API de integração 2Kclick · v1

Para PDVs, ERPs e sistemas de entrega receberem os pedidos do cardápio digital 2Kclick, mudarem o status e sincronizarem o cardápio.

- Endereço: `https://SEU-DOMINIO/api/v1`
- Formato: JSON em UTF-8. Valores em **centavos** (1290 = R$ 12,90). Datas em ISO 8601 (UTC).
- Suporte K'INFOR: (85) 98765-3651 · kinforsistema@gmail.com · www.kinfor.com.br

## 1. Chave de acesso

O lojista (ou a revenda K'INFOR) cria a chave em **Painel › Integrações**. A chave aparece uma vez só. Envie em toda chamada:

```
Authorization: Bearer kc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Cada chave é de **uma loja** e tem permissões:

| Permissão | Libera |
|---|---|
| `pedidos.ler` | `GET /eventos`, `GET /pedidos`, `GET /pedidos/{numero}` |
| `pedidos.status` | `POST /pedidos/{numero}/confirmar`, `POST /pedidos/{numero}/status` |
| `cardapio.ler` | `GET /cardapio` |
| `cardapio.escrever` | `PATCH /cardapio/itens/{id}` |

A chave pode ser limitada a IPs (opcional) e revogada a qualquer momento. No servidor fica guardado só o hash da chave.

**Limite:** 120 chamadas por minuto por chave. Acima disso a resposta é `429`.

## 2. Respostas de erro

```json
{ "erro": "A chave não tem a permissão \"pedidos.status\".", "tipo": "uso" }
```

| Código | Quando |
|---|---|
| 400 | Dado inválido (a mensagem diz o que corrigir) |
| 401 | Sem chave, chave inválida ou revogada |
| 403 | Chave sem a permissão, ou IP não liberado |
| 404 | Pedido ou item não encontrado nesta loja |
| 409 | Mudança de status que não vale agora, ou confirmação com outro código externo |
| 429 | Limite de chamadas |
| 500 | Erro do 2Kclick: a resposta traz `codigo` (ex.: `E-123`) para mandar ao suporte |

## 3. Como receber os pedidos sem perder nem duplicar (recomendado)

Cada vez que um pedido é criado ou muda (status, motoboy, confirmação, avaliação), ele ganha um número de sequência novo, `seq`. O sistema integrado guarda o último `seq` processado e pergunta só o que veio depois:

```
GET /api/v1/eventos?desde=0&limite=50
```

```json
{ "pedidos": [ { "numero": 1043, "seq": 1043, "status": "novo", "...": "..." } ], "proximo": 1043, "temMais": false }
```

Ciclo:
1. Chame `GET /eventos?desde=ULTIMO_SEQ` a cada 10 a 30 segundos (ou ao receber um webhook).
2. Para cada pedido: se ainda não existe no seu sistema, crie; se existe, atualize pelo `numero`.
3. Ao criar o pedido no seu sistema, chame `POST /pedidos/{numero}/confirmar` com o seu código.
4. Guarde `proximo` como o novo `ULTIMO_SEQ`. Se `temMais` for `true`, chame de novo na hora.

Assim, se o seu sistema ficar fora do ar, quando voltar ele pega tudo o que mudou, na ordem certa.

## 4. Pedidos

### `GET /pedidos/{numero}`

```json
{
  "numero": 1043,
  "seq": 1187,
  "criado": "2026-11-29T13:02:11.120Z",
  "status": "novo",
  "tipo": "entrega",
  "origem": "cardapio",
  "agendado": null,
  "previsao": "2026-11-29T13:47:11.120Z",
  "cliente": { "nome": "Maria Souza", "whatsapp": "85999998888", "documento": "52998224725" },
  "entrega": { "endereco": "Rua das Flores, 200", "bairro": "Aldeota", "cidade": "Fortaleza/CE", "entregador": null },
  "itens": [
    {
      "itemId": "i2", "codigo": "PZ-GRANDE", "nome": "Pizza: monte a sua", "quantidade": 1, "unitario": 6090, "total": 6090,
      "tamanho": "Grande (8 fatias)", "cor": null, "tamanhoGrade": null, "observacao": "sem cebola",
      "opcoes": [
        { "grupoId": "sabores", "grupo": "Escolha os sabores", "nome": "Calabresa", "preco": 0, "fracao": 0.5 },
        { "grupoId": "sabores", "grupo": "Escolha os sabores", "nome": "Quatro queijos", "preco": 600, "fracao": 0.5 }
      ],
      "detalhe": "Grande (8 fatias) · ½ Calabresa + ½ Quatro queijos · Obs.: sem cebola"
    }
  ],
  "valores": { "produtos": 6090, "taxaEntrega": 600, "desconto": 609, "total": 6081, "cupom": "BEMVINDO10", "fidelidade": false },
  "pagamento": { "forma": "Dinheiro", "texto": "Dinheiro (troco para R$ 100,00 · levar R$ 39,19)", "trocoPara": 10000, "troco": 3919 },
  "observacao": "Interfone quebrado, ligar ao chegar",
  "motivoCancelamento": null,
  "integracao": { "codigoExterno": null, "confirmado": null },
  "avaliacao": null,
  "acompanhamento": "https://SEU-DOMINIO/loja/bella-massa?pedido=..."
}
```

- `codigo`: código do produto no PDV, cadastrado pelo lojista no item ("Código no PDV ou ERP"). Use para ligar ao seu cadastro.
- `opcoes`: cada adicional ou escolha com grupo e preço. Em meio a meio, `fracao` diz a parte de cada sabor.
- `cliente.documento`: CPF ou CNPJ para a nota (só quando o cliente pediu).
- `tipo`: `entrega` ou `retirada`. `entrega` é `null` na retirada.
- `origem`: `cardapio` (o cliente pediu na vitrine) ou, quando a loja lançou pelo PDV online, `balcao`, `whatsapp`, `telefone`, `mesa` ou `outro`. Venda direta no balcão chega já como `entregue`.
- `agendado`: data e hora escolhidas pelo cliente para encomenda; nesse caso `previsao` é a mesma.
- Formas de pagamento: `Pix`, `Cartão de crédito`, `Cartão de débito`, `Dinheiro`, `Vale-refeição`.

### `GET /pedidos`
Filtros: `status=novo,preparo` · `de` e `ate` (ISO) · `naoConfirmados=1` · `limite` (até 200). Mais recentes primeiro. Para sincronizar, prefira `/eventos`.

### `POST /pedidos/{numero}/confirmar`
```json
{ "codigoExterno": "VENDA-88213" }
```
Marca que o seu sistema recebeu o pedido. **Pode repetir**: a segunda chamada devolve `"jaConfirmado": true`. Confirmar o mesmo pedido com **outro** código devolve `409`, para não gerar pedido duplicado no PDV.

### `POST /pedidos/{numero}/status`
```json
{ "status": "preparo" }
{ "status": "saiu", "entregadorId": 3 }
{ "status": "cancelado", "motivo": "Item em falta" }
```
Status e passos permitidos (o cliente recebe cada mudança no WhatsApp e na tela de acompanhamento):

| De | Para |
|---|---|
| `novo` | `preparo`, `cancelado` |
| `preparo` | `saiu` (entrega), `pronto` (retirada), `cancelado` |
| `saiu`, `pronto` | `entregue` |
| `entregue`, `cancelado` | (encerrado) |

## 5. Cardápio

### `GET /cardapio`
Categorias, itens (com `id`, `codigo`, `preco` ou `tamanhos`, `disponivel`, `grupos`, `grade` de cor e tamanho com estoque) e grupos de adicionais.

### `PATCH /cardapio/itens/{id}`
`{id}` pode ser o id do 2Kclick ou o `codigo` do PDV.
```json
{ "disponivel": false }
{ "preco": 1290 }
{ "tamanhos": [ { "nome": "Grande (8 fatias)", "preco": 5690 } ] }
```
Também aceita `{ "codigo": "101" }` para gravar o código do PDV no item (vínculo). Código repetido em outro item devolve `409`.
Antes de mudar preço, o 2Kclick guarda uma cópia do cardápio no histórico (o lojista pode voltar).

### `PATCH /cardapio/itens` (vários de uma vez)
```json
{ "itens": [ { "codigo": "101", "preco": 1990, "disponivel": true }, { "codigo": "102", "disponivel": false } ], "ignorarNaoEncontrados": true }
```
Para reajuste ou estoque feito no PDV: até 1000 itens, tudo ou nada, uma só cópia no histórico. Com `ignorarNaoEncontrados`, códigos que não existem no cardápio voltam em `naoEncontrados` em vez de dar erro.

### `GET /loja`
Dados da loja da chave, se está aberta, link da vitrine e as permissões da chave.

## 6. Webhooks (aviso na hora)

Cadastrados em **Painel › Integrações › Webhooks**. Só HTTPS, porta 443 ou 8443, e nunca endereço interno (rede privada, localhost). O 2Kclick faz `POST` no seu endereço com:

```
Content-Type: application/json
X-2Kclick-Evento: pedido.criado
X-2Kclick-Entrega: ent_481
X-2Kclick-Timestamp: 1764421331
X-2Kclick-Assinatura: v1=5f2b...e9
```
```json
{ "id": "ent_481", "evento": "pedido.criado", "criado": "2026-11-29T13:02:11.300Z",
  "loja": { "id": 1, "slug": "bella-massa", "nome": "Pizzaria Bella Massa" }, "pedido": { "...": "mesmo formato do GET /pedidos/{numero}" } }
```

Eventos: `pedido.criado`, `pedido.status`, `pedido.cancelado`, `pedido.atualizado` (motoboy), `pedido.avaliado` e `teste` (botão Testar).

Responda **2xx em até 10 segundos**. Qualquer outra resposta ou tempo esgotado: nova tentativa em 1, 2, 4, 8 e 16 minutos (6 tentativas no total). O 2Kclick não segue redirecionamento. O painel mostra cada envio e tem o botão Reenviar.

Use o `id` (`ent_...`) para ignorar entrega repetida. O webhook é um aviso: o caminho seguro continua sendo `/eventos` com cursor.

### Conferir a assinatura
A assinatura é HMAC-SHA256, com o **segredo do webhook** (`whsec_...`, mostrado uma vez ao salvar), sobre o texto `TIMESTAMP.CORPO` (o corpo exatamente como chegou). Recuse se a assinatura não bater ou se o timestamp tiver mais de 5 minutos.

Node.js:
```js
const crypto = require('crypto');
function valido(corpoBruto, ts, assinatura, segredo) {
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const esperado = 'v1=' + crypto.createHmac('sha256', segredo).update(`${ts}.${corpoBruto}`).digest('hex');
  return assinatura.length === esperado.length && crypto.timingSafeEqual(Buffer.from(assinatura), Buffer.from(esperado));
}
```

Java:
```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(segredo.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
byte[] h = mac.doFinal((timestamp + "." + corpoBruto).getBytes(StandardCharsets.UTF_8));
String esperado = "v1=" + HexFormat.of().formatHex(h);
boolean ok = MessageDigest.isEqual(esperado.getBytes(), assinaturaRecebida.getBytes())
          && Math.abs(Instant.now().getEpochSecond() - Long.parseLong(timestamp)) <= 300;
```

C#:
```csharp
using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(segredo));
var esperado = "v1=" + Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes($"{timestamp}.{corpoBruto}"))).ToLowerInvariant();
var ok = CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(esperado), Encoding.UTF8.GetBytes(assinaturaRecebida));
```

## 7. Exemplo rápido (curl)

```
curl -H "Authorization: Bearer kc_..." "https://SEU-DOMINIO/api/v1/eventos?desde=0"
curl -X POST -H "Authorization: Bearer kc_..." -H "Content-Type: application/json" \
     -d '{"codigoExterno":"VENDA-88213"}' https://SEU-DOMINIO/api/v1/pedidos/1043/confirmar
curl -X POST -H "Authorization: Bearer kc_..." -H "Content-Type: application/json" \
     -d '{"status":"preparo"}' https://SEU-DOMINIO/api/v1/pedidos/1043/status
```

## 8. Boas práticas de segurança
- Guarde a chave e o segredo do webhook fora do código (variável de ambiente ou cofre). Nunca coloque a chave em aplicativo de celular ou página web.
- Crie uma chave por sistema, só com as permissões que ele usa, e limite por IP quando o IP for fixo.
- Se a chave vazar, revogue no painel e crie outra.
- Sempre confira a assinatura do webhook antes de usar o conteúdo.
