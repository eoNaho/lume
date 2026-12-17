# Lume

<p align="center">
  <img src="assets/readme-banner.png" alt="Livros iluminados por uma luz quente sobre um fundo escuro" width="100%">
</p>

**Sua biblioteca, no seu ritmo.** Lume é um app open source de leitura feito com React Native e Expo, com APK para Android e suporte a builds de desenvolvimento para iOS. Organize livros, leia EPUB, PDF, CBZ e TXT e acompanhe seu progresso. Se quiser, conecte seu próprio servidor para sincronizar entre dispositivos.

O projeto combina uma interface pensada para leitura — incluindo tema AMOLED — com uma arquitetura modular em que cada função pode ser adicionada sem acoplar os módulos entre si.

## Navegação

- [Começar](#começar)
- [Recursos](#recursos)
- [Arquitetura](#arquitetura)
- [AMOLED](#amoled)
- [Temas e efeitos de capa](#temas-e-efeito-de-capa)
- [Dados e sincronização](#dados-e-sincronização)
- [Servidor próprio](#servidor-próprio)
- [Formatos de leitura](#formatos-de-leitura)
- [Limitações conhecidas](#o-que-ainda-não-está-pronto)
- [Contribuir](#contribuir)
- [Licença](#licença)

## Começar

### Requisitos

- Node.js e npm
- Para rodar no Android localmente: Android SDK configurado (`ANDROID_HOME` ou `android/local.properties`)
- Para rodar no iOS localmente: macOS e Xcode

### Instalar e iniciar

```bash
npm install
npx expo start
```

Abra o app no aparelho com **Expo Go** pelo QR code. Para um build nativo de desenvolvimento:

```bash
npx expo run:android
npx expo run:ios
```

O endereço do servidor é opcional. Copie `.env.example` para `.env` para sugerir um endereço durante o desenvolvimento. Na primeira abertura, o Lume oferece três passos para importar um livro, escolher o tema e definir a meta diária.

### Verificações

```bash
npx tsc --noEmit
npm run lint
npm test
```

O Biome verifica regras de correção no app e no servidor. Para formatar arquivos específicos, use `npm run format -- caminho/do/arquivo.ts`.

Os testes do servidor são independentes: `cd server && npm test`.

### Gerar um APK

`npm run release` compila o APK **localmente** (precisa de JDK 17 e do Android SDK; sem EAS) e cuida do resto: sobe a versão, escreve o `CHANGELOG.md` a partir dos commits e guarda o arquivo em `releases/`.

```bash
npm run release -- status              # versão atual, o que entraria no changelog e se o ambiente está pronto
npm run release -- patch --dry-run     # simula, sem escrever nada
npm run release                        # 0.1.0 -> 0.1.1: versão, changelog, APK, commit e tag (não envia nada)
npm run release -- minor --install     # 0.1.x -> 0.2.0 e instala no celular por USB (adb)
npm run release -- beta --github       # 0.2.9 -> 0.2.10-beta.1 (de novo: beta.2); vai como pré-lançamento e o updater do app ignora
npm run release -- patch               # 0.2.10-beta.2 -> 0.2.10: fecha a versão final
npm run release -- --github            # sobe o commit e a tag e cria o release no GitHub com o APK anexado
npm run release -- build               # só compila o APK atual, sem mexer em versão nem no Git
npm run release -- install             # instala o APK mais novo de releases/
```

- O `versionCode` do Android sobe a cada release; é isso que permite instalar uma versão por cima da outra.
- O APK sai só com **arm64-v8a** (menor e mais rápido). Use `--all-abis` para emulador x86 ou aparelhos antigos de 32 bits.
- Builds locais sem credenciais usam a chave de debug para teste. O canal público exige uma chave dedicada, mantida entre as versões. O Android só instala um APK por cima de outro com assinatura compatível e `versionCode` maior.
- **Windows:** o build nativo falha com `ninja: error: mkdir(...)` quando um caminho passa de 260 caracteres, e só habilitar "caminhos longos" no Windows não basta, porque o Ninja do CMake 3.22.1 (padrão do Android Gradle Plugin) não os entende. O CLI usa sozinho o CMake 3.31.x do SDK (instale com `sdkmanager "cmake;3.31.6"`, ou pelo Android Studio em SDK Tools) e avisa se não achar. Habilite também os caminhos longos (`LongPathsEnabled = 1`). No Linux e no GitHub Actions nada disso é necessário.
- Se o build falhar, o CLI desfaz as mudanças em `app.json`, `package.json` e `CHANGELOG.md` e não faz commit. Se o projeto nativo ficar estragado, rode com `--clean`.
**GitHub Actions.** Em `.github/workflows/`:

- `release.yml`: ao chegar uma tag `v*` no GitHub (`npm run release -- --push`), compila e assina o APK, gera as notas e publica o APK, o `.sha256` e o `update.json`. Também dá para rodar à mão (Actions → Release → *Run workflow*) para completar uma publicação da mesma tag.
- `ci.yml`: typecheck e testes em todo push na `main` e em todo pull request.

A **descrição do release** sai sozinha dos commits desde a tag anterior, agrupados por tipo (`feat` → Novidades, `fix` → Correções, `perf` → Desempenho, o resto em Outras mudanças), com instruções de instalação, o hash do APK e o link de comparação entre as versões. Para ver o texto antes de publicar: `npm run release:notes -- v0.2.0`. Quanto mais seguidas as mensagens de commit (`feat: ...`, `fix(leitor): ...`), melhor o resultado; merges e commits de release ficam de fora.

O workflow confere que a tag bate com a versão do `app.json`. O CLI e o CI geram o `update.json` a partir do APK final, com versão, `versionCode`, nome do arquivo, arquiteturas, SHA-256, certificado e API mínima do Android.

#### Assinatura do canal Android

Gere um keystore PKCS12 dedicado ao Lume e mantenha uma cópia protegida fora do repositório. O mesmo keystore precisa assinar as próximas versões. O `keytool` solicita a senha de forma interativa.

```bash
keytool -genkeypair -storetype PKCS12 -keystore lume-release.p12 -alias lume -keyalg RSA -keysize 4096 -validity 10000
keytool -list -v -keystore lume-release.p12 -alias lume
```

| Configuração | CLI local | GitHub Actions |
|---|---|---|
| Keystore | `LUME_APK_KEYSTORE` com o caminho do arquivo | Secret `LUME_APK_KEYSTORE_BASE64` com o arquivo codificado em Base64 |
| Alias | `LUME_APK_KEY_ALIAS` | Secret de mesmo nome |
| Senhas | `LUME_APK_STORE_PASSWORD` e `LUME_APK_KEY_PASSWORD` | Secrets de mesmo nome |
| SHA-256 do certificado, sem separadores | `LUME_APK_CERT_SHA256` | Variável de repositório de mesmo nome |

#### Migração do APK de teste e validação do canal

Confira a assinatura de um APK anterior com `apksigner verify --print-certs caminho.apk`. Se ele foi assinado com a chave de debug e a versão oficial usa a chave de produção, o Android exige uma instalação nova. Verifique a recuperação num aparelho de teste antes de pedir que alguém desinstale o app.

1. No APK antigo, exporte o JSON em **Ajustes → Backup**. Para cada livro, guarde o EPUB, PDF ou CBZ original ou envie o arquivo ao espaço privado do servidor pelos detalhes do livro. O JSON guarda os metadados, as notas e o progresso, e os arquivos devem ser guardados à parte.
2. Em outro aparelho de teste ou emulador compatível, abra o APK oficial. Restaure o JSON e reimporte os arquivos originais, ou conecte a conta sincronizada e baixe cada arquivo. Abra um livro e confira a posição de leitura e a nota antes de desinstalar o app antigo.
3. Publique o atualizador como a versão A. Confirme em uma sessão anônima que a API pública de releases retorna a versão estável e que os links do `update.json` e do APK funcionam. Para validar sem promover versões no repositório oficial, configure `LUME_APK_TEST_REPOSITORY=dono/repositorio` nos builds locais assinados e anexe os três artefatos a releases públicas estáveis nesse repositório de teste.
4. Em A, importe um livro, faça um grifo ou nota e avance a leitura. Gere B com `versionCode` maior e a mesma chave. Em **Ajustes → Atualizações**, encontre B, leia as notas, baixe e instale por cima de A. Confira livro, arquivo, nota e progresso. Em B, repita a consulta com e sem internet.

Em **Ajustes → Atualizações**, o APK oficial Android mostra a versão instalada e consulta o GitHub ao tocar em **Verificar agora**. A consulta automática é opcional e usa o Início para avisar sobre uma versão disponível. **Baixar e instalar** baixa o APK dentro do Lume, confere o SHA-256 e abre o instalador do Android; na primeira vez, o Android pode pedir que você permita instalações desta fonte nas configurações do aparelho. A instalação por cima exige a mesma assinatura e um `versionCode` maior.

Em **Ajustes → Logs e suporte**, erros recentes ficam apenas no aparelho. **Abrir issue no GitHub** prepara um rascunho com a versão do app e os logs recentes para você revisar antes de enviar. Limpe os logs quando não precisar mais deles.

Faça o teste pelo navegador em um Android físico certificado da região em que você vai distribuir. A verificação de desenvolvedores começou a ser aplicada em regiões como o Brasil, com diferenças entre aparelhos e fluxos de instalação. [Verificação do desenvolvedor Android](https://developer.android.com/developer-verification)

- `android/` e `releases/` não vão para o Git. A lógica de versão e changelog está em `scripts/release-lib.ts`, com testes.

## Recursos

### Recursos por tela

No Android, o widget **Lume** mostra o livro em andamento e os minutos da meta diária. Para adicioná-lo, mantenha pressionada uma área vazia da tela inicial e escolha o Lume na lista de widgets. O widget atualiza ao usar o app e periodicamente em segundo plano. Ele exige um APK ou build de desenvolvimento com o módulo nativo instalado.

| Tela | Módulo | Destaques |
|---|---|---|
| Início | `home` | continuar lendo, meta do dia e sequência (vêm do módulo `stats`), quero ler |
| Estante | `library` | agrupe por gênero ou série. O gênero padrão **Importados** se abre sozinho em série, títulos que começam igual (mesmo autor) e autor com mais de um livro. Abra o próximo volume nos detalhes do livro. Segure uma capa para editar livros em lote com a opção **Desfazer** |
| Explorar | `explore` | busca sem acento, com campos (`autor:machado`, `narrador:"Ana Lima"`, `serie:duna`, `ano:1990-2000`, `formato:audiolivro`, `idioma:pt`, `status:lido`, `tag:`, `titulo:`; `-campo:` exclui), listas e prateleiras inteligentes com filtros salvos por gênero, tag, status, nota, formato e série |
| Buscar na biblioteca | `search` | encontre grifos, anotações, palavras salvas e passagens nos EPUBs, TXT e PDFs com camada de texto baixados no aparelho (sem teto de tamanho; o índice é montado em segundo plano) |
| Adicionar por ISBN | `isbn-scan` | leia o código de barras ou digite o ISBN. Cadastre a edição da Open Library e anexe o arquivo nos detalhes do livro |
| Detalhes | `book-detail` | capa gira em 3D, favoritar, progresso, atalho para notas, série e tags. O módulo `book-manage` acrescenta nota de 1 a 5, marcar como lido, editar dados e apagar com **Desfazer** |
| Leitura | `reader` | **EPUB**, **PDF**, **CBZ** e **TXT**. Reabre onde parou, salva marcadores e estima o tempo restante com base nas sessões. EPUB e TXT oferecem Literata, Atkinson Hyperlegible, entrelinha, justificação e hifenização. **Só neste livro** guarda fonte, espaçamentos, margem e zoom de um livro sem mudar os outros |
| Da última vez… | `reader` | lembrete opcional por livro, posição e último grifo na reabertura. O lembrete entra no backup JSON e sincroniza com a conta |
| Coleção | `collections` | modo **Lidos** (por ano) e **Coleções**: listas que você cria (subcoleções, mover, renomear, excluir) e **coleções automáticas** por série, gênero, autor, tags, formato, idioma ou ano. Os grupos acompanham os metadados; dá para guardar uma cópia como coleção manual. Os livros continuam na estante ao excluir uma coleção |
| Estatísticas | `stats` | anel da meta anual, metas editáveis na própria tela, barras da semana (minutos ou páginas), tendência de 8 semanas, sequência atual e dias na meta, recorde, gêneros, resumo do ano e conquistas |
| Notas | `notes` | grifos e anotações, exportação em Markdown pela tela do livro, exportação para uma pasta do Obsidian (uma nota por livro, com propriedades e callouts) e compartilhamento de citações como imagem. Destaques do Kindle entram pelo Backup |
| Dicionário e vocabulário | `dictionary` | consulte palavras selecionadas no leitor com dicionários importados de arquivo ou link para uso offline, ou pelo Dicionário Aberto e Wiktionary. Salve palavras no vocabulário |
| Resenha | `review` | escreva uma resenha pessoal nos detalhes do livro. Ela entra no backup e pode sincronizar com a conta |
| Leitura em voz alta | `read-aloud` | ouça o texto de EPUB, PDF com texto e TXT com a voz do sistema. Ajuste velocidade, idioma e temporizador |
| Quero ler | `quero-ler` | marque livros que ainda quer começar e sorteie o próximo no Início |
| Ajustes | `settings` | tema AMOLED/Escuro/Claro/Sistema, cor de destaque, metas (dia, semana, ano) |
| Temas | `themes` | escolha um tema pronto, crie o seu ou importe um pacote de tema |
| Atualizações | `updates` | consulte versões do APK oficial no GitHub e veja as notas da versão. Na versão de desenvolvimento atual, o Lume baixa o APK e abre o instalador do Android. O registro de erros pode virar uma issue no GitHub ou ser enviado ao seu servidor (**Enviar ao meu servidor**, só quando você toca) |
| Diagnóstico da biblioteca | `library-diagnostics` | arquivos ausentes e órfãos, possíveis duplicados, uso do espaço por coleção e reindexação dos livros |
| Backup | `backup` | exportar e restaurar os dados em JSON, agendar cópias em uma pasta no Android, importar a pasta da biblioteca do Calibre (`metadata.opf` + arquivos + capas) e CSVs do Goodreads, Calibre, StoryGraph e Hardcover, e destaques do Kindle (`My Clippings.txt`, só dos livros que já estão na estante; reimportar não duplica) |
| Dados online | `online-metadata` | opcional e **desligado por padrão**: com a opção ligada nos Ajustes, um botão na tela do livro completa páginas, gênero e capa pela Open Library (só preenche o que está vazio; só envia título e autor ao tocar) |
| Lembretes | `reminder` | avisos opcionais para a meta diária, retomar um livro após sete dias e fechar a meta semanal no domingo |
| Servidor | `admin` | só para administradores: convites, pessoas (incluindo redefinir senha e ver 2FA), espaço, backups e diagnósticos recebidos pelo celular |
| Conta e servidor | `sync` | endereço do servidor, login/cadastro com convite, verificação em duas etapas (TOTP), perfil (nome, cor, aparecer no placar), estado da sincronização, link OPDS e senha do KOReader |
| Arquivos | `files` | importe EPUB, PDF, CBZ, CBR, CBT, CB7 e TXT do aparelho, ou use **Abrir com Lume** em outro app (o formato é reconhecido pelo conteúdo quando o nome não ajuda). Envie ou baixe o arquivo na tela do livro |
| Catálogos OPDS | `opds-client` | cadastre um endereço OPDS (Calibre-Web, Kavita, Standard Ebooks…) nos Ajustes e baixe livros direto no aparelho, sem passar pelo servidor Lume |
| Audiolivros | `audiobook` | importe M4B, M4A, MP3, AAC, OGG, Opus, FLAC ou WAV (várias faixas escolhidas juntas viram um livro). Título, autor, narrador, série, ano, sinopse, capa e capítulos (Nero ou QuickTime, como gravam o iTunes e o Libation) vêm das tags. Na estante, viram fita cassete. O player continua com a tela apagada e tem controles na tela de bloqueio, velocidade de 0,8× a 3×, voltar 15 s e avançar 30 s, capítulos, desligar sozinho (minutos ou fim do capítulo) e mini player acima das abas. O tempo ouvido conta nas metas |
| Audiobookshelf | `audiobookshelf` | conecta ao seu Audiobookshelf (endereço + chave de API, guardados no armazenamento seguro) e importa audiolivros e e-books de lá, com narrador, série, capítulos e capa do ABS. O app fala direto com o ABS; só leitura |
| Capas de PDF | `pdf-covers` | em segundo plano, desenha a primeira página dos PDFs que entram sem capa e lê título e autor de verdade (inclusive metadados compactados). Só preenche o que falta |
| Baixar livros | `server-library` | catálogo compartilhado e fontes habilitadas pelo servidor, com download para a estante e leitura offline |
| Placar | `ranking` | horas por pessoa (7 dias, mês, ano, tudo), sequência e livros terminados, top 3 no Início |

## AMOLED

`src/theme/tokens.ts` define três paletas. A **AMOLED** usa `#000000` no fundo (pixels desligados) e sobe só um degrau de cinza para os cartões. É o tema padrão. Em **Ajustes → Tema** dá para trocar; "Sistema" segue o aparelho (escuro vira AMOLED). No leitor, o tema "Noite" também é preto puro. `app.json` já define `userInterfaceStyle: dark` e fundo preto na splash e no Android.

## Arquitetura

```
src/
  core/      registro de módulos, slots, eventos, rotas, preferências, boot
  data/      banco por documentos (SQLite) + motor de sincronização
  domain/    entidades compartilhadas e ações de escrita
  theme/     paletas, fontes, useTheme
  ui/        Text, Button, Cover, Screen, Progress, Segmented, motion...
  modules/   uma pasta por função
```

### O contrato de módulo (`src/core/module.ts`)

Um módulo é um objeto que **declara** o que oferece. O núcleo lê isso e monta tudo:

```ts
export default defineModule({
  id: 'meu-modulo',
  dependsOn: ['library'],                 // opcional: o app avisa no boot se faltar
  collections: ['books', 'minhaColecao'], // coleções que lê ou grava
  tabs:    [{ name: 'X', title: 'X', icon: 'home', order: 5, component: XScreen }],
  screens: [{ name: 'XDetalhe', component: XDetalheScreen }],
  slots:   [{ slot: 'home.body', order: 20, component: MeuWidget }],
  formats: [{ id: 'epub', label: 'EPUB', extensions: ['.epub'], Reader: EpubReader }],
  setup:   () => { /* roda uma vez no boot */ },
});
```

Na partida (`src/core/boot.ts`) o app valida os manifestos (id repetido, dependência faltando ou circular, rota duplicada dão erro claro), abre o banco com a **união** das coleções declaradas, roda os `setup` e liga a sincronização. Abas e telas entram na navegação sozinhas.

### Três jeitos de módulos conversarem (sem se importar)

1. **Slots** — pontos de extensão nomeados. O Início renderiza `<Slot name="home.body" />`; o módulo `stats` encaixa a meta e a sequência ali sem o Início saber que ele existe. Slots atuais: `home.header`, `home.body`, `detail.actions`, `settings.sections`. Para criar um, acrescente a chave em `SlotPropsMap` e ponha `<Slot />` na tela. Em `settings.sections` cada seção declara um `group` (`appearance` fica nos Ajustes; `reading`, `account`, `data` e `advanced` viram subtelas; um teste cobra o `group`). Na Estante há dois: `library.primary` (ação principal sempre à vista, como importar) e `library.actions` (o menu **Mais**, onde cada `IconButton` vira uma linha com texto).
2. **Eventos** — `events.emit('session:logged', {...})` / `events.on(...)`. Atuais: `book:opened`, `session:logged`, `note:created`. Amplie `EventMap` para criar outros.
3. **Rotas por nome** — `nav.navigate('BookDetail', { bookId })`. Cada módulo amplia `RouteMap` (veja `BookDetailScreen.tsx`), então a tipagem cresce junto.

### Como adicionar uma função nova (exemplo: "Desafio de leitura")

1. Crie `src/modules/challenge/index.ts`:
   ```ts
   import { defineModule } from '@/core/module';
   import { ChallengeCard } from './ChallengeCard';

   export default defineModule({
     id: 'challenge',
     collections: ['sessions', 'challenges'],
     slots: [{ slot: 'home.body', order: 15, component: ChallengeCard }],
   });
   ```
2. Em `src/modules/index.ts`, importe e acrescente `challenge` à lista.
3. Pronto: o card aparece no Início, os dados entram no banco e **sincronizam sozinhos**. Para desligar, comente a linha.

O mesmo vale para uma aba nova (`tabs`), uma tela (`screens`) ou um formato de livro (`formats`).

## Temas e efeito de capa

- **Efeito nas capas** (Ajustes): Nenhum, Fosco, Papel e **Fita VHS** (riscos, grão, vinco, desgaste de borda, brilho). Vale para a Estante, a Coleção (lombadas e a pilha de capas atrás da capa em foco) e qualquer lugar que use `Cover`. É desenhado por código (`src/theme/fx.ts` + `src/ui/CoverFx.tsx`), determinístico por livro: o mesmo livro tem sempre os mesmos riscos.
- **Temas** (módulo `themes`): 5 prontos e os seus. Um tema são 3 cores (fundo, texto, destaque) + base clara/escura + efeito de capa; o resto da paleta é derivado (`src/theme/packs.ts`). Segure um tema para editar (nos prontos vira uma cópia). O editor avisa quando o contraste fica ruim. Seus temas sincronizam pela coleção `themes`. Exportar/Importar usa arquivo `.lumetheme.json`.
- Sem tema escolhido, valem `mode` e `accent` como antes. Para remover o sistema de temas, comente `themes` em `src/modules/index.ts`.

## Gerador de módulo

`npm run new:module metas-semanais` cria `src/modules/metas-semanais/` (index + uma seção nos Ajustes) e registra em `src/modules/index.ts`. `test/modules.test.ts` garante que toda pasta está registrada, ids são únicos e `dependsOn` aponta para módulos existentes.

## Dados e sincronização

`src/data/docStore.ts` guarda tudo como **documentos por coleção** em SQLite. Uma coleção nova não exige migração. Toda gravação marca o documento como "sujo", e o motor (`src/data/sync/engine.ts`) envia os sujos e baixa as mudanças:

- **Offline primeiro**: o app lê e grava no aparelho; a rede só entra em segundo plano. Sem internet, os documentos continuam sujos e vão na próxima tentativa.
- **Quando sincroniza**: 2,5 s depois de uma mudança, ao voltar ao primeiro plano e a cada 60 s.
- **Conflito**: vence a gravação mais recente (last-write-wins). Uma edição local sempre recebe data maior que a última versão conhecida, mesmo com o relógio do aparelho atrasado.
- **Exclusão**: vira um "tombstone" que também chega à nuvem.
- **Progresso de leitura** fica na coleção `progress` (um documento por livro), separado do `Book`. Virar a página não regrava o livro, então ler num aparelho não apaga uma edição de título ou capa feita em outro. As telas leem o livro já com o progresso aplicado por `useBooks`/`useBook`/`booksSnapshot` (`src/domain/books.ts`); vale o `lastReadAt` mais recente, o que mantém aparelhos com versões antigas compatíveis. Progresso não gera aviso de conflito: vence a página mais recente.
- **Ajustes "só neste livro"** ficam na coleção `readerSettings` e sincronizam como o resto.

### Servidor próprio

O backend fica em `server/` (Fastify + SQLite, um contêiner) e fala com o app por HTTPS dentro do seu Tailscale. Passo a passo em [`server/README.md`](server/README.md). Resumo:

1. No computador/VPS que vai guardar tudo: `cd server && cp .env.example .env`, preencha `TS_AUTHKEY` e rode `docker compose up -d --build`.
2. No celular, instale o Tailscale e entre na mesma conta.
3. No app: **Ajustes → Conta e servidor**, digite `https://lume.<sua-tailnet>.ts.net`, **Conectar** e crie a conta. A primeira conta vira administradora; as outras entram com convite (`docker compose exec lume node dist/cli.js invite`).

**O que o servidor faz:** uma conta por pessoa (biblioteca, progresso e horas separados); sincroniza os documentos; guarda os arquivos dos livros; soma as horas de todos os aparelhos da pessoa (sequência e metas), monta o placar e a atividade entre perfis (só de quem deixou "Aparecer no placar" ligado); e faz backup diário do banco e dos arquivos. No feed, cada pessoa pode ativar separadamente livros, resenhas e metas e escolher cada publicação. Desativar um tipo oculta suas publicações anteriores dos demais; o autor pode excluí-las. Resenhas sincronizadas não são publicadas automaticamente.

**Vários aparelhos:** cada sessão de leitura é gravada com o id do aparelho (`dia-livro-aparelho`), então ler no celular e no tablet no mesmo dia soma em vez de um sobrescrever o outro.

**Baixar livros:** na **Estante**, toque na nuvem. Em **Catálogo**, baixe os livros que já estão no servidor. Em **Fontes**, escolha uma fonte habilitada — incluindo Z-Library, Anna's Archive e HQ Now quando configuradas — e toque no livro; o servidor o adiciona ao catálogo compartilhado e envia o arquivo para o celular. A configuração das contas fica no [guia do servidor](server/README.md#catálogo-e-fontes-de-livros). Para compartilhar um arquivo seu, abra seus detalhes e toque em **Publicar no catálogo do servidor**.

**Leitores OPDS:** habilite `LUME_OPDS_SERVER=true` e gere um link em **Ajustes → Conta e servidor → Acesso OPDS** para abrir o catálogo compartilhado no KOReader e outros leitores. Use HTTPS. Veja a [configuração do catálogo OPDS](server/README.md#catálogo-opds-leitores-de-terceiros).

**KOReader:** o servidor também sincroniza o progresso com o KOReader (Kobo, Kindle com KOReader...). Defina uma senha só para o KOReader em **Ajustes → Conta e servidor → Sincronizar com o KOReader** e use `https://<servidor>/kosync` no KOReader. O progresso do KOReader vem para o Lume em todos os formatos; do Lume para o KOReader, só em PDF e CBZ (no EPUB o KOReader usa uma posição interna que o Lume não tem). Detalhes no [guia do servidor](server/README.md#sincronização-com-o-koreader-kosync).

**Sem servidor:** o app funciona 100% local; a sincronização só liga depois do login.

Para outro backend, implemente `SyncAdapter` (`src/data/sync/types.ts`, são 3 métodos) e chame `syncEngine.setAdapter(...)`; o exemplo é `src/data/sync/serverAdapter.ts`.

## Formatos de leitura

O leitor cuida da moldura (barra, progresso, ajustes, tempo de leitura) e entrega o conteúdo ao motor do formato do livro. Um motor é um componente que recebe `ReaderEngineProps` e é registrado em `formats` no módulo `reader`. Os motores ficam em `src/modules/reader/engines/`; o que não depende de React Native (zip, EPUB, HTML) fica em `src/data/books/` e tem testes em Node.

- **EPUB** (`EpubEngine`): lê o zip sem carregar o arquivo inteiro, junta capítulo a capítulo num HTML com imagens e CSS embutidos e mostra numa WebView. O tema e a fonte do app vencem o estilo do livro. A posição vem do tamanho dos capítulos (páginas são estimadas, ~1.800 caracteres). Selecionar um trecho abre traduzir, ouvir, copiar, procurar, definir ou grifar. Toque no centro esconde a moldura; nas bordas vira a página. Notas de rodapé sobem numa folha quando o destino tem texto.
- **PDF** (`PdfEngine`): pdf.js 3.11 embutido em `src/data/books/pdfjs.generated.ts` (Apache-2.0), então funciona offline. Para atualizar, troque o conteúdo pelos arquivos `build/pdf.min.js` e `build/pdf.worker.min.js` de `pdfjs-dist@3.x`. Limite de 2 GB por PDF. Até 12 MB o arquivo vai para a WebView em pedaços (sem travar a tela); acima disso a WebView lê o `file://` por faixas. Zoom, rolo contínuo e corte de margens nos ajustes; pinça na página. A capa e os metadados vêm do módulo `pdf-covers`.
- **Quadrinhos** (`CbzEngine`): CBZ, CBT (TAR), CBR e CB7. Lê as imagens sob demanda, com as seguintes já preparadas. O `ComicInfo.xml` (ComicRack, Komga, Kavita) dá título, série e número, roteirista, sinopse, capa e se é mangá. Mangá (←), o modo de leitura e o layout (**Auto**, **1 pág.** ou **2 págs.** lado a lado, também com o aparelho em pé) são **por livro**: páginas, ou **rolagem contínua** para webtoon/manhwa (detectada sozinha quando as páginas são tiras compridas). Com o aparelho deitado, página dupla com a capa sozinha e páginas largas sozinhas. Na navegação, a aba **Páginas** mostra as miniaturas. CBR/CB7 comprimidos viram CBZ no aparelho (módulo nativo `lume-archive`, build com `expo run`); no Expo Go, ou se o nativo falhar, o servidor converte com um toque.
- **TXT** (`TxtEngine`): lê texto simples com as preferências de fonte e tema do leitor, grifos e leitura em voz alta.

- **Áudio** (módulo `audiobook`): não usa o leitor; abrir um audiolivro vai para o player. As tags são lidas sem carregar o áudio (`src/data/books/audioMeta.ts`: MP4/M4B com capítulos Nero e ID3v2 com capítulos CHAP). Em audiolivro, `pages` e `read` são minutos (assim estante, progresso e "terminado" funcionam igual) e a posição exata fica na coleção `listening`. Audiolivro de várias faixas fica só no aparelho (o servidor guarda um arquivo por livro); junte as faixas num M4B para enviar.

Novo formato = novo componente + um item em `formats`; nada mais muda.

## O que ainda NÃO está pronto

- **CBR/CB7** no Expo Go (sem módulo nativo) ainda precisam do servidor para RAR comprimido, RAR5 e 7z. Num build nativo (`expo run:android` / `ios`) o aparelho descompacta sozinho. CBR que é zip disfarçado, ou RAR 4 só com arquivos armazenados, abre direto no JS.
- **PDF** acima de 2 GB não abre. Até 12 MB o arquivo vai embutido; acima disso a WebView lê o `file://` no aparelho. PDF escaneado (só imagem) não entra na busca nem no grifo — OCR local ainda não existe.
- **MOBI/AZW** o app converte para EPUB no próprio aparelho ao importar (fluxo e2e `07-mobi`); o servidor também converte (`POST /v1/convert/epub`). AZW3 com compressão Huff/cdic ainda não converte.
- **EPUB**: se a nota de rodapé não tiver um `id` aproveitável, o toque ainda navega até o destino — use **Voltar ao texto**. Consultas de referências ficam fora do progresso e do tempo de leitura.
- **Metadados de PDF e CBR**: o PDF ganha capa (primeira página) e título/autor alguns segundos depois de importado, em segundo plano; PDF protegido por senha fica sem. O CBR traz título, série e número do `ComicInfo.xml` quando o arquivo tem um. Em PDF, a busca e o sumário vêm do próprio pdf.js: o sumário só existe se o arquivo tiver marcadores, e a busca só acha texto de verdade (PDF escaneado, só imagem, não tem).
- **Livros do CSV** entram sem arquivo (só título, autor, páginas, nota e status): abrir um deles mostra "arquivo ausente".

## Como foi verificado

- App: `npx tsc --noEmit` verifica tipos. `npm test` cobre em Node o registro de módulos, formatos de livro, busca dentro do texto, referências internas, Markdown, citações, lembrete de leitura, fila, dicionário, voz, atualizações, backup e conflitos de sincronização, entre outros.
- Servidor: `cd server && npm test` roda testes de integração de contas, privacidade, sincronização, placar, arquivos com `Range`, backups, catálogo, fontes, OPDS, diagnósticos e o protocolo do KOReader.
- Ponta a ponta: `npm run e2e` roda fluxos do [Maestro](e2e/README.md) num Android conectado (onze fluxos: abrir e navegar, importar e ler EPUB, PDF, TXT, MOBI, CBZ e audiolivro, estante, edição em lote, estatísticas, tema e backup). Na CI, o workflow **E2E** é manual: compila o APK e roda num emulador.
- Em verificações anteriores, o HTML do EPUB e o visualizador PDF foram abertos no Chrome. O código de login, cadastro, sincronização e placar também foi exercitado contra o servidor com as bibliotecas nativas simuladas.
- O GitHub Actions roda as verificações do app e tem workflows separados para gerar o APK e compilar a imagem Docker. Instalação do APK, captura e compartilhamento da citação, voz, importação por outro app e acesso via Tailscale precisam de verificações no ambiente em que serão usados.

## Contribuir

O [guia de contribuição](CONTRIBUTING.md) explica como rodar o projeto, verificar mudanças e abrir um pull request. Use os [formulários de issue](https://github.com/eoNaho/lume/issues/new/choose) para relatar um bug ou propor uma melhoria. Para uma primeira contribuição, consulte as [tarefas com a etiqueta `good first issue`](https://github.com/eoNaho/lume/labels/good%20first%20issue).

## Licença

Lume é distribuído sob a licença [MIT](LICENSE).
