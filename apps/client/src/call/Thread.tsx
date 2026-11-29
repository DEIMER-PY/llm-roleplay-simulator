import Ionicons from "@expo/vector-icons/Ionicons";
import { type Speaker, USER } from "@sim/contracts";
import { forwardRef, useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar } from "../avatar/Avatar.tsx";
import type { AvatarTraits } from "../avatar/traits.ts";
import type { UiCopy } from "../i18n/ui.ts";
import type { RoomReport, RoomState, RoomTurn } from "../room/reducer.ts";
import { Markdown } from "../ui/Markdown.tsx";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";
import { type ThreadItem, threadItems } from "./thread-items.ts";

export interface Who {
  name: string;
  caption: string;
  color: string;
  avatar?: AvatarTraits;
}

interface Props {
  title: string;
  turns: RoomTurn[];
  agenda: RoomState["agenda"];
  report: RoomReport;
  who: (id: Speaker) => Who;
  t: UiCopy;
  composer?: {
    value: string;
    onChange: (v: string) => void;
    onSend: () => void;
    enabled: boolean;
    placeholder: string;
    /** Extra control next to the field (e.g. the microphone on narrow screens). */
    accessory?: React.ReactNode;
  };
}

/** The chat side of the call: a channel-style message list, the minutes, and the composer. */
export const Thread = forwardRef<FlatList<ThreadItem>, Props>(function Thread(
  { title, turns, agenda, report, who, t, composer },
  ref,
) {
  const theme = useTheme();
  const s = styles(theme);
  const items = useMemo(() => threadItems(turns, agenda), [turns, agenda]);
  return (
    <View style={s.panel}>
      <View style={s.header}>
        <Ionicons name="chatbubbles-outline" size={18} color={theme.muted} />
        <Text style={s.headerText}>{title}</Text>
      </View>
      <FlatList
        ref={ref}
        data={items}
        keyExtractor={(item) => item.key}
        contentContainerStyle={s.list}
        onContentSizeChange={() => {
          if (ref && typeof ref !== "function") ref.current?.scrollToEnd({ animated: true });
        }}
        // Content can be measured before the list has its height (opening a call or a
        // recording); once it has one, jump to the latest message too.
        onLayout={() => {
          if (ref && typeof ref !== "function") ref.current?.scrollToEnd({ animated: false });
        }}
        ListEmptyComponent={<Text style={s.empty}>{t.emptyThread}</Text>}
        renderItem={({ item: row, index }) => {
          if (row.kind === "topic") {
            return (
              <View style={s.topic} accessibilityRole="header">
                <View style={s.topicLine} />
                <Ionicons name="flag" size={13} color={theme.accent} />
                <Text style={s.topicText} numberOfLines={2}>
                  {t.newTopic}: {row.topic}
                </Text>
                <View style={s.topicLine} />
              </View>
            );
          }
          const item = row.turn;
          const w = who(item.speaker);
          const prev = items[index - 1];
          const grouped = prev?.kind === "turn" && prev.turn.speaker === item.speaker;
          return (
            <View style={[s.message, grouped && s.grouped]}>
              <View style={s.gutter}>
                {!grouped && w.avatar ? (
                  <Avatar
                    traits={w.avatar}
                    mood={item.mood ?? "neutral"}
                    speaking={false}
                    lookX={0}
                    size={36}
                    reduced
                  />
                ) : !grouped ? (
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
                  {item.interrupted ? <Text style={s.cut}> — {t.cutOff}</Text> : null}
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
    cut: { color: theme.muted, fontFamily: font.body, fontSize: type.sm, fontStyle: "italic" },
    topic: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingTop: space.lg,
      paddingBottom: space.xs,
      paddingHorizontal: 4,
    },
    topicLine: { flex: 1, height: 1, backgroundColor: theme.border },
    topicText: {
      color: theme.accent,
      fontFamily: font.bodyBold,
      fontSize: type.xs,
      maxWidth: "75%",
      textAlign: "center",
    },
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
