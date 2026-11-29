import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import type { Book, CoverShape } from '@/domain/types';

const at = (y: number, m: number) => Date.UTC(y, m - 1, 15);

type Row = [id: string, title: string, author: string, bg: string, fg: string, shape: CoverShape, pages: number, read: number, genre: string, rating: number, desc: string, finishedAt?: number];

const ROWS: Row[] = [
  ['b1', 'Maré Baixa', 'Helena Viana', '#1E2633', '#C8372D', 'dot', 260, 142, 'Romance', 4.6, 'Quando o mar recua e revela um cais esquecido, Inês encontra uma carta da avó que muda tudo o que ela sabia sobre a própria família.'],
  ['b2', 'Norte', 'Bruno Rocha', '#E9E2D6', '#0E0E0F', 'band', 198, 198, 'Romance', 4.2, 'Dois irmãos atravessam o país de carro para devolver uma coisa que nunca foi deles.', at(2026, 3)],
  ['b3', 'A Casa Amarela', 'Elisa Costa', '#2A1416', '#E0A458', 'dot', 344, 60, 'Ficção', 4.4, 'Uma casa herdada, três gerações de mulheres e um verão que ninguém da família consegue esquecer.'],
  ['b4', 'Meridiano', 'Caio Reis', '#141416', '#C8372D', 'band', 280, 0, 'Ficção', 4.1, 'Um cartógrafo descobre que o mapa que desenhou está mudando sozinho, rua por rua.'],
  ['b5', 'Os Dias Azuis', 'Clara Moura', '#16202E', '#9DB3CF', 'band', 312, 312, 'Romance', 4.8, 'Dez anos de cartas trocadas entre duas amigas que moram em lados opostos do oceano.', at(2025, 6)],
  ['b6', 'Forma & Uso', 'Lia Prado', '#E9E2D6', '#C8372D', 'dot', 220, 220, 'Design', 4.5, 'Ensaios curtos sobre objetos do dia a dia e as decisões escondidas em cada um deles.', at(2025, 11)],
  ['b7', 'Grid', 'Marta Klein', '#C8372D', '#F5EFE6', 'band', 176, 176, 'Design', 4.7, 'Um guia prático sobre sistemas de grid em páginas, telas e até cidades.', at(2026, 10)],
  ['b8', 'Objetos Simples', 'Rui Dias', '#232326', '#E9E2D6', 'arch', 150, 0, 'Design', 4.0, 'Cinquenta objetos comuns redesenhados com o mínimo de forma possível.'],
  ['b9', 'Ler Pessoas', 'João Alves', '#3A0F14', '#E9E2D6', 'dot', 240, 240, 'Psicologia', 4.3, 'Como pequenos gestos e silêncios dizem mais do que as palavras numa conversa.', at(2024, 5)],
  ['b10', 'Mente Calma', 'Sara Lima', '#2B2B30', '#C8372D', 'arch', 190, 75, 'Psicologia', 4.2, 'Hábitos pequenos para desacelerar a cabeça num mundo que não para.'],
  ['b11', 'Cidade Lenta', 'Davi Melo', '#D9CFC0', '#1A1A1A', 'dot', 230, 0, 'Ficção', 4.5, 'Numa cidade onde os relógios andam devagar, um carteiro entrega cartas atrasadas há trinta anos.'],
  ['b12', 'Sal & Ferro', 'Iara Fontes', '#0F0F10', '#C8372D', 'band', 268, 0, 'Ficção', 4.6, 'Uma ferreira e um pescador dividem a mesma praia e o mesmo segredo.'],
];

/** Livros de exemplo. Todos fictícios, com capa gerada por código. */
export async function seedBooks() {
  const base = Date.now();
  for (const [i, r] of ROWS.entries()) {
    const [id, title, author, bg, fg, shape, pages, read, genre, rating, description, finishedAt] = r;
    const book: Book = {
      id,
      title,
      author,
      genre,
      pages,
      read,
      rating,
      description,
      cover: { bg, fg, shape },
      format: 'sample',
      addedAt: base - (ROWS.length - i) * 86_400_000,
      lastReadAt: read > 0 && !finishedAt ? base - i * 3_600_000 : undefined,
      finishedAt,
    };
    await docStore.put(COLL.books, book, { seed: true });
  }
}
