#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
VERSION="$(tr -d ' \r\n' < "$HERE/VERSION")"
ADMIN_CID="${ADMIN_CONTAINER:-piloto_apoio_admin}"
BACKEND_CID="${BACKEND_CONTAINER:-piloto_apoio_backend}"
INDEX="$(mktemp)"
trap 'rm -f "$INDEX"' EXIT

docker cp "$ADMIN_CID:/usr/share/nginx/html/index.html" "$INDEX"

fail() { echo "FALHA: $*" >&2; exit 1; }

grep -q "escala-stable:${VERSION}" "$INDEX" || fail "marcador escala-stable ausente no index.html"
grep -q "voos-planejamento.js?v=${VERSION//./}" "$INDEX" || fail "voos-planejamento.js ausente"
grep -q "ff-display-v${VERSION//./}.js" "$INDEX" || fail "ff-display ausente"
grep -q "folga-4.js?v=${VERSION//./}" "$INDEX" || fail "folga-4.js ausente"
grep -q "apao-alertas.js?v=${VERSION//./}" "$INDEX" || fail "apao-alertas.js ausente"
grep -q "editar-funcionario.js?v=${VERSION//./}" "$INDEX" || fail "editar-funcionario.js ausente"
grep -q "layout-tabelas.js?v=${VERSION//./}" "$INDEX" || fail "layout-tabelas.js ausente"
grep -q "licencas-admin.js?v=${VERSION//./}" "$INDEX" || fail "licencas-admin.js ausente"

for src in \
  "editar-funcionario.js?v=${VERSION//./}" \
  "layout-tabelas.js?v=${VERSION//./}" \
  "licencas-admin.js?v=${VERSION//./}" \
  "apao-alertas.js?v=${VERSION//./}" \
  "folga-4.js?v=${VERSION//./}" \
  "ff-display-v${VERSION//./}.js" \
  "voos-planejamento.js?v=${VERSION//./}"
do
  curl -fsS "http://127.0.0.1:8080/${src}" >/dev/null || fail "HTTP 8080 não serviu $src"
done

curl -fsS http://127.0.0.1:3333/health >/dev/null || fail "backend /health"

docker exec "$BACKEND_CID" grep -q 'app.get("/flight-planning"' /app/dist/interfaces/http/routes/index.js \
  || fail "rota /flight-planning ausente"
docker exec "$BACKEND_CID" grep -q '"FF"' /app/dist/interfaces/http/dto/manual-schedule-edit.dto.js \
  || fail "DTO sem FF"
docker exec "$BACKEND_CID" grep -q '"ADM"' /app/dist/interfaces/http/dto/manual-schedule-edit.dto.js \
  || fail "DTO perdeu ADM — overlay substituiu o arquivo da produção"
docker exec "$BACKEND_CID" grep -q '"FCF"' /app/dist/interfaces/http/dto/manual-schedule-edit.dto.js \
  || fail "DTO perdeu FCF — overlay substituiu o arquivo da produção"

code_fp="$(curl -sS -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer x' http://127.0.0.1:3333/flight-planning || true)"
code_portal="$(curl -sS -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer x' http://127.0.0.1:3333/portal/flight-planning || true)"
[ "$code_fp" = "401" ] || fail "/flight-planning deveria ser 401, foi $code_fp"
[ "$code_portal" = "401" ] || fail "/portal/flight-planning deveria ser 401, foi $code_portal"

echo "verify ok: estável ${VERSION}"
