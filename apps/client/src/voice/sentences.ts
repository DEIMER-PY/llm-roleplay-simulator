/** Sentence end: punctuation, optional closing quotes or brackets, then whitespace. */
const END = /[.!?…]+["'»”)\]]*\s+/g;

/**
 * Splits streamed text into finished sentences and the unfinished tail. A sentence only
 * counts as finished once whitespace follows it, so "3.5" or a half-streamed "Sr." wait.
 */
export function splitSentences(buffer: string): { done: string[]; rest: string } {
  const done: string[] = [];
  let last = 0;
  for (const m of buffer.matchAll(END)) {
    const end = m.index + m[0].length;
    const sentence = buffer.slice(last, end).trim();
    if (sentence) done.push(sentence);
    last = end;
  }
  return { done, rest: buffer.slice(last).trimStart() };
}

/**
 * A whole turn in as few pieces as possible, each at most `max` characters and cut only
 * between sentences (a single overlong sentence is cut at a space). Used where every
 * request counts, like Gemini voices on a free quota.
 */
export function packSentences(text: string, max: number): string[] {
  const { done, rest } = splitSentences(`${text} `);
  const sentences = [...done, rest.trim()].filter(Boolean);
  const out: string[] = [];
  let cur = "";
  const push = (piece: string) => {
    if (!cur) cur = piece;
    else if (cur.length + 1 + piece.length <= max) cur = `${cur} ${piece}`;
    else {
      out.push(cur);
      cur = piece;
    }
  };
  for (const s of sentences) {
    if (s.length <= max) {
      push(s);
      continue;
    }
    let left = s;
    while (left.length > max) {
      const cut = left.lastIndexOf(" ", max);
      const at = cut > 0 ? cut : max;
      push(left.slice(0, at).trim());
      left = left.slice(at).trim();
    }
    if (left) push(left);
  }
  if (cur) out.push(cur);
  return out;
}
