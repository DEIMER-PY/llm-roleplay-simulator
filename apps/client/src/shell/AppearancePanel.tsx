import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import type { UiCopy } from "../i18n/ui.ts";
import { font, radius, space, type Theme, type, useAppearance } from "../ui/theme.ts";
import {
  ACCENTS,
  CUSTOM_THEME,
  customTheme,
  type Palette,
  SCHEMES,
  type Scheme,
  THEMES,
  type ThemeDef,
} from "../ui/themes.ts";
import { useSvgId } from "../ui/useSvgId.ts";

/** Settings > Appearance: light/dark/system, and the colour theme with both variants. */
export function AppearancePanel({ t }: { t: UiCopy }) {
  const { theme, themeId, scheme, resolved, accent, setScheme, setThemeId, setAccent } =
    useAppearance();
  const s = styles(theme);
  const a = t.appearance;
  const choices: ThemeDef[] = [...THEMES, { ...customTheme(accent), name: a.custom }];
  const current = choices.find((x) => x.id === themeId) ?? (THEMES[0] as ThemeDef);

  return (
    <View style={s.wrap}>
      <Text style={s.section}>{a.title}</Text>

      <Text style={s.label}>{a.scheme}</Text>
      <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel={a.scheme}>
        {SCHEMES.map((sc) => (
          <Pressable
            key={sc}
            onPress={() => setScheme(sc)}
            accessibilityRole="radio"
            accessibilityState={{ checked: scheme === sc }}
            style={({ hovered }: { hovered?: boolean }) => [
              s.card,
              hovered && s.cardHover,
              scheme === sc && s.cardOn,
            ]}
          >
            <SchemePreview scheme={sc} def={current} />
            <Text style={s.cardName}>{a.schemes[sc]}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={s.label}>{a.themes}</Text>
      <Text style={s.hint}>{a.themesHint}</Text>
      <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel={a.themes}>
        {choices.map((def) => {
          const on = def.id === themeId;
          return (
            <Pressable
              key={def.id}
              onPress={() => setThemeId(def.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={def.name}
              style={({ hovered }: { hovered?: boolean }) => [
                s.card,
                s.themeCard,
                hovered && s.cardHover,
                on && s.cardOn,
              ]}
            >
              <View style={s.orbs}>
                <Orb palette={def.light} ring={on && resolved === "light"} theme={theme} />
                <Orb palette={def.dark} ring={on && resolved === "dark"} theme={theme} />
              </View>
              <View style={s.themeName}>
                <Text style={s.cardName}>{def.name}</Text>
                {on ? <Ionicons name="checkmark-circle" size={18} color={theme.accent} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={s.label}>{a.accent}</Text>
      <Text style={s.hint}>{a.accentHint}</Text>
      <View style={s.swatches} accessibilityRole="radiogroup" accessibilityLabel={a.accent}>
        {ACCENTS.map((hex) => {
          const on = themeId === CUSTOM_THEME && accent === hex;
          return (
            <Pressable
              key={hex}
              onPress={() => setAccent(hex)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={hex}
              style={[s.swatchRing, on && { borderColor: theme.text }]}
            >
              <View style={[s.swatch, { backgroundColor: hex }]}>
                {on ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A miniature of the app (rail, lines, composer) in one scheme; "system" shows both halves. */
function SchemePreview({ scheme, def }: { scheme: Scheme; def: ThemeDef }) {
  const half = (p: Palette, side?: "left" | "right") => (
    <View
      style={[
        mini.half,
        { backgroundColor: p.bg },
        side === "left" && mini.left,
        side === "right" && mini.right,
      ]}
    >
      <View style={[mini.rail, { backgroundColor: p.rail }]}>
        <View style={[mini.railLine, { backgroundColor: p.railActive }]} />
        <View style={[mini.railLine, { backgroundColor: p.railActive, width: "60%" }]} />
      </View>
      <View style={mini.body}>
        <View style={[mini.line, { backgroundColor: p.border, width: "70%" }]} />
        <View style={[mini.line, { backgroundColor: p.border, width: "50%" }]} />
        <View style={[mini.composer, { backgroundColor: p.surface, borderColor: p.border }]}>
          <View style={[mini.dot, { backgroundColor: p.accent }]} />
        </View>
      </View>
    </View>
  );
  if (scheme === "system") {
    return (
      <View style={mini.frame}>
        {half(def.light, "left")}
        {half(def.dark, "right")}
      </View>
    );
  }
  return <View style={mini.frame}>{half(scheme === "light" ? def.light : def.dark)}</View>;
}

/** One variant of a theme as a glossy orb: its background lit by its accent. */
function Orb({ palette, ring, theme }: { palette: Palette; ring: boolean; theme: Theme }) {
  const id = useSvgId("orb");
  return (
    <View style={[orb.wrap, ring && { borderColor: theme.accent }]}>
      <Svg width={52} height={52} viewBox="0 0 52 52">
        <Defs>
          <RadialGradient id={id} cx="32%" cy="28%" r="80%">
            <Stop offset="0" stopColor={palette.surface} />
            <Stop offset="0.55" stopColor={palette.bg} />
            <Stop offset="1" stopColor={palette.accent} />
          </RadialGradient>
        </Defs>
        <Circle cx={26} cy={26} r={25} fill={`url(#${id})`} />
        <Circle cx={26} cy={26} r={25} fill="none" stroke={palette.border} />
      </Svg>
    </View>
  );
}

const orb = StyleSheet.create({
  wrap: {
    padding: 3,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: "transparent",
  },
});

const mini = StyleSheet.create({
  frame: { height: 92, borderRadius: radius.md, overflow: "hidden", flexDirection: "row" },
  half: { flex: 1, flexDirection: "row" },
  left: {},
  right: {},
  rail: { width: "26%", padding: 6, gap: 4 },
  railLine: { height: 6, borderRadius: 3, width: "85%" },
  body: { flex: 1, padding: 8, gap: 5, justifyContent: "flex-start" },
  line: { height: 6, borderRadius: 3 },
  composer: {
    marginTop: "auto",
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingRight: 4,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});

const styles = (theme: Theme) =>
  StyleSheet.create({
    wrap: { gap: space.sm },
    section: {
      color: theme.text,
      fontFamily: font.displaySemi,
      fontSize: type.xl,
      marginBottom: space.xs,
    },
    label: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.md, marginTop: space.md },
    hint: { color: theme.muted, fontFamily: font.body, fontSize: type.sm },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
    card: {
      flexGrow: 1,
      flexBasis: 180,
      maxWidth: 260,
      padding: space.sm,
      gap: space.sm,
      borderRadius: radius.lg,
      borderWidth: 2,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    themeCard: { padding: space.md },
    cardHover: { borderColor: theme.muted },
    cardOn: { borderColor: theme.accent },
    cardName: {
      color: theme.text,
      fontFamily: font.bodyBold,
      fontSize: type.sm,
      textAlign: "center",
    },
    orbs: { flexDirection: "row", justifyContent: "center", gap: space.sm },
    swatches: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    swatchRing: {
      padding: 3,
      borderRadius: radius.pill,
      borderWidth: 2,
      borderColor: "transparent",
    },
    swatch: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
    },
    themeName: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
  });
