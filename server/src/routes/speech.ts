import type { FastifyInstance } from 'fastify';

/** Ponte autenticada para uma instância Piper administrada pelo servidor. */
export default async function speechRoutes(app: FastifyInstance) {
  let running = 0;
  app.get('/v1/speech', { preHandler: app.authenticate }, async () => ({ available: !!app.config.ttsUrl }));
  app.post('/v1/speech', { preHandler: app.authenticate }, async (req, reply) => {
    const body = req.body as { text?: unknown } | null;
    if (typeof body?.text !== 'string' || !body.text.trim() || body.text.length > 700) {
      return reply.code(400).send({ error: 'invalid', message: 'Envie um trecho de até 700 caracteres.' });
    }
    if (!app.config.ttsUrl) return reply.code(503).send({ error: 'unavailable', message: 'Voz neural não configurada no servidor.' });
    if (running >= 2) return reply.code(429).send({ error: 'busy', message: 'A voz do servidor está ocupada. Tente novamente.' });
    running++;
    try {
      const response = await fetch(new URL('/', app.config.ttsUrl), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: body.text }), signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok || !response.body) throw new Error('Piper unavailable');
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) throw new Error('Audio too large');
        chunks.push(chunk);
      }
      const audio = Buffer.concat(chunks);
      if (audio.length < 44 || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Invalid WAV');
      return { audio: audio.toString('base64') };
    } catch (error) {
      req.log.warn({ error: error instanceof Error ? error.message : 'unknown' }, 'Síntese de voz falhou');
      return reply.code(503).send({ error: 'unavailable', message: 'Não consegui gerar áudio no servidor.' });
    } finally {
      running--;
    }
  });
}
