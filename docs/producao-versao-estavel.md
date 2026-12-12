# Versão estável de produção — 2026.12.12

A produção (https://pcoordenador.com.br, VPS `/opt/pilotodeapoiov2`) é mais rica que o git. A camada em `production/stable/` congela o conjunto que estava no ar em 12/12/2026 (BRT) e **reaplica** overlays depois de qualquer `compose up`.

## Imagens

| Serviço | ID | Tag |
|---------|----|-----|
| backend | `f36742ae21b1` (9/12/2026 11:15 BRT) | `piloto_apoio_backend:stable-20261212` |
| admin | `503a3a66bbeb` (9/12/2026 11:15 BRT) | `piloto_apoio_admin:stable-20261212` |

## Overlays obrigatórios

Voos Planejamento, Folga 4, Folga Feriado, alertas APAO, editar funcionário, layout de tabelas, licencasadmin, rotas `/flight-planning`.

## Comandos

```sh
# no VPS
bash production/stable/apply.sh
bash production/stable/verify.sh
```

Deploy padrão **não** faz `docker compose build`. Rebuild só com `FORCE_REBUILD=1`.
