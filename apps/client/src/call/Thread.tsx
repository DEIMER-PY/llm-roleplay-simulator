import Ionicons from "@expo/vector-icons/Ionicons";
import { type Speaker, USER } from "@sim/contracts";
import { forwardRef } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { UiCopy } from "../i18n/ui.ts";
import type { RoomReport, RoomTurn } from "../room/reducer.ts";
import { Markdown } from "../ui/Markdown.tsx";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";

export interface Who {
  name: string;
  caption: string;
  color: string;
}

interface Props {
  title: string;
  turns: RoomTurn[];
  report: RoomReport;
  who: (id: Speaker) => Who;
  t: UiCopy;
  composer?: {
    value: string;
    onChange: (v: string) => void;
    onSend: () => void;
    enabled: boolean;
    placeholder: string;
    /** Extra control next to the field (dictation on narrow screens). */
    accessory?: React.ReactNode;
  };
}

/** The chat side of the call: a channel-style message list, the minutes, and the composer. */
export const Thread = forwardRef<FlatList<RoomTurn>, Props>(function Thread(
  { title, turns, report, who, t, composer },
  ref,
) {
  const theme = useTheme();
  const s = styles(theme);
  return (
    <View style={s.panel}>
      <View style={s.header}>
        <Ionicons name="chatbubbles-outline" size={18} color={theme.muted} />
        <Text style={s.headerText}>{title}</Text>
      </View>
      <FlatList
        ref={ref}
        data={turns}
        keyExtractor={(turn) => turn.id}
        contentContainerStyle={s.list}
        onContentSizeChange={() => {
          if (ref && typeof ref !== "function") ref.current?.scrollToEnd({ animated: true });
        }}
        ListEmptyComponent={<Text style={s.empty}>{t.emptyThread}</Text>}
        renderItem={({ item, index }) => {
          const w = who(item.speaker);
          const grouped = index > 0 && turns[index - 1]?.speaker === item.speaker;
          return (
            <View style={[s.message, grouped && s.grouped]}>
              <View style={s.gutter}>
                {!grouped ? (
                  <View style={[s.avatar, { backgroundColor: w.color }]}>
                    <Text style={s.avatarText}>{w.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                ) : null}
              </View>
              <View style={s.body}>
                {!grouped ? (
                  <View style={s.meta}>
                    <Text style={s.name}>{w.name}</Text>
                    <Text style={s.role} numberOfLines={1}>
                      {item.speaker === USER ? "" : w.caption}
                    </Text>
                  </View>
                ) : null}
                {item.addressing ? (
                  <View style={s.mention}>
                    <Text style={s.mentionText}>@{who(item.addressing).name}</Text>
                  </View>
                ) : null}
                <Text style={s.text}>
                  {item.text}
                  {item.state === "streaming" ? <Text style={s.cursor}> ▍</Text> : null}
                </Text>
                {item.state === "error" ? (
                  <Text style={s.error}>
                    <Ionicons name="alert-circle-outline" size={13} /> {t.failedTurn}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          report.state === "none" ? undefined : (
            <View style={s.minutes} accessibilityLabel={t.minutes}>
              <View style={s.minutesHead}>
                <Ionicons name="document-text-outline" size={18} color={theme.accent} />
                <Text style={s.minutesTitle}>{t.minutes}</Text>
              </View>
              <Markdown text={report.text + (report.state === "streaming" ? " ▍" : "")} />
              {report.state === "error" ? <Text style={s.error}>{t.minutesFailed}</Text> : null}
            </View>
          )
        }
      />
      {composer ? (
        <View style={s.composer}>
          {composer.accessory}
          <TextInput
            style={[s.input, !composer.enabled && s.inputOff]}
            value={composer.value}
            onChangeText={composer.onChange}
            placeholder={composer.placeholder}
            placeholderTextColor={theme.muted}
            editable={composer.enabled}
            multiline
            onKeyPress={(e) => {
              // Enter sends on web; Shift+Enter keeps a new line.
              const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
              if (ev.key === "Enter" && !ev.shiftKey) {
                (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                composer.onSend();
              }
            }}
            accessibilityLabel={composer.placeholder}
          />
          <Pressable
            style={[s.send, !(composer.enabled && composer.value.trim()) && s.sendOff]}
            onPress={composer.onSend}
            disabled={!(composer.enabled && composer.value.trim())}
            accessibilityRole="button"
            accessibilityLabel={t.send}
          >
            <Ionicons name="arrow-up" size={20} color={theme.accentText} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

const styles = (theme: Theme) =>
  StyleSheet.create({
    panel: { flex: 1, backgroundColor: theme.surface },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    headerText: { color: theme.text, fontFamily: font.displaySemi, fontSize: type.md },
    list: { paddingVertical: space.md, paddingHorizontal: space.md },
    empty: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.sm,
      textAlign: "center",
      padding: space.xl,
    },
    message: { flexDirection: "row", gap: space.md, paddingTop: space.md, paddingHorizontal: 4 },
    grouped: { paddingTop: 4 },
    gutter: { width: 36 },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { color: "#fff", fontFamily: font.display, fontSize: type.md },
    body: { flex: 1, gap: 2 },
    meta: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
    name: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.sm },
    role: { color: theme.muted, fontFamily: font.body, fontSize: type.xs, flexShrink: 1 },
    mention: {
      alignSelf: "flex-start",
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.sm,
      paddingHorizontal: 6,
      paddingVertical: 1,
      marginTop: 2,
    },
    mentionText: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.xs },
    text: { color: theme.text, fontFamily: font.body, fontSize: type.md, lineHeight: 23 },
    cursor: { color: theme.accent },
    error: { color: theme.danger, fontFamily: font.body, fontSize: type.xs },
    minutes: {
      marginTop: space.lg,
      marginHorizontal: 4,
      padding: space.lg,
      borderRadius: radius.md,
      backgroundColor: theme.bg,
      borderLeftWidth: 4,
      borderLeftColor: theme.accent,
      gap: space.sm,
    },
    minutesHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
    minutesTitle: { color: theme.accent, fontFamily: font.displaySemi, fontSize: type.md },
    composer: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: space.sm,
      padding: space.md,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      paddingVertical: 11,
      color: theme.text,
      backgroundColor: theme.bg,
      fontFamily: font.body,
      fontSize: type.md,
    },
    inputOff: { opacity: 0.6 },
    send: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: theme.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    sendOff: { opacity: 0.35 },
  });
