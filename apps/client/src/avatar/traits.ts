import type { Avatar, PersonaDefinition } from "@sim/contracts";

/** Skin tones, lightest (0) to deepest (5), as `AvatarSchema.skin` indexes them. */
export const SKIN_TONES = [
  "#F6D7C3",
  "#EBBE9B",
  "#D39C72",
  "#B07A52",
  "#8A5A3B",
  "#5E3A26",
] as const;

const HAIRS: readonly NonNullable<Avatar["hair"]>[] = [
  "short",
  "long",
  "bun",
  "curly",
  "bald",
  "bob",
];
const HAIR_COLORS = ["#1F1A17", "#3B2A20", "#6B4630", "#A0683A", "#C9A26B", "#8C8C8C"] as const;
/** "none" appears twice so most derived faces stay plain. */
const ACCESSORIES: readonly NonNullable<Avatar["accessory"]>[] = [
  "none",
  "glasses",
  "none",
  "beard",
  "earrings",
];

export type AvatarTraits = Required<Omit<Avatar, "photo">> & { shirt: string; photo?: string };

/** FNV-1a: small, stable across platforms and good enough to spread a few ids. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const pick = <T>(list: readonly T[], n: number): T => list[n % list.length] as T;

/** Mixes a #rrggbb color toward black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  const channel = (i: number) => {
    const v = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(v + (target - v) * k)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Black or white, whichever reads better on a #rrggbb background. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const luma = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  return luma > 0.55 ? "#09090B" : "#FFFFFF";
}

/** The persona's full look: explicit fields win, missing ones come from a hash of the id. */
export function avatarTraits(
  persona: Pick<PersonaDefinition, "id" | "color" | "avatar">,
): AvatarTraits {
  const h = hash(persona.id);
  const a = persona.avatar ?? {};
  return {
    skin: a.skin ?? h % SKIN_TONES.length,
    hair: a.hair ?? pick(HAIRS, h >>> 3),
    hairColor: a.hairColor ?? pick(HAIR_COLORS, h >>> 7),
    accessory: a.accessory ?? pick(ACCESSORIES, h >>> 11),
    shirt: shade(persona.color, -0.28),
    photo: a.photo,
  };
}
