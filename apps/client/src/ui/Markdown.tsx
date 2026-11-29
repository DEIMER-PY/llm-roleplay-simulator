import { StyleSheet, Text, View } from "react-native";
import { font, space, type Theme, type, useTheme } from "./theme.ts";

/**
 * Renders the small Markdown subset the reports use (headings, bullets, quotes, **bold**)
 * with native Text, so the report looks the same on web, Android and iOS without a
 * Markdown dependency.
 */
export function Markdown({ text }: { text: string }) {
  const s = styles(useTheme());
  return (
    <View style={s.root}>
      {text.split("\n").map((raw, i) => {
        const line = raw.trimEnd();
        const key = `${i}:${line}`;
        if (!line.trim()) return <View key={key} style={s.gap} />;
        const heading = line.match(/^#{1,6}\s+(.*)$/);
        if (heading) return <Inline key={key} style={s.heading} text={heading[1] ?? ""} />;
        const bullet = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
        if (bullet) {
          return (
            <View key={key} style={s.bulletRow}>
              <Text style={s.body}>•</Text>
              <Inline style={[s.body, s.flex]} text={bullet[1] ?? ""} />
            </View>
          );
        }
        const quote = line.match(/^>\s?(.*)$/);
        if (quote) return <Inline key={key} style={s.quote} text={quote[1] ?? ""} />;
        return <Inline key={key} style={s.body} text={line} />;
      })}
    </View>
  );
}

function Inline({ text, style }: { text: string; style: object | object[] }) {
  // Odd segments of a split on ** are the bold ones.
  return (
    <Text style={style}>
      {text.split("**").map((part, i) =>
        i % 2 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional and static
          <Text key={i} style={{ fontFamily: font.bodyBold }}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: 4 },
    gap: { height: space.xs },
    heading: {
      color: theme.text,
      fontFamily: font.displaySemi,
      fontSize: type.lg,
      marginTop: space.xs,
    },
    body: { color: theme.text, fontFamily: font.body, fontSize: type.md, lineHeight: 23 },
    flex: { flex: 1 },
    bulletRow: { flexDirection: "row", gap: space.sm, paddingLeft: space.xs },
    quote: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.sm,
      borderLeftWidth: 3,
      borderLeftColor: theme.border,
      paddingLeft: space.sm,
    },
  });
