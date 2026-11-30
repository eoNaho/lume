# Lume

<p align="center">
  <img src="assets/readme-banner.png" alt="Livros iluminados por uma luz quente sobre um fundo escuro" width="100%">
</p>

**Sua biblioteca, no seu ritmo.** Lume é um app open source de leitura para Android e iOS, feito com React Native e Expo. Organize livros, leia EPUB, PDF e CBZ, acompanhe seu progresso e mantenha seus dados no aparelho. Se quiser, conecte seu próprio servidor para sincronizar entre dispositivos.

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

O endereço do servidor é opcional. Copie `.env.example` para `.env` para sugerir um endereço durante o desenvolvimento. O app abre com a estante vazia: importe um livro do aparelho ou baixe do seu servidor.

### Verificações

```bash
npx tsc --noEmit
npm test
```

Os testes do servidor são independentes: `cd server && npm test`.

### Gerar um APK

`npm run release` compila o APK **localmente** (precisa de JDK 17 e do Android SDK; sem EAS) e cuida do resto: sobe a versão, escreve o `CHANGELOG.md` a partir dos commits e guarda o arquivo em `releases/`.

```bash
npm run release -- status              # versão atual, o que entraria no changelog e se o ambiente está pronto
npm run release -- patch --dry-run     # simula, sem escrever nada
npm run release                        # 0.1.0 -> 0.1.1: versão, changelog, APK, commit e tag (não envia nada)
npm run release -- minor --install     # 0.1.x -> 0.2.0 e instala no celular por USB (adb)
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

Em **Ajustes → Atualizações**, o APK oficial Android mostra a versão instalada e consulta o GitHub ao tocar em **Verificar agora**. A consulta automática é opcional e usa o Início para avisar sobre uma versão disponível. O navegador baixa o APK e o Android confirma a instalação.

Faça o teste pelo navegador em um Android físico certificado da região em que você vai distribuir. A verificação de desenvolvedores começou a ser aplicada em regiões como o Brasil, com diferenças entre aparelhos e fluxos de instalação. [Verificação do desenvolvedor Android](https://developer.android.com/developer-verification)

- `android/` e `releases/` não vão para o Git. A lógica de versão e changelog está em `scripts/release-lib.ts`, com testes.

## Recursos

### Recursos por tela

| Tela | Módulo | Destaques |
|---|---|---|
| Início | `home` | continuar lendo, meta do dia e sequência (vêm do módulo `stats`), quero ler |
| Estante | `library` | prateleiras por gênero, busca, filtros e ordenação. Segure a capa para editar, organizar em coleções ou apagar o livro com opção de desfazer |
| Explorar | `explore` | busca sem acento, filtro por gênero, listas |
| Detalhes | `book-detail` | capa gira em 3D, favoritar, progresso, atalho para notas, série e tags. O módulo `book-manage` acrescenta nota de 1 a 5, marcar como lido, editar dados e apagar com **Desfazer** |
| Leitura | `reader` | **EPUB** (WebView, grifo ao selecionar o texto), **PDF** (pdf.js embutido, pinça para ampliar), **CBZ** (quadrinho ou mangá da direita para a esquerda, pinça para ampliar), painel de fonte/tamanho/tema e **escurecer**, cronômetro da sessão (pausa sozinho sem atividade), **sumário** e **busca no texto** (EPUB e PDF) e **marcadores de página** (todos os formatos). Reabre onde parou |
| Da última vez… | `reader` | lembrete opcional por livro, posição e último grifo na reabertura. O lembrete entra no backup JSON e sincroniza com a conta |
| Coleção | `collections` | modo **Lidos** (por ano) e **Coleções**: criar subcoleções, mover, renomear e excluir. Os livros continuam na estante ao excluir uma coleção |
| Estatísticas | `stats` | anel da meta anual, meta semanal, barras da semana, recorde, gêneros, resumo do ano e conquistas |
| Notas | `notes` | grifos e anotações, filtro, segure para apagar; **exportar em Markdown** pela tela do livro |
| Ajustes | `settings` | tema AMOLED/Escuro/Claro/Sistema, cor de destaque, metas (dia, semana, ano) |
| Backup | `backup` | exportar e restaurar tudo num arquivo `.json` (sem servidor) e importar a planilha CSV do Goodreads |
| Dados online | `online-metadata` | opcional e **desligado por padrão**: com a opção ligada nos Ajustes, um botão na tela do livro completa páginas, gênero e capa pela Open Library (só preenche o que está vazio; só envia título e autor ao tocar) |
| Lembrete | `reminder` | aviso diário no horário que você escolher; some quando a meta do dia já foi batida |
| Servidor | `admin` | só para administradores: convites, pessoas, espaço e backups pelo celular |
| Conta e servidor | `sync` | endereço do servidor, login/cadastro com convite, perfil (nome, cor, aparecer no placar), estado da sincronização |
| Arquivos | `files` | importar EPUB/PDF/CBZ do aparelho (título, autor, páginas e capa saem de dentro do arquivo); enviar e baixar do servidor na tela do livro |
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

1. **Slots** — pontos de extensão nomeados. O Início renderiza `<Slot name="home.body" />`; o módulo `stats` encaixa a meta e a sequência ali sem o Início saber que ele existe. Slots atuais: `home.header`, `home.body`, `detail.actions`, `settings.sections`. Para criar um, acrescente a chave em `SlotPropsMap` e ponha `<Slot />` na tela.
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

### Servidor próprio

O backend fica em `server/` (Fastify + SQLite, um contêiner) e fala com o app por HTTPS dentro do seu Tailscale. Passo a passo em [`server/README.md`](server/README.md). Resumo:

1. No computador/VPS que vai guardar tudo: `cd server && cp .env.example .env`, preencha `TS_AUTHKEY` e rode `docker compose up -d --build`.
2. No celular, instale o Tailscale e entre na mesma conta.
3. No app: **Ajustes → Conta e servidor**, digite `https://lume.<sua-tailnet>.ts.net`, **Conectar** e crie a conta. A primeira conta vira administradora; as outras entram com convite (`docker compose exec lume node dist/cli.js invite`).

**O que o servidor faz:** uma conta por pessoa (biblioteca, progresso e horas separados); sincroniza os documentos; guarda os arquivos dos livros; soma as horas de todos os aparelhos da pessoa (sequência e metas), monta o placar e a atividade entre perfis (só de quem deixou "Aparecer no placar" ligado); e faz backup diário do banco e dos arquivos.

**Vários aparelhos:** cada sessão de leitura é gravada com o id do aparelho (`dia-livro-aparelho`), então ler no celular e no tablet no mesmo dia soma em vez de um sobrescrever o outro.

**Baixar livros:** na **Estante**, toque na nuvem. Em **Catálogo**, baixe os livros que já estão no servidor. Em **Fontes**, escolha uma fonte habilitada — incluindo Z-Library quando configurada — e toque no livro; o servidor o adiciona ao catálogo compartilhado e envia o arquivo para o celular. A configuração da conta Z-Library fica no [guia do servidor](server/README.md#catálogo-e-fontes-de-livros). Para compartilhar um arquivo seu, abra seus detalhes e toque em **Publicar no catálogo do servidor**.

**Sem servidor:** o app funciona 100% local; a sincronização só liga depois do login.

Para outro backend, implemente `SyncAdapter` (`src/data/sync/types.ts`, são 3 métodos) e chame `syncEngine.setAdapter(...)`; o exemplo é `src/data/sync/serverAdapter.ts`.

## Formatos de leitura

O leitor cuida da moldura (barra, progresso, ajustes, tempo de leitura) e entrega o conteúdo ao motor do formato do livro. Um motor é um componente que recebe `ReaderEngineProps` e é registrado em `formats` no módulo `reader`. Os motores ficam em `src/modules/reader/engines/`; o que não depende de React Native (zip, EPUB, HTML) fica em `src/data/books/` e tem testes em Node.

- **EPUB** (`EpubEngine`): lê o zip sem carregar o arquivo inteiro, junta capítulo a capítulo num HTML com imagens e CSS embutidos e mostra numa WebView. O tema e a fonte do app vencem o estilo do livro. A posição vem do tamanho dos capítulos (páginas são estimadas, ~1.800 caracteres). Grifo: selecione o texto e espere um instante.
- **PDF** (`PdfEngine`): pdf.js 3.11 embutido em `src/data/books/pdfjs.generated.ts` (Apache-2.0), então funciona offline. Para atualizar, troque o conteúdo pelos arquivos `build/pdf.min.js` e `build/pdf.worker.min.js` de `pdfjs-dist@3.x`. Limite de 40 MB por PDF.
- **CBZ** (`CbzEngine`): lê as imagens do zip sob demanda, com as duas seguintes já preparadas. O botão no canto alterna quadrinho (→) e mangá (←).

Novo formato = novo componente + um item em `formats`; nada mais muda.

## O que ainda NÃO está pronto

- **CBR** (RAR de verdade) não abre; o app avisa para converter para CBZ.
- **PDF grande** (acima de 40 MB) não abre; EPUB e CBZ não têm esse limite.
- **EPUB**: o grifo marca o trecho só se ele estiver dentro de um único parágrafo/trecho de texto. Ao seguir uma referência dentro do livro, use **Voltar ao texto** para retornar ao parágrafo de origem. Consultas de referências ficam fora do progresso e do tempo de leitura.
- **Metadados de PDF e CBR**: o PDF traz título, autor e páginas quando estão em texto simples no arquivo (senão vale o nome do arquivo) e não ganha capa; o CBR não traz nada. Em PDF, a busca e o sumário vêm do próprio pdf.js: o sumário só existe se o arquivo tiver marcadores, e a busca só acha texto de verdade (PDF escaneado, só imagem, não tem).
- **Livros do CSV** entram sem arquivo (só título, autor, páginas, nota e status): abrir um deles mostra "arquivo ausente".
- **Citações** compartilham como texto, não como imagem.

## Como foi verificado

- `tsc --noEmit` sem erros.
- Bundle Android (Metro + Hermes) gerado com sucesso, 1460 módulos.
- Testes automatizados fora do celular: o banco por documentos e o motor de sincronização contra um servidor simulado (envio, cursor, conflito por data, exclusão nos dois sentidos, offline) e o registro de módulos (ordem por dependência, slots, erros de manifesto).
- App: testes em Node (`npm test`): zip, EPUB e sumário, CBZ, renderização de capítulo, base64, notas e citações, plano do lembrete, estatísticas (conquistas e resumo do ano), busca no texto, relógio da sessão, backup, CSV do Goodreads, duplicados, tags, PDF, zoom, conflitos de sincronização e contraste (AA).
- Páginas de leitura abertas num Chrome real: o EPUB (tema AMOLED, grifo, virar página, fim de capítulo) e o PDF (pdf.js, página 2, cores invertidas no tema escuro).
- Servidor: 25 testes de integração (contas, convites, sessões, sincronização, conflito, privacidade entre usuários, horas e sequência com vários aparelhos, placar, arquivos com `Range` e cota, backup e retenção). `cd server && npm test`.
- Ponta a ponta: o código de dados do app (login, cadastro, sincronização, placar) rodou contra o servidor de verdade, com as bibliotecas nativas simuladas. Isso achou e corrigiu um bug de cadastro.
- **Não testado**: o app rodando em celular ou emulador (layout e animações), a WebView do Android/iOS (só o HTML dela foi testado no Chrome), importar/enviar/baixar arquivos de verdade (`expo-file-system` e `expo-document-picker` só rodam no aparelho), os lembretes (`expo-notifications`) e a miniatura da capa (`expo-image-manipulator`). O GitHub Actions valida o build da imagem Docker; a configuração de runtime com Tailscale precisa ser conferida no servidor.

## Contribuir

Contribuições são bem-vindas: abra uma issue para discutir uma ideia ou relatar um problema, ou envie um pull request com a mudança. Para mudanças maiores, descreva primeiro o comportamento esperado e o escopo.

Antes de contribuir, leia [`AGENTS.md`](AGENTS.md), que registra as convenções de arquitetura e desenvolvimento. Em especial, cada função vive em `src/modules/<nome>` e módulos não importam uns aos outros. Rode o typecheck e os testes relevantes antes de abrir o pull request; mudanças em `server/` também devem passar pelos testes do servidor.

## Licença

Lume é distribuído sob a licença [MIT](LICENSE).
