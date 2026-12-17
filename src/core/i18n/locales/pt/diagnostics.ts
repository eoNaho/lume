import type { Dict } from '../../types';

/** Diagnóstico da biblioteca. */
export const diagnosticsPt = {
  'diagnostics.title': 'Diagnóstico da biblioteca',
  'diagnostics.scan': 'Verificar arquivos',
  'diagnostics.scanFailed': 'Não consegui verificar o armazenamento deste aparelho.',

  'diagnostics.cleanTitle': 'Limpar arquivos órfãos?',
  'diagnostics.cleanBody': 'Os arquivos listados sem livro associado serão apagados deste aparelho.',
  'diagnostics.clean': 'Limpar',
  'diagnostics.cleanOrphans': 'Limpar arquivos órfãos',
  'diagnostics.waitTransfers': 'Aguarde as transferências terminarem.',
  'diagnostics.removed': ({ n }) => `${n} ${Number(n) === 1 ? 'arquivo removido' : 'arquivos removidos'}.`,
  'diagnostics.removedPartial': ({ n }) => `Removi ${n} ${Number(n) === 1 ? 'arquivo' : 'arquivos'}. Não consegui concluir a limpeza.`,

  'diagnostics.missingTitle': ({ n }) => `Arquivos ausentes (${n})`,
  'diagnostics.missingHint': 'Abra os detalhes para baixar uma cópia ou anexar um arquivo.',
  'diagnostics.serverCopies': 'Há livros com referência a uma cópia no servidor.',
  'diagnostics.duplicatesTitle': ({ n }) => `Possíveis duplicados (${n})`,
  'diagnostics.orphansTitle': ({ n }) => `Arquivos órfãos (${n})`,
  'diagnostics.orphanLinks': ({ n }) => `${n} ${Number(n) === 1 ? 'referência' : 'referências'} a livros ausentes nas coleções.`,

  'diagnostics.cacheTitle': 'Cache temporário',
  'diagnostics.cacheSize': ({ size }) => `${size} em cópias temporárias`,
  'diagnostics.cacheHint': 'Cópias de importação, áudio da voz e arquivos de compartilhar. O que tem menos de uma hora fica.',
  'diagnostics.cacheClear': 'Limpar cache',
  'diagnostics.cacheCleared': ({ size }) => `${size} liberados.`,
  'diagnostics.spaceTitle': 'Espaço neste aparelho',
  'diagnostics.spaceBooks': ({ size }) => `${size} em livros`,
  'diagnostics.spaceHint': 'Um livro pode aparecer em mais de uma coleção.',
} satisfies Dict;
