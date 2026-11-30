import type { BookFormat } from '../library/format.js';

export interface ProviderFile {
  format: BookFormat;
  url?: string;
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
  /** A busca encontrou a obra, mas a fonte não oferece um arquivo para download direto. */
  canDownload?: boolean;
}

export interface SearchResult {
  items: ProviderBook[];
  hasMore: boolean;
}

export interface SearchFilters {
  language?: 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';
  format?: BookFormat;
  fromYear?: number;
  toYear?: number;
}

/**
 * Uma fonte de livros. Downloads HTTP passam pela lista `hosts`; clientes externos autenticados podem implementar
 * `download` e precisam limitar tempo/tamanho e validar o arquivo antes de entregá-lo ao catálogo.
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
  /** Baixa pelo cliente oficial da fonte em vez de obter uma URL direta. */
  download?: (ref: string, format: BookFormat, destination: string, maxBytes: number) => Promise<{ format: BookFormat; size: number; sha256: string }>;
  search(query: string, page: number, filters?: SearchFilters): Promise<SearchResult>;
  /** Transforma o `ref` de um resultado no livro completo, com os endereços dos arquivos. */
  resolve(ref: string): Promise<ProviderBook>;
}
