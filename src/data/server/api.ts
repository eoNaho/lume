import { clearServerSession, normalizeUrl, useServer } from './session';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
  /** Sem rede ou servidor fora do ar. */
  get offline() {
    return this.status === 0;
  }
}

interface Options {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** Para chamadas antes do login (ex.: cadastro, informações do servidor). */
  baseUrl?: string;
  auth?: boolean;
  headers?: Record<string, string>;
  rawBody?: BodyInit;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export function buildUrl(path: string, query?: Options['query'], baseUrl?: string) {
  const base = normalizeUrl(baseUrl ?? useServer.getState().url);
  const qs = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  return `${base}${path}${qs ? `?${qs}` : ''}`;
}

export const authHeader = (): Record<string, string> => {
  const t = useServer.getState().token;
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/** Chamada à API do servidor. Erros viram `ApiError` com mensagem pronta para mostrar. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { body, query, baseUrl, auth = true, headers = {}, rawBody, timeoutMs = 20_000, signal } = opts;
  // com corpo e sem método explícito, o padrão é POST (GET com corpo é erro do fetch)
  const method = opts.method ?? (body !== undefined || rawBody !== undefined ? 'POST' : 'GET');
  if (!(baseUrl ?? useServer.getState().url)) throw new ApiError('Informe o endereço do servidor.', 0, 'no_server');

  const ctrl = new AbortController();
  const cancel = () => ctrl.abort();
  if (signal?.aborted) throw new ApiError('Pedido cancelado.', 0, 'cancelled');
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const token = useServer.getState().token;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, query, baseUrl), {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth ? authHeader() : {}),
        ...headers,
      },
      body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: ctrl.signal,
    });
  } catch {
    if (signal?.aborted) throw new ApiError('Pedido cancelado.', 0, 'cancelled');
    if (ctrl.signal.aborted) throw new ApiError('O servidor demorou para responder. Tente novamente.', 0, 'timeout');
    throw new ApiError('Não consegui falar com o servidor. Confira o Tailscale e o endereço.', 0, 'network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }

  if (res.status === 401 && auth) {
    // o servidor não reconhece mais este token (expirou, foi revogado ou a conta foi desativada)
    if (useServer.getState().token === token) await clearServerSession();
    throw new ApiError('Sua sessão acabou. Entre de novo.', 401, 'unauthorized');
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* resposta que não é JSON */
  }
  if (!res.ok) {
    const details = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    const message = typeof details.message === 'string' ? details.message : `Erro do servidor (${res.status}).`;
    const code = typeof details.error === 'string' ? details.error : 'http';
    throw new ApiError(message, res.status, code);
  }
  return data as T;
}

export interface ServerInfo {
  name: string;
  version: string;
  registration: 'invite' | 'open' | 'closed';
  needsFirstUser: boolean;
  maxUploadBytes: number;
  quotaBytes: number;
}

/** Confirma que o endereço é mesmo um servidor Lume e diz como é o cadastro. */
export async function probe(url: string): Promise<ServerInfo> {
  const info = await api<ServerInfo>('/v1/info', { baseUrl: url, auth: false, timeoutMs: 8000 });
  if (info?.name !== 'lume-server') throw new ApiError('Esse endereço não é um servidor Lume.', 0, 'not_lume');
  return info;
}
