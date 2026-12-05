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

Os textos procurados aceitam português, inglês e espanhol, então o idioma do aparelho não importa.
Se mudar um texto de botão em `src/core/i18n`, atualize o fluxo correspondente.

Na CI: **Actions → E2E → Run workflow** (manual; compila o APK e roda num emulador).

Ainda sem fluxo: sincronização entre dois aparelhos, seleção de texto (dicionário, grifo), voz alta e controles do audiolivro na tela de bloqueio,
que dependem de gestos e de dois aparelhos. Esses continuam sendo conferidos à mão.
