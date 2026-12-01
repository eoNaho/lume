import type { LocaleDict } from '../../core';

/** Notas, grifos, citações e exportação. */
export const notesEn: LocaleDict = {
  'notes.title': 'My notes',
  'notes.singleTitle': 'Note',
  'notes.itemCount': ({ n }) => `${n} ${Number(n) === 1 ? 'item' : 'items'}`,
  'notes.filteringBy': ({ title }) => `Filtering by: ${title}`,

  'notes.filter.all': 'All',
  'notes.filter.highlights': 'Highlights',
  'notes.filter.notes': 'Notes',
  'notes.color.yellow': 'Yellow',
  'notes.color.green': 'Green',
  'notes.color.blue': 'Blue',
  'notes.color.pink': 'Pink',
  'notes.allColors': 'All colors',

  'notes.kind.highlight': 'Highlight',
  'notes.kind.note': 'Note',
  'notes.kind.highlightColor': ({ color }) => `Highlight · ${color}`,
  'notes.page': ({ n }) => `P. ${n}`,
  'notes.removedBook': 'Removed book',
  'notes.deleteTitle': 'Delete note?',
  'notes.delete': 'Delete',
  'notes.deleteHint': 'Hold to delete',
  'notes.emptyColor': 'No highlight with this color.',
  'notes.empty': 'Nothing here yet. While reading, hold a passage to highlight it.',

  'notes.image': 'Image',
  'notes.text': 'Text',
  'notes.shareImageA11y': ({ title }) => `Share quote from ${title} as image`,
  'notes.shareTextA11y': ({ title }) => `Share quote from ${title} as text`,
  'notes.bookFallback': 'Book',
  'notes.shareUnavailable': 'Sharing is not available on this device.',
  'notes.shareQuote': 'Share quote',
  'notes.imageErrorTitle': 'Couldn’t generate the image',
  'notes.sendAsText': 'Send as text',

  'notes.preparing': 'Preparing…',
  'notes.export': ({ n }) => `Export notes · ${n}`,
  'notes.exportTitle': ({ title }) => `Notes from ${title}`,
  'notes.exportError': 'Couldn’t export',

  'notes.markdown.note': 'note',
  'notes.markdown.notes': 'notes',
  'notes.markdown.highlight': 'highlight',
  'notes.markdown.highlightWith': ({ marker }) => `highlight ${marker}`,
  'notes.markdown.page': ({ n }) => `p. ${n}`,
};
