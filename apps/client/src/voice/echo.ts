/** Lower-case words without accents or punctuation. */
export function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const ECHO_OVERLAP = 0.6;

/**
 * True when what the microphone heard is mostly the speakers reading a persona aloud:
 * more than 60% of the heard words appear in the sentence being spoken.
 */
export function isEcho(partial: string, speaking: string): boolean {
  const heard = words(partial);
  if (heard.length === 0) return true;
  const said = new Set(words(speaking));
  if (said.size === 0) return false;
  const shared = heard.filter((w) => said.has(w)).length;
  return shared / heard.length > ECHO_OVERLAP;
}
