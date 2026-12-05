# Segurança do 2Kclick

Revisão feita na versão 0.9.0. O que o sistema já faz e o que fica para a instalação.

## No sistema
- **Senhas** com scrypt e sal; senha provisória para o lojista; troca de senha derruba as outras sessões.
- **Sessão** em cookie HttpOnly, SameSite=Lax e Secure (com HTTPS). No banco fica só o hash do token: um backup vazado não dá acesso.
- **Login** com limite de 8 erros por e-mail e IP e 40 tentativas por IP a cada 15 minutos.
- **Permissões**: o lojista só enxerga a própria loja; pedidos, motoboys e fotos são sempre conferidos pela loja da sessão. Área da revenda só para usuário revenda.
- **Rotas públicas com limite por IP**: pedidos (12 a cada 10 min), cupons (20), consulta de fidelidade (30), avaliações (10).
- **Preço sempre calculado no servidor**; estoque, cupom, frete grátis, fidelidade, troco e agendamento conferidos de novo no servidor.
- **CSRF**: toda escrita exige JSON (formulário de outro site não consegue enviar) e o cookie é SameSite=Lax.
- **XSS**: todo texto vindo de usuário é escapado nas telas; Content-Security-Policy sem script embutido; prévia do link (Open Graph) com escape.
- **Cabeçalhos**: X-Content-Type-Options, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy e HSTS com HTTPS.
- **Fotos**: tipo conferido pelos primeiros bytes (JPEG, PNG, WebP), tamanho máximo, nome gerado pelo sistema, servidas com tipo fixo.
- **Planilha CSV**: texto que começa com = + - @ entra com apóstrofo (não vira fórmula no Excel).
- **Backups** 2 vezes ao dia, conferidos depois de gerados; download só pela revenda.
- **Erros** registrados com código para copiar; dados do cliente (CPF, telefone) não aparecem na tela pública do pedido.

- **API de integração**: chave por loja mostrada uma vez (no banco só o hash SHA-256), permissões por chave, IPs permitidos, revogação, 120 chamadas por minuto. Webhooks só em HTTPS, assinados com HMAC-SHA256 e carimbo de tempo, sem seguir redirecionamento e nunca para endereço interno (localhost, rede privada, metadados da nuvem), conferido de novo a cada envio. Ver `docs/API.md`.

## Na instalação (VPS)
- Rodar com `PROXY=1` atrás do Nginx (`deploy/nginx-2kclick.conf`, que também limita requisições) e `HTTPS=1` com certificado Let's Encrypt.
- Usuário próprio sem senha de root (`deploy/2kclick.service`), firewall liberando só 22, 80 e 443, login SSH só por chave, atualizações automáticas de segurança.
- Copiar a pasta de backups para fora da VPS (outro servidor ou nuvem) pelo menos uma vez por dia.
