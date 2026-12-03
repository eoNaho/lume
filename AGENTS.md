# Lume — guia para agentes de código

App de leitura em React Native + Expo (TypeScript). A arquitetura é **modular**: cada função é um módulo em `src/modules/<nome>` que declara o que oferece. Leia o `README.md` antes de mexer.

## Regras de ouro

1. **Módulo nunca importa outro módulo.** Ele importa de `@/core`, `@/data`, `@/domain` e `@/ui`. Para falar com outro módulo, use **slots** (`<Slot name=... />`), **eventos** (`@/core/events`) ou navegação por nome de rota.
2. **Navegação não é escrita à mão.** Abas e telas vêm de `tabs` e `screens` no manifesto do módulo. Não edite `AppShell.tsx` para adicionar tela.
3. **Dados via coleções.** Leia com `useDocs<T>('colecao')`, escreva com `docStore.put(...)` ou, melhor, com uma função em `src/domain/actions.ts`. Declare a coleção em `collections` do módulo. Nunca grave direto no SQLite.
   **Livros são exceção na leitura:** use `useBooks()` / `useBook(id)` / `booksSnapshot()` de `@/domain/books`, nunca `useDocs<Book>('books')`. O progresso de leitura mora na coleção `progress` e só esses hooks o aplicam; lido direto, o livro mostra a página errada. Grave progresso só com `setProgress`/`setFinished`.
4. **Estilo só por tokens.** Cores vêm de `useTheme()` (`c.bg`, `c.surface2`, `accent`...). Nenhum hex solto em tela, para o AMOLED e o tema claro continuarem funcionando. Exceção: cores de capa e dados de exemplo.
5. **Movimento só pelo vocabulário** de `@/ui/motion` (`rise`, `drop`, `slideIn`, `FlipIn`...) e `Reveal`. Todos respeitam "reduzir movimento".
6. **Todo botão só com ícone leva `label`** (acessibilidade). Alvo de toque mínimo de 44 px.

## Comandos

```bash
npx expo install <pacote>   # sempre este, nunca npm install direto (resolve versão compatível com o SDK)
npx expo start              # servidor de desenvolvimento
npx tsc --noEmit            # typecheck do app (rode antes de terminar qualquer tarefa)
npm test                    # testes em Node do código sem React Native (src/data/books, markdown, plano do lembrete)
npm run lint                # Biome; a CI roda junto com typecheck e testes
npm run e2e                 # Maestro num Android conectado (veja e2e/README.md); mudou texto de botão? confira os fluxos
(cd server && npm test)     # se mexer no servidor; mudou a API? atualize src/data/server e os testes
```

Se `expo install` falhar por rede, as versões compatíveis estão em `node_modules/expo/bundledNativeModules.json`.

## Expo muda a cada SDK

Antes de usar qualquer API do Expo ou do React Native, confira a versão em `package.json` e a doc correspondente: https://docs.expo.dev/versions/latest/ (índice: https://docs.expo.dev/llms.txt). Não confie em memória.

## Onde fica o quê

| Pasta | Conteúdo |
|---|---|
| `src/core` | registro de módulos, slots, eventos, navegação, preferências, boot |
| `src/data` | banco por documentos (SQLite), hooks reativos, motor de sincronização |
| `src/domain` | entidades compartilhadas (`Book`, `Note`...) e ações de escrita |
| `src/theme` | paletas (AMOLED/escuro/claro), fontes, `useTheme` |
| `src/ui` | componentes visuais e animações reutilizáveis |
| `src/modules` | uma pasta por função; `index.ts` lista os módulos ativos |
| `src/data/server` | cliente do servidor próprio: sessão (SecureStore), `api()`, login, arquivos, `useServerQuery` |
| `server/` | **outro projeto** (Node): Fastify + SQLite, Docker, Tailscale. Tem `package.json` e testes próprios (`cd server && npm test`). O app nunca importa de lá |

## Servidor

- A API é `/v1/*` (veja `server/README.md`). Mudança que quebra o app antigo = rota nova ou campo opcional, nunca renomear.
- Migrações do banco do servidor ficam em `server/src/db.ts` como lista: **nunca edite uma antiga**, acrescente no fim.
- Coleção nova no app **não** precisa de nada no servidor (tabela `docs` genérica). Só o que o servidor entende (`sessions`, `books.finishedAt`, `settings`) tem projeção em `server/src/routes/sync.ts`.
- O caminho do arquivo do livro é **por aparelho** e não é sincronizado; `Book.uri` guarda só o nome original.

## Erros em segundo plano

- Tarefa que roda sozinha (agendar, sincronizar, widget, gerar capa...) não engole o erro com `.catch(() => {})`: use `.catch(logFailure('área'))` de `@/core/diagnostics`. A falha não incomoda a pessoa, mas aparece no diagnóstico. `.catch(() => {})` só para o que é esperado e sem importância (compartilhar cancelado, háptico), com um comentário.

## Leitores e arquivos

- Tudo que lê arquivo e NÃO precisa de React Native fica em `src/data/books/` e ganha teste em `test/`. A parte com `expo-file-system`/WebView fica em `src/modules/reader/engines/`.
- `WebView` se importa de `@/ui/WebView` (wrapper tipado), nunca direto de `react-native-webview`.
- Caminho de arquivo é por aparelho e nunca é sincronizado. A capa (`Book.thumb`) é data URI pequena e VAI na sincronização.
- `src/data/books/pdfjs.generated.ts` é gerado; não edite à mão (veja README, "Formatos de leitura").

## Temas, efeitos e novos módulos

- Cores de tela vêm só de `useTheme()`; nunca use hex solto em tela. Tema = `ThemePack` (3 cores) e `derivePalette` gera o resto; mude a lógica em `src/theme/packs.ts` (puro, com teste em `test/themes.test.ts`).
- Efeito de capa: `CoverFx` por cima de capa/lombada; a semente é o id do livro. Novo efeito = novo caso em `generateFx` + entrada em `COVER_EFFECTS` + teste em `test/fx.test.ts`.
- Módulo novo: `npm run new:module <nome-kebab>`. Não o crie à mão: o gerador registra e o teste `test/modules.test.ts` cobra o registro.
