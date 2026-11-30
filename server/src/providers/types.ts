import type { BookFormat } from '../library/format.js';

export interface ProviderFile {
  format: BookFormat;
  url: string;
  size?: number;
}

/** Um livro numa fonte externa. `files` pode vir vazio na busca de fontes que só revelam os arquivos ao abrir o item. */
export interface ProviderBook {
  /** Identificador dentro da fonte. Volta no pedido de importação. */
  ref: string;
  title: string;
  author: string;
  language: string;
  year?: number;
  genre?: string;
  description?: string;
  /** Endereço da capa (o servidor repassa, o app nunca fala direto com a fonte). */
  cover?: string;
  files: ProviderFile[];
}

export interface SearchResult {
  items: ProviderBook[];
  hasMore: boolean;
}

/**
 * Uma fonte de livros. Só implemente fontes que distribuem as obras legalmente (domínio público, licença livre,
 * ou o catálogo que a própria pessoa administra). Os `hosts` são tudo que o servidor pode acessar por ela.
 */
export interface Provider {
  id: string;
  name: string;
  description: string;
  kind: 'builtin' | 'opds';
  hosts: readonly string[];
  /** Catálogo cadastrado pelo admin: pode ficar na rede interna (ex.: um Calibre em casa) e usar http. */
  allowPrivate: boolean;
  /** Se nenhum formato foi pedido, tenta o próximo arquivo quando o preferido está indisponível ou excede o limite. */
  fallbackFormats?: boolean;
  search(query: string, page: number): Promise<SearchResult>;
  /** Transforma o `ref` de um resultado no livro completo, com os endereços dos arquivos. */
  resolve(ref: string): Promise<ProviderBook>;
}
