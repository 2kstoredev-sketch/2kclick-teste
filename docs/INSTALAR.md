# Instalar o 2Kclick numa VPS

O 2Kclick precisa de um servidor **sempre ligado** e com **disco que guarda os dados** (banco SQLite, fotos e backups).
Hospedagens gratuitas que "dormem" ou apagam o disco ao reiniciar (como o plano grátis do Render) não servem.

## Opções (pesquisa de novembro de 2026; preços mudam)
| Opção | Custo | Observação |
|---|---|---|
| Oracle Cloud Always Free (ARM) | grátis | Região São Paulo ou Vinhedo. Pede cartão só para conferir a identidade. Às vezes falta máquina ARM na região: tente de novo em outro horário. Oracle reduziu o limite grátis em 2026; ainda sobra muito para o 2Kclick. |
| Google Cloud e2-micro | grátis | Só nos EUA, 1 GB de memória. Funciona para teste, com atraso maior por estar longe. |
| Hostinger KVM 1 (São Paulo) | cerca de R$ 25 a R$ 28/mês no plano longo | 1 vCPU, 4 GB, 50 GB NVMe. A renovação sai mais cara que a promoção. Boa para produção. |
| Hostinger KVM 2 (São Paulo) | cerca de R$ 33 a R$ 35/mês no plano longo | 2 vCPU, 8 GB, 100 GB. Folga para muitas lojas. |

## Passo a passo
1. Crie a VPS com **Ubuntu 24.04** (ou 22.04). Na Oracle: Compute › Instances › Create, forma "Ampere A1" (Always Free), e libere as portas 80 e 443 na Security List da VCN.
2. No GitHub, crie um token só de leitura: Settings › Developer settings › Fine-grained tokens › Repository access: só **2kclick** › Permissions: **Contents: Read-only**.
3. Entre na VPS pelo terminal do painel do provedor (ou SSH) e rode:
   ```
   sudo -i
   curl -fsSL -H "Authorization: Bearer SEU_TOKEN" https://raw.githubusercontent.com/2kstoredev-sketch/2kclick/main/deploy/instalar.sh -o instalar.sh
   GIT_TOKEN=SEU_TOKEN EMAIL=seu@email.com.br bash instalar.sh
   ```
   Com domínio (já apontando para o IP da VPS), acrescente `DOMINIO=pedidos.seudominio.com.br` para sair com HTTPS.
4. No fim aparecem o endereço do painel, o usuário da revenda e a **senha provisória** (só nessa hora). Entre e troque a senha em Revenda › Conta.

Para atualizar depois, é o mesmo comando: baixa a versão nova e reinicia, sem apagar dados.

## Sem domínio
Funciona pelo IP em HTTP, bom para teste. O aviso do Windows no painel e o "Copiar" em alguns celulares só funcionam com HTTPS, então para usar com clientes de verdade use um domínio (pode ser um subdomínio de kinfor.com.br).
