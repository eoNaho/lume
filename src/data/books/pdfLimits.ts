/** Base64 no JS da WebView. Acima disto o arquivo entra por faixas, lidas do disco sob demanda. */
export const MAX_PDF_INLINE = 12 * 1024 * 1024;
/** Teto de sanidade: pdf.js indexa no aparelho; 2 GB cabe em um int32 de tamanho de arquivo. */
export const MAX_PDF_FILE = 2 * 1024 * 1024 * 1024;
