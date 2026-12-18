import type { Dict } from '../../types';

/** Importação e arquivos do livro. */
export const filesPt = {
  'files.import': 'Importar livros',
  'files.duplicates.title': ({ n }) => `${n} já ${Number(n) === 1 ? 'está' : 'estão'} na estante`,
  'files.duplicates.body': 'Os repetidos serão pulados. Importar só os novos?',
  'files.duplicates.continue': 'Importar os novos',
  'files.importing': 'Importando livros',
  'files.importingProgress': ({ done, total }) => `Importando ${done} de ${total}`,
  'files.importFailed': 'Não deu para importar',

  'files.attach': 'Anexar arquivo',
  'files.searchSources': 'Procurar nas fontes',
  'files.attaching': 'Anexando…',
  'files.upload': 'Enviar ao servidor',
  'files.incomplete': 'Download incompleto. Tente novamente.',
  'files.changed': 'O livro, o arquivo ou a sessão mudou. Confira os dados e tente novamente.',
  'files.stalled': 'O download ficou um minuto sem receber dados. Tente novamente.',
  'files.download': 'Baixar para este aparelho',
  'files.downloadCatalog': 'Baixar do catálogo',
  'files.checkingCopy': 'Verificando cópia…',
  'files.freeSpace': 'Liberar espaço',
  'files.removeServer': 'Remover do servidor',

  'files.where.deviceAndServer': 'Neste aparelho e no servidor',
  'files.where.deviceAndCatalog': 'Neste aparelho e no catálogo do servidor',
  'files.where.deviceOnly': 'Só neste aparelho',
  'files.where.serverOnly': 'Só no servidor',
  'files.where.catalog': 'No catálogo do servidor',
  'files.where.unavailable': 'Arquivo indisponível',

  'files.signInHint': 'Entre em Ajustes para guardar este livro no seu servidor.',
  'files.sessionChanged': 'A sessão mudou. Tente liberar espaço de novo.',

  'files.report.added': ({ n }) => `${n} ${Number(n) === 1 ? 'livro importado' : 'livros importados'}`,
  'files.report.restored': ({ n }) => `${n} ${Number(n) === 1 ? 'arquivo reconectado' : 'arquivos reconectados'}`,
  'files.report.duplicates': ({ n }) => `${n} ${Number(n) === 1 ? 'já estava na estante' : 'já estavam na estante'}`,
  'files.report.failedTitle': 'Alguns arquivos não foram importados',
} satisfies Dict;
