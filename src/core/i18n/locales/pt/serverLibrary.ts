import type { Dict } from '../../types';

/** Catálogo compartilhado e fontes. */
export const serverLibraryPt = {
  'serverLibrary.open': 'Baixar livros do servidor',
  'serverLibrary.alsoIn': 'também em {sources}',
  'serverLibrary.arrivedTitle': 'Livro na estante',
  'serverLibrary.arrived': '{title} chegou à sua estante.',
  'serverLibrary.title': 'Baixar livros',

  'serverLibrary.tab.catalog': 'Catálogo',
  'serverLibrary.tab.sources': 'Fontes',

  'serverLibrary.search.catalogPlaceholder': 'Título, autor ou trecho no catálogo',
  'serverLibrary.search.sourcesPlaceholder': 'Título ou autor nas fontes',
  'serverLibrary.search.catalogLabel': 'Buscar no catálogo do servidor',
  'serverLibrary.search.sourcesLabel': 'Buscar nas fontes de livros',
  'serverLibrary.search.clear': 'Limpar busca',

  'serverLibrary.sources.all': 'Todas as fontes',
  'serverLibrary.sources.allLabel': 'Buscar em todas as fontes',
  'serverLibrary.sources.label': ({ name }) => `Fonte ${name}`,
  'serverLibrary.sources.allHint': 'A busca consulta todas as fontes habilitadas e identifica de qual delas veio cada livro.',
  'serverLibrary.sources.adminOnly': 'Neste servidor só administradores trazem livros das fontes. Você ainda baixa o que já está no catálogo.',

  'serverLibrary.filters.toggle': ({ n }) => (Number(n) ? `Filtros · ${n}` : 'Filtros'),
  'serverLibrary.filters.hide': 'Ocultar filtros',
  'serverLibrary.filters.clear': 'Limpar',
  'serverLibrary.filters.language': 'Idioma',
  'serverLibrary.filters.all': 'Todos',
  'serverLibrary.filters.format': 'Formato',
  'serverLibrary.filters.fromYear': 'Ano inicial',
  'serverLibrary.filters.fromYearPlaceholder': 'Ex.: 1900',
  'serverLibrary.filters.toYear': 'Ano final',
  'serverLibrary.filters.toYearPlaceholder': 'Ex.: 2025',
  'serverLibrary.filters.missingHint': 'Livros sem idioma ou ano informado pela fonte continuam na lista.',
  'serverLibrary.filters.yearOrder': 'O ano inicial deve ser menor ou igual ao ano final.',

  'serverLibrary.lang.pt': 'Português',
  'serverLibrary.lang.en': 'English',
  'serverLibrary.lang.es': 'Español',
  'serverLibrary.lang.fr': 'Français',
  'serverLibrary.lang.de': 'Deutsch',
  'serverLibrary.lang.it': 'Italiano',

  'serverLibrary.queue': ({ n }) => `${n} ${Number(n) === 1 ? 'download em andamento ou na fila' : 'downloads em andamento ou na fila'}. Dois livros baixam ao mesmo tempo.`,

  'serverLibrary.step.queued': 'Na fila',
  'serverLibrary.step.querying': 'Consultando a fonte',
  'serverLibrary.step.preparing': 'Preparando download',
  'serverLibrary.step.downloading': 'Baixando para o aparelho',
  'serverLibrary.step.saving': 'Salvando na estante',

  'serverLibrary.failImport': 'Falha ao importar no servidor',
  'serverLibrary.failDownload': 'Falha ao baixar para o aparelho',
  'serverLibrary.retry': 'Tentar novamente',
  'serverLibrary.loadMore': 'Carregar mais',

  'serverLibrary.download': 'Baixar',
  'serverLibrary.adminOnly': 'Só admin',
  'serverLibrary.noPublicDownload': 'Sem download público',
  'serverLibrary.inLibrary': ({ title }) => `"${title}" está na sua estante`,
  'serverLibrary.published': ({ title }) => `"${title}" está no catálogo do servidor`,

  'serverLibrary.a11y.cancelDownload': ({ title }) => `Cancelar download de ${title}`,
  'serverLibrary.a11y.openBook': ({ title }) => `Abrir ${title}`,
  'serverLibrary.a11y.downloadBook': ({ title }) => `Baixar ${title}`,
  'serverLibrary.a11y.catalogOptions': ({ title }) => `Opções de ${title} no catálogo`,

  'serverLibrary.removeConfirmTitle': ({ title }) => `Remover "${title}" do catálogo?`,
  'serverLibrary.removeConfirmBody': 'Sai para todas as pessoas do servidor. Quem já baixou continua com o próprio exemplar.',
  'serverLibrary.removeFailed': 'Não deu para remover',

  'serverLibrary.publish': 'Publicar no catálogo do servidor',
  'serverLibrary.publishing': 'Publicando…',
  'serverLibrary.publishConfirmTitle': 'Publicar no catálogo?',
  'serverLibrary.publishConfirmBody': 'Todas as pessoas deste servidor poderão baixar este livro. Publique só o que você pode compartilhar.',
  'serverLibrary.publishAction': 'Publicar',
  'serverLibrary.publishFailed': 'Não deu para publicar',

  'serverLibrary.signIn': 'Entre em Ajustes para ver o catálogo do seu servidor e baixar livros.',
  'serverLibrary.openSettings': 'Abrir Ajustes',

  'serverLibrary.empty.search': 'Nada no catálogo com essa busca.',
  'serverLibrary.empty.catalog': 'O catálogo do servidor ainda está vazio. Traga livros pela aba Fontes, ou publique um livro seu pela tela dele.',
  'serverLibrary.empty.goSources': 'Buscar nas fontes',
  'serverLibrary.empty.noSources': 'Nenhuma fonte foi habilitada neste servidor.',
  'serverLibrary.empty.prompt': 'Busque um título ou autor nesta fonte.',
  'serverLibrary.empty.minChars': 'Digite pelo menos 2 caracteres para buscar.',
  'serverLibrary.empty.noDownloads': 'Nada com download público nesta página. Desligue “Ocultar livros sem download” nos Ajustes para ver o restante.',
  'serverLibrary.empty.openLibrary': 'Nenhuma obra correspondente encontrada nesta página.',
  'serverLibrary.empty.page': 'Nenhum resultado nesta página.',

  'serverLibrary.formatChoice': 'Escolher formato',

  'serverLibrary.settings.title': 'Catálogo e fontes',
  'serverLibrary.settings.hide': 'Ocultar livros sem download',
  'serverLibrary.settings.hideHint': 'Na busca das fontes, some as obras que a fonte encontrou mas não tem arquivo público. O catálogo do servidor continua inteiro.',
} satisfies Dict;
