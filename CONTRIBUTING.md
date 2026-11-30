# Como contribuir com o Lume

Para começar, procure tarefas com a etiqueta [`good first issue`](https://github.com/eoNaho/lume/labels/good%20first%20issue). Se quiser trabalhar em uma delas, comente na própria issue para evitar que duas pessoas comecem a mesma mudança.

## Preparar o ambiente

Use Node.js 22 ou mais recente. Faça um fork do repositório se precisar e crie uma branch a partir de `main`.

```bash
npm ci
npx expo start
```

O app pode rodar com a biblioteca local. Se a tarefa usa contas, catálogo ou sincronização, configure o servidor seguindo o [guia do servidor](server/README.md). O [README do app](README.md) descreve as opções para executar no Android e no iOS.

## Fazer uma mudança

- Leia o [AGENTS.md](AGENTS.md) para conhecer as regras de módulos, navegação, coleções, tema e acessibilidade. A estrutura vale para contribuições humanas também.
- Para dependências nativas, use `npx expo install <pacote>` e consulte a documentação do SDK indicado em `package.json`.
- Abra uma issue para discutir mudanças maiores. Descreva quem é afetado e qual comportamento você espera.
- Escreva commits em português seguindo o padrão do histórico, como `fix(leitor): mantém a posição ao fechar o sumário` ou `docs: explica como importar livros`.

## Verificar e abrir o pull request

```bash
npx tsc --noEmit
npm test
```

Se mudou o servidor, rode também, em `server/`:

```bash
npm ci
npm run typecheck
npm test
```

No pull request, vincule a issue quando houver e explique como você verificou o fluxo afetado. Para mudanças de interface, informe em que aparelho ou emulador você testou e anexe uma captura quando ela ajudar a revisar. Registre as verificações que ainda pendem.

Use livros de domínio público ou arquivos de teste sem dados pessoais para anexos. Remova tokens, credenciais, endereços privados e conteúdo pessoal de logs ou capturas antes de publicar.

## Verificar acessibilidade no app

- Ative TalkBack no Android ou VoiceOver no iOS. Percorra os primeiros passos, a Estante, os detalhes, o leitor e o sumário. Confira se os controles anunciam nome, função e estado.
- Abra e feche os ajustes do leitor e as folhas que aparecem por cima da tela. Confira a ordem do foco e se é possível voltar ao controle de origem.
- Repita com o tamanho de texto do sistema aumentado. Confira se rótulos, ações e mensagens continuam legíveis e alcançáveis.
- Registre o aparelho, sistema, leitor de tela e os passos para reproduzir qualquer barreira.
