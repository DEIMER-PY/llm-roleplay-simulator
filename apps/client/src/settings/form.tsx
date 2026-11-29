import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";

/** Outcome of the last test or save on a settings form. */
export type Feedback = { kind: "ok" | "error"; text: string } | null;

export const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** The ok/error line under a settings form. */
export function FeedbackNote({ feedback }: { feedback: NonNullable<Feedback> }) {
  const theme = useTheme();
  const s = formStyles(theme);
  return (
    <View style={[s.feedback, feedback.kind === "error" && s.feedbackError]}>
      <Ionicons
        name={feedback.kind === "ok" ? "checkmark-circle" : "alert-circle"}
        size={18}
        color={feedback.kind === "ok" ? theme.accent : theme.danger}
      />
      <Text style={s.feedbackText}>{feedback.text}</Text>
    </View>
  );
}

/** Shared look of the settings screen's forms (providers, voices). */
export const formStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.bg },
    bar: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      backgroundColor: theme.surface,
    },
    back: { padding: 4, marginLeft: -space.sm },
    barTitle: { color: theme.text, fontFamily: font.displaySemi, fontSize: type.lg },
    content: {
      padding: space.xl,
      gap: space.md,
      maxWidth: 720,
      width: "100%",
      alignSelf: "center",
      paddingBottom: space.xxl * 2,
    },
    title: { color: theme.text, fontFamily: font.display, fontSize: type.xxl, lineHeight: 36 },
    sectionGap: { marginTop: space.xl },
    intro: { color: theme.muted, fontFamily: font.body, fontSize: type.md, lineHeight: 23 },
    label: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.sm, marginTop: space.sm },
    section: {
      color: theme.text,
      fontFamily: font.displaySemi,
      fontSize: type.xl,
      marginTop: space.xl,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    chip: {
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
    chipText: { color: theme.text, fontFamily: font.body, fontSize: type.sm },
    chipTextOn: { color: theme.accentText, fontFamily: font.bodyBold },
    note: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.sm,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: theme.surfaceAlt,
    },
    card: {
      gap: space.sm,
      padding: space.lg,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
    },
    input: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.sm,
      paddingHorizontal: space.md,
      color: theme.text,
      backgroundColor: theme.bg,
      fontFamily: font.body,
      fontSize: type.md,
    },
    hint: { color: theme.muted, fontFamily: font.body, fontSize: type.xs },
    link: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.sm },
    secondary: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: space.sm,
      marginTop: space.sm,
      paddingHorizontal: space.lg,
      height: 40,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.accent,
    },
    secondaryText: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.sm },
    slot: { gap: 6 },
    slotHead: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
    slotId: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.sm },
    slotUsers: { color: theme.muted, fontFamily: font.body, fontSize: type.xs, flex: 1 },
    suggestion: {
      paddingHorizontal: space.md,
      paddingVertical: 4,
      borderRadius: radius.sm,
      backgroundColor: theme.surfaceAlt,
    },
    suggestionText: { color: theme.text, fontFamily: font.body, fontSize: type.xs },
    feedback: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: theme.surfaceAlt,
      marginTop: space.md,
    },
    feedbackError: { borderLeftWidth: 4, borderLeftColor: theme.danger },
    feedbackText: { color: theme.text, fontFamily: font.body, fontSize: type.sm, flex: 1 },
    primary: {
      alignSelf: "flex-start",
      marginTop: space.lg,
      paddingHorizontal: space.xxl,
      height: 48,
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: theme.accent,
    },
    primaryText: { color: theme.accentText, fontFamily: font.bodyBold, fontSize: type.md },
    dim: { opacity: 0.6 },
  });
