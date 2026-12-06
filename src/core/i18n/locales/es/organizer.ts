import type { Dict } from '../../types';

export const organizerEs = {
  'organizer.title': 'Organizar biblioteca',
  'organizer.subtitle': ({ n }) => `${n} libros en tu biblioteca`,
  'organizer.open': 'Organizar',
  'organizer.books.title': 'Libros',
  'organizer.books.hint': 'Selecciona varios libros para editar sus datos, añadirlos a colecciones o eliminarlos.',
  'organizer.books.action': 'Seleccionar y editar libros',
  'organizer.collections.title': 'Colecciones',
  'organizer.collections.hint': 'Crea tus propias listas o explora grupos automáticos por género, autor, serie y más.',
  'organizer.collections.action': 'Crear y organizar colecciones',
  'organizer.duplicates.title': ({ n }) => `Revisar posibles duplicados · ${n}`,
  'organizer.duplicates.hint': 'Revisa los ISBN repetidos y otros problemas antes de eliminar libros.',
  'organizer.diagnostics': 'Ver diagnóstico completo',
  'organizer.reason.isbn': 'Mismo ISBN',
  'organizer.reason.file': 'Mismo nombre y tamaño de archivo, si se conoce',
  'organizer.reason.title': 'Mismo título y autor; podría ser otra edición',
  'organizer.reviewBook': 'Ver este libro',
  'organizer.bookInfo': ({ pages, read }) => `${pages} páginas · ${read} leídas`,
} satisfies Dict;
