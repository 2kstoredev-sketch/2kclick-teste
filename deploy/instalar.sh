#!/usr/bin/env bash
# 2Kclick — instalação completa numa VPS Ubuntu 22.04 ou 24.04 (Intel/AMD ou ARM, como a Oracle Cloud).
#
# Rodar como root (ou com sudo), uma vez:
#   GIT_TOKEN=github_pat_xxx EMAIL=voce@kinfor.com.br bash instalar.sh
# Com domínio (HTTPS grátis do Let's Encrypt; o domínio já precisa apontar para o IP da VPS):
#   GIT_TOKEN=github_pat_xxx EMAIL=voce@kinfor.com.br DOMINIO=pedidos.kinfor.com.br bash instalar.sh
#
# GIT_TOKEN: token do GitHub só de leitura do repositório 2kclick (Settings › Developer settings ›
#            Fine-grained tokens › Repository access: 2kclick › Contents: Read-only). Não fica gravado na VPS.
# EXEMPLOS=0 para não criar as lojas de exemplo.
# Rodar de novo atualiza o sistema (baixa a versão nova e reinicia), sem apagar dados.
set -euo pipefail

REPO="github.com/2kstoredev-sketch/2kclick.git"
PASTA=/opt/2kclick
USUARIO=kinfor
DOMINIO="${DOMINIO:-}"
EMAIL="${EMAIL:-}"
EXEMPLOS="${EXEMPLOS:-1}"

passo() { printf '\n\033[1;35m== %s\033[0m\n' "$1"; }
falha() { printf '\n\033[1;31mERRO: %s\033[0m\n' "$1" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || falha "Rode como root: sudo -i e depois o comando de novo."
[ -r /etc/os-release ] && . /etc/os-release
[ "${ID:-}" = "ubuntu" ] || falha "Este instalador é para Ubuntu 22.04 ou 24.04 (o sistema é ${PRETTY_NAME:-desconhecido})."
[[ "$EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || falha "Informe EMAIL=seu@email (vira o usuário da revenda e o contato do certificado HTTPS)."
if [ ! -d "$PASTA/.git" ] && [ -z "${GIT_TOKEN:-}" ]; then
  falha "Informe GIT_TOKEN=... (token do GitHub só de leitura do repositório 2kclick)."
fi

passo "1/8 Atualizando o Ubuntu e instalando o básico"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q curl git ca-certificates nginx unattended-upgrades
# Atualizações de segurança automáticas
echo 'APT::Periodic::Update-Package-Lists "1"; APT::Periodic::Unattended-Upgrade "1";' > /etc/apt/apt.conf.d/20auto-upgrades

passo "2/8 Node.js 22"
precisa_node=1
if command -v node >/dev/null; then
  v=$(node -p 'process.versions.node.split(".").map(Number).reduce((a,n,i)=>a+n*[1e6,1e3,1][i],0)')
  [ "$v" -ge 22013000 ] && precisa_node=0
fi
if [ "$precisa_node" = 1 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
node -v

passo "3/8 Usuário do sistema e código do 2Kclick"
id "$USUARIO" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$USUARIO"
git config --global --add safe.directory "$PASTA" 2>/dev/null || true
if [ -d "$PASTA/.git" ]; then
  if [ -n "${GIT_TOKEN:-}" ]; then
    git -C "$PASTA" pull -q "https://x-access-token:${GIT_TOKEN}@${REPO}" main
  else
    echo "Sem GIT_TOKEN: mantive o código que já estava instalado."
  fi
else
  git clone -q "https://x-access-token:${GIT_TOKEN}@${REPO}" "$PASTA"
  git -C "$PASTA" remote set-url origin "https://${REPO}"   # o token não fica gravado
fi
mkdir -p "$PASTA/dados/backups" "$PASTA/dados/fotos"
chown -R "$USUARIO:$USUARIO" "$PASTA"
chmod 750 "$PASTA/dados"

passo "4/8 Endereço do sistema"
IP=$(curl -fsS --max-time 8 https://api.ipify.org || hostname -I | awk '{print $1}')
if [ -n "$DOMINIO" ]; then URL="https://$DOMINIO"; HTTPS=1; else URL="http://$IP"; HTTPS=0; fi
echo "Endereço: $URL"

passo "5/8 Serviço 2Kclick (liga sozinho e reinicia se cair)"
cat > /etc/systemd/system/2kclick.service <<EOF
[Unit]
Description=2Kclick - catálogo e cardápio digital K'INFOR
After=network.target

[Service]
User=$USUARIO
WorkingDirectory=$PASTA
ExecStart=$(command -v node) servidor/servidor.js
Environment=PORTA=3000
Environment=HOST=127.0.0.1
Environment=BANCO=$PASTA/dados/2kclick.db
Environment=BACKUP_HORAS=12,23
Environment=HTTPS=$HTTPS
Environment=PROXY=1
Environment=NODE_NO_WARNINGS=1
Environment=URL_PUBLICA=$URL
EnvironmentFile=-/etc/2kclick.env
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
# WhatsApp oficial (WA_TOKEN, WA_TELEFONE_ID) vai em /etc/2kclick.env, fora do código. Ver docs/WHATSAPP.md
[ -f /etc/2kclick.env ] || { printf '# WA_TOKEN=\n# WA_TELEFONE_ID=\n' > /etc/2kclick.env; chmod 600 /etc/2kclick.env; }

primeira=0
[ -f "$PASTA/dados/2kclick.db" ] || primeira=1
SENHA_INFO=""
if [ "$primeira" = 1 ]; then
  SENHA_INFO=$(sudo -u "$USUARIO" env BANCO="$PASTA/dados/2kclick.db" NODE_NO_WARNINGS=1 node "$PASTA/servidor/admin.js" "$EMAIL" "Revenda K'INFOR")
  [ "$EXEMPLOS" = 1 ] && sudo -u "$USUARIO" env BANCO="$PASTA/dados/2kclick.db" NODE_NO_WARNINGS=1 node "$PASTA/servidor/semear.js" >/dev/null
fi
systemctl daemon-reload
systemctl enable -q 2kclick
systemctl restart 2kclick

passo "6/8 Nginx na frente do sistema"
sed "s/server_name 2kclick.com.br www.2kclick.com.br;/server_name ${DOMINIO:-_};/" "$PASTA/deploy/nginx-2kclick.conf" > /etc/nginx/sites-available/2kclick
ln -sf /etc/nginx/sites-available/2kclick /etc/nginx/sites-enabled/2kclick
rm -f /etc/nginx/sites-enabled/default
nginx -t -q
systemctl reload nginx

passo "7/8 Firewall (só SSH, HTTP e HTTPS)"
if [ -f /etc/iptables/rules.v4 ] && grep -q "REJECT" /etc/iptables/rules.v4; then
  # Imagens Ubuntu da Oracle Cloud usam iptables próprio: libera 80 e 443 antes da regra que bloqueia.
  for porta in 80 443; do
    iptables -C INPUT -p tcp --dport $porta -m state --state NEW -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport $porta -m state --state NEW -j ACCEPT
  done
  netfilter-persistent save >/dev/null 2>&1 || iptables-save > /etc/iptables/rules.v4
  echo "Oracle Cloud: lembre de liberar as portas 80 e 443 também na Security List da VCN (painel da Oracle)."
else
  apt-get install -y -q ufw
  ufw allow OpenSSH >/dev/null
  ufw allow 'Nginx Full' >/dev/null
  ufw --force enable >/dev/null
fi

passo "8/8 HTTPS"
if [ -n "$DOMINIO" ]; then
  apt-get install -y -q certbot python3-certbot-nginx
  certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos -m "$EMAIL" --redirect || \
    echo "O certificado não saiu. Confira se o domínio $DOMINIO aponta para $IP e rode: certbot --nginx -d $DOMINIO"
else
  echo "Sem domínio: o sistema fica em HTTP pelo IP (bom para teste). Com domínio, rode de novo com DOMINIO=..."
fi

sleep 2
if curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:3000/; then ESTADO="no ar"; else ESTADO="NÃO respondeu (veja: journalctl -u 2kclick -n 50)"; fi

printf '\n\033[1;32m2Kclick %s\033[0m\n' "$ESTADO"
echo "Painel da revenda:  $URL/revenda"
echo "Entrar:             $URL/entrar"
[ "$EXEMPLOS" = 1 ] && [ "$primeira" = 1 ] && echo "Loja de exemplo:    $URL/loja/bella-massa"
if [ -n "$SENHA_INFO" ]; then
  echo
  echo "$SENHA_INFO"
  echo "Anote a senha agora: ela aparece só esta vez. Troque em Revenda › Conta depois de entrar."
fi
echo
echo "Comandos úteis:"
echo "  systemctl status 2kclick          # situação do serviço"
echo "  journalctl -u 2kclick -f          # registro ao vivo"
echo "  ls $PASTA/dados/backups           # backups (12h e 23h)"
echo "  Atualizar: GIT_TOKEN=... EMAIL=$EMAIL ${DOMINIO:+DOMINIO=$DOMINIO }bash $PASTA/deploy/instalar.sh"
