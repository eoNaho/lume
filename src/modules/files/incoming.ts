import { Linking } from 'react-native';
import { importFromUri } from '@/data/server/files';
import { reportImport } from './report';
import { logFailure } from '@/core/diagnostics';

/** Só arquivos: `lume://...` e links web não são livros. */
const isFileUrl = (url: string) => /^(content|file):/i.test(url);

let lastUrl = '';

async function handle(url: string | null) {
  if (!url || !isFileUrl(url) || url === lastUrl) return;
  lastUrl = url; // o Android reentrega o mesmo intent ao voltar do segundo plano
  reportImport(await importFromUri(url));
}

/** "Abrir com Lume": o arquivo que abriu o app (partida a frio) e os que chegam com o app já aberto. */
export function listenIncomingFiles() {
  void Linking.getInitialURL().then((url) => handle(url ?? null)).catch(logFailure('abrir com (arquivo recebido)'));
  Linking.addEventListener('url', ({ url }) => void handle(url));
}
