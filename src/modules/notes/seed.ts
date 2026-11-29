import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import type { Note } from '@/domain/types';

const t = Date.now();

const NOTES: Note[] = [
  { id: 'n1', bookId: 'b1', kind: 'highlight', quote: 'Ela pensou que certas coisas só voltam quando a gente para de esperar por elas.', page: 142, createdAt: t - 3_600_000 },
  { id: 'n2', bookId: 'b11', kind: 'note', quote: 'Cidades lentas guardam melhor as pessoas.', text: 'Lembrar disso na viagem para Tiradentes.', page: 37, createdAt: t - 86_400_000 },
  { id: 'n3', bookId: 'b7', kind: 'highlight', quote: 'Um bom grid é invisível: você só sente quando ele falta.', page: 12, createdAt: t - 2 * 86_400_000 },
  { id: 'n4', bookId: 'b2', kind: 'note', quote: 'O norte não é um lugar, é uma direção que a gente escolhe todo dia.', text: 'Usar como epígrafe do projeto.', page: 88, createdAt: t - 3 * 86_400_000 },
];

export async function seedNotes() {
  for (const n of NOTES) await docStore.put(COLL.notes, n, { seed: true });
}
