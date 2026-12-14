#!/bin/bash
# Cole no Terminal do painel Hostinger (VPS → Terminal) se SSH do PC falhar.
set -e

echo "==> Instalando/ativando SSH..."
apt-get update
apt-get install -y openssh-server ufw
systemctl enable ssh
systemctl start ssh
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
echo "y" | ufw enable || true
systemctl status ssh --no-pager | head -5
echo ""
echo "SSH ativo. No PC, teste: ssh root@SEU_IP"
echo "Depois rode: .\\scripts\\deploy.ps1 -InitVps"
