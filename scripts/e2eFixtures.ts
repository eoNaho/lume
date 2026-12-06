/**
 * Livros mínimos para os testes de ponta a ponta (e2e/): um EPUB, um PDF, um TXT, um CBZ e um WAV pequenos e válidos.
 * Uso: `npm run e2e:fixtures` (grava em e2e/fixtures). As funções são puras para o teste conferir que o
 * próprio app consegue ler o que é gerado (test/e2eFixtures.test.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { buildBackup } from '../src/data/backup';
import type { Collection } from '../src/domain/types';

export const E2E_TITLE = 'Lume E2E';

/** Backup pequeno e determinístico para exercitar a restauração pelo seletor de arquivos. */
export function buildE2eBackup(): string {
  const collection: Collection = { id: 'e2e-backup-collection', name: 'Colecao E2E restaurada', bookIds: [], color: '#333333', onColor: '#ffffff' };
  return buildBackup({ collections: [collection] }, 1);
}

const chapter = (n: number, words: string) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Capítulo ${n}</title></head>
<body><h1>Capítulo ${n}</h1>${Array.from({ length: 30 }, (_, i) => `<p>${words} Parágrafo ${i + 1} do capítulo ${n}.</p>`).join('')}</body></html>`;

export function buildEpub(): Uint8Array {
  return zipSync(
    {
      // o "mimetype" precisa ser o primeiro e sem compressão
      mimetype: [strToU8('application/epub+zip'), { level: 0 }],
      'META-INF/container.xml': strToU8(
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      ),
      'OEBPS/content.opf': strToU8(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">lume-e2e-epub</dc:identifier>
    <dc:title>${E2E_TITLE} EPUB</dc:title>
    <dc:creator>Equipe Lume</dc:creator>
    <dc:language>pt-BR</dc:language>
  </metadata>
  <manifest>
    <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  </manifest>
  <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`),
      'OEBPS/nav.xhtml': strToU8(
        '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="c1.xhtml">Capítulo 1</a></li><li><a href="c2.xhtml">Capítulo 2</a></li></ol></nav></body></html>',
      ),
      'OEBPS/c1.xhtml': strToU8(chapter(1, 'Era uma vez uma casa iluminada.')),
      'OEBPS/c2.xhtml': strToU8(chapter(2, 'A saudade tinha cheiro de livro.')),
    },
    { level: 6 },
  );
}

/** PDF de duas páginas com texto, escrito à mão (com a tabela xref correta). */
export function buildPdf(): Uint8Array {
  const objs: string[] = [];
  const page = (contentId: number) =>
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents ${contentId} 0 R /Resources << /Font << /F1 7 0 R >> >> >>`;
  const stream = (text: string) => {
    const s = `BT /F1 18 Tf 40 340 Td (${text}) Tj ET`;
    return `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  };
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>';
  objs[3] = page(5);
  objs[4] = page(6);
  objs[5] = stream('Lume E2E pagina um');
  objs[6] = stream('Lume E2E pagina dois');
  objs[7] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objs[8] = `<< /Title (${E2E_TITLE} PDF) /Author (Equipe Lume) >>`;

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 8 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return strToU8(out);
}

export function buildTxt(): Uint8Array {
  const body = Array.from(
    { length: 40 },
    (_, i) => `Parágrafo ${i + 1}. A luz entrava pela janela e iluminava a estante.`,
  ).join('\n\n');
  return strToU8(`${E2E_TITLE} TXT\n\n${body}\n`);
}

/** CBZ de duas páginas (PNGs 1×1) com ComicInfo.xml, para o teste do leitor de quadrinhos. */
export function buildCbz(): Uint8Array {
  // PNGs 1×1 opacos: o suficiente para o leitor medir as páginas e não confundir com webtoon
  const png = (base64: string) => Uint8Array.from(Buffer.from(base64, 'base64'));
  return zipSync(
    {
      '001.png': png(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
      '002.png': png(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      ),
      'ComicInfo.xml': strToU8(`<?xml version="1.0" encoding="utf-8"?>
<ComicInfo>
  <Title>${E2E_TITLE} CBZ</Title>
  <Series>${E2E_TITLE}</Series>
  <Number>1</Number>
  <PageCount>2</PageCount>
  <LanguageISO>pt</LanguageISO>
  <Manga>No</Manga>
</ComicInfo>`),
    },
    { level: 0 },
  );
}

/** MOBI mínimo (sem compressão) com um capítulo XHTML, para o teste da conversão MOBI → EPUB no aparelho. */
export function buildMobi(): Uint8Array {
  const title = `${E2E_TITLE} MOBI`;
  const html = `<html><body><h1>Capítulo 1</h1>${Array.from({ length: 12 }, (_, i) => `<p>Era uma vez uma casa iluminada. Parágrafo ${i + 1} do MOBI.</p>`).join('')}</body></html>`;
  const body = strToU8(html);
  // cabeçalho PalmDB (94 bytes = 78 + 2 posições de 8 bytes) e dois registros
  const head = new Uint8Array(94);
  head.set(strToU8(title).subarray(0, 31), 0);
  head.set(strToU8('BOOKMOBI'), 60);
  head[77] = 2; // recCount = 2 (big-endian)
  const pdoc = new Uint8Array(16);
  pdoc[1] = 1; // compression = 1: sem compressão
  pdoc[9] = 1; // textRecords = 1
  const first = head.length;
  const second = first + pdoc.length;
  const view = new DataView(head.buffer);
  view.setUint32(78, first);
  view.setUint32(86, second);
  const out = new Uint8Array(second + body.length);
  out.set(head, 0);
  out.set(pdoc, first);
  out.set(body, second);
  return out;
}

/** WAV de 3 s (tom baixo de 440 Hz, mono, 8 kHz, 16 bits) para o teste do audiolivro. */
export function buildWav(seconds = 3): Uint8Array {
  const rate = 8000;
  const samples = rate * seconds;
  const out = new Uint8Array(44 + samples * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true); // tamanho do bloco fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); // bytes por segundo
  v.setUint16(32, 2, true); // bytes por amostra
  v.setUint16(34, 16, true); // bits
  str(36, 'data');
  v.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++)
    v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 3000), true);
  return out;
}

if (process.argv[1] && /e2eFixtures\.ts$/.test(process.argv[1])) {
  const dir = path.resolve(__dirname, '..', 'e2e', 'fixtures');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'lume-e2e.epub'), buildEpub());
  fs.writeFileSync(path.join(dir, 'lume-e2e.pdf'), buildPdf());
  fs.writeFileSync(path.join(dir, 'lume-e2e.txt'), buildTxt());
  fs.writeFileSync(path.join(dir, 'lume-e2e.cbz'), buildCbz());
  fs.writeFileSync(path.join(dir, 'lume-e2e.mobi'), buildMobi());
  fs.writeFileSync(path.join(dir, 'lume-e2e.wav'), buildWav());
  fs.writeFileSync(path.join(dir, 'lume-e2e-backup.json'), buildE2eBackup());
  console.log(`Livros de teste em ${path.relative(process.cwd(), dir)}`);
}
