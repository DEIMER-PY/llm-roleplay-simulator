import type { Mood } from "@sim/contracts";

/**
 * Face parameters, all normalized:
 * - brow.tilt −1..1: inner ends up (worried) … inner ends down (cross)
 * - brow.lift −1..1: lowered … raised
 * - eye.open 0..1, eye.squint 0..1 (smiling or suspicious eyes)
 * - mouth.curve −1..1: frown … smile; mouth.width 0..1; mouth.open 0..1
 */
export interface Expression {
  brow: { tilt: number; lift: number };
  eye: { open: number; squint: number };
  mouth: { curve: number; width: number; open: number };
}

const face = (
  tilt: number,
  lift: number,
  open: number,
  squint: number,
  curve: number,
  width: number,
  mouthOpen: number,
): Expression => ({
  brow: { tilt, lift },
  eye: { open, squint },
  mouth: { curve, width, open: mouthOpen },
});

const EXPRESSIONS: Record<Mood, Expression> = {
  neutral: face(0, 0, 1, 0, 0.12, 0.5, 0),
  happy: face(0, 0.3, 1, 0.35, 0.8, 0.65, 0.15),
  amused: face(-0.2, 0.4, 0.8, 0.6, 0.9, 0.7, 0.35),
  thinking: face(0.3, 0.2, 0.85, 0.15, -0.1, 0.35, 0),
  skeptical: face(0.5, -0.1, 0.7, 0.3, -0.2, 0.45, 0),
  surprised: face(0, 0.9, 1, 0, 0, 0.35, 0.7),
  concerned: face(-0.6, 0.3, 0.9, 0, -0.45, 0.45, 0),
  annoyed: face(0.8, -0.4, 0.75, 0.25, -0.6, 0.5, 0),
};

export function expressionFor(mood: Mood): Expression {
  return EXPRESSIONS[mood];
}

/** Flattens an expression so it can be tweened as a plain number list. */
export function toVector(e: Expression): number[] {
  return [
    e.brow.tilt,
    e.brow.lift,
    e.eye.open,
    e.eye.squint,
    e.mouth.curve,
    e.mouth.width,
    e.mouth.open,
  ];
}

export function fromVector(v: readonly number[]): Expression {
  const [tilt = 0, lift = 0, open = 1, squint = 0, curve = 0, width = 0.5, mouthOpen = 0] = v;
  return face(tilt, lift, open, squint, curve, width, mouthOpen);
}
