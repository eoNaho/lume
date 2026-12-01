const pad = (n: number) => String(n).padStart(2, '0');

/** Dia local no formato YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Dia local de `offset` dias atrás (0 = hoje). */
export function daysAgo(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return dayKey(d);
}

export function dayDiff(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}

export const WEEKDAYS_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Letra do dia da semana. Passe as letras do idioma atual (`common.weekdays.letters`). */
export function weekdayLetter(day: string, letters: string = WEEKDAYS_PT.join('')): string {
  const [y, m, d] = day.split('-').map(Number);
  return letters[new Date(y, m - 1, d).getDay()] ?? '';
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Boa madrugada';
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function uid(prefix = ''): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
