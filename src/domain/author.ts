import { plain } from './bookQuery';

/** Normaliza iniciais e o formato de catálogo “Sobrenome, Nome” sem mudar os dados gravados. */
function normalizedName(value: string): string {
  const parts = value.trim().split(',');
  const reordered = parts.length === 2 && parts[0].trim() && parts[1].trim()
    ? `${parts[1]} ${parts[0]}` : value;
  return plain(reordered).replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
}

/** Alguns EPUBs acrescentam o mesmo nome invertido entre colchetes. */
export function displayAuthor(value: string): string {
  const name = value.trim().replace(/\s+/g, ' ');
  const match = /^(.*?)\s*\[([^\]]+)\]$/.exec(name);
  return match && normalizedName(match[1]) === normalizedName(match[2]) ? match[1].trim() : name;
}

export function authorKey(value: string): string {
  return normalizedName(displayAuthor(value));
}
