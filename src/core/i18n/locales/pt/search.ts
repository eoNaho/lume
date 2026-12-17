import type { Dict } from '../../types';

/** Busca na biblioteca. */
export const searchPt = {
  'search.title': 'Buscar na biblioteca',
  'search.inputLabel': 'Buscar em livros, notas e vocabulário',
  'search.placeholder': 'Título, passagem, anotação ou palavra',
  'search.scope.book': 'Neste livro',
  'search.scope.library': 'Toda a biblioteca',
  'search.history.title': 'Buscas recentes',
  'search.history.clear': 'Limpar',
  'search.sources.open': 'Procurar nas fontes',
  'search.inBook': 'Buscar neste livro',
  'search.format.epub': 'EPUB',
  'search.format.pdf': 'PDF',
  'search.format.cbz': 'Quadrinhos',
  'search.format.txt': 'TXT',
  'search.format.audio': 'Áudio',
  'search.status.reading': 'Lendo',
  'search.status.unread': 'Não lidos',
  'search.status.finished': 'Lidos',
  'search.clear': 'Limpar busca',

  'search.indexTitle': 'Índice de busca',
  'search.indexError': 'A última atualização do índice falhou.',
  'search.indexing': ({ done, total }) => `Indexando ${done} de ${total} livros…`,
  'search.indexStale': 'Há uma atualização do índice pendente.',
  'search.indexChecked': ({ done, total, date }) => `${done} de ${total} com texto no índice. Verificado em ${date}.`,
  'search.indexUnchecked': 'O índice ainda não foi verificado nesta sessão.',
  'search.skipped': ({ n }) => `${n} ${Number(n) === 1 ? 'livro' : 'livros'} sem texto indexado. PDFs escaneados, só com imagens, ficam fora da busca.`,
  'search.reindex': 'Reindexar livros',
  'search.indexingShort': ({ done, total }) => `Indexando livros · ${done} de ${total}`,
  'search.indexReady': ({ done, total, skipped }) => `${done} de ${total} no índice deste aparelho${Number(skipped) ? ` · ${skipped} sem texto no índice` : ''}`,
  'search.updateError': 'Não consegui atualizar o índice.',
  'search.pdfHint': 'A busca em PDFs usa o texto do documento. PDFs só com imagens ou protegidos por senha não têm passagens pesquisáveis.',
  'search.indexNow': 'Indexar agora',

  'search.empty.query': 'Digite pelo menos duas letras para buscar.',
  'search.empty.searching': 'Buscando…',
  'search.empty.indexError': 'Não consegui consultar o índice.',
  'search.empty.running': 'Ainda não há resultados nos livros indexados.',
  'search.empty.noBooks': 'Nenhum livro está no índice. Baixe um EPUB, TXT ou PDF com texto neste aparelho.',
  'search.empty.none': 'Nenhum resultado encontrado.',

  'search.section.books': 'Livros',
  'search.section.notes': 'Grifos e notas',
  'search.section.vocabulary': 'Vocabulário',

  'search.footer.indexError': 'Não consegui consultar o índice dos livros.',
  'search.footer.searching': 'Buscando nos livros…',
  'search.bookA11y': ({ title, author }) => `Abrir ${title}, de ${author}`,
  'search.removedBook': 'Livro removido',
  'search.wordA11y': ({ word }) => `Vocabulário: ${word}`,
  'search.noteA11y': ({ title }) => `Nota em ${title}`,
  'search.passageA11y': ({ label }) => `Passagem em ${label}`,
  'search.passageHint': 'Abre o livro na passagem encontrada',
} satisfies Dict;

export type SearchKey = keyof typeof searchPt;
