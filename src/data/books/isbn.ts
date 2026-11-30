const isbn13Digit = (digits: string) => (10 - [...digits].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10) % 10;

/** Canonicaliza ISBN-10 e ISBN-13 para deduplicar edições e validar o dígito verificador. */
export function normalizeIsbn(input: string): string | null {
  const compact = input.trim().replace(/^ISBN(?:[- ](?:10|13)(?=[\s:]))?\s*:?\s*/i, '').replace(/[\s\u002d\u2010-\u2014]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(compact)) {
    const check = [...compact].reduce((sum, digit, i) => sum + (digit === 'X' ? 10 : Number(digit)) * (10 - i), 0);
    if (check % 11) return null;
    const prefix = '978' + compact.slice(0, 9);
    return prefix + isbn13Digit(prefix);
  }
  if (!/^97[89]\d{10}$/.test(compact)) return null;
  return isbn13Digit(compact.slice(0, 12)) === Number(compact[12]) ? compact : null;
}

export function isbn10Of(isbn13: string): string | null {
  if (!isbn13.startsWith('978') || normalizeIsbn(isbn13) !== isbn13) return null;
  const body = isbn13.slice(3, 12);
  const digit = (11 - [...body].reduce((sum, n, i) => sum + Number(n) * (10 - i), 0) % 11) % 11;
  return body + (digit === 10 ? 'X' : String(digit));
}
