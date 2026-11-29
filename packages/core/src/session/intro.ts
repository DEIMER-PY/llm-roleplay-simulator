/** Phrases that ask the team to introduce themselves (accents and case ignored). */
const INTRO_REQUEST = [
  /\bpresent(ense|ate|aos)\b/,
  /\bse (va|van) a presentar\b/,
  /\b(que )?se presenten\b/,
  /\bnos presentamos\b/,
  /\bronda de presentaciones\b/,
  /\bintroduce (yourselves|yourself)\b/,
  /\b(round of|quick|do) introductions\b/,
];

/** True when the user asks for a round of introductions ("preséntense", "introduce yourselves"). */
export function isIntroRequest(text: string): boolean {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return INTRO_REQUEST.some((re) => re.test(plain));
}
