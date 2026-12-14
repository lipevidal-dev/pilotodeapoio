# AUDITORIA DE PATRIMÔNIO — V1

**Sistema:** Piloto de Apoio V2 (PCoordenador)
**Data da auditoria:** 21/07/2026
**Escopo:** somente leitura — nenhum arquivo de código, banco, dependência ou configuração foi alterado.
**Branch analisada:** `clean-motor-reset` (working tree com 427 mudanças não commitadas — ver §9).

**Legenda de confiabilidade usada em todo o documento:**

- **[FATO]** — verificado diretamente em arquivo, com caminho citado.
- **[INFERÊNCIA]** — dedução razoável a partir de fatos observados.
- **[HIPÓTESE]** — possibilidade não confirmada; exige investigação.

---

## 1. Resumo executivo

**O que é o sistema.** Uma aplicação web que gera, edita e publica escalas mensais de trabalho para uma equipe de pilotos de apoio de aviação (perfis "PAO" e "APAO"). Tem um painel administrativo completo (geração automática da escala, edição manual, cadastros de férias/folgas/voos, configuração do motor) e um portal para o colaborador ver sua escala e pedir folgas, férias e voos.

**Nível de maturidade.** Intermediário-bom para um produto de cliente único. Os pontos fortes são reais: arquitetura em camadas bem separada no backend, motor de geração testado (53 arquivos de teste no backend + 31 no frontend), Docker de desenvolvimento e produção, deploy documentado com Nginx/TLS, e um portal do colaborador funcional. Os pontos fracos também são reais: segurança de autenticação abaixo do padrão de mercado (senha com hash fraco, token caseiro, maioria das rotas sem proteção), nenhum suporte a mais de uma empresa no mesmo banco, uma pasta grande de código legado ainda parcialmente em uso, e um volume grande de trabalho não commitado no Git.

**É uma boa base para o novo cliente (simulador Boeing)?** Sim, como *base de conhecimento e de componentes* — não como sistema para "ligar e usar". A estrutura (backend Fastify + Prisma + Postgres, frontend Angular + PrimeNG, portal, cadastros, fluxo gerar→editar→publicar) é diretamente aproveitável. Porém as regras de negócio (turnos T6–T9, blocos T8/T8/ND, FANI, FCF, metas de PAO) estão escritas "dentro" do código em todas as camadas, e não como configuração. Um cliente de simulador terá turnos, cargos e regras diferentes.

**Principais riscos (resumo):**

1. **Segurança de autenticação** — hash de senha SHA-256 sem salt, token HMAC caseiro, rotas CRUD sem verificação de login (§8).
2. **Single-tenant estrutural** — restrições únicas no banco (ex.: uma única escala por ano/mês no banco inteiro) impedem dois clientes na mesma instância (§7).
3. **Regras específicas espalhadas** — PAO/APAO/T6–T9/FANI/FCF aparecem em ~66 arquivos do frontend e nas 4 camadas do backend (§5, §9).
4. **Legado ativo** — a pasta `_legacy` (55 arquivos) não é código morto: a geração APAO e a geração de voos de produção dependem dela (§5).
5. **Higiene de versionamento** — 427 mudanças não commitadas, incluindo a deleção do sistema Python antigo e arquivos `.db` ainda rastreados (§9).

**Conclusão preliminar:** **extrair, não clonar nem reconstruir do zero.** O patrimônio real é (a) a arquitetura e infraestrutura, (b) o esqueleto funcional (cadastros, portal, publicação, edição manual) e (c) o *conhecimento de domínio* de escalas embutido no motor. A recomendação preliminar detalhada está em §10 — sujeita a revisão após o levantamento de requisitos do cliente.

---

## 2. Arquitetura atual

### 2.1 Aplicações existentes

**[FATO]** O repositório contém duas aplicações e infraestrutura:

| Aplicação | Caminho | Stack |
|---|---|---|
| API backend | `backend/` | Fastify 5 + TypeScript (ESM) + Prisma 6 + PostgreSQL 16 |
| Frontend (admin **e** portal do colaborador) | `frontend-admin/` | Angular 19 (standalone components + signals) + PrimeNG 19 + chart.js |
| Infra | `infra/nginx/`, `scripts/`, `docker-compose.yml`, `docker-compose.prod.yml` | Nginx, Certbot, Docker Compose |

**[FATO]** Não existe um segundo frontend nem app mobile no disco. O portal do colaborador vive dentro do `frontend-admin` (rotas `/portal/*`, layout `frontend-admin/src/app/components/employee-layout/`, guard próprio). O `README.md` da raiz ainda cita `frontend-cliente/` e `mobile/` que não existem — documentação desatualizada.

**[FATO]** Existia um sistema anterior em Python/Streamlit (v1): 62 arquivos `.py` aparecem como deleções pendentes no `git status` (`app.py`, `_archive/`, etc.) e hoje há 0 arquivos `.py` no disco. **[INFERÊNCIA]** O projeto atual é a reescrita TypeScript desse legado (confirmado por `docs/regras-extraidas-v1.md`, que documenta as regras extraídas da v1).

### 2.2 Backend — camadas e fluxo

**[FATO]** Quatro camadas em `backend/src`:

- `interfaces/http/` — `routes/index.ts` (arquivo único com todas as rotas), `controllers/`, `dto/` (validação zod), `middleware/` (`require-auth.ts`, `require-admin.ts`).
- `application/` — `use-cases/` (orquestração), `services/` (ex.: `operational-cadastro.service.ts` — fonte canônica dos cadastros do mês), `errors/` (classes tipadas com `code`), `mappers/`, `utils/`.
- `domain/` — `rules/` (motor de regras genérico + regras da operação), `schedule/` (motor de geração `clean-engine/`, configuração `next-motor/`, legado `_legacy/`), `employee/`, `shift/`, `role/`.
- `infrastructure/` — `repositories/` (Prisma), `database/prisma-client.ts`, `auth/` (token e hash), `mappers/`.

**[FATO]** Fluxo de execução: `backend/src/main.ts` → `interfaces/http/server.ts` (CORS + compressão) → `routes/index.ts` → controller (parse zod) → use-case → repository (Prisma) → PostgreSQL. O padrão é consistente em todo o código (ex.: `auth.controller.ts` → `application/use-cases/auth.use-case.ts` → `infrastructure/repositories/user.repository.ts`).

### 2.3 Frontend

**[FATO]** Angular 19 com rotas lazy (`loadComponent`) em `frontend-admin/src/app/app.routes.ts`; guards por papel em `frontend-admin/src/app/guards/auth.guard.ts` (`adminGuard`, `employeeGuard`, `guestGuard`); interceptor de token em `src/app/interceptors/auth.interceptor.ts`; 18 services HTTP em `src/app/services/`; tema em `src/app/theme/gol-preset.ts` e `src/styles/theme-gol.scss`.

### 2.4 Banco

**[FATO]** PostgreSQL via Prisma — `backend/prisma/schema.prisma` (393 linhas, 17 models, 9 enums), URL via env `DATABASE_URL`. 20 migrations (jun/2025 → jul/2025). Detalhes em §7.

### 2.5 Docker

**[FATO]** `docker-compose.yml` (dev) e `docker-compose.prod.yml` (prod) com 3 serviços cada: `db` (postgres:16-alpine, volume `piloto_pg_data`, healthcheck `pg_isready`), `backend`, `admin` (Nginx servindo o build Angular — `frontend-admin/Dockerfile` + `nginx.conf`). Em produção as portas ficam em loopback (`127.0.0.1:3333` e `127.0.0.1:8080`) atrás do Nginx do host (`infra/nginx/production-site.conf`), com TLS via Certbot provisionado por `scripts/vps-init.sh`.

**[FATO]** `backend/docker-entrypoint.sh` roda a cada boot: espera o Postgres → `prisma migrate deploy` → `prisma db seed` (idempotente) → `npm start`.

### 2.6 Autenticação

**[FATO]** Login email+senha (`backend/src/application/use-cases/auth.use-case.ts`). Token **não é JWT padrão**: HMAC-SHA256 caseiro em `backend/src/infrastructure/auth/token.ts` (payload base64url + assinatura, TTL 24h, segredo `JWT_SECRET` com default hardcoded para dev). Hash de senha: SHA-256 puro sem salt em `backend/src/infrastructure/auth/password.ts`. Papéis: `ADMIN`, `OPERATOR`, `PILOT` (enum `UserRole` no schema Prisma). Guards existem mas são chamados manualmente só em `portal.controller.ts`, `executed-schedule.controller.ts` e `auth.controller.ts` — os CRUDs administrativos não verificam autenticação no backend (ver §8).

### 2.7 WebSocket

**[FATO]** **Não implementado.** Existem apenas placeholders: `backend/src/infrastructure/websocket/channels.ts` (constantes e tipos com comentário "Fase futura — não implementado") e `backend/src/interfaces/websocket/README.md`. Nenhuma dependência de websocket/socket.io/SSE no `backend/package.json`. As "notificações" do admin são polling HTTP no frontend (`frontend-admin/src/app/services/pending-requests-badge.service.ts`).

---

## 3. Inventário funcional

### Administrativas

**[FATO]** (componentes em `frontend-admin/src/app/pages/`, rotas correspondentes no backend em `backend/src/interfaces/http/routes/index.ts`):

- **Dashboard** com KPIs e gráficos (composição da escala, turnos rateio, preferências do portal, tendência diária, top colaboradores) — `pages/dashboard/`.
- **Escala**: grade mensal, geração automática PAO, geração de voos, geração APAO, edição manual (célula, intervalo, mover, blocos T8), aprovação inline de solicitações do portal, publicar/despublicar, visão planejada × realizada, auditoria de violações, exportação PDF — `pages/schedule/schedule.component.ts` (1007 linhas). Exportação Excel/PNG são stubs "Reservado" (`services/schedule-export.service.ts`).
- **Funcionários**: CRUD com cargo, senioridade, aniversário (FANI), restrições, preferências, FCF, período de instrução — `pages/employees/`.
- **Configurações**: cargos (`roles`), turnos (`shifts`), **Motor de Escala** (parâmetros/regras do motor persistidos no banco — `pages/configuracoes/motor-escala/`, 775 linhas), perfil do admin.
- **Badge de solicitações pendentes** no menu, por tipo — `services/pending-requests-badge.service.ts` (recém-adicionado, ainda não commitado).

### Portal do funcionário

- **Minha escala** (planejada e realizada), visão mobile dedicada em calendário, exportação PDF — `pages/portal/portal-schedule.component.ts`.
- **Solicitações**: folga pedida (FP, com limite mensal), férias (período), voo e "outro"; cancelamento de solicitação pendente — `components/portal-request-dialog/` + `backend/src/application/use-cases/portal-request.use-case.ts`.
- **Preferência mensal de turno** por ano — `pages/portal/portal-shift-preferences.component.ts`.

### Cadastros

- Férias (com status pendente/aprovada), folgas pedidas, voos, simulador, curso, CMA, outros (componente genérico `labeled-pre-allocation` parametrizado por rota), com criação em lote e calendário de ocupação — `pages/cadastros/`.

### Solicitações (fluxo)

**[FATO]** Colaborador cria → aparece pendente na escala e nos badges → admin aprova/rejeita (na tela de escala ou nos cadastros) → vira cadastro efetivo (pré-alocação / folga / férias / voo). Backend: rotas `/portal/requests/*` em `routes/index.ts`.

### Notificações

**[FATO]** Apenas polling HTTP para badges no menu admin. Sem e-mail, push ou WebSocket.

### Relatórios

**[FATO]** Exportação PDF da escala (admin e portal); relatório de violações de regra por severidade (`backend/src/application/services/validate-schedule.service.ts`); debug de cadastros operacionais (`/operational-cadastros/debug`). Não há módulo de relatórios gerenciais além do dashboard.

### Geração automática, edição e publicação

**[FATO]** Geração em até 3 passos: motor PAO (`POST /schedules/generate` → clean-engine), voos (`/generate-flights`), APAO (`/generate-apao`). Edição manual validada por `backend/src/domain/schedule/manual-edit-validator.ts`. Publicação muda status e espelha a escala "executada" (`publish-schedule.use-case.ts`), com sincronização de continuidade para o mês seguinte. "Limpar escala" preserva cadastros manuais (`clear-generated-policy.ts`).

---

## 4. Inventário técnico reutilizável

| Capacidade | Caminho principal | Classificação | Qualidade aparente | Dependências da operação atual | Ação sugerida |
|---|---|---|---|---|---|
| Estrutura em camadas (controller→use-case→repo) | `backend/src/{interfaces,application,domain,infrastructure}` | CORE REUTILIZÁVEL | Boa, consistente | Baixa | Adotar como padrão da plataforma |
| Servidor HTTP + CORS + compressão | `backend/src/interfaces/http/server.ts` | CORE REUTILIZÁVEL | Boa | Nenhuma | Reutilizar |
| Health check + versão | `backend/src/interfaces/http/controllers/health.controller.ts` | CORE REUTILIZÁVEL | Boa | Nenhuma | Reutilizar |
| Autenticação (login, token, hash) | `backend/src/infrastructure/auth/{token,password}.ts` | CORE REUTILIZÁVEL (com reforma) | **Fraca** (SHA-256 sem salt, token caseiro) | Nenhuma | Substituir por argon2/bcrypt + JWT real antes de qualquer novo cliente |
| Autorização por papel | `backend/src/interfaces/http/middleware/require-{auth,admin}.ts` | CORE REUTILIZÁVEL (com reforma) | Fraca (aplicada em poucas rotas) | Nenhuma | Transformar em hook global do Fastify |
| Validação zod + DTOs | `backend/src/interfaces/http/dto/` | CORE REUTILIZÁVEL | Boa | Média (códigos de turno em alguns DTOs) | Reutilizar padrão |
| Classes de erro tipadas | `backend/src/application/errors/` | CORE REUTILIZÁVEL | Boa | Baixa | Reutilizar |
| Docker dev/prod + entrypoint com migrate | `docker-compose*.yml`, `backend/docker-entrypoint.sh` | CORE REUTILIZÁVEL | Boa | Baixa | Reutilizar |
| Provisionamento VPS (nginx, TLS, UFW) | `scripts/vps-init.sh`, `infra/nginx/` | CORE REUTILIZÁVEL | Boa | Baixa (domínio hard-coded) | Parametrizar por cliente |
| Config key-value persistida | model `SystemConfig` (`backend/prisma/schema.prisma`) | CORE REUTILIZÁVEL | Boa | Conteúdo atual é do motor | Reutilizar mecanismo |
| CRUD funcionários + restrições + preferências | `backend/src/application/use-cases/employee.use-case.ts`, `frontend-admin/src/app/pages/employees/` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Média (PAO/APAO, senioridade, FANI, FCF) | Extrair genérico; mover campos específicos para extensão |
| Catálogo de turnos | model `Shift`, `pages/configuracoes/shifts/` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Média (`requiresT8PairNd` no schema) | Generalizar flags de regra |
| Férias / folgas / pré-alocações rotuladas | use-cases + `pages/cadastros/` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Média (labels em PT hard-coded) | Extrair com labels configuráveis |
| Portal do colaborador (escala + solicitações + aprovação) | `pages/portal/`, `portal-request.use-case.ts` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Média (tipos FP/FANI/VOO) | Extrair com tipos de solicitação configuráveis |
| Grade de escala (grid, células, legenda, popups) | `frontend-admin/src/app/components/schedule-*` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Alta (mapeamento de células por label PT) | Extrair com dicionário de células configurável |
| Publicação + escala executada (planejado × realizado) | `publish-schedule.use-case.ts`, models `Executed*` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Média (sync T8/ND cross-month) | Extrair; isolar hooks específicos |
| Exportação PDF | `frontend-admin/src/app/utils/schedule-export-pdf.util.ts` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Baixa | Reutilizar |
| Mini-framework de regras | `backend/src/domain/rules/{base-rule,engine}.ts` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Nenhuma | Núcleo do motor genérico |
| Helpers de data/descanso 12h | `backend/src/domain/rules/{dates,date-keys,time}.ts` | MÓDULO DE ESCALA REUTILIZÁVEL | Boa | Baixa (uma função conta T8) | Reutilizar |
| Motor clean-engine (pipeline) | `backend/src/domain/schedule/clean-engine/` | REGRA ESPECÍFICA + estrutura reutilizável | Boa (testada) | **Alta** (T8, FANI, FCF, PAO) | Reaproveitar o *desenho* do pipeline; regras viram plugins |
| Config do motor (regras ligáveis, metas, prefs) | `backend/src/domain/schedule/next-motor/` | CANDIDATO A CONFIGURAÇÃO | Boa | Alta (catálogo PAO/APAO) | Evoluir para catálogo por cliente |
| Regras T8/T8/ND, cobertura T6–T8, FANI, FCF, metas PAO | `domain/rules/{validators,coverage,t8-planner,birthday}.ts`, `clean-engine/clean-{t8-blocks,fani,fcf}.ts` | REGRA ESPECÍFICA DA OPERAÇÃO | Boa (testada) | Total | Manter no "módulo PAO"; não levar para o core |
| Constantes de negócio (10/11 folgas, 3 FP, 12h, 6 dias) | `backend/src/domain/rules/constants.ts` | CANDIDATO A CONFIGURAÇÃO | Boa | Total | Migrar para configuração por cliente |
| Labels operacionais em português (FÉRIAS, FOLGA SOCIAL…) | `backend/src/domain/schedule/operational-labels.ts`, `valid-preallocation-labels.ts` | CANDIDATO A CONFIGURAÇÃO | Média | Total | Dicionário configurável |
| Tema GOL (cores) | `frontend-admin/src/app/theme/gol-preset.ts`, `src/styles/theme-gol.scss` | CANDIDATO A CONFIGURAÇÃO | Boa | Cosmética (var `--gol-*` em ~40 SCSS) | Tokens de tema por cliente |
| Motor APAO + geração de voos legados | `backend/src/domain/schedule/_legacy/apao-schedule-engine.ts`, `generate-{apao-schedule,flights}.use-case.ts` | LEGADO ATIVO | Média | Total | Decidir: migrar para clean-engine ou promover para fora de `_legacy` |
| Demais 50+ arquivos `_legacy` | `backend/src/domain/schedule/_legacy/` | LEGADO OU DÍVIDA TÉCNICA | — | — | Remover após confirmar não uso |
| WebSocket | `backend/src/infrastructure/websocket/channels.ts` | INVESTIGAR (placeholder) | Não implementado | — | Decidir se a plataforma precisa de tempo real |
| Regras `.cursor` de escala | `.cursor/rules/*.mdc` | LEGADO PARCIAL | `escala-pao.mdc` aponta para Python inexistente | — | Atualizar |

---

## 5. Motor de escala

### 5.1 Quantos motores existem

**[FATO]** No disco hoje, em `backend/src/domain/schedule/`:

1. **`clean-engine/` (17 arquivos)** — o motor de geração PAO **ativo**.
2. **`next-motor/` (7 arquivos)** — **não é um motor**: é a camada de configuração persistida (catálogo de regras ligáveis, parâmetros numéricos, preferências por funcionário) que parametriza o clean-engine. UI: "Configurações → Motor de Escala".
3. **`_legacy/` (55 arquivos)** — restos das gerações anteriores (v3/v5/v6, demand-planning, real-schedule, operational-balancer). **Não é todo código morto**: contém o `apao-schedule-engine.ts` **ainda usado em produção**.
4. Motor de regras de validação — `backend/src/domain/rules/engine.ts` + classes em `validators.ts` (valida a escala e gera violações; usado na geração, edição manual e no endpoint `/schedules/validate`).

**[FATO]** O `git status` mostra dezenas de arquivos `_legacy` já deletados (engines v1–v6 etc.), mas **não commitados** — o histórico do Git ainda os contém.

### 5.2 Qual é o motor atual e como é selecionado

**[FATO]** `backend/src/application/use-cases/generate-schedule.use-case.ts` chama `generateScheduleWithRouter` de `backend/src/domain/schedule/schedule-engine-router.ts`, que delega **sempre** ao clean-engine:

```14:20:backend/src/domain/schedule/schedule-engine-router.ts
/** Geração via CleanEngine + configuração do motor NEXT. */
export function generateScheduleWithRouter(
  input: GenerationInput,
  options?: CleanEngineOptions,
): GenerationResult {
  return generateScheduleClean(input, options);
}
```

**[FATO]** Não há seleção por env/flag: `schedule-engine-config.ts` declara "único caminho: CleanEngine" e `resolveScheduleEngineVersion()` retorna sempre `"CLEAN"`. O rótulo "NEXT" (`resolveActiveMotorVersion()`) é apenas o nome da camada de configuração, persistida na tabela `system_config` sob a key `next_motor_rules` (`backend/src/infrastructure/repositories/next-motor-config.repository.ts` → `next-motor-stored-config.ts`).

**[FATO]** A geração completa de produção tem **três passos e dois motores**:
1. `POST /schedules/generate` → clean-engine (PAO);
2. `POST /schedules/:id/generate-flights` → `generate-flights.use-case.ts` (**importa `_legacy`**);
3. `POST /schedules/:id/generate-apao` → `generate-apao-schedule.use-case.ts` → **`_legacy/apao-schedule-engine.ts`** (roda por cima da escala PAO já gerada).

**Risco direto [FATO]:** apagar `_legacy` hoje quebraria a geração APAO e a geração de voos.

### 5.3 Pipeline do clean-engine

**[FATO]** Ordem em `clean-engine.ts` (linhas 105–249): workspace → bloqueios de calendário → pré-alocações travadas → FANI + descanso pós-FANI → continuidade 6x1 do mês anterior → FCF → (modo NEXT: blocos T8 preferenciais + rateio diário / modo legado: preferências + blocos T8) → preenchimento de furos de cobertura → regra T8/T8→ND → continuações cross-month → validação/violações. Arquivos: `clean-workspace.ts` (estado, 1006 linhas), `clean-t8-blocks.ts` (blocos T8, 658 linhas), `clean-fani.ts`, `clean-fcf.ts`, `clean-cross-month-continuity.ts`, `clean-daily-allocation.ts`, `clean-preferences.ts`, `clean-validator.ts`, `clean-audit.ts` (trilha de decisões), entre outros.

### 5.4 O que é genérico vs. acoplado

**Genérico de verdade [FATO]:** `domain/rules/base-rule.ts` + `engine.ts` (mini-framework de regras), `dates.ts`/`date-keys.ts`, o núcleo de `time.ts` (descanso de 12h calculado a partir dos horários cadastrados dos turnos, não de códigos fixos), o mecanismo de contagem de dias consecutivos em `consecutive.ts`, e o *desenho* do pipeline (fases: travados → regras especiais → preferências → cobertura → validação).

**Acoplado ao PAO/APAO [FATO]:** tudo o mais. Conceitos hard-coded aparecem nas 4 camadas — pontos de maior concentração: `clean-t8-blocks.ts` (~85 menções a T8), `rules/validators.ts` (~22 PAO + 17 APAO), `rules/constants.ts`, `rules/coverage.ts` (`PAO_COVERAGE_SHIFTS = ["T6","T7","T8"]`), `rules/eligibility.ts`, `operational-labels.ts` (labels em português), `manual-edit-validator.ts` (bloco T8 como conceito de primeira classe), e no frontend `utils/shift-code.util.ts` (tipos literais `'T6'|'T7'|'T8'|'T9'`) e `utils/schedule-cell.mapper.ts`.

**Constantes de negócio [FATO]:** centralizadas em `backend/src/domain/rules/constants.ts` (10/11 folgas PAO, 3 FP/mês, 12h de descanso, 6 dias consecutivos, cobertura T6–T8). A config NEXT permite ajustar metas por turno e ligar/desligar regras não invioláveis (as invioláveis — `t8_t8_nd`, `min_12h_rest`, `max_6_consecutive`, `can_work_gate`, `no_generic_nd_fill` — são `locked` no catálogo `next-motor-rules-catalog.ts`), mas é **uma única config para o banco inteiro** — não há dimensão "cliente".

### 5.5 Riscos da quantidade de implementações

- **[FATO]** 2 motores ativos (clean-engine + APAO legado) com estilos e workspaces diferentes (`clean-workspace.ts` vs `_legacy/generation-workspace.ts`, 2323 linhas).
- **[FATO]** 50+ arquivos `_legacy` sem uso confirmado aumentam o custo de leitura e o risco de import acidental.
- **[INFERÊNCIA]** Qualquer extração de plataforma precisa primeiro decidir o destino do motor APAO (migrar para o clean-engine ou promovê-lo oficialmente), senão o "módulo de escala" nasceria dependendo de `_legacy`.

---

## 6. Testes

**[FATO]** Backend: **vitest** (`backend/package.json`), 53 arquivos `.test.ts` em `backend/src/tests/` (não existe mais `tests/_legacy` no disco). Distribuição aproximada: motor/geração ~15 (ex.: `clean-engine.test.ts` com 1039 linhas, `apao-schedule-engine.test.ts`), edição manual/limpeza ~6 (`manual-schedule-edit.test.ts`, 665 linhas), portal ~6, cadastros ~9, regras de domínio ~3 (`rules.test.ts`, `inviolable-6x1-sim-nd.test.ts`), publicação ~3, férias/folgas/voos/instrução ~11.

**[FATO]** Frontend: **Karma + Jasmine**, 31 arquivos `.spec.ts` (~182 casos `it(`), concentrados em utils (`schedule-cell.mapper.spec.ts`, `operational-audit.util.spec.ts` com 911 linhas) e componentes-chave (schedule, grid, portal, login, guards).

**Cobertura aparente boa:** motor clean-engine e suas regras, edição manual, portal (limites de FP, filtros), cadastros, mapeamento de células no frontend.

**Sem cobertura aparente [FATO/INFERÊNCIA]:** segurança/autorização das rotas (não há teste verificando que rotas exigem login), infraestrutura (entrypoint, migrations), integração ponta-a-ponta (não há E2E), exportação PDF, e o conteúdo de `_legacy` que segue ativo (o teste `apao-schedule-engine.test.ts` existe, mas os demais arquivos `_legacy` não têm testes vivos).

**Ajudam na extração?** Sim — **[INFERÊNCIA]** os testes do motor são executáveis sem HTTP/banco (domínio puro), o que permite refatorar regras para plugins/configuração com rede de segurança. Os testes de portal/cadastros documentam o comportamento esperado do módulo de escala.

---

## 7. Banco de dados

**[FATO]** 17 models em `backend/prisma/schema.prisma`, PostgreSQL:

- **Identidade/acesso:** `User` (email único, `passwordHash`, `role` ADMIN/OPERATOR/PILOT, `employeeId?` ligando login a funcionário), `Role` (cargo PAO/APAO).
- **Núcleo de escala:** `Employee` (tipo PAO/APAO, `seniorityNumber`, `birthDate`, `isFcf`+`fcfSchedule Json`, instrução), `Shift` (código, horários, `employeeTypeAllowed`, `mandatoryCoverage`, `requiresT8PairNd`, `coverageType`), `ScheduleMonth` (ano/mês/status), `ScheduleAssignment` (célula: funcionário×dia×turno/label, `source`), `ExecutedScheduleAssignment` + `ExecutedPreAllocation` (espelho "realizado"), `RuleViolation`.
- **Cadastros operacionais:** `PreAllocation` (label livre + horários), `Vacation` (período + status), `RequestedDayOff` (FP + status), `FlightAssignment` (1 voo/dia por funcionário), restrições e preferências (`EmployeeFlightRestriction`, `EmployeeShiftRestriction`, `EmployeePreferredShift`, `EmployeeMonthlyShiftPreference`, `EmployeeSpecificShiftRequest`).
- **Configuração:** `SystemConfig` (key-value JSON; a config do motor vive na key `next_motor_rules`).

**[FATO]** 9 enums (papéis, status de mês/férias/folga, `AssignmentSource` MANUAL/GENERATOR/IMPORT/REPAIR/REQUEST, tipo de funcionário, cobertura de turno). 20 migrations (04/jun/2025 `init` → 14/jul/2025 `vacation_status`) — o schema inteiro nasceu em ~6 semanas, com FANI/FCF/senioridade/instrução chegando incrementalmente.

**Conceitos da operação embutidos no schema [FATO]:** `EmployeeType` PAO/APAO, `seniorityNumber` (único por tipo), `birthDate` (migration comenta "folga automática FANI"), `isFcf`/`fcfSchedule`, `requiresT8PairNd` no turno, instrução.

**Entidades potencialmente reutilizáveis [INFERÊNCIA]:** `User`, `Role`, `Employee` (sem os campos específicos), `Shift` (sem `requiresT8PairNd`), `ScheduleMonth`/`ScheduleAssignment`/`Executed*`, `Vacation`, `RequestedDayOff`, `PreAllocation`, preferências/restrições, `RuleViolation`, `SystemConfig` — ou seja, quase todo o esqueleto serve a qualquer operação de escala.

**Riscos para multiempresa [FATO]:**

| Constraint | Problema |
|---|---|
| `@@unique([year, month])` em `ScheduleMonth` | Só existe **uma** escala de jul/2026 no banco inteiro — dois clientes colidem. |
| `@@unique([type, seniorityNumber])` em `Employee` | Antiguidade é global, não por empresa. |
| `code @unique` em `Shift` e `Role` | Turnos e cargos globais; clientes não podem ter grades diferentes sob o mesmo código. |
| `SystemConfig.key` como PK | Config do motor é única para o banco todo. |

**[FATO]** Não existe nenhum campo/tabela de tenant/empresa (grep sem ocorrências). **[INFERÊNCIA]** Multi-tenant exigiria `tenantId` em praticamente todos os models e reescrita dos uniques — ou, mais simples no curto prazo, **uma instância (banco+containers) por cliente**.

**Lacunas menores [FATO]:** `ScheduleAssignment.shiftCode` é String sem FK/índice; `User.employeeId` sem índice; `RuleViolation.date` é `String?`; nomenclatura de tabela mista (PascalCase antigo vs `@@map` snake_case novo). Timestamps presentes em quase todos os models.

---

## 8. Segurança e operação

Verificado sem expor valores de segredos.

- **`.env` versionados [FATO]:** nenhum `.env` real está no Git — `git ls-files` mostra apenas `.env.example` e `backend/.env.example`. Existem `.env` e `.env.deploy` no disco, não rastreados (cobertos pelo `.gitignore`). Variáveis esperadas (apenas nomes): `DATABASE_URL`, `PORT`, `HOST`, `NODE_ENV`, `CORS_ORIGINS`, `JWT_SECRET`, `POSTGRES_PASSWORD`, `APP_DOMAIN`, portas de host.
- **Autenticação [FATO — risco alto]:** hash de senha SHA-256 **sem salt** (`backend/src/infrastructure/auth/password.ts`); token HMAC caseiro com default de segredo hardcoded para dev (`token.ts`); seeds criam admin com **senha fixa conhecida no código** e a reforçam a cada boot (`backend/prisma/seed.ts` roda no `docker-entrypoint.sh`).
- **Autorização [FATO — risco alto]:** os middlewares `require-auth.ts`/`require-admin.ts` são chamados manualmente apenas no portal, na escala executada e no change-password. Os CRUDs de funcionários, turnos, escalas, férias, voos, config do motor **não verificam autenticação no backend** — a proteção efetiva é o guard do frontend + o Nginx, o que não protege chamadas diretas à API. **[INFERÊNCIA]** Em produção a API está em loopback atrás do Nginx (`docker-compose.prod.yml`), o que mitiga exposição direta do backend, mas o proxy `/api/` repassa qualquer chamada sem exigir token.
- **Logs [FATO]:** logger pino embutido do Fastify com config default (`server.ts`); sem log estruturado de auditoria de ações administrativas (não há tabela/registro de "quem alterou o quê" — a trilha `clean-audit.ts` é do motor, não de usuários).
- **Tratamento de erros [FATO]:** try/catch por controller com classes de erro tipadas; **não há** `setErrorHandler` global — erros não mapeados caem no 500 default.
- **Health check [FATO]:** `GET /health` com versão (`health.controller.ts`); healthcheck Docker apenas no Postgres.
- **Docker de produção [FATO]:** `docker-compose.prod.yml` correto no essencial (portas em loopback, segredos via `.env.prod`, restart `unless-stopped`); ressalvas: `backend/Dockerfile` single-stage com `ENV NODE_ENV=development` e devDependencies na imagem final; migrations+seed a cada boot.
- **Backup [FATO]:** **não existe script de backup** em `scripts/` (há `vps-init.sh`, `deploy.ps1`, `deploy-remote.sh`, `fix-prod-migration.sh`). O dado vive no volume `piloto_pg_data`. Risco operacional relevante.
- **Isolamento entre ambientes [FATO]:** dev e prod separados por compose distintos e `.env` distintos; sem ambiente de staging aparente.
- **Riscos evidentes (síntese):** (1) rotas administrativas sem auth no backend; (2) hash fraco + credenciais seed fixas; (3) ausência de backup automatizado; (4) ausência de auditoria de ações de usuário; (5) imagem de produção com devDependencies.

---

## 9. Dívida técnica

- **`dist/`/`node_modules/` [FATO]:** não versionados (correto). Build TS acontece dentro da imagem Docker.
- **Arquivos `.db` versionados [FATO]:** 4 SQLite ainda rastreados no Git (`database/escala.db`, `tests/test_escala_debug.db`, `_archive/scratch/escala_*.db`) — já apagados do disco, deleção pendente de commit.
- **Múltiplos motores [FATO]:** ver §5 — clean-engine ativo + APAO legado ativo + 50+ arquivos `_legacy` sem uso confirmado.
- **Pasta `_legacy` [FATO]:** `backend/src/domain/schedule/_legacy/` com 55 arquivos, incluindo o maior arquivo do backend (`generation-workspace.ts`, 2323 linhas). Dois use-cases de produção importam dela.
- **Código duplicado [FATO/INFERÊNCIA]:** a auditoria de cobertura/violações é replicada no cliente (`frontend-admin/src/app/utils/operational-audit.util.ts`, 646 linhas) além do backend (`validate-schedule.service.ts`) — duas fontes de verdade das mesmas regras.
- **Nomes específicos espalhados [FATO]:** PAO/APAO/T6–T9/FANI/FCF em ~66 arquivos do frontend e nas 4 camadas do backend (§5.4); labels de negócio em português como contrato (`operational-labels.ts`, `clear-generated-policy.ts`); prefixos mágicos em `notes` (`__PENDING__`, `__PORTAL_FP__` em `pending-request.ts`) como mecanismo de estado.
- **Arquivos grandes [FATO]:** backend — `_legacy/generation-workspace.ts` 2323, `clean-workspace.ts` 1006, `portal-request.use-case.ts` 682, `clean-t8-blocks.ts` 658; frontend — `schedule.component.ts` 1007, `motor-escala-config.component.ts` 775, `api.models.ts` 746, `schedule-cell.mapper.ts` 714.
- **Acoplamento domínio↔infra [FATO]:** pontual mas existente — ex.: a regra de continuidade T8/ND cross-month vive no repositório (`schedule.repository.ts`, `syncCrossMonthContinuationsFromMonth`), regra de negócio dentro da camada de infraestrutura.
- **Documentação desatualizada [FATO]:** `README.md` cita `frontend-cliente/` e `mobile/` inexistentes; `docs/MOTOR_V4_PIPELINE_MAP.md` descreve motor que hoje está em `_legacy`; `docs/versionamento-git.md` descreve modelo de repos que não corresponde ao repo único atual; `.cursor/rules/escala-pao.mdc` (alwaysApply) referencia `core/scheduler.py`, `pytest` e caminhos do sistema Python **que não existem mais**; `scripts/testar.bat` chama `.venv` inexistente.
- **Trabalho não commitado [FATO — risco alto]:** 427 entradas no `git status` (149 modificados, 205 deletados incluindo os 62 `.py` do sistema antigo, 73 não rastreados incluindo `docker-compose.prod.yml` e serviços novos). **[INFERÊNCIA]** A versão em produção pode não corresponder a nenhum commit — ver §11 passo 3.

---

## 10. Estratégia para o Cliente Piloto 001 (simulador de voo Boeing)

Premissa **[HIPÓTESE, requisitos não levantados]**: uma operação de simulador provavelmente escala instrutores/técnicos por *sessões/slots de simulador* (blocos de horas com equipamento), não por turnos fixos T6–T9; regras de descanso e preferências devem existir, mas com parâmetros diferentes; PAO/APAO/FANI/FCF/voos não se aplicam diretamente.

### Alternativa A — Clonar e adaptar

Copiar o repositório, trocar marca, editar turnos/regras no código clonado, subir instância separada.

- **Benefícios:** menor tempo até demo; zero risco para a produção atual; aproveita 100% do que existe funcionando.
- **Riscos:** bifurcação permanente — cada correção passa a ser feita duas vezes; herda todos os problemas atuais (auth fraca, rotas sem guard, `_legacy` ativo, T8/FANI espalhados no clone); "limpar" o clone das regras PAO custa quase o mesmo que extrair um módulo, mas sem benefício duradouro; contradiz o objetivo declarado de plataforma modular.
- **Quando faria sentido:** prova de conceito comercial urgente (semanas), com decisão explícita de descartar o clone depois; ou se os requisitos do cliente se revelarem quase idênticos (improvável).

### Alternativa B — Extrair Core e módulo de escala (evolução do repo atual)

Refatorar este repositório em pacotes: `core` (auth reforçada, usuários, papéis, config, infra) + `escala-generic` (funcionários, turnos, cadastros, portal, publicação, grade, motor genérico por regras plugáveis) + `modulo-pao` (T8/FANI/FCF/APAO como plugin do cliente atual), e então criar o `modulo-simulador` para o novo cliente.

- **Benefícios:** um código só para os dois clientes; o cliente atual valida a extração (os 53+31 testes protegem a refatoração); constrói exatamente a plataforma desejada.
- **Riscos:** mexe no sistema em produção — refatorações no motor podem regressar a escala do cliente atual; esforço alto e mais longo até o novo cliente ver algo; exige resolver antes o destino do motor APAO em `_legacy`.
- **Esforço [INFERÊNCIA]:** o maior das três — as regras específicas estão nas 4 camadas do backend e em ~66 arquivos do frontend.
- **Ordem sugerida:** (1) congelar/commitar a produção; (2) reforçar auth/guards (pré-requisito de qualquer cliente novo); (3) resolver `_legacy` (migrar APAO/voos); (4) extrair `core`; (5) extrair módulo de escala com regras como configuração/plugin; (6) reimplementar regras PAO como plugin; (7) módulo do simulador.

### Alternativa C — Nova aplicação usando partes selecionadas

Criar um repositório novo para a plataforma, transplantando as partes boas: estrutura de camadas, DTOs/erros, docker/nginx/scripts, models genéricos do Prisma, componentes de grade/cadastros/portal do Angular, o mini-framework de regras (`base-rule.ts`/`engine.ts`) e o *desenho* do pipeline do clean-engine — escrevendo as regras do simulador como primeiras regras configuráveis. O sistema atual permanece intocado em produção.

- **Benefícios:** zero risco para a produção; segurança e multi-tenant nascem corretos desde o dia 1 (sem retrofit); sem herança de `_legacy`, labels PT hard-coded e uniques single-tenant; o novo cliente não espera a refatoração do antigo; o sistema atual pode ser migrado para a plataforma depois, com calma.
- **Riscos:** duplicação temporária (duas bases até a eventual migração do cliente atual); tentação de reescrever demais em vez de transplantar; parte dos testes precisa ser adaptada junto com o código transplantado.
- **Esforço [INFERÊNCIA]:** médio — menor que B no curto prazo, porque não carrega o custo de desacoplar o PAO em produção; o transplante é de código já conhecido e testado.
- **Ordem sugerida:** (1) levantar requisitos do simulador; (2) bootstrap do novo repo com core (auth forte + tenant desde o início); (3) transplantar models genéricos + CRUDs + portal; (4) motor genérico (framework de regras + pipeline) com regras do simulador como configuração; (5) grade/da UI; (6) avaliar migração futura do cliente atual.

### Recomendação — **preliminar** (requisitos do cliente ainda não levantados)

**Alternativa C**, com a ressalva explícita de que a decisão final depende do levantamento de requisitos (§11, passo 4). Justificativa: (a) o risco de mexer no sistema em produção é o que o próprio contexto pede para evitar; (b) as duas maiores lacunas para qualquer cliente novo — segurança de autenticação e multi-tenant — são mais baratas de fazer certo num núcleo novo do que de retrofitar; (c) o patrimônio transplantável é grande e conhecido (camadas, cadastros, portal, grade, framework de regras, infra), então "nova aplicação" aqui não significa "do zero". Se o levantamento mostrar que a operação do simulador é quase idêntica à atual, a Alternativa B sobe na avaliação; se mostrar urgência comercial extrema com escopo mínimo, a A vira uma ponte aceitável e descartável.

---

## 11. Próximos passos (plano, sem implementar nada)

1. **Preservar a produção** — não aplicar nenhuma alteração estrutural neste repositório até concluir os passos 2–6; qualquer experimento em branch/clone separado. Providenciar backup do volume `piloto_pg_data` (hoje não há script de backup — §8).
2. **Confirmar versionamento Git** — revisar e commitar (ou descartar conscientemente) as 427 mudanças pendentes na branch `clean-motor-reset`, em commits temáticos (remoção do legado Python; remoção de motores `_legacy`; features novas não commitadas). Remover do índice os 4 `.db` rastreados. Criar tag da versão estável.
3. **Identificar a versão efetivamente publicada** — comparar o que roda na VPS (imagem/commit dos containers) com o working tree local; registrar o commit/tag que corresponde à produção. Enquanto isso não for feito, existe risco de a produção não corresponder a nenhum commit.
4. **Levantar requisitos do Cliente 001** — entrevistar o cliente do simulador: unidades de alocação (sessões/slots vs turnos), papéis (instrutor/técnico), regras de descanso e limites, fluxo de aprovação, relatórios, volume de usuários, requisitos de marca e de idioma.
5. **Criar matriz de comparação** — mapear requisito a requisito contra o inventário deste relatório (§3, §4): "já existe genérico", "existe mas específico do PAO", "não existe". Isso quantifica objetivamente o reuso, sem percentuais inventados.
6. **Escolher a estratégia de reutilização** — decidir entre A/B/C (§10) com base na matriz, no prazo comercial e no apetite de risco sobre a produção; decidir também o modelo de isolamento (instância por cliente vs multi-tenant de verdade).
7. **Só então iniciar alterações** — começando, em qualquer alternativa, pelos pré-requisitos de segurança (hash de senha forte, token padrão, guard global de rotas) e pelo destino do motor APAO em `_legacy`.

---

*Relatório gerado por auditoria estática (leitura de código, schema, migrations, configs e Git). Nenhum ambiente de produção foi acessado; nenhum valor de `.env` foi lido ou exposto.*
