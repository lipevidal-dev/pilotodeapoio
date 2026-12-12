# Camada estável de produção — 2026.12.12

A produção em https://pcoordenador.com.br **não é o git**. A imagem Docker de 9/12/2026 (BRT) tem cadastros, ADM, FCF e notas que este repositório ainda não espelha por completo. Menus e cartões extras entram por overlays no nginx.

Rebuild de `admin`/`backend` a partir de uma branch incompleta apaga:

- menu Voos Planejamento (admin, colaborador, mobile)
- Folga 4 (F4) e Folga Feriado (FF)
- alertas de descanso APAO
- layout do diálogo de funcionário, tabelas e login `licencasadmin`
- rotas `/flight-planning` no backend

## Como publicar mudança pontual

No VPS (`/opt/pilotodeapoiov2`):

```sh
bash production/stable/apply.sh
```

Não use `docker compose build` por padrão.

## Rebuild (só se o git tiver o mesmo conjunto da produção)

```sh
FORCE_REBUILD=1 sh scripts/deploy-remote.sh /tmp/pacote.tgz
```

O deploy remoto **sempre** reaplica esta camada depois do `up`.

## Imagens congeladas

- backend `f36742ae21b1` → `piloto_apoio_backend:stable-20261212`
- admin `503a3a66bbeb` → `piloto_apoio_admin:stable-20261212`

Lista canônica: `manifest.json`.
