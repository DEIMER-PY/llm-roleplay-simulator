import type { Mood } from "@sim/contracts";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect } from "react-native-svg";
import { shade } from "../ui/color.ts";
import { useSvgId } from "../ui/useSvgId.ts";
import { expressionFor, fromVector, toVector } from "./expressions.ts";
import { type AvatarTraits, SKIN_TONES } from "./traits.ts";
import { useTween } from "./useTween.ts";

interface Props {
  traits: AvatarTraits;
  mood: Mood;
  /** Holds the floor: the mouth moves. */
  speaking: boolean;
  /** −1..1: where the speaker sits, so listeners turn their head toward them. */
  lookX: number;
  size: number;
  reduced: boolean;
}

/** Portrait photos are 128 px; a little upscaling still reads sharp, more does not. */
const PHOTO_MAX = 168;

const LIPS = "#5A1F24";
const PUPIL = "#1B1B1F";

const MOOD_EMOJI: Partial<Record<Mood, string>> = {
  happy: "😄",
  amused: "😂",
  thinking: "🤔",
  skeptical: "🤨",
  surprised: "😮",
  concerned: "😟",
  annoyed: "😤",
};

/**
 * A persona's face: their portrait photo when it has one and it loads, otherwise (no
 * network, the offline build) the illustrated face. Either way the mood shows.
 */
export function Avatar(props: Props) {
  const [failed, setFailed] = useState(false);
  const photo = props.traits.photo;
  if (!photo || failed) return <Illustration {...props} />;
  return <Photo {...props} uri={photo} onError={() => setFailed(true)} />;
}

function Photo({ uri, onError, mood, size }: Props & { uri: string; onError: () => void }) {
  const emoji = MOOD_EMOJI[mood];
  // Never drawn past its source resolution, so a big tile shows a sharp portrait in the
  // middle instead of a blurry blow-up; no scale animation either, which resamples it.
  const shown = Math.min(size, PHOTO_MAX);
  const badge = Math.min(34, Math.max(16, Math.round(shown * 0.3)));
  return (
    <View
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Image
        source={{ uri }}
        onError={onError}
        style={{ width: shown, height: shown, borderRadius: shown / 2 }}
      />
      {emoji && shown >= 32 ? (
        <View
          style={{
            position: "absolute",
            right: (size - shown) / 2 - 2,
            bottom: (size - shown) / 2 - 2,
            width: badge,
            height: badge,
            borderRadius: badge / 2,
            backgroundColor: "#FFFFFF",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 2px 6px rgba(0, 0, 0, 0.35)",
          }}
        >
          <Text style={{ fontSize: badge * 0.62, lineHeight: badge * 0.9 }}>{emoji}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * An illustrated, animated face drawn in SVG (viewBox 100×100, clipped to a circle).
 * It breathes, blinks, eases between expressions, turns toward the speaker, talks while
 * it holds the floor and shows thinking dots. Every motion stops under reduced motion.
 */
function Illustration({ traits, mood, speaking, lookX, size, reduced }: Props) {
  const clipId = useSvgId("av");
  const tweened = useTween([...toVector(expressionFor(mood)), lookX], 280, reduced);
  const face = fromVector(tweened);
  const look = tweened[7] ?? 0;
  const blink = useBlink(reduced);
  const flap = useFlap(speaking, reduced);
  const dot = useTicker(mood === "thinking" && !reduced, 3, 360);
  const breath = useBreath(reduced);

  const skin = SKIN_TONES[traits.skin] ?? SKIN_TONES[0];
  const skinShadow = shade(skin, -0.14);
  const browColor = traits.hair === "bald" ? shade(skin, -0.45) : traits.hairColor;

  // eyes
  const eyeRy = Math.max(0.35, 3.2 * face.eye.open * (1 - 0.5 * face.eye.squint) * blink);
  // brows
  const by = 39 - face.brow.lift * 3;
  const bt = face.brow.tilt * 1.6;
  // mouth
  const w = 3 + (face.mouth.width + (speaking ? 0.05 : 0)) * 6;
  const curve = face.mouth.curve * 5;
  const open = Math.max(face.mouth.open, flap * 0.8) * 6;
  const upper = `M${50 - w} 57 Q50 ${57 + curve} ${50 + w} 57`;
  const mouth = open > 1.2 ? `${upper} Q50 ${57 + curve + open} ${50 - w} 57 Z` : upper;
  const blush = Math.max(0, face.mouth.curve - 0.5) * 0.9;

  return (
    <Animated.View
      style={{ width: size, height: size, transform: [{ scale: breath }] }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id={clipId}>
            <Circle cx={50} cy={50} r={50} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${clipId})`}>
          <Rect x={0} y={0} width={100} height={100} fill={shade(traits.shirt, 0.5)} />
          <G transform={`translate(${look * 2.5}, 0)`}>
            <HairBack traits={traits} />
          </G>
          <Path d="M12 100 C15 80 30 73 50 73 C70 73 85 80 88 100 Z" fill={traits.shirt} />
          <Rect x={43} y={60} width={14} height={16} rx={5} fill={skinShadow} />
          <G transform={`translate(${look * 2.5}, 0)`}>
            <Ellipse cx={29} cy={47} rx={4} ry={5} fill={skinShadow} />
            <Ellipse cx={71} cy={47} rx={4} ry={5} fill={skinShadow} />
            <Ellipse cx={50} cy={45} rx={21} ry={24} fill={skin} />
            {traits.accessory === "earrings" ? (
              <>
                <Circle cx={29} cy={53.5} r={1.8} fill="#F5B940" />
                <Circle cx={71} cy={53.5} r={1.8} fill="#F5B940" />
              </>
            ) : null}
            <HairFront traits={traits} />
            <G transform={`translate(${look * 2}, 0)`}>
              {blush > 0 ? (
                <>
                  <Circle cx={37} cy={53} r={3.6} fill="#E8798A" opacity={blush} />
                  <Circle cx={63} cy={53} r={3.6} fill="#E8798A" opacity={blush} />
                </>
              ) : null}
              <Ellipse cx={42} cy={46} rx={2.6} ry={eyeRy} fill={PUPIL} />
              <Ellipse cx={58} cy={46} rx={2.6} ry={eyeRy} fill={PUPIL} />
              <Line
                x1={37}
                y1={by - bt}
                x2={46}
                y2={by + bt}
                stroke={browColor}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              <Line
                x1={54}
                y1={by + bt}
                x2={63}
                y2={by - bt}
                stroke={browColor}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              {traits.accessory === "beard" ? (
                <Path
                  d="M29 49 C31 68 41 72.5 50 72.5 C59 72.5 69 68 71 49 C67 60 60 62.5 50 62.5 C40 62.5 33 60 29 49 Z"
                  fill={traits.hairColor}
                />
              ) : null}
              <Path
                d={mouth}
                fill={open > 1.2 ? LIPS : "none"}
                stroke={LIPS}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {traits.accessory === "glasses" ? (
                <G stroke="#20242B" strokeWidth={1.6} fill="rgba(255,255,255,0.10)">
                  <Circle cx={42} cy={46} r={5.6} />
                  <Circle cx={58} cy={46} r={5.6} />
                  <Line x1={47.6} y1={45.5} x2={52.4} y2={45.5} />
                </G>
              ) : null}
            </G>
          </G>
          {mood === "thinking" ? (
            <G fill="#FFFFFF">
              {[
                [69, 24, 1.8],
                [75, 19, 2.2],
                [81, 14.5, 2.6],
              ].map(([cx, cy, r], i) => (
                <Circle
                  key={cx}
                  cx={cx}
                  cy={cy}
                  r={r}
                  opacity={reduced ? 0.85 : i === dot ? 1 : 0.35}
                />
              ))}
            </G>
          ) : null}
        </G>
      </Svg>
    </Animated.View>
  );
}

function HairBack({ traits }: { traits: AvatarTraits }) {
  const fill = traits.hairColor;
  switch (traits.hair) {
    case "long":
      return <Path d="M26 46 C26 20 74 20 74 46 L77 82 C66 87 34 87 23 82 Z" fill={fill} />;
    case "bob":
      return (
        <Path d="M26.5 44 C26.5 20 73.5 20 73.5 44 L75 65 C66 69.5 34 69.5 25 65 Z" fill={fill} />
      );
    case "bun":
      return <Circle cx={50} cy={17} r={9} fill={fill} />;
    default:
      return null;
  }
}

function HairFront({ traits }: { traits: AvatarTraits }) {
  const fill = traits.hairColor;
  switch (traits.hair) {
    case "short":
      return (
        <Path
          d="M28.5 41 C28 18 72 18 71.5 41 C67 31 57 28 50 28 C42 28 33 32 28.5 41 Z"
          fill={fill}
        />
      );
    case "curly":
      return (
        <G fill={fill}>
          {[
            [31, 34, 7],
            [37, 26, 8],
            [47, 22, 8.5],
            [58, 23, 8.5],
            [66, 28, 8],
            [70, 36, 6.5],
          ].map(([cx, cy, r]) => (
            <Circle key={cx} cx={cx} cy={cy} r={r} />
          ))}
        </G>
      );
    case "bun":
      return <Path d="M29.5 39 C31 21 69 21 70.5 39 C62 30.5 38 30.5 29.5 39 Z" fill={fill} />;
    case "long":
    case "bob":
      return (
        <Path d="M28 45 C27 19 73 19 72 45 C68 34 58 28 46 30 C38 32 32 37 28 45 Z" fill={fill} />
      );
    default:
      return null;
  }
}

/** 1 = eyes open, ~0.1 = closed; blinks every few seconds unless motion is reduced. */
function useBlink(reduced: boolean): number {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (reduced) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setClosed(true);
          timer = setTimeout(() => {
            setClosed(false);
            schedule();
          }, 120);
        },
        2400 + Math.random() * 3200,
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [reduced]);
  return closed ? 0.1 : 1;
}

/** How open the mouth is while talking: jittery syllables, or a still half-open mouth. */
function useFlap(speaking: boolean, reduced: boolean): number {
  const [open, setOpen] = useState(0);
  useEffect(() => {
    if (!speaking) {
      setOpen(0);
      return;
    }
    if (reduced) {
      setOpen(0.35);
      return;
    }
    const id = setInterval(
      () => setOpen(Math.random() < 0.25 ? 0.1 : 0.3 + Math.random() * 0.7),
      115,
    );
    return () => clearInterval(id);
  }, [speaking, reduced]);
  return open;
}

/** Cycles 0..count-1 every `ms` while active. */
function useTicker(active: boolean, count: number, ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setN((v) => (v + 1) % count), ms);
    return () => clearInterval(id);
  }, [active, count, ms]);
  return n;
}

/** A slow 2% swell, like breathing. */
function useBreath(reduced: boolean): Animated.Value | number {
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 1.02,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(value, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, value]);
  return reduced ? 1 : value;
}
