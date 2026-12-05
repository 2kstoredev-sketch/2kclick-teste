# 2Kclick — catálogo e cardápio digital K'INFOR

Loja online própria para restaurantes, pizzarias, hamburguerias, espetarias, açaiterias, marmitarias, lojas de roupas e varejo. Pedido direto no painel e no WhatsApp, **sem comissão por venda**, com painel da revenda para a K'INFOR administrar todas as lojas dos clientes.

Autor: Gleison Forte · K'INFOR SISTEMA PDV · www.kinfor.com.br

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
