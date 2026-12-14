# Relatório técnico — Sistema Escala PAO/APAO (PCoordenador)

**Destinatário:** Setor de TI — GOL Linhas Aéreas  
**Assunto:** Arquitetura, hospedagem, operação e proposta de publicação sob `www.pcoordenador.voegol.com.br`  
**Versão do sistema:** 1.0.x — em produção  
**Data:** 17/07/2026  
**Autor:** Felipe Vidal (desenvolvimento e operação)

---

## Sumário executivo

O **PCoordenador** é uma aplicação web de escala operacional de Pilotos de Apoio (PAO/APAO), em produção em `https://www.pcoordenador.com.br`. Stack: **Angular 19 (SPA) + Node.js 22/Fastify 5 (API REST) + PostgreSQL 16**, totalmente containerizada com Docker Compose, atrás de Nginx com TLS.

A publicação sob o domínio corporativo é **tecnicamente simples do lado da aplicação** — não há acoplamento a hostname no código; domínio, CORS e TLS são configuração. As decisões que cabem à TI são: **onde a aplicação roda** (VPS atual vs. infra GOL), **modelo de certificado**, e **controles corporativos** (SSO, backup, monitoramento).

Este documento descreve o estado real do sistema, incluindo pontos fortes e **melhorias conhecidas já mapeadas** (seção 9), para que a avaliação seja feita com transparência.

---

## 1. Visão funcional

| Módulo | Função |
|--------|--------|
| **Admin (SPA)** | Login, dashboard, cadastro de colaboradores, férias, folgas pedidas, voos, pré-alocações, geração automática e edição manual de escala, publicação, auditoria de cobertura |
| **Portal do colaborador** | Consulta da escala publicada, solicitações (folga/turno) |
| **API REST** | Regras de negócio, autenticação, persistência, motor de geração de escala |
| **Motor de escala** | Algoritmo determinístico em TypeScript puro (camada de domínio): cobertura T6/T7/T8/T9, blocos T8/T8/ND, regra 6×1, espaçamento entre turnos, preferências por senioridade, continuidade entre meses |

Usuários: coordenação (perfil admin) e colaboradores (portal). Volumetria atual: dezenas de usuários, base de dados na casa de MBs — carga muito baixa para o stack.

---

## 2. Stack e versões

| Camada | Tecnologia | Versão |
|--------|-----------|--------|
| Frontend | Angular + PrimeNG | 19.2 / 19.1 |
| Runtime API | Node.js (imagem `node:22-bookworm-slim`) | 22 LTS |
| Framework HTTP | Fastify (`@fastify/cors`, `@fastify/compress`) | 5.3 |
| Validação de entrada | Zod (schemas em todos os DTOs) | 3.25 |
| ORM / migrações | Prisma / Prisma Migrate | 6.9 |
| Banco | PostgreSQL (`postgres:16-alpine`) | 16 |
| Servidor estático do SPA | Nginx (`nginx:1.27-alpine`, dentro do container) | 1.27 |
| Proxy/TLS no host | Nginx + Certbot (Let's Encrypt) | — |
| Testes | Vitest (backend, ~40 suítes de regras de escala) + Karma/Jasmine (frontend) | — |
| Linguagem | TypeScript estrito em backend e frontend | 5.8 |

### Arquitetura do backend (camadas)

```
src/
├── domain/          # Regras de negócio puras (motor de escala, validadores) — sem I/O
├── application/     # Use cases e serviços de orquestração
├── infrastructure/  # Prisma, repositórios, mappers, auth
└── interfaces/http/ # Controllers, DTOs (Zod), rotas Fastify
```

O motor de escala é **isolado da infraestrutura** (domain puro), coberto por testes unitários — regras como T8/T8/ND, 6×1 e espaçamento têm suítes dedicadas.

---

## 3. Topologia de produção

```
Internet ──HTTPS 443──▶ Nginx (host VPS, TLS/Certbot)
                          │
          ┌───────────────┼──────────────────┐
          ▼ /                                ▼ /api/
  127.0.0.1:8080                      127.0.0.1:3333
  ┌────────────────┐                 ┌────────────────┐
  │ admin          │                 │ backend        │
  │ nginx:1.27     │                 │ node:22        │
  │ (Angular dist) │                 │ Fastify 5      │
  └────────────────┘                 └───────┬────────┘
                                             │ rede interna Docker
                                     ┌───────▼────────┐
                                     │ db             │
                                     │ postgres:16    │
                                     │ volume:        │
                                     │ piloto_pg_data │
                                     └────────────────┘
```

Propriedades relevantes:

- **Banco sem exposição pública** — não publica porta no host em produção; acesso só pela rede interna do Compose.
- **API e SPA fazem bind apenas em `127.0.0.1`** — todo tráfego externo passa pelo Nginx do host com TLS.
- **Firewall (ufw):** apenas 22 (SSH), 80 e 443.
- `restart: unless-stopped` em todos os serviços.
- Compressão em duas camadas: `@fastify/compress` na API + gzip no Nginx.

### Roteamento

| URL pública | Upstream |
|-------------|----------|
| `/` | SPA Angular (`127.0.0.1:8080`) |
| `/api/*` | API Fastify (`127.0.0.1:3333`, prefixo removido no proxy) |

`CORS_ORIGINS` restrito a `https://pcoordenador.com.br` e `https://www.pcoordenador.com.br`.

---

## 4. Banco de dados

| Item | Detalhe |
|------|---------|
| SGBD | PostgreSQL 16 |
| Database | `piloto_apoio_v2` |
| Persistência | Volume Docker nomeado (`piloto_pg_data`) — sobrevive a rebuild/restart |
| Schema | 19 modelos Prisma, migrações versionadas em `prisma/migrations/` (SQL auditável) |
| Aplicação de migrações | **Automática e idempotente no boot** — entrypoint executa `prisma migrate deploy` antes de subir a API (ver seção 5) |
| Seed | Idempotente (turnos, cargos, usuário admin); não recria dados excluídos |

### Principais entidades

| Grupo | Modelos |
|-------|---------|
| Pessoas/acesso | `User`, `Role`, `Employee` (+ restrições, preferências de turno, senioridade) |
| Escala | `ScheduleMonth`, `ScheduleAssignment`, `PreAllocation`, `RuleViolation` |
| Escala executada (espelho da publicada) | `ExecutedScheduleAssignment`, `ExecutedPreAllocation` |
| Cadastros operacionais | `Vacation`, `RequestedDayOff`, `FlightAssignment`, `Shift` |
| Configuração | `SystemConfig` (parâmetros do motor de escala) |

Integridade: FKs com regras de deleção explícitas, unique constraints (ex.: 1 assignment por colaborador/dia), timestamps `createdAt/updatedAt` em todas as tabelas (trilha básica de auditoria temporal).

---

## 5. Ciclo de deploy e atualização

### Fluxo atual (script versionado no repositório)

1. Desenvolvimento local (Windows + Docker Compose espelhando produção).
2. Testes: `vitest` no backend (regras do motor), build `tsc`/`ng build`.
3. `scripts/deploy.ps1`: empacota o código (tar, excluindo `node_modules`, `.env*`, volumes) e envia via **SCP/SSH**.
4. No servidor, `scripts/deploy-remote.sh`:
   - `docker compose --env-file .env.prod -f docker-compose.prod.yml build backend admin`
   - `docker compose up -d`
   - `docker image prune` das imagens órfãs.
5. **Entrypoint do backend** (a cada start):
   - Aguarda o Postgres (`pg_isready`);
   - `prisma migrate deploy` (aplica somente migrações pendentes; falha aborta o start — a versão antiga continua no ar);
   - Seed idempotente;
   - Sobe a API.

### Características

| Aspecto | Situação |
|---------|----------|
| Downtime | Segundos (recreate dos containers); banco intocado |
| Rollback | Redeploy do pacote anterior; migrações são forward-only (padrão Prisma) |
| Builds | Multi-stage Dockerfiles (build TS/Angular → imagem final enxuta) |
| Segredos | `.env.prod` somente no servidor (gerado com `openssl rand` no primeiro provisionamento); nunca versionado |
| Provisionamento de VPS novo | `scripts/vps-init.sh` — instala Docker, Nginx, Certbot, ufw, configura site e emite certificado (infraestrutura reprodutível por script) |

---

## 6. Segurança — estado atual

| Controle | Implementação |
|----------|---------------|
| Transporte | TLS via Certbot, renovação automática; HTTP→HTTPS |
| Superfície | Apenas 80/443 públicos; SSH administrativo; DB e API sem exposição direta |
| AuthN | Token assinado **HMAC-SHA256** (formato JWT, segredo de 64 hex em env), verificação com `timingSafeEqual` |
| AuthZ | Perfis (admin/operador/colaborador) verificados na API |
| Validação de entrada | Zod em todos os endpoints (rejeição de payload malformado antes da camada de negócio) |
| CORS | Allowlist explícita por domínio |
| ORM | Prisma — queries parametrizadas (sem SQL injection por concatenação) |
| Dependências | Árvore enxuta no backend (5 deps de produção), reduz superfície de supply chain |

### Pontos de melhoria já mapeados (transparência)

| Item | Estado atual | Plano |
|------|--------------|-------|
| Hash de senha | SHA-256 simples | Migrar para **bcrypt/argon2** com salt (migração transparente no próximo login) |
| Rate limiting | Não há no nível da API | `@fastify/rate-limit` no login ou regra no Nginx |
| Security headers | Básicos | `helmet`-equivalente (CSP, HSTS) no Nginx |
| SSO corporativo | Login local | Integrável (OIDC) se exigido — ver seção 8 |

---

## 7. Observabilidade e operação

| Item | Situação atual | Observação |
|------|----------------|------------|
| Health check | `GET /api/health` (usado também pelo deploy) | Pode alimentar o monitoramento GOL |
| Logs | Fastify logger (JSON) → `docker compose logs` | Sem agregação centralizada; integrável a stack de log da GOL |
| Métricas | Não expostas | `/metrics` Prometheus é adição simples se necessário |
| Restart | `unless-stopped` + healthcheck do Postgres | — |
| Backup | Volume persistente; dump manual sob demanda | **Gap conhecido:** sem rotina automática — ver seção 9 |

### RPO/RTO atuais (honestos)

- **RPO:** dependente da frequência de dump manual (a formalizar).
- **RTO:** minutos — `vps-init.sh` + deploy + restore de dump reconstroem o ambiente do zero.

---

## 8. Publicação em `www.pcoordenador.voegol.com.br`

### 8.1 O que muda na aplicação

Nada de código — apenas configuração:

| Config | Onde |
|--------|------|
| `APP_DOMAIN` | `.env.prod` |
| `CORS_ORIGINS` | derivado de `APP_DOMAIN` no compose |
| `server_name` | site Nginx do host |
| Certificado | emissão para o novo FQDN |

O token de sessão não é acoplado a domínio; o SPA usa caminhos relativos (`/api`). Cutover estimado em **horas**, dominado por DNS/certificado.

### 8.2 Modelos de hospedagem (decisão da TI)

| Modelo | Descrição | Prós | Contras |
|--------|-----------|------|---------|
| **A — DNS GOL → VPS atual** | CNAME/A de `pcoordenador.voegol.com.br` para o host atual | Cutover imediato; zero migração | Infra fora do perímetro GOL; certificado do subdomínio GOL emitido fora (ou fornecido pela GOL) |
| **B — Migração para infra GOL** | Os 3 containers em VM/Kubernetes/OpenShift interno | Compliance total; backup/monitoramento corporativos | Provisionamento, esteira e janela de migração |
| **C — Reverse proxy / edge GOL** | Proxy corporativo (com SSO/WAF) na frente; app onde estiver | Controles no edge sem tocar na app | Dois times no caminho da requisição |

A aplicação é **portátil por construção** (Compose + scripts de provisionamento): a migração para o modelo B é essencialmente `docker compose up` + restore de dump em qualquer host Linux com Docker — ou adaptação direta para K8s (3 workloads + PVC + Ingress).

### 8.3 Requisitos para infra GOL (modelo B)

| Recurso | Mínimo | Confortável |
|---------|--------|-------------|
| SO | Ubuntu 22.04+ / RHEL com Docker | — |
| vCPU | 2 | 4 |
| RAM | 4 GB | 8 GB |
| Disco | 40 GB SSD | 80 GB (crescimento + dumps locais) |
| Rede | 80/443 ingress; egress para Let's Encrypt (se aplicável) | — |

Em Kubernetes: Deployments `admin` e `backend`, StatefulSet/instância gerenciada Postgres, PVC, Ingress TLS, Secret para `JWT_SECRET`/`DATABASE_URL`.

### 8.4 Checklist para a TI

- [ ] Definir FQDN final e criar registro DNS na zona `voegol.com.br`
- [ ] Definir emissor do certificado (corporativo vs. Let's Encrypt)
- [ ] Decidir modelo A, B ou C (e prazo de cada fase, se roadmap)
- [ ] Definir exigência de SSO (OIDC/SAML) — curto ou médio prazo
- [ ] Formalizar backup: `pg_dump` diário + retenção + teste de restore
- [ ] Definir owner operacional (incidentes, monitoramento, janelas)
- [ ] (Recomendado) Ambiente de homologação `hml.pcoordenador.voegol.com.br`
- [ ] Processo de mudança (CAB) para DNS/firewall

---

## 9. Roadmap de hardening proposto (independente do domínio)

Prioridade sugerida:

1. **Backup automatizado** — cron `pg_dump` diário + cópia offsite + teste de restore mensal (RPO 24h formal).
2. **Hash de senha → bcrypt/argon2** — migração transparente no login.
3. **Rate limiting** no endpoint de autenticação.
4. **HSTS + CSP** no Nginx.
5. **Monitoramento externo** do `/api/health` (UptimeRobot / stack GOL).
6. (Se exigido) **SSO OIDC** com o IdP corporativo, mantendo perfis atuais.

Itens 1–4 são de baixo esforço e podem preceder o go-live no domínio GOL.

---

## 10. LGPD / dados pessoais

O sistema armazena dados funcionais de colaboradores (nome, matrícula/identificação, escala, férias, solicitações). Não armazena dados sensíveis (saúde, biometria) nem dados de passageiros.

- Acesso segregado por perfil; colaborador vê apenas a própria escala no portal.
- Base hospedada em ambiente com acesso restrito (SSH por chave, DB sem exposição).
- Em caso de migração para infra GOL, o enquadramento nas políticas internas de dados é direto (banco único, exportável por dump).

---

## 11. Riscos do cutover e mitigações

| Risco | Mitigação |
|-------|-----------|
| Propagação DNS / emissão de certificado | Preparar em paralelo; manter `pcoordenador.com.br` ativo até validação (os dois domínios podem coexistir no CORS/Nginx durante a transição) |
| CORS/login quebrar no novo FQDN | Checklist pós-cutover: login, `GET /api/health`, geração de escala, publicação |
| Exigência de SSO travar o go-live | Fase 1 com login atual + fase 2 SSO |
| Backup informal | Implementar item 1 do roadmap antes do go-live corporativo |
| Bus factor (deploy centralizado em uma pessoa) | Scripts versionados + este documento; opcionalmente migrar para pipeline CI/CD da GOL |

---

## 12. Perguntas para a reunião

1. FQDN final: `www.pcoordenador.voegol.com.br` ou outro padrão interno?
2. A aplicação pode permanecer no host atual com DNS GOL (modelo A), ou é mandatório infra interna (B)?
3. Quem emite/renova o certificado do subdomínio `voegol.com.br`?
4. SSO corporativo é requisito de go-live ou evolução?
5. Existe ambiente de homologação disponível e qual o processo (CAB) para DNS/firewall?
6. Qual time assume backup/monitoramento no modelo escolhido?

---

## 13. Conclusão

O sistema está em produção, containerizado, com separação de camadas, migrações versionadas, deploy scriptado e reprodutível, e superfície de exposição mínima. **Colocá-lo sob `voegol.com.br` é uma operação de DNS + TLS + configuração**, sem mudança de código.

Os gaps existentes (backup formal, hash de senha, rate limit) estão mapeados com plano de correção de baixo esforço, e a portabilidade da stack permite qualquer um dos três modelos de hospedagem que a TI preferir.

**Contato técnico:** Felipe Vidal  
**Artefatos de referência no repositório:** `docker-compose.prod.yml`, `infra/nginx/production-site.conf`, `scripts/deploy.ps1`, `scripts/deploy-remote.sh`, `scripts/vps-init.sh`, `backend/prisma/schema.prisma`
