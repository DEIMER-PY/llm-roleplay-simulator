import { StyleSheet, Text, View } from "react-native";
import { font, radius, studio, type } from "../ui/theme.ts";

const TAIL = 180;

/** Live subtitles of the turn being streamed, like captions in a video call. */
export function Captions({ name, color, text }: { name: string; color: string; text: string }) {
  const tail = text.length > TAIL ? `…${text.slice(-TAIL).replace(/^\S*\s/, "")}` : text;
  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={styles.box}>
        <Text style={styles.text} accessibilityLiveRegion="polite">
          <Text style={[styles.name, { color }]}>{name} </Text>
          {tail}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 12, alignItems: "center" },
  box: {
    maxWidth: 680,
    marginHorizontal: 16,
    backgroundColor: "rgba(8, 14, 24, 0.82)",
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: { color: studio.seatText, fontFamily: font.body, fontSize: type.md, lineHeight: 22 },
  name: { fontFamily: font.bodyBold },
});
