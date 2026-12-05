import type { LocaleDict } from '../../core';

export const opdsEn: LocaleDict = {
  'opds.title': 'OPDS catalogs',
  'opds.hint': 'URL of an OPDS catalog on your network (Calibre-Web, Kavita, Standard Ebooks…). The app downloads directly, without the Lume server.',
  'opds.url': 'https://server/opds',
  'opds.add': 'Add catalog',
  'opds.remove': 'Remove',
  'opds.open': 'Open OPDS catalogs',
  'opds.wait': 'Please wait…',
  'opds.search': 'Search this catalog',
  'opds.openSection': 'Open folder',
  'opds.download': 'Download to shelf',
  'opds.imported': ({ n }) => `${n} ${Number(n) === 1 ? 'book on your shelf' : 'books on your shelf'}`,
};
