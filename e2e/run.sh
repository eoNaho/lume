#!/usr/bin/env bash
# Testes de ponta a ponta no aparelho ou emulador conectado (Maestro).
#
# Pré-requisitos:
#   - um Android conectado (`adb devices` mostra "device") com o Lume instalado:
#       npm run release -- build && npm run release -- install
#   - Maestro instalado: https://docs.maestro.dev/getting-started/installing-maestro
#
# Uso: npm run e2e            (todos os fluxos)
#      npm run e2e -- 02-epub (só um fluxo, pelo nome)
set -euo pipefail
cd "$(dirname "$0")/.."

command -v adb >/dev/null || { echo "adb não encontrado (Android SDK platform-tools)."; exit 1; }
command -v maestro >/dev/null || { echo "Maestro não encontrado: https://docs.maestro.dev/getting-started/installing-maestro"; exit 1; }
adb get-state >/dev/null 2>&1 || { echo "Nenhum aparelho conectado (adb devices)."; exit 1; }
adb shell pm path app.lume.reader >/dev/null 2>&1 || { echo "O Lume não está instalado no aparelho (npm run release -- install)."; exit 1; }

echo "Gerando livros de teste…"
npx tsx scripts/e2eFixtures.ts
for f in e2e/fixtures/*; do
  adb push "$f" "/sdcard/Download/$(basename "$f")" >/dev/null
done
# avisa o Android dos arquivos novos, para aparecerem no seletor
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/" >/dev/null 2>&1 || true

if [ $# -gt 0 ]; then
  maestro test "e2e/flows/$1.yaml"
else
  maestro test e2e/flows
fi
