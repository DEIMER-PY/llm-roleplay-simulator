import { Pressable, StyleSheet, Text, View } from "react-native";
import type { UiCopy } from "../i18n/ui.ts";
import { font, radius, space, studio, type } from "../ui/theme.ts";

/** The keyboard shortcuts, as a panel over the stage (toggled with "?"). */
export function ShortcutHelp({ t, onClose }: { t: UiCopy; onClose: () => void }) {
  const k = t.shortcuts;
  const rows: [string, string][] = [
    ["M", k.mic],
    [t.space, k.talk],
    ["T", k.topic],
    ["V", k.view],
    ["R", k.react],
    ["Esc", k.close],
    ["?", k.help],
  ];
  return (
    <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={k.close}>
      <View style={styles.panel} accessibilityRole="summary">
        <Text style={styles.title}>{k.title}</Text>
        {rows.map(([key, what]) => (
          <View key={key} style={styles.row}>
            <Text style={styles.key}>{key}</Text>
            <Text style={styles.what}>{what}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(8, 14, 24, 0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  panel: {
    backgroundColor: studio.ink,
    borderRadius: radius.lg,
    padding: space.xl,
    gap: space.sm,
    minWidth: 300,
    borderWidth: 1,
    borderColor: studio.control,
  },
  title: {
    color: studio.seatText,
    fontFamily: font.display,
    fontSize: type.lg,
    marginBottom: space.sm,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  key: {
    minWidth: 52,
    textAlign: "center",
    color: studio.ink,
    backgroundColor: studio.seatText,
    fontFamily: font.bodyBold,
    fontSize: type.xs,
    borderRadius: radius.sm,
    paddingVertical: 3,
    paddingHorizontal: 6,
    overflow: "hidden",
  },
  what: { color: studio.seatText, fontFamily: font.body, fontSize: type.sm },
});
