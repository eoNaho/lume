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

O GitHub Actions publica `ghcr.io/eonaho/lume-server:main` quando mudanças em `server/` chegam à `main` e valida
o build em pull requests. Para usar a imagem publicada, deixe o pacote `lume-server` como público em **GitHub → Packages**
ou autentique o Docker no GHCR. Depois atualize o servidor com:

```bash
docker compose pull lume
docker compose up -d --no-build lume
```

Para fixar uma versão, defina `LUME_IMAGE=ghcr.io/eonaho/lume-server:sha-<hash-curto>` no `.env`. O build local com
`docker compose up -d --build` continua disponível para desenvolvimento.

1. Gere a chave em https://login.tailscale.com/admin/settings/keys (*Generate auth key*).
2. Ative **HTTPS Certificates** em https://login.tailscale.com/admin/dns (necessário para `https://`).
3. O servidor aparece em `https://lume.<seu-tailnet>.ts.net`. No celular, instale o Tailscale e entre na mesma conta.

**Se o computador que roda Docker já está conectado ao Tailscale**, também pode usar o Tailscale do próprio host:
rode `docker compose -f docker-compose.yml -f docker-compose.host-tailscale.yml up -d --build` e, no host,
`tailscale serve --bg 3000`. A porta do Lume fica presa a `127.0.0.1`; o Serve cria HTTPS privado para o nome
MagicDNS do host. O contêiner Tailscale fica disponível pelo perfil `sidecar` se preferir essa configuração.

**Funnel (URL pública, opcional):** no `.env`, `SERVE_CONFIG=serve.funnel.json` e recrie
(`docker compose up -d`). Também é preciso permitir Funnel para o nó nas *Access controls* do Tailscale
(atributo `funnel`). Com Funnel, qualquer um na internet alcança o login, então mantenha
`LUME_REGISTRATION=invite` e senhas fortes.

## Testar sem reconstruir o Docker

Para ver uma mudança do servidor na hora, pare o contêiner e rode direto do código. Usa o mesmo `./data`, então
o contêiner precisa estar parado:

```bash
cd server
docker compose stop lume
npm run dev:env        # lê o .env (LUME_PROVIDERS, etc.) e reinicia ao salvar
```

No emulador Android o servidor local é `http://10.0.2.2:3000`; no celular, o IP do computador na rede.
Quando terminar, `docker compose start lume`.

Sem Tailscale (só LAN/VPS com Caddy): descomente `ports` no compose e aponte seu proxy para `lume:3000`.

## Primeiro uso

O **primeiro cadastro** feito pelo app vira administrador. Os demais precisam de convite:

```bash
docker compose exec lume node dist/cli.js invite
```

Outros comandos: `users`, `reset-password <usuario> <senha>`, `backup`.

## Catálogo e fontes de livros

Além dos arquivos de cada pessoa, o servidor tem um **catálogo compartilhado**: uma biblioteca única que todas as
contas veem e da qual baixam pelo app (em **Estante → ícone de nuvem**). Cada pessoa continua com estante, progresso e
notas só dela; o catálogo guarda só os arquivos, e o mesmo arquivo nunca é guardado duas vezes (compara o SHA-256).

Os livros entram no catálogo de dois jeitos:

1. **Publicar:** quem já enviou um livro ao próprio espaço publica para todos (`POST /v1/library/publish`).
2. **Fontes (providers):** o servidor busca e baixa de fontes que o **admin liga**:

| Fonte | O que traz | Como ligar |
|---|---|---|
| `gutenberg` | Project Gutenberg (domínio público), EPUB | `LUME_PROVIDERS` (ligada por padrão) |
| `openlibrary` | Open Library / Internet Archive. Busca por título, autor ou ISBN e importa edições de acesso público, em EPUB ou PDF | `LUME_PROVIDERS` (ligada por padrão) |
| `zlib` | Cliente oficial Z-Library, autenticado pela sessão configurada no servidor; EPUB, PDF e CBZ | `LUME_PROVIDERS` (opcional) |
| `annas` | Anna's Archive. Busca por título, autor, ISBN ou MD5 e baixa a edição escolhida com a chave da conta | `LUME_PROVIDERS` (opcional, exige `LUME_ANNAS_KEY`) |
| `hqnow` | HQ Now. Quadrinhos em português: busca por série e importa cada capítulo como CBZ montado pelo servidor | `LUME_PROVIDERS` (opcional) |
| `mangadex` | MangaDex. Busca mangás e importa volumes disponíveis como CBZ, com créditos aos grupos de tradução | `LUME_PROVIDERS` (opcional) |
| qualquer nome | Catálogo **OPDS 1.x (Atom)** sem autenticação, com livros para baixar ou busca anunciada no feed | `LUME_OPDS_FEEDS` |

```env
LUME_PROVIDERS=gutenberg,openlibrary,zlib,hqnow   # vazio = nenhuma fonte embutida
LUME_OPEN_LIBRARY_CONTACT=                # e-mail de contato opcional no User-Agent das buscas
LUME_ANNAS_KEY=                             # chave secreta da conta da Anna's Archive
LUME_ANNAS_BASE_URL=https://annas-archive.gd # espelho https da Anna's Archive
LUME_OPDS_FEEDS=casa=http://100.64.0.2:8080/opds
LUME_PROVIDER_IMPORT=users                  # users = qualquer pessoa logada | admin = só administradores
LUME_PROVIDER_MAX_MB=100                    # tamanho máximo de um livro baixado de uma fonte
LUME_PROVIDER_HOURLY_LIMIT=20               # importações por pessoa por hora (0 = sem limite)
```

**MangaDex.** Acrescente `mangadex` em `LUME_PROVIDERS` e reinicie o servidor. A busca usa a API pública; os volumes são importados como CBZ e incluem `ComicInfo.xml` com créditos ao MangaDex e aos grupos de tradução. Capítulos sem volume são agrupados em blocos de até dez. Capítulos externos e volumes incompletos não são importados. Sem filtro de idioma, a fonte procura traduções em português brasileiro ou inglês. A disponibilidade depende da API e dos servidores de imagens do MangaDex.

A fonte Open Library prioriza edições em português quando disponíveis. Antes de baixar, o servidor verifica a
disponibilidade no Internet Archive. Se o EPUB estiver ausente, for inválido ou passar do limite e houver um PDF
público da mesma edição, o servidor tenta o PDF. Buscas idênticas são reutilizadas por até 10 minutos e as novas
são espaçadas para respeitar o limite da API.

**Z-Library.** O cliente oficial `heartleo/zlib` é incluído na imagem Docker. Para habilitar a fonte, acrescente `zlib`
em `LUME_PROVIDERS`, reconstrua o servidor e entre na conta dentro do contêiner:

```bash
# no .env: LUME_PROVIDERS=gutenberg,openlibrary,zlib
docker compose up -d --build
docker compose exec lume zlib doctor
docker compose exec lume zlib login --domain https://<domínio-disponível>
```

A sessão fica em `LUME_ZLIB_HOME` (`/data/zlib-home` por padrão), dentro do volume persistente `./data`. Não coloque
senha, cookies ou `session.json` no repositório nem os compartilhe. A busca e a importação acontecem pelo servidor;
depois o app baixa o arquivo para o celular e o registra na estante. O executável é compilado da versão `v0.0.16`
do projeto [heartleo/zlib](https://github.com/heartleo/zlib), sob licença MIT; o texto da licença fica em
`/licenses/zlib-LICENSE` na imagem.

**Anna's Archive.** A fonte `annas` lê a página de resultados do espelho, extrai o MD5 de cada edição e pede o download
rápido usando a **chave secreta da sua conta** (a mesma que autoriza o fast download no site). A chave fica só na
configuração do servidor, não é gravada no banco, no app nem nos logs, e o servidor troca por um cookie de sessão em
memória. Para habilitar:

```bash
# no .env
LUME_PROVIDERS=gutenberg,openlibrary,annas
LUME_ANNAS_KEY=<chave da conta>
LUME_ANNAS_BASE_URL=https://annas-archive.gd
docker compose up -d --build
```

A busca aceita título, autor, ISBN ou MD5. Só entram edições em **EPUB, PDF ou CBZ** — os outros formatos do site não
abrem no Lume. A chave é conferida na primeira busca; se o espelho mudar de domínio, atualize `LUME_ANNAS_BASE_URL` e
reinicie o servidor. **Confira o domínio antes de salvar a chave**: ela é enviada ao host configurado, e domínios antigos
da Anna's Archive já foram reaproveitados por terceiros. A Anna's Archive é uma biblioteca-sombra que indexa material
protegido por direitos autorais: use esta fonte apenas para conteúdo que você tem o direito de acessar. A
responsabilidade pelo uso é de quem configura a chave e importa os livros.

**HQ Now.** A fonte `hqnow` usa a API GraphQL pública do site para buscar séries e capítulos. O HQ Now não oferece
arquivo pronto: cada capítulo é uma sequência de imagens, então o servidor baixa as páginas e monta um **CBZ** (zip sem
compressão) antes de colocar o capítulo no catálogo. A busca devolve um resultado por capítulo, com o nome da série no
título. Não há chave nem conta. Para habilitar, acrescente `hqnow` em `LUME_PROVIDERS` e reinicie o servidor:

```bash
# no .env
LUME_PROVIDERS=gutenberg,openlibrary,hqnow
docker compose up -d --build
```

Só entram páginas de imagem servidas por `static.hq-now.com`; uma resposta que não seja JPEG, PNG, GIF ou WebP é
recusada. O HQ Now é um site de terceiros que publica quadrinhos protegidos por direitos autorais: use esta fonte apenas
para conteúdo que você tem o direito de acessar. A responsabilidade pelo uso é de quem administra o servidor.

**Segurança.** As fontes HTTP (Gutenberg, Open Library, Anna's Archive, HQ Now e OPDS) passam por uma porta (`src/providers/net.ts`):

- só os hosts da própria fonte são acessados, **inclusive a cada redirecionamento** (o app nunca fala direto com a fonte,
  nem para as capas: o servidor repassa);
- na Anna's Archive, o link do arquivo vem do próprio espelho; o servidor aceita o host público que ele indicar, mas
  recusa `http`, rede interna, loopback, link-local e portas estranhas — e confere o arquivo pelo conteúdo;
- no HQ Now, a API fica em `admin.hq-now.com` e as páginas em `static.hq-now.com`; cada imagem é conferida pelo
  conteúdo e o CBZ final também respeita o limite de tamanho do servidor;
- só `https`, sem usuário/senha na URL e sem porta estranha; endereços da rede interna, de loopback, de link-local
  (como `169.254.169.254`) e do Tailscale são recusados nessas fontes;
- a Z-Library usa o cliente oficial autenticado, com domínios HTTPS verificados pelo próprio cliente; o arquivo é salvo
  numa pasta temporária exclusiva e tem tempo, tamanho e formato conferidos antes de entrar no catálogo;
- um catálogo **OPDS** cadastrado pelo admin pode ficar na rede interna e usar `http` (por exemplo, um Calibre em casa),
  mas o servidor só acessa **aquele host**;
- o formato é conferido pelo **conteúdo** do arquivo (EPUB, PDF ou CBZ), não pelo nome nem pelo que a fonte declarou;
  uma página HTML no lugar do livro é recusada;
- há limite de tamanho, de tempo, de importações por hora e **uma importação por pessoa de cada vez**.

> O admin escolhe quais fontes ficam disponíveis para as contas deste servidor.

### Catálogo OPDS (leitores de terceiros)

Com `LUME_OPDS_SERVER=true`, use **Ajustes → Conta e servidor → Acesso OPDS** no Lume para gerar um link de leitura. Cadastre esse link no KOReader, Moon+ Reader ou outro leitor OPDS. O catálogo aceita busca por título e autor, navegação por autor e gênero e download com retomada.

- Cada conta tem um link ativo. Gerar outro invalida o anterior. Use **Revogar link** para encerrar o acesso.
- O link só abre o catálogo compartilhado. Arquivos pessoais, notas e progresso continuam protegidos pela sessão do Lume.
- Use **HTTPS**, por exemplo com Tailscale Serve. Trate o link como uma senha e omita a query string dos logs de qualquer proxy configurado na frente do servidor.
- Clientes antigos ainda podem acessar `/opds` com usuário e senha via HTTP Basic. Após dez falhas em um minuto, o IP aguarda um minuto.

### Sincronização com o KOReader (kosync)

O servidor fala o protocolo de sincronização de progresso do KOReader em `/kosync`. No app: **Ajustes → Conta e servidor → Sincronizar com o KOReader**, defina uma senha só para o KOReader. No KOReader: **Ferramentas → Sincronização de progresso → Servidor personalizado**, com `https://<seu-servidor>/kosync`, o seu usuário do Lume e essa senha.

- A senha é separada porque o KOReader manda só o MD5 dela; o servidor guarda `scrypt(md5(senha))`. Sem senha definida, ninguém entra. Contas não são criadas pelo KOReader.
- O livro é reconhecido pelo arquivo (o "partial MD5" do KOReader, calculado uma vez para cada arquivo seu e do catálogo).
- KOReader → Lume: a porcentagem vira o progresso do livro, em qualquer formato. Lume → KOReader: em PDF e CBZ, pela página; no EPUB o KOReader usa uma posição interna (xpointer) que o Lume não tem, então ele recebe a última posição de outro KOReader.
- 10 tentativas erradas em um minuto bloqueiam o IP por um minuto.

## Backup

Todo dia às `LUME_BACKUP_HOUR` (padrão 4h) o servidor grava `<backup>/AAAAMMDD-HHMMSS/` com `lume.db`
(cópia online do SQLite), `files/` e `library/` (o catálogo). Os arquivos usam *hardlinks*, então um backup extra quase não ocupa espaço.
Fica só com os últimos `LUME_BACKUP_KEEP` (14).

> Hardlink protege de apagar sem querer, **não** de disco quebrado. Aponte `BACKUP_PATH` para **outro disco**
> (nesse caso os arquivos são copiados de verdade) ou sincronize a pasta com rclone/restic.

**Restaurar:** pare o servidor, copie `lume.db` para `data/lume.db` (apague `lume.db-wal`/`-shm`)
`files/` para `data/files/` e `library/` para `data/library/`, e suba de novo.

## Configuração (variáveis de ambiente)

| Variável | Padrão | O que faz |
|---|---|---|
| `LUME_REGISTRATION` | `invite` | `invite`, `open` ou `closed` |
| `LUME_QUOTA_MB` | `0` | Cota de arquivos por pessoa (0 = sem limite) |
| `LUME_MAX_UPLOAD_MB` | `512` | Tamanho máximo de um arquivo (audiolivros M4B longos podem passar disso: aumente se precisar) |
| `LUME_SESSION_DAYS` | `90` | Validade do login em cada aparelho |
| `LUME_BACKUP_*` | 4h / 14 | Hora, quantidade e pasta |
| `LUME_PROVIDERS` | `gutenberg,openlibrary` | Fontes embutidas ligadas (veja acima) |
| `LUME_OPEN_LIBRARY_CONTACT` | vazio | E-mail de contato enviado à Open Library no cabeçalho das buscas |
| `LUME_ZLIB_HOME` | `/data/zlib-home` | Pasta persistente da sessão do cliente zlib |
| `LUME_ZLIB_BINARY` | `zlib` | Caminho do executável zlib |
| `LUME_ANNAS_KEY` | vazio | Chave secreta da conta da Anna's Archive (só no servidor, nunca no app ou nos logs) |
| `LUME_ANNAS_BASE_URL` | `https://annas-archive.gd` | Espelho https da Anna's Archive |
| `LUME_OPDS_FEEDS` | vazio | Catálogos OPDS: `id=url,id=url` |
| `LUME_OPDS_SERVER` | `false` | Serve o catálogo em OPDS (`/opds`) para KOReader, Moon+ Reader, Librera etc. Veja "Catálogo OPDS" |
| `LUME_PROVIDER_IMPORT` | `users` | Quem importa das fontes: `users` ou `admin` |
| `LUME_PROVIDER_MAX_MB` | `100` | Tamanho máximo de um livro vindo de uma fonte |
| `LUME_PROVIDER_HOURLY_LIMIT` | `20` | Importações por pessoa por hora (0 = sem limite) |

## API (resumo)

`POST /v1/auth/register|login|logout` · `GET/PATCH /v1/me` · `GET /v1/sync/pull?cursor=` · `POST /v1/sync/push` ·
`PUT/GET/DELETE /v1/files/:bookId` (GET aceita `Range`) ·
`GET /v1/library?q=&limit=&offset=` · `GET /v1/library/:id` · `GET /v1/library/:id/file` (aceita `Range`) · `GET /v1/library/:id/cover` ·
`POST /v1/library/publish` · `DELETE /v1/library/:id` (admin ou quem publicou) ·
`GET /v1/providers` · `GET /v1/providers/search?q=&page=&language=&format=&fromYear=&toYear=` (busca global) ·
`GET /v1/providers/:id/search?q=&page=&language=&format=&fromYear=&toYear=` · `GET /v1/providers/:id/cover?u=` · `POST /v1/providers/:id/import` · `GET /v1/stats/me?today=` ·
`GET /v1/leaderboard?period=week|month|year|all&today=` · `GET /v1/feed` · `POST /v1/diagnostics` · `POST /v1/convert/cbz` + `GET /v1/convert/:id` (CBR → CBZ) · `GET/PUT/DELETE /v1/kosync/key` · `/kosync/*` (KOReader) · `/v1/admin/*` (convites, usuários, backups, diagnósticos).

A busca global (`/v1/providers/search`) devolve uma lista só, ordenada por relevância (título exato, começo do título, palavras no título, depois no autor; o que dá para baixar vem antes; a ordem de cada fonte desempata). A mesma obra (título principal igual e um nome de autor em comum) em várias fontes vira um resultado, o melhor, com as outras em `alsoIn`.

`POST /v1/convert/cbz` recebe um CBR (RAR, inclusive RAR5) em multipart e o converte em CBZ com o unRAR (node-unrar-js); o app baixa o resultado em `GET /v1/convert/:id`. Nada fica guardado: o CBZ some em 15 minutos e só quem enviou pode baixar. Uma conversão por pessoa de cada vez, 20 por hora; até 1 GB descompactado.

`POST /v1/diagnostics` recebe o diagnóstico que a pessoa decidiu enviar pelo app (Ajustes → suporte → "Enviar ao meu servidor"; nunca é automático). Limite de 5 envios por minuto; os relatórios ficam 30 dias (no máximo 500) e só admins os veem em `GET /v1/admin/diagnostics`.

O feed legado `GET /v1/feed` retorna livros concluídos. `GET /v1/feed?types=all&limit=100` inclui publicações explícitas de livros, resenhas e metas. `GET /v1/feed/preferences` consulta as escolhas por tipo e `PATCH /v1/feed/preferences` recebe `{ "books": boolean, "reviews": boolean, "goals": boolean }`. Todas começam desativadas; desligar uma delas oculta as publicações correspondentes para outras contas. A preferência geral de aparecer no placar também controla a visibilidade. O próprio autor continua vendo suas publicações.

`POST /v1/feed/posts` cria uma publicação com `type` igual a `book_added` (campos `title`, `author`), `review` (`title`, `author`, `text`) ou `goal` (`text`); a escolha correspondente precisa estar ativa. `DELETE /v1/feed/posts/:id` exclui uma publicação da própria conta. Resenhas sincronizadas não são publicadas sem essa ação.

Ao enviar `background: true` na importação, o app recebe o livro se ele já estiver no catálogo ou recebe
`202` com um `jobId`. A conta que iniciou a importação acompanha as etapas em `GET /v1/providers/imports/:jobId`.
O resultado fica disponível por dez minutos após a conclusão, enquanto o servidor estiver em execução.

## Desenvolvimento

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # testes de integração (contas, sincronização, arquivos, catálogo e fontes)
```
# Voz neural opcional

O leitor pode usar uma voz Piper executada no seu servidor, além das vozes já instaladas no telefone. Para acrescentá-la à instalação Docker existente, no diretório `server` rode:

```sh
docker compose -f docker-compose.yml -f docker-compose.tts.yml up -d --build
```

O primeiro início baixa o modelo `pt_BR-faber-medium` (aproximadamente 63 MB) para um volume Docker. Para trocar o modelo, defina `PIPER_VOICE` no `.env` e recrie o serviço. A opção Servidor no leitor usa o idioma e a voz desse modelo; o texto é enviado em trechos ao servidor e não é salvo por esse recurso. O Piper usa a licença GPL-3.0 e cada modelo tem seus próprios termos: confira o `MODEL_CARD` da voz antes de usá-la. A voz do aparelho continua disponível sem instalar esse serviço.

Também é possível conectar uma instância Piper HTTP 1.3 existente definindo `LUME_TTS_URL` no servidor (por exemplo, `http://piper:5000`). Ela deve ficar em rede privada e oferecer `POST /`. A rota do Lume exige autenticação. A resposta de disponibilidade indica configuração, não garante que o motor esteja online.
