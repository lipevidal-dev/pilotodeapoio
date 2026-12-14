# Ficha de rede e hospedagem — PCoordenador (Cyber / Segurança da Informação)

| Campo | Valor |
|--------|--------|
| **Sistema** | PCoordenador — Escala PAO/APAO |
| **Finalidade do documento** | Inventário de rede, DNS, hosts, portas e superfície de exposição para análise de Cyber / SI |
| **Ambiente** | Produção |
| **Data de coleta** | 17/07/2026 |
| **Responsável técnico** | Felipe Vidal (desenvolvimento e operação) |
| **Classificação** | Uso interno — sem senhas, tokens ou segredos |

> Este arquivo **não contém** credenciais (`JWT_SECRET`, senhas de banco, chaves SSH). Solicite segregadamente se necessário.

---

## 1. Identidade pública (FQDN e URLs)

| Item | Valor |
|------|--------|
| Domínio apex | `pcoordenador.com.br` |
| Host web (canônico) | `www.pcoordenador.com.br` |
| URL pública (SPA admin + portal) | https://www.pcoordenador.com.br |
| API pública | https://www.pcoordenador.com.br/api |
| Health check | https://www.pcoordenador.com.br/api/health |
| Protocolo | HTTPS (TLS 1.2+) |
| Redirect HTTP → HTTPS | Sim (Certbot / Nginx) |

**Proposta corporativa (GOL), se aplicável:** `www.pcoordenador.voegol.com.br` (ainda não publicado — depende de DNS/TLS corporativos).

---

## 2. DNS (estado observado em 17/07/2026)

| Tipo | Nome | Valor / alvo | TTL (aprox.) |
|------|------|----------------|--------------|
| **A** | `pcoordenador.com.br` | **`2.25.161.166`** (IPv4) | ~3600 s |
| **CNAME** | `www.pcoordenador.com.br` | `pcoordenador.com.br` | ~3600 s |
| **NS** | `pcoordenador.com.br` | `d.sec.dns.br`, `f.sec.dns.br` | — |
| **SOA** | `pcoordenador.com.br` | Primário `d.sec.dns.br` / admin `hostmaster.registro.br` | — |
| **PTR** (reverso do IP) | `2.25.161.166` | `srv1724316.hstgr.cloud` | — |

### Interpretação rápida

- O site resolve em **IPv4 único**: `2.25.161.166`.
- `www` é alias (CNAME) do apex.
- Zona DNS gerenciada via **Registro.br** (nameservers `*.sec.dns.br`).
- PTR aponta para hostname de nuvem **Hostinger** (`hstgr.cloud`) — indica VPS/cloud Hostinger.

### Registros não observados / a confirmar com o provedor

| Tipo | Status |
|------|--------|
| AAAA (IPv6) | Não observado na consulta desta data |
| MX | Não observado (e-mail do domínio pode não estar em uso no app) |
| TXT (SPF/DKIM/DMARC) | Não observado nesta coleta — validar se houver envio de e-mail pelo domínio |
| CAA | Não coletado nesta ficha — validar se política de CA for exigência Cyber |

---

## 3. Endereçamento IP e host

| Item | Valor |
|------|--------|
| **IPv4 público (produção)** | `2.25.161.166` |
| IPv6 público | Não publicado / não resolvido nesta coleta |
| Hostname reverso (PTR) | `srv1724316.hstgr.cloud` |
| Provedor aparente | Hostinger Cloud / VPS |
| Path de deploy no servidor | `/opt/pilotodeapoiov2` |
| SO esperado | Linux (Ubuntu/Debian) com Docker + Nginx + UFW |

### Endereços **não** públicos (somente no host / Docker)

| Serviço | Bind no host | Observação |
|---------|--------------|------------|
| SPA (container `admin`) | `127.0.0.1:8080` → container `:80` | Não acessível da Internet diretamente |
| API (container `backend`) | `127.0.0.1:3333` → container `:3333` | Não acessível da Internet diretamente |
| PostgreSQL (container `db`) | **sem publish de porta no host** | Só rede interna Docker (`db:5432`) |

---

## 4. Portas e firewall (superfície externa)

### Portas esperadas na Internet (host)

| Porta | Proto | Serviço | Exposição |
|------:|-------|---------|-----------|
| **443** | TCP | HTTPS (Nginx) | **Pública** — entrada principal da aplicação |
| **80** | TCP | HTTP (Nginx) | **Pública** — redirect / ACME (Let's Encrypt) |
| **22** | TCP | SSH | **Pública** (restrita por UFW; recomendado restringir por IP/VPN) |

### Portas **não** expostas à Internet (por desenho)

| Porta | Serviço | Motivo |
|------:|---------|--------|
| 3333 | API Node/Fastify | Bind apenas em `127.0.0.1` |
| 8080 | Nginx do container admin | Bind apenas em `127.0.0.1` |
| 5432 | PostgreSQL | Sem publish no Compose de produção |

### Firewall do host (UFW — provisionamento padrão)

Política aplicada nos scripts de init (`scripts/vps-init.sh` / `fix-ssh-on-vps.sh`):

- `allow OpenSSH` (ou `22/tcp`)
- `allow 80/tcp`
- `allow 443/tcp`
- `ufw enable`

**Pedido típico a Cyber:** validar se SSH deve permanecer aberto na Internet ou migrar para bastion/VPN/allowlist de IPs corporativos.

---

## 5. TLS / certificado

| Item | Valor observado |
|------|-----------------|
| Emitente | Let's Encrypt (`YE1`) |
| Subject (CN) | `pcoordenador.com.br` |
| SANs esperados | `pcoordenador.com.br`, `www.pcoordenador.com.br` |
| Validade (coleta) | de **03/07/2026** até **01/10/2026** |
| Renovação | Automática via Certbot no host |
| Header Server (resposta HTTPS) | `nginx/1.22.1` (Nginx do **host**) |

---

## 6. Topologia de rede da aplicação

```
Internet
   │
   │  TCP 443 (HTTPS) / TCP 80 (HTTP→HTTPS)
   ▼
┌──────────────────────────────────────────────┐
│  Host VPS  —  IPv4 2.25.161.166              │
│  Nginx (TLS termination + reverse proxy)     │
│                                              │
│   /        ──▶  127.0.0.1:8080  (admin SPA)  │
│   /api/*   ──▶  127.0.0.1:3333  (backend)    │
└───────────────────────┬──────────────────────┘
                        │ rede Docker interna
                        ▼
                 PostgreSQL :5432
                 (sem porta no host)
```

### Fluxo resumido

1. Cliente acessa `https://www.pcoordenador.com.br`.
2. DNS resolve para `2.25.161.166`.
3. Nginx do host termina TLS e faz proxy:
   - páginas → container admin;
   - `/api/` → container backend.
4. Backend fala com o Postgres pelo hostname Docker `db`.

---

## 7. Controles de aplicação relevantes para Cyber

| Controle | Detalhe |
|----------|---------|
| Autenticação | JWT (segredo só no servidor, `.env.prod`) |
| CORS | Allowlist: `https://pcoordenador.com.br`, `https://www.pcoordenador.com.br` |
| Banco | Sem exposição pública; credencial só no host |
| Containers | `restart: unless-stopped` |
| Entrada única | Todo tráfego externo passa pelo Nginx do host |
| Health | `GET /api/health` (sem dados sensíveis) — usado para monitoramento básico |

---

## 8. Stack (contexto, não é inventário de vulnerabilidade)

| Camada | Tecnologia |
|--------|------------|
| Frontend | Angular 19 (SPA) servido por Nginx Alpine no container |
| API | Node.js 22 + Fastify 5 |
| Banco | PostgreSQL 16 |
| Orquestração | Docker Compose (`docker-compose.prod.yml`) |
| Proxy/TLS | Nginx no host + Certbot |

---

## 9. Checklist sugerido para Cyber / SI

- [ ] Confirmar se o IPv4 `2.25.161.166` está na allowlist/monitoramento corporativo (se houver)
- [ ] Definir política de SSH (Internet aberta vs. VPN / IP fixo / bastion)
- [ ] Revisar renovação TLS e alerta de expiração (hoje Let's Encrypt ~90 dias)
- [ ] Decidir se o domínio corporativo `*.voegol.com.br` usará **CNAME/A → este host** ou **migração de infra**
- [ ] Se houver e-mail no domínio: exigir SPF/DKIM/DMARC
- [ ] Avaliar WAF / rate-limit / IDS no perímetro (hoje: Nginx + UFW no host)
- [ ] Definir retenção de logs (Nginx access/error + Docker) e destino SIEM, se aplicável
- [ ] Homologação isolada (`hml.*`) antes de cutover de domínio corporativo
- [ ] Inventariar contas admin e política de senha/SSO corporativo

---

## 10. Contatos e artefatos técnicos

| Item | Referência |
|------|------------|
| Documentação de arquitetura / TI | `docs/relatorio-ti-gol-dominio-pcoordenador.md` |
| Compose de produção | `docker-compose.prod.yml` |
| Site Nginx (template) | `infra/nginx/production-site.conf` |
| Provisionamento VPS | `scripts/vps-init.sh` |
| Deploy | `scripts/deploy.ps1` / `scripts/deploy-remote.sh` |

---

## 11. Resumo executivo (1 parágrafo)

O PCoordenador está em produção em **`https://www.pcoordenador.com.br`**, resolvendo DNS (**A**) para o IPv4 **`2.25.161.166`** (Hostinger). A superfície pública é **80/443** (e SSH **22**). API e banco **não** são publicados diretamente: ficam em `127.0.0.1` / rede Docker atrás do Nginx com TLS Let's Encrypt. Para integração ao perímetro GOL, as decisões centrais são DNS/FQDN, política SSH e se a carga permanece neste host ou migra para infra corporativa.

---

*Documento gerado para envio ao time de Cyber / Segurança. Atualizar IPs e certificados se houver mudança de VPS ou cutover de domínio.*
