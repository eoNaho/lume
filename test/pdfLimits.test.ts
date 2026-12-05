import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PDF_FILE, MAX_PDF_INLINE } from '../src/data/books/pdfLimits';

test('PDF grande entra por faixas; o teto cobre arquivos de até 2 GB', () => {
  assert.equal(MAX_PDF_INLINE, 12 * 1024 * 1024);
  assert.equal(MAX_PDF_FILE, 2 * 1024 * 1024 * 1024);
});
