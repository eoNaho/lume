# Testes de ponta a ponta (Maestro)

Os testes em `test/` cobrem a lógica pura. Estes cobrem o app de verdade num Android: abrir, navegar, importar
e ler cada formato.

```bash
npm run release -- build --all-abis   # emulador x86_64 precisa de --all-abis
npm run release -- install
npm run e2e                           # todos os fluxos
npm run e2e -- 02-epub                # um fluxo pelo nome
```

Precisa de `adb` com um aparelho conectado e do [Maestro](https://docs.maestro.dev/getting-started/installing-maestro).
O `run.sh` gera os livros de teste (`npm run e2e:fixtures`, em `e2e/fixtures/`, fora do Git), copia para
Downloads do aparelho e roda os fluxos.

| Fluxo | O que confere |
|---|---|
| `01-abre-e-navega` | app limpo, primeiros passos, todas as abas |
| `02-epub` | importa, abre, mostra o capítulo e liga "Só neste livro" |
| `03-pdf` | importa e abre sem erro (envio em pedaços para a WebView) |
| `04-txt` | importa e mostra o primeiro parágrafo |
| `05-audiolivro` | importa um WAV, abre o player, toca, pausa, troca a velocidade e confere o mini player |
| `06-cbz` | importa um quadrinho, abre em páginas e vira da primeira para a segunda |
| `07-mobi` | importa um MOBI, converte para EPUB no aparelho e mostra o capítulo |
| `08-estante` | busca o EPUB importado no fluxo 02, alterna o favorito e abre coleções |
| `09-edicao-e-lote` | altera metadados e adiciona um favorito pelo modo de seleção |
| `10-estatisticas` | abre metas anuais e conquistas |
| `11-tema-e-backup` | alterna o tema e restaura uma coleção de um backup de teste |
| `12-busca-e-menu` | abre o menu Mais da Estante e a busca da biblioteca, com filtro de formato |
| `13-ajustes-e-inicio` | grupos dos Ajustes, personalizar o Início e editar metas nas Estatísticas |
| `14-organizador` | busca e seleção, cancelamento da exclusão e acesso às cinco seções |

Os textos procurados aceitam português, inglês e espanhol, então o idioma do aparelho não importa.
Se mudar um texto de botão em `src/core/i18n`, atualize o fluxo correspondente.

Na CI: **Actions → E2E → Run workflow** (manual; compila o APK e roda num emulador).

Os fluxos 08, 09 e 14 usam o EPUB importado pelo fluxo 02; execute o conjunto completo antes de executá-los isoladamente.
O fluxo 01 apaga os dados do app; use um aparelho ou emulador dedicado a testes.

Ainda sem fluxo: exportação pelo compartilhamento do Android, sincronização entre dois aparelhos, seleção de texto (dicionário, grifo), voz alta e controles do audiolivro na tela de bloqueio,
que dependem de gestos e de dois aparelhos. Esses continuam sendo conferidos à mão.
