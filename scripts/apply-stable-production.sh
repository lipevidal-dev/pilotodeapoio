#!/bin/sh
# Atalho: reaplica a camada estável na produção que já está rodando.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec bash "$ROOT/production/stable/apply.sh"
