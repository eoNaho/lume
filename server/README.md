# Lume Server

Servidor próprio do Lume: contas com senha (uma por pessoa), sincronização, arquivos dos livros,
horas e metas, placar entre perfis e backup automático. Fastify + SQLite, num único contêiner.

## Subir (Docker + Tailscale)

```bash
cd server
cp .env.example .env        # preencha TS_AUTHKEY
docker compose up -d --build
docker compose logs -f lume
```

1. Gere a chave em https://login.tailscale.com/admin/settings/keys (*Generate auth key*).
2. Ative **HTTPS Certificates** em https://login.tailscale.com/admin/dns (necessário para `https://`).
3. O servidor aparece em `https://lume.<seu-tailnet>.ts.net`. No celular, instale o Tailscale e entre na mesma conta.

**Funnel (URL pública, opcional):** no `.env`, `SERVE_CONFIG=serve.funnel.json` e recrie
(`docker compose up -d`). Também é preciso permitir Funnel para o nó nas *Access controls* do Tailscale
(atributo `funnel`). Com Funnel, qualquer um na internet alcança o login, então mantenha
`LUME_REGISTRATION=invite` e senhas fortes.

Sem Tailscale (só LAN/VPS com Caddy): descomente `ports` no compose e aponte seu proxy para `lume:3000`.

## Primeiro uso

O **primeiro cadastro** feito pelo app vira administrador. Os demais precisam de convite:

```bash
docker compose exec lume node dist/cli.js invite
```

Outros comandos: `users`, `reset-password <usuario> <senha>`, `backup`.

## Backup

Todo dia às `LUME_BACKUP_HOUR` (padrão 4h) o servidor grava `<backup>/AAAAMMDD-HHMMSS/` com `lume.db`
(cópia online do SQLite) e `files/`. Os arquivos usam *hardlinks*, então um backup extra quase não ocupa espaço.
Fica só com os últimos `LUME_BACKUP_KEEP` (14).

> Hardlink protege de apagar sem querer, **não** de disco quebrado. Aponte `BACKUP_PATH` para **outro disco**
> (nesse caso os arquivos são copiados de verdade) ou sincronize a pasta com rclone/restic.

**Restaurar:** pare o servidor, copie `lume.db` para `data/lume.db` (apague `lume.db-wal`/`-shm`)
e `files/` para `data/files/`, e suba de novo.

## Configuração (variáveis de ambiente)

| Variável | Padrão | O que faz |
|---|---|---|
| `LUME_REGISTRATION` | `invite` | `invite`, `open` ou `closed` |
| `LUME_QUOTA_MB` | `0` | Cota de arquivos por pessoa (0 = sem limite) |
| `LUME_MAX_UPLOAD_MB` | `512` | Tamanho máximo de um arquivo |
| `LUME_SESSION_DAYS` | `90` | Validade do login em cada aparelho |
| `LUME_BACKUP_*` | 4h / 14 | Hora, quantidade e pasta |

## API (resumo)

`POST /v1/auth/register|login|logout` · `GET/PATCH /v1/me` · `GET /v1/sync/pull?cursor=` · `POST /v1/sync/push` ·
`PUT/GET/DELETE /v1/files/:bookId` (GET aceita `Range`) · `GET /v1/stats/me?today=` ·
`GET /v1/leaderboard?period=week|month|year|all&today=` · `GET /v1/feed` · `/v1/admin/*` (convites, usuários, backups).

## Desenvolvimento

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 24 testes de integração
```
