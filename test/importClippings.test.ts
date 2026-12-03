import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchBook, parseClippings, planClippings } from '../src/data/importClippings';

const SEP = '==========';
const PT = [
  '﻿Dom Casmurro (Machado de Assis)',
  '- Seu destaque na página 12 | posição 180-182 | Adicionado: segunda-feira, 3 de abril de 2023 10:00:00',
  '',
  'Uma noite destas, vindo da cidade para o Engenho Novo.',
  SEP,
  'Dom Casmurro (Machado de Assis)',
  '- Sua nota na página 12 | posição 182 | Adicionado: segunda-feira, 3 de abril de 2023 10:01:00',
  '',
  'Começo famoso.',
  SEP,
  'Dom Casmurro (Machado de Assis)',
  '- Seu marcador na página 20 | posição 300 | Adicionado: segunda-feira, 3 de abril de 2023 10:02:00',
  '',
  '',
  SEP,
].join('\r\n');

const EN = [
  'Dune: Deluxe Edition (Herbert, Frank)',
  '- Your Highlight on page 5 | Location 70-71 | Added on Monday, April 3, 2023 10:00:00 AM',
  '',
  'Fear is the mind-killer.',
  SEP,
  'Dune: Deluxe Edition (Herbert, Frank)',
  '- Your Note on Location 400 | Added on Monday, April 3, 2023 10:05:00 AM',
  '',
  'Loose note.',
  SEP,
].join('\n');

const ES = ['Cien años de soledad (García Márquez, Gabriel)', '- Tu subrayado en la página 1 | posición 10-12 | Añadido el lunes', '', 'Muchos años después.', SEP].join('\n');

test('lê destaque, nota, página e posição em português; ignora marcador e BOM', () => {
  const c = parseClippings(PT);
  assert.equal(c.length, 2);
  assert.deepEqual(c[0], { title: 'Dom Casmurro', author: 'Machado de Assis', kind: 'highlight', text: 'Uma noite destas, vindo da cidade para o Engenho Novo.', page: 12, loc: [180, 182] });
  assert.equal(c[1].kind, 'note');
  assert.deepEqual(c[1].loc, [182, 182]);
});

test('inglês e espanhol; autor com vírgula; nota sem página', () => {
  const en = parseClippings(EN);
  assert.equal(en[0].author, 'Herbert, Frank');
  assert.equal(en[0].page, 5);
  assert.equal(en[1].kind, 'note');
  assert.equal(en[1].page, undefined);
  const es = parseClippings(ES);
  assert.equal(es[0].kind, 'highlight');
  assert.equal(es[0].text, 'Muchos años después.');
});

test('lixo e arquivo vazio não quebram', () => {
  assert.deepEqual(parseClippings(''), []);
  assert.deepEqual(parseClippings('qualquer coisa\nsem formato'), []);
});

const books = [
  { id: 'b1', title: 'Dom Casmurro', author: 'Machado de Assis' },
  { id: 'b2', title: 'Dune', author: 'Frank Herbert' },
];

test('casa título com acento, subtítulo e autor invertido', () => {
  assert.equal(matchBook(books, 'Dune: Deluxe Edition', 'Herbert, Frank')?.id, 'b2');
  assert.equal(matchBook(books, 'dom casmurro', '')?.id, 'b1');
  assert.equal(matchBook(books, 'Dom Casmurro', 'Outro Autor'), undefined);
  assert.equal(matchBook(books, 'Livro Inexistente', ''), undefined);
});

test('plano: nota dentro do destaque vira comentário, nota solta vira nota, livro ausente é listado', () => {
  const plan = planClippings([...parseClippings(PT), ...parseClippings(EN), ...parseClippings(ES)], books, []);
  assert.equal(plan.notes.length, 3);
  assert.deepEqual(plan.notes[0], { bookId: 'b1', kind: 'highlight', quote: 'Uma noite destas, vindo da cidade para o Engenho Novo.', text: 'Começo famoso.', page: 12 });
  assert.equal(plan.notes[2].kind, 'note');
  assert.equal(plan.notes[2].quote, 'Loose note.');
  assert.deepEqual(plan.missing, ['Cien años de soledad']);
});

test('reimportar não duplica (nem dentro do mesmo arquivo)', () => {
  const clips = parseClippings(PT + '\n' + PT);
  const first = planClippings(clips, books, []);
  assert.equal(first.notes.length, 1);
  assert.equal(first.duplicates, 2); // o destaque repetido e a nota dele
  const again = planClippings(clips, books, first.notes);
  assert.equal(again.notes.length, 0);
  assert.equal(again.duplicates, 4);
});
