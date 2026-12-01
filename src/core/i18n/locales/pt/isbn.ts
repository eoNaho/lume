import type { Dict } from '../../types';

/** Adicionar por ISBN. */
export const isbnPt = {
  'isbn.add': 'Adicionar livro por ISBN',
  'isbn.title': 'Adicionar por ISBN',

  'isbn.invalidCode': 'Este código não é um ISBN válido. Aponte para o código do livro ou digite o ISBN.',
  'isbn.unavailable': 'A Open Library está indisponível. Tente novamente.',
  'isbn.lookupFailed': 'Não consegui consultar o ISBN. Confira a conexão e tente novamente.',
  'isbn.notFound': 'Não encontrei este ISBN na Open Library. Confira o número e tente novamente.',

  'isbn.cameraPermission': 'Você pode liberar a câmera nos ajustes do aparelho ou digitar o ISBN.',
  'isbn.cameraOpenFailed': 'Não consegui abrir a câmera. Você ainda pode digitar o ISBN.',
  'isbn.cameraStartFailed': 'Não consegui iniciar a câmera. Digite o ISBN ou tente de novo.',
  'isbn.frameHint': 'Enquadre o código de barras no verso do livro.',
  'isbn.torchOn': 'Acender lanterna',
  'isbn.torchOff': 'Apagar lanterna',
  'isbn.closeCamera': 'Fechar câmera',
  'isbn.scan': 'Ler código de barras',
  'isbn.openSettings': 'Abrir ajustes do aparelho',

  'isbn.isbnLabel': 'ISBN do livro',
  'isbn.isbnPlaceholder': 'Digite o ISBN',
  'isbn.search': 'Buscar ISBN',
  'isbn.looking': 'Consultando…',
  'isbn.privacyHint': 'O Lume envia o ISBN à Open Library para buscar os dados do livro.',

  'isbn.duplicate': 'Este livro já está na sua estante.',
  'isbn.openBook': 'Abrir livro',
  'isbn.addHint': 'Adicione à estante e anexe o arquivo nos detalhes do livro quando quiser.',
  'isbn.addToLibrary': 'Adicionar à estante',
  'isbn.saveFailed': 'Não consegui salvar o livro. Tente novamente.',
} satisfies Dict;
