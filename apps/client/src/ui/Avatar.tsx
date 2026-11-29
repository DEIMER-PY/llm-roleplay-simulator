import { StyleSheet, Text, View } from "react-native";
import { radius, useTheme } from "./theme.ts";

interface Props {
  name: string;
  color: string;
  caption?: string;
  active?: boolean;
  size?: number;
}

/** Circular initial badge; a thick ring marks whoever holds the floor. */
export function Avatar({ name, color, caption, active = false, size = 52 }: Props) {
  const theme = useTheme();
  return (
    <View style={styles.wrap} accessibilityLabel={caption ? `${name}, ${caption}` : name}>
      <View
        style={[
          styles.ring,
          {
            width: size + 8,
            height: size + 8,
            borderColor: active ? color : "transparent",
          },
        ]}
      >
        <View style={[styles.circle, { width: size, height: size, backgroundColor: color }]}>
          <Text style={[styles.initial, { fontSize: size * 0.42 }]}>
            {name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
      </View>
      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
        {name}
      </Text>
      {caption ? (
        <Text style={[styles.caption, { color: theme.muted }]} numberOfLines={2}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", width: 92 },
  ring: {
    borderWidth: 3,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  circle: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  initial: { color: "#fff", fontWeight: "700" },
  name: { marginTop: 4, fontWeight: "600", fontSize: 13 },
  caption: { fontSize: 11, textAlign: "center" },
});
