import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import type { Collection } from '@/domain/types';

const LISTS: Collection[] = [
  { id: 'c1', name: 'Para ler na praia', bookIds: ['b1', 'b3', 'b11', 'b12', 'b2'], color: '#C8372D', onColor: '#F5EFE6' },
  { id: 'c2', name: 'Design & ofício', bookIds: ['b6', 'b7', 'b8'], color: '#E9E2D6', onColor: '#0E0E0F' },
  { id: 'c3', name: 'Mente e hábitos', bookIds: ['b9', 'b10'], color: '#2A1416', onColor: '#EDE7DE' },
  { id: 'c4', name: 'Favoritos do ano', bookIds: ['b5', 'b7', 'b2', 'b6'], color: '#1E1E21', onColor: '#EDE7DE' },
];

export async function seedCollections() {
  for (const l of LISTS) await docStore.put(COLL.collections, l, { seed: true });
}
