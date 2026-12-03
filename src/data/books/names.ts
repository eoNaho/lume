/** Título provisório a partir do nome do arquivo ("Meu_Livro.pdf" → "Meu Livro"), quando o arquivo não traz um. */
export const titleFromFilename = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Sem título';
