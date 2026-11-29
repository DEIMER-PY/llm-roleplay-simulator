import Ionicons from "@expo/vector-icons/Ionicons";
import type { Language, PersonaDefinition } from "@sim/contracts";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { Avatar } from "../avatar/Avatar.tsx";
import { avatarTraits } from "../avatar/traits.ts";
import { shade } from "../ui/color.ts";
import { EMBLEM_ICON } from "../ui/emblems.ts";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";
import { useSvgId } from "../ui/useSvgId.ts";

const BANNER = 76;
const FACE = 64;

/**
 * A persona as a profile card (voice-chat style): a banner in their colour with their
 * specialty drawn on it, the face overlapping it, then role, model and the stack they bring.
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

  return (
    <View style={[s.card, width ? { width } : s.fill]}>
      <View style={s.banner}>
        <Svg width="100%" height={BANNER} preserveAspectRatio="none" viewBox="0 0 300 76">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={shade(color, 0.12)} />
              <Stop offset="1" stopColor={shade(color, -0.35)} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={300} height={76} fill={`url(#${gid})`} />
          {/* a quiet blueprint grid: the card is about what they build */}
          {[30, 60, 90, 120, 150, 180, 210, 240, 270].map((x) => (
            <Path key={x} d={`M${x} 0 V76`} stroke="#FFFFFF" strokeOpacity={0.07} />
          ))}
          {[19, 38, 57].map((y) => (
            <Path key={y} d={`M0 ${y} H300`} stroke="#FFFFFF" strokeOpacity={0.07} />
          ))}
          <Circle cx={252} cy={40} r={46} fill="#FFFFFF" fillOpacity={0.08} />
          <Circle cx={252} cy={40} r={30} fill="#FFFFFF" fillOpacity={0.08} />
        </Svg>
        <View style={s.emblem} pointerEvents="none">
          <Ionicons name={icon} size={36} color="#FFFFFF" />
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
            {persona.stack.map((x) => (
              <View key={x} style={s.chip}>
                <View style={[s.dot, { backgroundColor: color }]} />
                <Text style={s.chipText} numberOfLines={1}>
                  {x}
                </Text>
              </View>
            ))}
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
      borderWidth: 1,
      borderColor: theme.border,
      overflow: "hidden",
      boxShadow: "0 6px 18px rgba(11, 13, 23, 0.12)",
    },
    fill: { width: "100%" },
    banner: { height: BANNER },
    emblem: {
      position: "absolute",
      right: 16,
      top: 0,
      bottom: 0,
      width: 72,
      alignItems: "center",
      justifyContent: "center",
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
