#!/usr/bin/env bash
# Reaplica a camada estável na produção que JÁ está rodando.
# NÃO reconstrói imagens. NÃO troca require-auth. NÃO apaga o banco.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
VERSION="$(tr -d ' \r\n' < "$HERE/VERSION")"
ADMIN_CID="${ADMIN_CONTAINER:-piloto_apoio_admin}"
BACKEND_CID="${BACKEND_CONTAINER:-piloto_apoio_backend}"
BACKUP_DIR="$ROOT/hotpatch-backup/stable-$VERSION"
WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

mkdir -p "$BACKUP_DIR"
cd "$ROOT"

if ! docker ps --format '{{.Names}}' | grep -qx "$ADMIN_CID"; then
  echo "Container admin parado; subindo a imagem já existente (sem rebuild)."
  docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --no-build admin
fi

echo "==> Tag das imagens atuais como stable-$VERSION"
BACKEND_ID="$(docker inspect --format='{{.Image}}' "$BACKEND_CID" 2>/dev/null || true)"
ADMIN_ID="$(docker inspect --format='{{.Image}}' "$ADMIN_CID" 2>/dev/null || true)"
if [ -n "$BACKEND_ID" ]; then
  docker tag "$BACKEND_ID" "piloto_apoio_backend:stable-${VERSION//./}"
  docker tag "$BACKEND_ID" "piloto_apoio_backend:stable-current"
fi
if [ -n "$ADMIN_ID" ]; then
  docker tag "$ADMIN_ID" "piloto_apoio_admin:stable-${VERSION//./}"
  docker tag "$ADMIN_ID" "piloto_apoio_admin:stable-current"
fi

echo "==> Frontend overlays"
docker cp "$ADMIN_CID:/usr/share/nginx/html/index.html" "$WORKDIR/index.html"
cp -a "$WORKDIR/index.html" "$BACKUP_DIR/index.html"
python3 "$HERE/patch-index.py" "$WORKDIR/index.html" "$HERE/manifest.json"

docker cp "$HERE/files/editar-funcionario.js" "$ADMIN_CID:/usr/share/nginx/html/editar-funcionario.js"
docker cp "$HERE/files/layout-tabelas.js" "$ADMIN_CID:/usr/share/nginx/html/layout-tabelas.js"
docker cp "$HERE/files/licencas-admin.js" "$ADMIN_CID:/usr/share/nginx/html/licencas-admin.js"
docker cp "$HERE/files/apao-alertas.js" "$ADMIN_CID:/usr/share/nginx/html/apao-alertas.js"
docker cp "$HERE/files/folga-4.js" "$ADMIN_CID:/usr/share/nginx/html/folga-4.js"
docker cp "$HERE/files/folga-feriado.js" "$ADMIN_CID:/usr/share/nginx/html/ff-display-v${VERSION//./}.js"
docker cp "$HERE/files/voos-planejamento.js" "$ADMIN_CID:/usr/share/nginx/html/voos-planejamento-v14.js"
docker cp "$HERE/files/voos-planejamento.js" "$ADMIN_CID:/usr/share/nginx/html/voos-planejamento.js"
docker cp "$WORKDIR/index.html" "$ADMIN_CID:/usr/share/nginx/html/index.html"

echo "==> nginx: overlays sem cache imutável"
docker cp "$ADMIN_CID:/etc/nginx/conf.d/default.conf" "$WORKDIR/default.conf"
cp -a "$WORKDIR/default.conf" "$BACKUP_DIR/nginx-default.conf"
python3 "$HERE/patch-nginx.py" "$WORKDIR/default.conf"
docker cp "$WORKDIR/default.conf" "$ADMIN_CID:/etc/nginx/conf.d/default.conf"
docker exec "$ADMIN_CID" nginx -t
docker exec "$ADMIN_CID" nginx -s reload

echo "==> Backend overlays (cirúrgico)"
NEED_RESTART=0
if docker ps --format '{{.Names}}' | grep -qx "$BACKEND_CID"; then
  docker exec "$BACKEND_CID" mkdir -p \
    /app/dist/domain/flight-planning \
    /app/dist/application/use-cases \
    /app/dist/interfaces/http/controllers \
    /app/dist/interfaces/http/dto \
    /app/dist/domain/schedule

  docker cp "$HERE/backend-overlay/flight-planning-email.js" \
    "$BACKEND_CID:/app/dist/domain/flight-planning/flight-planning-email.js"
  docker cp "$HERE/backend-overlay/flight-planning-period.js" \
    "$BACKEND_CID:/app/dist/domain/flight-planning/flight-planning-period.js"
  docker cp "$HERE/backend-overlay/flight-planning-roster.js" \
    "$BACKEND_CID:/app/dist/domain/flight-planning/flight-planning-roster.js"
  docker cp "$HERE/backend-overlay/flight-planning.use-case.js" \
    "$BACKEND_CID:/app/dist/application/use-cases/flight-planning.use-case.js"
  docker cp "$HERE/backend-overlay/flight-planning.controller.js" \
    "$BACKEND_CID:/app/dist/interfaces/http/controllers/flight-planning.controller.js"

  docker cp "$BACKEND_CID:/app/dist/interfaces/http/routes/index.js" "$WORKDIR/routes.index.js"
  cp -a "$WORKDIR/routes.index.js" "$BACKUP_DIR/routes.index.js"
  python3 "$HERE/patch-backend-routes.py" "$WORKDIR/routes.index.js"
  docker cp "$WORKDIR/routes.index.js" "$BACKEND_CID:/app/dist/interfaces/http/routes/index.js"

  docker cp "$BACKEND_CID:/app/dist/interfaces/http/dto/manual-schedule-edit.dto.js" "$WORKDIR/dto.js"
  cp -a "$WORKDIR/dto.js" "$BACKUP_DIR/manual-schedule-edit.dto.js"
  python3 "$HERE/patch-backend-dto.py" "$WORKDIR/dto.js"
  docker cp "$WORKDIR/dto.js" "$BACKEND_CID:/app/dist/interfaces/http/dto/manual-schedule-edit.dto.js"

  docker cp "$BACKEND_CID:/app/dist/domain/schedule/manual-edit-types.js" "$WORKDIR/types.js"
  cp -a "$WORKDIR/types.js" "$BACKUP_DIR/manual-edit-types.js"
  python3 "$HERE/patch-backend-types.py" "$WORKDIR/types.js"
  docker cp "$WORKDIR/types.js" "$BACKEND_CID:/app/dist/domain/schedule/manual-edit-types.js"

  docker cp "$BACKEND_CID:/app/dist/application/use-cases/manual-schedule-edit.use-case.js" "$WORKDIR/usecase.js"
  python3 "$HERE/patch-backend-usecase.py" "$WORKDIR/usecase.js"
  docker cp "$WORKDIR/usecase.js" "$BACKEND_CID:/app/dist/application/use-cases/manual-schedule-edit.use-case.js"

  docker exec "$BACKEND_CID" node --check /app/dist/application/use-cases/flight-planning.use-case.js
  docker exec "$BACKEND_CID" node --check /app/dist/interfaces/http/controllers/flight-planning.controller.js
  docker exec "$BACKEND_CID" node --check /app/dist/interfaces/http/routes/index.js
  docker exec "$BACKEND_CID" node --check /app/dist/interfaces/http/dto/manual-schedule-edit.dto.js
  docker exec "$BACKEND_CID" node --check /app/dist/domain/schedule/manual-edit-types.js
  docker exec "$BACKEND_CID" node --check /app/dist/application/use-cases/manual-schedule-edit.use-case.js
  NEED_RESTART=1
fi

if [ "$NEED_RESTART" = "1" ]; then
  echo "Reiniciando backend (migrate+seed)..."
  docker restart "$BACKEND_CID" >/dev/null
  ok=0
  for i in $(seq 1 90); do
    if curl -fsS -m 3 http://127.0.0.1:3333/health >/dev/null 2>&1; then
      echo "Backend saudável (tentativa $i)."
      ok=1
      break
    fi
    sleep 2
  done
  if [ "$ok" != "1" ]; then
    echo "ERRO: backend não respondeu /health após o overlay." >&2
    exit 1
  fi
fi

bash "$HERE/verify.sh"
echo "Camada estável $VERSION aplicada."
