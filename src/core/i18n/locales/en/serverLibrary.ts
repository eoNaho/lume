import type { LocaleDict } from '../../core';

/** Catálogo compartilhado e fontes. */
export const serverLibraryEn: LocaleDict = {
  'serverLibrary.open': 'Download books from the server',
  'serverLibrary.alsoIn': 'also on {sources}',
  'serverLibrary.arrivedTitle': 'Book on your shelf',
  'serverLibrary.arrived': '{title} is now on your shelf.',
  'serverLibrary.title': 'Download books',

  'serverLibrary.tab.catalog': 'Catalog',
  'serverLibrary.tab.sources': 'Sources',

  'serverLibrary.search.catalogPlaceholder': 'Title, author or excerpt in the catalog',
  'serverLibrary.search.sourcesPlaceholder': 'Title or author in the sources',
  'serverLibrary.search.catalogLabel': 'Search the server catalog',
  'serverLibrary.search.sourcesLabel': 'Search the book sources',
  'serverLibrary.search.clear': 'Clear search',

  'serverLibrary.sources.all': 'All sources',
  'serverLibrary.sources.allLabel': 'Search all sources',
  'serverLibrary.sources.label': ({ name }) => `Source ${name}`,
  'serverLibrary.sources.allHint': 'The search checks every enabled source and shows which one each book came from.',
  'serverLibrary.sources.adminOnly': 'On this server only admins bring books from the sources. You can still download what is already in the catalog.',

  'serverLibrary.filters.toggle': ({ n }) => (Number(n) ? `Filters · ${n}` : 'Filters'),
  'serverLibrary.filters.hide': 'Hide filters',
  'serverLibrary.filters.clear': 'Clear',
  'serverLibrary.filters.language': 'Language',
  'serverLibrary.filters.all': 'All',
  'serverLibrary.filters.format': 'Format',
  'serverLibrary.filters.fromYear': 'From year',
  'serverLibrary.filters.fromYearPlaceholder': 'e.g. 1900',
  'serverLibrary.filters.toYear': 'To year',
  'serverLibrary.filters.toYearPlaceholder': 'e.g. 2025',
  'serverLibrary.filters.missingHint': 'Books with no language or year from the source stay in the list.',
  'serverLibrary.filters.yearOrder': 'The from year must be less than or equal to the to year.',

  'serverLibrary.lang.pt': 'Portuguese',
  'serverLibrary.lang.en': 'English',
  'serverLibrary.lang.es': 'Spanish',
  'serverLibrary.lang.fr': 'French',
  'serverLibrary.lang.de': 'German',
  'serverLibrary.lang.it': 'Italian',

  'serverLibrary.queue': ({ n }) => `${n} ${Number(n) === 1 ? 'download in progress or queued' : 'downloads in progress or queued'}. Two books download at the same time.`,

  'serverLibrary.step.queued': 'Queued',
  'serverLibrary.step.querying': 'Checking the source',
  'serverLibrary.step.preparing': 'Preparing download',
  'serverLibrary.step.downloading': 'Downloading to this device',
  'serverLibrary.step.saving': 'Saving to your library',

  'serverLibrary.failImport': 'Failed to import to the server',
  'serverLibrary.failDownload': 'Failed to download to this device',
  'serverLibrary.retry': 'Try again',
  'serverLibrary.loadMore': 'Load more',

  'serverLibrary.download': 'Download',
  'serverLibrary.adminOnly': 'Admin only',
  'serverLibrary.noPublicDownload': 'No public download',
  'serverLibrary.inLibrary': ({ title }) => `"${title}" is in your library`,
  'serverLibrary.published': ({ title }) => `"${title}" is in the server catalog`,

  'serverLibrary.a11y.cancelDownload': ({ title }) => `Cancel download of ${title}`,
  'serverLibrary.a11y.openBook': ({ title }) => `Open ${title}`,
  'serverLibrary.a11y.downloadBook': ({ title }) => `Download ${title}`,
  'serverLibrary.a11y.catalogOptions': ({ title }) => `Options for ${title} in the catalog`,

  'serverLibrary.removeConfirmTitle': ({ title }) => `Remove "${title}" from the catalog?`,
  'serverLibrary.removeConfirmBody': 'It leaves for everyone on the server. Anyone who already downloaded it keeps their own copy.',
  'serverLibrary.removeFailed': "Couldn't remove",

  'serverLibrary.publish': 'Publish to the server catalog',
  'serverLibrary.publishing': 'Publishing…',
  'serverLibrary.publishConfirmTitle': 'Publish to the catalog?',
  'serverLibrary.publishConfirmBody': 'Everyone on this server will be able to download this book. Only publish what you can share.',
  'serverLibrary.publishAction': 'Publish',
  'serverLibrary.publishFailed': "Couldn't publish",

  'serverLibrary.signIn': 'Sign in under Settings to see your server catalog and download books.',
  'serverLibrary.openSettings': 'Open Settings',

  'serverLibrary.empty.search': 'Nothing in the catalog for this search.',
  'serverLibrary.empty.catalog': 'The server catalog is still empty. Bring books in from the Sources tab, or publish one of your books from its screen.',
  'serverLibrary.empty.goSources': 'Search the sources',
  'serverLibrary.empty.noSources': 'No source has been enabled on this server.',
  'serverLibrary.empty.prompt': 'Search for a title or author in this source.',
  'serverLibrary.empty.minChars': 'Type at least 2 characters to search.',
  'serverLibrary.empty.noDownloads': 'Nothing with a public download on this page. Turn off “Hide books without download” in Settings to see the rest.',
  'serverLibrary.empty.openLibrary': 'No matching work found on this page.',
  'serverLibrary.empty.page': 'No results on this page.',

  'serverLibrary.formatChoice': 'Choose format',

  'serverLibrary.settings.title': 'Catalog and sources',
  'serverLibrary.settings.hide': 'Hide books without download',
  'serverLibrary.settings.hideHint': 'In the source search, hide works the source found but has no public file for. The server catalog stays complete.',
};
