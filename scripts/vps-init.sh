#!/bin/bash
set -e

DEPLOY_PATH="${DEPLOY_PATH:-/opt/pilotodeapoiov2}"
APP_DOMAIN="${APP_DOMAIN:-pcoordenador.com.br}"

echo "==> Instalando Docker, Nginx e Certbot..."
apt-get update
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
apt-get install -y docker-compose-plugin nginx certbot python3-certbot-nginx ufw openssl

echo "==> Firewall (SSH + HTTP + HTTPS)..."
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
echo "y" | ufw enable || true

mkdir -p "$DEPLOY_PATH"

if [ ! -f "$DEPLOY_PATH/.env.prod" ]; then
  echo "==> Criando $DEPLOY_PATH/.env.prod (edite as senhas depois)..."
  cat > "$DEPLOY_PATH/.env.prod" <<EOF
APP_DOMAIN=${APP_DOMAIN}
POSTGRES_PASSWORD=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 32)
EOF
  echo "    Senhas geradas automaticamente em .env.prod"
fi

NGINX_SITE="/etc/nginx/sites-available/pcoordenador"
sed "s/APP_DOMAIN/${APP_DOMAIN}/g" "$DEPLOY_PATH/infra/nginx/production-site.conf" > "$NGINX_SITE"
ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/pcoordenador
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "==> Solicitando certificado HTTPS (Certbot)..."
certbot --nginx -d "$APP_DOMAIN" -d "www.$APP_DOMAIN" --non-interactive --agree-tos -m "admin@${APP_DOMAIN}" || {
  echo "AVISO: Certbot falhou (DNS ainda propagando?). Rode depois:"
  echo "  certbot --nginx -d ${APP_DOMAIN} -d www.${APP_DOMAIN}"
}

echo ""
echo "VPS pronto. No seu PC, configure .env.deploy e rode:"
echo "  .\\scripts\\deploy.ps1"
