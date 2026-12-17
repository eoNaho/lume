/**
 * Núcleo compartilhado entre módulos: as entidades que mais de um módulo precisa conhecer.
 * Um módulo NUNCA importa outro módulo; ele importa daqui, do `ui`, do `core` ou do `data`.
 */

export type BookFormat = 'epub' | 'pdf' | 'cbz' | 'txt' | 'audio';
export type CoverShape = 'arch' | 'dot' | 'band';

export interface CoverSpec {
  bg: string;
  fg: string;
  shape: CoverShape;
}

/** Uma faixa do audiolivro. O arquivo fica em `books/<id>.<ext>` (uma faixa) ou `books/<id>.t<n>.<ext>` (várias). */
export interface AudioTrack {
  title: string;
  /** Extensão do arquivo da faixa (m4b, mp3...). */
  ext: string;
  /** Duração em segundos, quando já conhecida (vem das tags ou do player). */
  duration?: number;
}

/** Capítulo, em segundos desde o início do livro (somando as faixas). */
export interface AudioChapter {
  title: string;
  start: number;
}

export interface AudioInfo {
  tracks: AudioTrack[];
  chapters?: AudioChapter[];
}

export interface Book {
  id: string;
  title: string;
  /** ISBN-13 canônico da edição, quando conhecido. */
  isbn?: string;
  author: string;
  genre: string;
  pages: number;
  /** Páginas já lidas. */
  read: number;
  rating: number;
  description: string;
  cover: CoverSpec;
  format: BookFormat;
  /** Capa extraída do arquivo, reduzida (data URI). Vai junto na sincronização. */
  thumb?: string;
  /** Caminho do arquivo no aparelho (ou URL), quando o livro veio de uma importação. */
  uri?: string;
  /** Tamanho do arquivo importado, em bytes. Serve para reconhecer o mesmo arquivo importado de novo. */
  size?: number;
  /** Série e posição nela ("Duna", 1). */
  series?: string;
  seriesIndex?: number;
  tags?: string[];
  /** Audiolivro: quem narra (das tags do arquivo). */
  narrator?: string;
  /** Ano de publicação, quando o arquivo informa. */
  year?: number;
  /** Idioma como veio no arquivo ("por", "pt-BR"...). */
  language?: string;
  /** Id do item no Audiobookshelf de onde veio. Com ele, a posição do audiolivro sincroniza nos dois sentidos. */
  absId?: string;
  /** Id deste livro no catálogo compartilhado do servidor (veio de lá ou foi publicado lá). Outro aparelho baixa o arquivo por esse id. */
  libraryId?: string;
  favorite?: boolean;
  /** Resenha pessoal do livro, em texto livre. */
  review?: string;
  /**
   * Audiolivro (format 'audio'): faixas e capítulos. Em audiolivro, `pages` é a duração em minutos e
   * `read` os minutos já ouvidos (assim estante, progresso e "terminado" funcionam igual); a posição exata
   * fica na coleção `listening`.
   */
  audio?: AudioInfo;
  /**
   * Quadrinho: direção de leitura e páginas que já são duplas (do ComicInfo.xml ou escolhidas na leitura).
   * `rtl` ausente = segue o padrão do aparelho.
   */
  comic?: { rtl?: boolean; doublePages?: number[]; /** Páginas ou rolagem contínua (webtoon). Ausente = detecta. */ mode?: 'pages' | 'webtoon'; /** Uma página ou duas lado a lado. Ausente = automático (duas só com o aparelho deitado). */ view?: ComicView };
  /** Quando entrou na fila "quero ler". Ausente = fora da fila. A fila anda por esta ordem. */
  queuedAt?: number;
  addedAt: number;
  lastReadAt?: number;
  finishedAt?: number;
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

/** Limites da seleção na camada de texto de uma página PDF. */
export interface PdfHighlightRange {
  startSpan: number;
  startOffset: number;
  endSpan: number;
  endOffset: number;
}

export interface Note {
  id: string;
  bookId: string;
  kind: 'highlight' | 'note';
  quote: string;
  text?: string;
  color?: HighlightColor;
  pdfRange?: PdfHighlightRange;
  page: number;
  chapter?: string;
  createdAt: number;
}

/** Palavra guardada na consulta do dicionário. */
export interface VocabWord {
  id: string;
  word: string;
  /** Definição como estava na tela ao salvar. */
  definition: string;
  bookId?: string;
  /** Trecho do livro onde a palavra apareceu. */
  context?: string;
  createdAt: number;
}

export interface ReadingPosition {
  page: number;
  chapter?: string;
}

export interface ReadingReminder {
  id: string;
  bookId: string;
  text: string;
  position: ReadingPosition;
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  /** Página marcada (a mesma escala de `Book.read`). */
  page: number;
  createdAt: number;
}

export interface Collection {
  id: string;
  name: string;
  /** Ausente em coleções na raiz e nas versões antigas. */
  parentId?: string;
  /** Posição escolhida entre as coleções irmãs. Ausente = por nome, depois das que têm posição. */
  order?: number;
  bookIds: string[];
  /** Cor da capa do cartão na tela Explorar. */
  color: string;
  onColor: string;
}

export interface ShelfFilter {
  genre?: string;
  tag?: string;
  status?: BookStatus;
  minRating?: number;
  format?: BookFormat;
  series?: string;
}

export interface SmartShelf {
  id: string;
  name: string;
  filter: ShelfFilter;
}

export interface ReadingSession {
  id: string;
  /** Aparelho que registrou. Sessões antigas não têm. */
  deviceId?: string;
  bookId: string;
  /** Dia local no formato YYYY-MM-DD. */
  day: string;
  minutes: number;
  pages: number;
}

export type ComicView = 'auto' | 'single' | 'double';

export type BookStatus = 'unread' | 'reading' | 'finished';

export function statusOf(b: Book): BookStatus {
  if (b.pages === 0 && b.finishedAt !== undefined) return 'finished';
  if (b.pages > 0 && b.read >= b.pages) return 'finished';
  if (b.read > 0) return 'reading';
  return 'unread';
}

export function progressOf(b: Book): number {
  if (b.pages === 0) return b.finishedAt === undefined ? 0 : 1;
  return Math.min(1, b.read / b.pages);
}
