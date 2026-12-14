#!/bin/sh
# Corrige migration instruction_period travada em produção (P3009).
set -e

cd /opt/pilotodeapoiov2
COMPOSE="docker compose --env-file .env.prod -f docker-compose.prod.yml"

echo "==> Estado atual da migration..."
$COMPOSE exec -T db psql -U piloto -d piloto_apoio_v2 -c \
  "SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations WHERE migration_name = '20250703160000_employee_instruction_period';"

echo "==> Aplicando colunas manualmente (se ainda não existirem)..."
$COMPOSE exec -T db psql -U piloto -d piloto_apoio_v2 -c \
  "ALTER TABLE \"Employee\" ADD COLUMN IF NOT EXISTS \"instruction_start_date\" DATE, ADD COLUMN IF NOT EXISTS \"instruction_end_date\" DATE;"

echo "==> Marcando migration como aplicada..."
$COMPOSE run --rm --no-deps --entrypoint npx backend \
  prisma migrate resolve --applied 20250703160000_employee_instruction_period

echo "==> Reiniciando backend..."
$COMPOSE up -d backend

sleep 5
echo "==> Status dos containers:"
$COMPOSE ps -a

echo "==> Health local:"
curl -sf http://127.0.0.1:3333/health && echo "" || echo "FALHOU"

echo "==> Concluído."
