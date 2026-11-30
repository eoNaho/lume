import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * Acesso à internet em nome das pessoas (fontes de livros). É a parte perigosa de um servidor que "baixa coisas":
 * sem cuidado, vira um jeito de fazer o servidor acessar a rede interna (SSRF) ou encher o disco.
 * Por isso toda requisição passa por aqui, com:
 *  - lista de hosts permitidos (a do provider, nada mais) — vale também para CADA redirecionamento;
 *  - só http/https, sem usuário e senha na URL e sem porta estranha;
 *  - recusa de endereços privados/locais, a não ser que o admin tenha cadastrado aquele host de propósito (OPDS);
 *  - limite de bytes e de tempo.
 */

export interface NetDeps {
  fetchImpl?: typeof fetch;
  /** Resolve um nome para os endereços IP dele. Injetável para testar sem rede. */
  lookup?: (host: string) => Promise<string[]>;
}

export interface SafeOpts {
  /** Hosts liberados: `exemplo.org` (ele e subdomínios) ou `=exemplo.org` (só ele mesmo). */
  hosts: readonly string[];
  /** O admin cadastrou este host explicitamente (ex.: um Calibre na rede da casa): pode ser privado e usar http. */
  allowPrivate?: boolean;
  timeoutMs?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
}

export class NetError extends Error {
  constructor(
    public code: 'blocked' | 'http' | 'too_big' | 'timeout' | 'network' | 'type' | 'no_file' | 'rate',
    message: string,
    public httpStatus?: number,
  ) {
    super(message);
  }
}

export function hostAllowed(host: string, hosts: readonly string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return hosts.some((entry) => {
    const e = entry.toLowerCase();
    if (e.startsWith('=')) return h === e.slice(1);
    return h === e || h.endsWith(`.${e}`);
  });
}

/** Loopback, redes privadas, link-local (inclui a nuvem de metadados 169.254.x), CGNAT/Tailscale, multicast e afins. */
export function isPrivateIp(ip: string): boolean {
  const v = net.isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT, onde o Tailscale mora
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      a >= 224
    );
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === '::1' || x === '::') return true;
    if (x.startsWith('::ffff:')) return isPrivateIp(x.slice(7)); // IPv4 dentro de IPv6
    return x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('ff');
  }
  return true; // não é um IP válido: trata como inseguro
}

const defaultLookup = async (host: string) => (await dns.lookup(host, { all: true })).map((a) => a.address);

/** Confere uma URL contra as regras. Lança `NetError('blocked')`. Não faz requisição. */
export async function assertSafeUrl(raw: string, opts: SafeOpts, deps: NetDeps = {}): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new NetError('blocked', 'Endereço inválido.');
  }
  if (u.protocol !== 'https:' && !(opts.allowPrivate && u.protocol === 'http:')) throw new NetError('blocked', 'Só endereços https são permitidos.');
  if (u.username || u.password) throw new NetError('blocked', 'Endereço com usuário e senha não é permitido.');
  if (!opts.allowPrivate && u.port && u.port !== '443') throw new NetError('blocked', 'Porta não permitida.');
  if (!hostAllowed(u.hostname, opts.hosts)) throw new NetError('blocked', `O host ${u.hostname} não está na lista de fontes permitidas.`);
  if (!opts.allowPrivate) {
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const ips = net.isIP(host) ? [host] : await (deps.lookup ?? defaultLookup)(host).catch(() => []);
    if (ips.length === 0) throw new NetError('network', `Não consegui resolver ${u.hostname}.`);
    if (ips.some(isPrivateIp)) throw new NetError('blocked', 'Esse endereço aponta para a rede interna e foi bloqueado.');
  }
  return u;
}

/**
 * GET com as regras acima. Redirecionamentos são seguidos à mão, e cada destino passa pela checagem de novo
 * (senão um host permitido poderia redirecionar o servidor para uma rede interna).
 */
export async function safeFetch(raw: string, opts: SafeOpts, deps: NetDeps = {}): Promise<{ res: Response; url: string }> {
  const doFetch = deps.fetchImpl ?? fetch;
  const max = opts.maxRedirects ?? 5;
  let url = raw;
  for (let hop = 0; hop <= max; hop++) {
    const u = await assertSafeUrl(url, opts, deps);
    let res: Response;
    try {
      res = await doFetch(u.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
        headers: { 'user-agent': 'lume-server', accept: '*/*', ...(opts.headers ?? {}) },
      });
    } catch (e) {
      const name = (e as { name?: string })?.name;
      throw new NetError(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network', 'Não consegui falar com a fonte.');
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      res.body?.cancel().catch(() => {});
      if (!loc) throw new NetError('http', 'A fonte mandou um redirecionamento sem destino.');
      url = new URL(loc, u).toString();
      continue;
    }
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      throw new NetError('http', `A fonte respondeu ${res.status}.`, res.status);
    }
    return { res, url: u.toString() };
  }
  throw new NetError('http', 'Redirecionamentos demais.');
}

/** Lê o corpo inteiro com teto de bytes (para respostas pequenas: JSON, XML, capas). */
export async function readLimited(res: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    res.body?.cancel().catch(() => {});
    throw new NetError('too_big', 'A resposta da fonte é grande demais.');
  }
  const chunks: Buffer[] = [];
  let total = 0;
  if (!res.body) return Buffer.alloc(0);
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new NetError('too_big', 'A resposta da fonte é grande demais.');
    }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function fetchJson<T>(url: string, opts: SafeOpts, deps: NetDeps = {}, maxBytes = 2 * 1024 * 1024): Promise<T> {
  const { res } = await safeFetch(url, { ...opts, headers: { accept: 'application/json', ...(opts.headers ?? {}) } }, deps);
  const body = await readLimited(res, maxBytes);
  try {
    return JSON.parse(body.toString('utf8')) as T;
  } catch {
    throw new NetError('type', 'A fonte respondeu algo que não é JSON.');
  }
}

export async function fetchText(url: string, opts: SafeOpts, deps: NetDeps = {}, maxBytes = 2 * 1024 * 1024): Promise<string> {
  const { res } = await safeFetch(url, opts, deps);
  return (await readLimited(res, maxBytes)).toString('utf8');
}
