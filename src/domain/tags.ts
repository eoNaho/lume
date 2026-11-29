/** "ficção, Clássico; ficção" → ["ficção", "Clássico"]. Sem repetir (ignora maiúscula), no máximo 12 tags de até 24 letras. */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(/[,;\n]/)) {
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length === 12) break;
  }
  return out;
}
