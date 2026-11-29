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
