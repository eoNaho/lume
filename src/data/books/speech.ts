/**
 * Preparo do texto para a leitura em voz alta. A voz do sistema trava com blocos enormes e não dá para
 * parar no meio de um, então o texto vai em pedaços de frases. Puro: nada de áudio aqui.
 */

/** Tamanho máximo de cada pedaço, em caracteres. */
export const SPEECH_CHUNK = 700;

/** Divide em frases sem perder a pontuação (o ponto dá o ritmo da voz). */
function sentences(paragraph: string): string[] {
  return paragraph.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/gu)?.map((s) => s.trim()).filter(Boolean) ?? [];
}

/**
 * Quebra o texto em pedaços de até `max` caracteres, sempre no fim de uma frase quando dá,
 * e nunca no meio de uma palavra. Parágrafos (linhas) nunca se misturam num pedaço só quando já enchem o limite.
 */
export function chunkSpeech(text: string, max = SPEECH_CHUNK): string[] {
  const out: string[] = [];
  let cur = '';
  const flush = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  const push = (piece: string) => {
    if (cur && cur.length + 1 + piece.length > max) flush();
    cur = cur ? `${cur} ${piece}` : piece;
  };

  for (const raw of text.split(/\r?\n+/)) {
    const para = raw.replace(/\s+/g, ' ').trim();
    if (!para) continue;
    for (const s of sentences(para)) {
      if (s.length <= max) {
        push(s);
        continue;
      }
      // frase maior que o limite: corta em palavras
      flush();
      let rest = s;
      while (rest.length > max) {
        const at = rest.lastIndexOf(' ', max);
        const cut = at > max * 0.5 ? at : max;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) cur = rest;
    }
  }
  flush();
  return out;
}
