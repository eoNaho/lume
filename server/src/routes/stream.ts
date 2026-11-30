import fs from 'node:fs';
import type { FastifyReply, FastifyRequest } from 'fastify';

export interface FileToSend {
  file: string;
  size: number;
  mime: string;
  sha256: string;
  filename: string;
}

/**
 * Entrega um arquivo com suporte a `Range`: o app retoma o download de onde parou e lê PDFs grandes sem baixar
 * tudo. Compartilhado entre os arquivos de cada pessoa e o catálogo.
 */
export function sendFile(req: FastifyRequest, reply: FastifyReply, f: FileToSend) {
  reply.header('Accept-Ranges', 'bytes');
  reply.header('Content-Type', f.mime);
  reply.header('ETag', `"${f.sha256}"`);
  reply.header('X-Lume-Sha256', f.sha256);
  reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.filename)}`);

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : f.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : f.size - 1;
    start = Math.max(0, start);
    end = Math.min(end, f.size - 1);
    if (start > end || start >= f.size) {
      return reply.code(416).header('Content-Range', `bytes */${f.size}`).send();
    }
    reply.code(206);
    reply.header('Content-Range', `bytes ${start}-${end}/${f.size}`);
    reply.header('Content-Length', end - start + 1);
    return reply.send(fs.createReadStream(f.file, { start, end }));
  }

  reply.header('Content-Length', f.size);
  return reply.send(fs.createReadStream(f.file));
}
