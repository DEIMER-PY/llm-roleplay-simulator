import Ionicons from "@expo/vector-icons/Ionicons";
import type { Language, PersonaDefinition } from "@sim/contracts";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { Avatar } from "../avatar/Avatar.tsx";
import { avatarTraits } from "../avatar/traits.ts";
import { shade, visibleOn } from "../ui/color.ts";
import { EMBLEM_ICON } from "../ui/emblems.ts";
import { TECH_LOGOS, type TechLogo } from "../ui/techLogos.ts";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";
import { useSvgId } from "../ui/useSvgId.ts";

const BANNER = 92;
const FACE = 64;
/** Logos shown as badges on the banner; the rest still pattern the background. */
const BADGES = 3;

/** The stack a persona brings, with the logo of each tool that has one. */
function logosOf(persona: PersonaDefinition): { label: string; logo: TechLogo }[] {
  return (persona.stack ?? []).flatMap((label) => {
    const logo = TECH_LOGOS[label];
    return logo ? [{ label, logo }] : [];
  });
}

/**
 * The banner's wallpaper: the persona's own tools, tiled at an angle in faint white, so
 * the card says "PostgreSQL and Redis" or "Figma and CSS" before a word is read.
 */
function Wallpaper({ logos }: { logos: TechLogo[] }) {
  if (!logos.length) {
    // no tool with a logo (a coach, a manager): a quiet dot grid instead
    const dots = [];
    for (let y = 8; y < BANNER; y += 14) {
      for (let x = 8; x < 300; x += 14) dots.push(`M${x} ${y}h0.01`);
    }
    return (
      <Path
        d={dots.join("")}
        stroke="#FFFFFF"
        strokeOpacity={0.14}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    );
  }
  const marks = [];
  let n = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 9; col++) {
      const logo = logos[n++ % logos.length] as TechLogo;
      const x = col * 38 + (row % 2) * 19 - 10;
      const y = row * 28 - 6;
      marks.push(
        <G key={`${row}-${col}`} transform={`translate(${x} ${y}) scale(0.75)`}>
          <Path d={logo.path} fill="#FFFFFF" />
        </G>,
      );
    }
  }
  return (
    <G opacity={0.1} transform="rotate(-12 150 46)">
      {marks}
    </G>
  );
}

/**
 * A persona as a profile card: a banner in their colour patterned with the tools they
 * know, their main logos as badges, the face overlapping it, then role, model and stack.
 * The outline takes their colour too, so each card reads as theirs at a glance.
 */
export function PersonaCard({
  persona,
  language,
  width,
}: {
  persona: PersonaDefinition;
  language: Language;
  /** Fixed width in a grid; omit to fill the row (phones). */
  width?: number;
}) {
  const theme = useTheme();
  const s = styles(theme);
  const color = persona.color;
  const icon = persona.emblem ? EMBLEM_ICON[persona.emblem] : "chatbubble-ellipses-outline";
  const gid = useSvgId(`banner-${persona.id}`);
  const logos = logosOf(persona);
  const known = new Map(logos.map((l) => [l.label, l.logo]));

  return (
    <View
      style={[
        s.card,
        width ? { width } : s.fill,
        { borderColor: `${color}8C`, boxShadow: `0 8px 22px ${shade(color, -0.6)}33` },
      ]}
    >
      <View style={s.banner}>
        <Svg width="100%" height={BANNER} preserveAspectRatio="xMidYMid slice" viewBox="0 0 300 92">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={shade(color, 0.1)} />
              <Stop offset="1" stopColor={shade(color, -0.45)} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={300} height={BANNER} fill={`url(#${gid})`} />
          <Wallpaper logos={logos.map((l) => l.logo)} />
        </Svg>
        <View style={s.badges} pointerEvents="none">
          {logos.length ? (
            logos.slice(0, BADGES).map(({ label, logo }) => (
              <View key={label} style={s.badge} accessibilityLabel={label}>
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path d={logo.path} fill={visibleOn(`#${logo.hex}`, "#FFFFFF", "#18181B")} />
                </Svg>
              </View>
            ))
          ) : (
            <Ionicons name={icon} size={34} color="#FFFFFF" />
          )}
        </View>
      </View>

      <View style={s.body}>
        <View style={[s.face, { backgroundColor: color }]}>
          <Avatar
            traits={avatarTraits(persona)}
            mood="neutral"
            speaking={false}
            lookX={0}
            size={FACE}
            reduced
          />
        </View>
        <Text style={s.name} numberOfLines={1}>
          {persona.name}
        </Text>
        <Text style={s.role} numberOfLines={2}>
          {persona.role[language]}
        </Text>

        <View style={s.divider} />

        <View style={s.modelRow}>
          <Ionicons name="hardware-chip-outline" size={14} color={theme.muted} />
          <Text style={s.model} numberOfLines={1}>
            {persona.model.id}
          </Text>
        </View>
        {persona.stack?.length ? (
          <View style={s.stack}>
            {persona.stack.map((x) => {
              const logo = known.get(x);
              return (
                <View key={x} style={s.chip}>
                  {logo ? (
                    <Svg width={13} height={13} viewBox="0 0 24 24">
                      <Path
                        d={logo.path}
                        fill={visibleOn(`#${logo.hex}`, theme.surfaceAlt, theme.text)}
                      />
                    </Svg>
                  ) : (
                    <View style={[s.dot, { backgroundColor: color }]} />
                  )}
                  <Text style={s.chipText} numberOfLines={1}>
                    {x}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.lg,
      backgroundColor: theme.surface,
      borderWidth: 1.5,
      overflow: "hidden",
    },
    fill: { width: "100%" },
    banner: { height: BANNER },
    badges: {
      position: "absolute",
      right: space.md,
      top: space.md,
      flexDirection: "row",
      gap: 6,
    },
    badge: {
      width: 34,
      height: 34,
      borderRadius: radius.md,
      backgroundColor: "#FFFFFF",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "0 2px 8px rgba(0, 0, 0, 0.25)",
    },
    body: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: 2 },
    face: {
      width: FACE + 8,
      height: FACE + 8,
      marginTop: -(FACE + 8) / 2,
      marginBottom: space.sm,
      borderRadius: radius.pill,
      borderWidth: 4,
      borderColor: theme.surface,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
    },
    name: { color: theme.text, fontFamily: font.display, fontSize: type.lg },
    role: { color: theme.muted, fontFamily: font.body, fontSize: type.sm, lineHeight: 19 },
    divider: { height: 1, backgroundColor: theme.border, marginVertical: space.md },
    modelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    model: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.xs, flexShrink: 1 },
    stack: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      maxWidth: "100%",
      paddingHorizontal: space.sm,
      paddingVertical: 3,
      borderRadius: radius.sm,
      backgroundColor: theme.surfaceAlt,
    },
    dot: { width: 8, height: 8, borderRadius: 4 },
    chipText: { color: theme.text, fontFamily: font.body, fontSize: type.xs, flexShrink: 1 },
  });
