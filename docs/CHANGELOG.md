# Changelog — Escala Piloto de Apoio v2

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).

## [2026.12.12] — 2026-12-12

Congelamento da produção em https://pcoordenador.com.br.

### Adicionado

- Camada estável em `production/stable/` (manifesto, apply, verify)
- Reaplica automática após deploy/rollback: Voos Planejamento, F4, FF, alertas APAO, editar funcionário, tabelas, licencasadmin, rotas `/flight-planning`
- Tags Docker `piloto_apoio_*:stable-20261212`

### Alterado

- Deploy remoto **não reconstrói** imagens por padrão (`FORCE_REBUILD=1` para exceção)

## [1.0.0] — 2026-06-30

Release principal de backup — motor NEXT, admin operacional e escala visual.

### Adicionado

- Turnos em instrução (TI6–TI9) no cadastro e na grade (cor amarela, legenda)
- Exclusão de folga pedida na escala (Shift+clique, confirmação forçada)
- Folga social visual em sábado+domingo (qualquer tipo de folga, cor verde)
- Blocos mínimos de 3 dias consecutivos para T6/T7 no motor NEXT
- Hover detalhado nas células da grade, legenda completa de turnos
- Identidade visual admin (logos, favicon, tema GOL)

### Alterado

- Motor NEXT: cobertura T6/T7 prioriza blocos antes de turnos isolados
- Agrupamento configurável de turnos com piso mínimo de 3 dias (T6/T7)
- Cores das alocações restauradas na grade

### Técnico

- Migration `employee_in_instruction`
- Tag Git: `v1.0.0` / `backup-principal-2026-06-30`
- Branch: `clean-motor-reset`
