import Ionicons from "@expo/vector-icons/Ionicons";
import { TOPIC_MAX } from "@sim/contracts";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { UiCopy } from "../i18n/ui.ts";
import { font, radius, space, studio, type } from "../ui/theme.ts";

interface Props {
  t: UiCopy;
  channel: string;
  title: string;
  topic?: string;
  /** Present while the agenda can be changed (live call, user not just watching a replay). */
  onTopic?: (topic: string) => void;
  /** Opens the agenda editor from outside (the T shortcut). */
  editing: boolean;
  onEditing: (v: boolean) => void;
  status: "live" | "replay" | "ended";
  elapsed: string;
  onBack: () => void;
  compact?: boolean;
  topInset?: number;
}

/** Call title, the editable agenda pill and the live/recording badge with the timer. */
export function CallHeader(p: Props) {
  const { t } = p;
  const [draft, setDraft] = useState(p.topic ?? "");
  useEffect(() => {
    if (p.editing) setDraft(p.topic ?? "");
  }, [p.editing, p.topic]);

  const submit = () => {
    const topic = draft.trim();
    if (topic && topic !== p.topic) p.onTopic?.(topic);
    p.onEditing(false);
  };

  const badge =
    p.status === "live"
      ? { dot: studio.hangUp, text: `${t.live} · ${p.elapsed}` }
      : p.status === "replay"
        ? { dot: studio.seatMuted, text: t.replay }
        : { dot: studio.seatMuted, text: t.ended };

  return (
    <View style={[styles.bar, p.compact && { paddingTop: (p.topInset ?? 0) + space.sm }]}>
      <View style={styles.top}>
        <Pressable
          onPress={p.onBack}
          accessibilityRole="button"
          accessibilityLabel={t.back}
          style={styles.iconButton}
        >
          <Ionicons name="chevron-back" size={20} color={studio.seatText} />
        </Pressable>
        <View style={styles.titleBox}>
          <Text style={styles.channel}># {p.channel}</Text>
          <Text style={styles.title} numberOfLines={1}>
            {p.title}
          </Text>
        </View>
        <View style={styles.badge} accessibilityLiveRegion="none">
          <View style={[styles.dot, { backgroundColor: badge.dot }]} />
          <Text style={styles.badgeText}>{badge.text}</Text>
        </View>
      </View>

      {p.editing && p.onTopic ? (
        <View style={styles.editor}>
          <Ionicons name="flag-outline" size={16} color={studio.onAir} />
          <TextInput
            autoFocus
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={submit}
            maxLength={TOPIC_MAX}
            placeholder={t.agendaPlaceholder}
            placeholderTextColor={studio.seatMuted}
            style={styles.input}
            accessibilityLabel={t.agendaEdit}
            onKeyPress={(e) => {
              if ((e.nativeEvent as { key: string }).key === "Escape") p.onEditing(false);
            }}
          />
          <Pressable
            onPress={submit}
            accessibilityRole="button"
            style={({ pressed }) => [styles.save, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.saveText}>{t.agendaSave}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={p.onTopic ? () => p.onEditing(true) : undefined}
          disabled={!p.onTopic}
          accessibilityRole={p.onTopic ? "button" : "text"}
          accessibilityLabel={p.onTopic ? `${t.agendaEdit}: ${p.topic ?? t.agendaNone}` : undefined}
          style={({ hovered }: { hovered?: boolean }) => [
            styles.agenda,
            hovered && p.onTopic ? styles.agendaHover : null,
          ]}
        >
          <Ionicons name="flag" size={14} color={p.topic ? studio.onAir : studio.seatMuted} />
          <Text style={styles.agendaLabel}>{t.agenda}</Text>
          <Text style={[styles.agendaText, !p.topic && styles.muted]} numberOfLines={1}>
            {p.topic ?? t.agendaNone}
          </Text>
          {p.onTopic ? <Ionicons name="pencil" size={13} color={studio.seatMuted} /> : null}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: studio.control,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBox: { flex: 1 },
  channel: { color: studio.seatMuted, fontFamily: font.body, fontSize: type.xs },
  title: { color: studio.seatText, fontFamily: font.display, fontSize: type.lg },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: studio.control,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badgeText: {
    color: studio.seatText,
    fontFamily: font.bodyBold,
    fontSize: type.xs,
    fontVariant: ["tabular-nums"],
  },
  agenda: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: studio.plate,
    borderWidth: 1,
    borderColor: studio.control,
  },
  agendaHover: { borderColor: studio.onAir },
  agendaLabel: { color: studio.seatMuted, fontFamily: font.bodyBold, fontSize: type.xs },
  agendaText: {
    color: studio.seatText,
    fontFamily: font.body,
    fontSize: type.sm,
    flexShrink: 1,
  },
  muted: { color: studio.seatMuted },
  editor: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingLeft: space.md,
    paddingRight: 4,
    borderRadius: radius.pill,
    backgroundColor: studio.plate,
    borderWidth: 1,
    borderColor: studio.onAir,
  },
  input: {
    flex: 1,
    height: 40,
    color: studio.seatText,
    fontFamily: font.body,
    fontSize: type.sm,
  },
  save: {
    backgroundColor: studio.onAir,
    paddingHorizontal: space.md,
    height: 32,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  saveText: { color: studio.ink, fontFamily: font.bodyBold, fontSize: type.xs },
});
