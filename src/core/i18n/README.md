# i18n

Textos do app em português, inglês e espanhol. O idioma vem de **Ajustes → Idioma** (`prefs.locale`);
`system` segue o aparelho. A troca é imediata: não precisa reiniciar.

## Estrutura

```
src/core/i18n/
  types.ts            Locale, Msg, MsgParams, Dict (sem React)
  core.ts             translate, resolveLocale, plurais, datas (sem React, testado em Node)
  index.ts            useT, useLocale, tNow (React) + registro dos dicionários
  locales/
    pt/<domínio>.ts   chaves do domínio, tipadas por `satisfies Dict`
    en/<domínio>.ts   mesmas chaves, `LocaleDict` (o que faltar cai para o pt)
    es/<domínio>.ts
    pt|en|es/index.ts junta os domínios
```

## Regras

1. **Toda frase de interface sai do dicionário.** Vale para `Text`, `Button`, `label`, `placeholder`,
   `accessibilityLabel`, toasts, notificações e textos compartilhados.
2. **A chave leva o domínio no nome**: `library.title`, `reader.toc`, `settings.goal.daily`.
   Isso evita colisão entre arquivos e deixa claro onde a string nasce.
3. **Plurais e concordância são funções**:
   ```ts
   'stats.booksFinished': ({ n }) => `${n} ${Number(n) === 1 ? 'livro lido' : 'livros lidos'}`,
   ```
   Não concatene plural fora do dicionário.
4. **Não traduza dados**: títulos de livros, nomes de gênero salvos, nome de tema criado pelo usuário,
   texto do livro. Só a moldura da interface.
5. **Em componente**, use `const t = useT()`. Fora de componente (notificação, texto de compartilhamento),
   `tNow(...)`. Nunca importe `locales/*` direto na tela.
6. **Parâmetros** entre chaves: `t('common.units.page', { n: 12 })` com a mensagem contendo `{n}`.
7. **`satisfies Dict` no pt** mantém as chaves literais — é o que dá autocomplete em `t()`.
   No en/es a anotação é `LocaleDict`; o teste `test/i18n.test.ts` cobra paridade e nenhuma chave vazia.

## Adicionar uma tela nova

1. Escolha (ou crie) o domínio em `locales/pt/<domínio>.ts`, `en/…`, `es/…` e registre nos três `index.ts`.
2. Escreva as chaves com prefixo do domínio.
3. Na tela, `const t = useT()` e troque os literais por `t('dominio.chave')`.
4. `npx tsc --noEmit` e `npm test` — o teste de paridade aponta qualquer chave esquecida.

## Por que não uma biblioteca

As mensagens são funções TypeScript que recebem parâmetros, então plural e ordem das palavras mudam
de graça em cada idioma, sem arquivos JSON nem camada de build. E o mesmo código roda em Node nos testes.
