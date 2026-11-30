/** Origem de um dicionário importado por link. Puro: só endereços, nada de rede. */

/** Tamanho máximo aceito num download (o arquivo é lido inteiro na memória). */
export const MAX_DICTIONARY_BYTES = 80 * 1024 * 1024;

export interface DictionarySource {
  /** Endereço que deve ser baixado de fato (um link de página do GitHub vira o link do arquivo bruto). */
  url: string;
  /** Nome sugerido para o dicionário, com extensão (a extensão decide o formato). */
  filename: string;
}

const RAW_HOST = 'raw.githubusercontent.com';

/**
 * Aceita um link `https` para um arquivo JSON ou de texto. Links de página do GitHub
 * (`github.com/dono/repo/blob/ramo/pasta/dic.json`) viram o arquivo bruto. Lança erro em português.
 */
export function parseDictionaryUrl(input: string): DictionarySource {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    throw new Error('Isso não parece um link. Cole o endereço completo, começando com https://');
  }
  if (u.protocol !== 'https:') throw new Error('Só links https:// são aceitos.');
  if (u.username || u.password) throw new Error('O link não pode conter usuário e senha.');

  if (u.hostname === 'github.com' || u.hostname === 'www.github.com') {
    const [owner, repo, kind, ...rest] = u.pathname.split('/').filter(Boolean);
    if (!owner || !repo || (kind !== 'blob' && kind !== 'raw') || rest.length < 2) {
      throw new Error('Esse é um link de página do GitHub, não de um arquivo. Abra o arquivo no GitHub e copie o link dele.');
    }
    u = new URL(`https://${RAW_HOST}/${owner}/${repo}/${rest.join('/')}`);
  }

  const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '');
  const filename = /\.[a-z0-9]{1,5}$/i.test(last) ? last : `${last || 'dicionario'}.txt`;
  if (/\.(zip|gz|tgz|bz2|xz|7z|rar|dz)$/i.test(filename)) {
    throw new Error('Esse é um arquivo compactado. Baixe e descompacte antes e use o JSON ou o texto de dentro.');
  }
  return { url: u.toString(), filename };
}
