import Ionicons from "@expo/vector-icons/Ionicons";
import { MEMORY_TEXT_MAX, type MemoryKind, MemoryKindSchema } from "@sim/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useMemory } from "../api/useMemory.ts";
import type { UiCopy } from "../i18n/ui.ts";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";

/** One line in the lobby: how much this room remembers, and the way to the memory page. */
export function MemoryLink({ scenarioId, t }: { scenarioId: string; t: UiCopy }) {
  const theme = useTheme();
  const s = styles(theme);
  const { notes, pending } = useMemory(scenarioId);
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/memory", params: { scenario: scenarioId } })}
      accessibilityRole="link"
      style={({ hovered }: { hovered?: boolean }) => [s.link, hovered && s.linkHover]}
    >
      <View style={s.linkIcon}>
        <Ionicons name="bookmarks" size={18} color={theme.accent} />
      </View>
      <View style={s.linkText}>
        <Text style={s.linkTitle}>{t.memory.title}</Text>
        <Text style={s.linkMeta}>{pending ? t.memory.pending : t.memory.notes(notes.length)}</Text>
      </View>
      <Text style={s.linkCta}>{t.memory.open}</Text>
      <Ionicons name="chevron-forward" size={18} color={theme.muted} />
    </Pressable>
  );
}

/**
 * What this scenario's team remembers between meetings: who is who, who owns what and
 * what was decided. Calls add notes when they end; the user can add, delete or clear.
 */
export function MemoryPanel({ scenarioId, t }: { scenarioId: string; t: UiCopy }) {
  const theme = useTheme();
  const s = styles(theme);
  const m = t.memory;
  const { notes, pending, error, add, remove, clear } = useMemory(scenarioId);
  const [kind, setKind] = useState<MemoryKind>("decision");
  const [text, setText] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const submit = () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    void add({ kind, text: value });
  };

  return (
    <View style={s.panel}>
      <View style={s.head}>
        <Text style={s.title}>{m.notes(notes.length)}</Text>
        {notes.length > 0 ? (
          <Pressable
            onPress={() => {
              if (confirmClear) void clear();
              setConfirmClear((v) => !v);
            }}
            accessibilityRole="button"
            style={s.clear}
          >
            <Text style={[s.clearText, confirmClear && { color: theme.danger }]}>
              {confirmClear ? m.confirmClear : m.clear}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {pending ? (
        <View style={s.pending} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={s.pendingText}>{m.pending}</Text>
        </View>
      ) : null}

      {notes.length === 0 && !pending ? (
        <Text style={s.empty}>{m.empty}</Text>
      ) : (
        <View style={s.list}>
          {notes.map((n) => (
            <View key={n.id} style={s.note}>
              <Text style={s.kind}>{m.kinds[n.kind]}</Text>
              <Text style={s.text}>{n.text}</Text>
              <Pressable
                onPress={() => void remove(n.id)}
                accessibilityRole="button"
                accessibilityLabel={`${m.remove}: ${n.text}`}
                hitSlop={8}
              >
                <Ionicons name="close" size={16} color={theme.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={s.kinds} accessibilityRole="radiogroup" accessibilityLabel={m.kindLabel}>
        {MemoryKindSchema.options.map((k) => (
          <Pressable
            key={k}
            onPress={() => setKind(k)}
            accessibilityRole="radio"
            accessibilityState={{ checked: kind === k }}
            style={[s.chip, kind === k && s.chipOn]}
          >
            <Text style={[s.chipText, kind === k && s.chipTextOn]}>{m.kinds[k]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.addRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          maxLength={MEMORY_TEXT_MAX}
          placeholder={m.placeholder}
          placeholderTextColor={theme.muted}
          style={s.input}
          accessibilityLabel={m.placeholder}
        />
        <Pressable
          onPress={submit}
          disabled={!text.trim()}
          accessibilityRole="button"
          style={[s.add, !text.trim() && { opacity: 0.4 }]}
        >
          <Text style={s.addText}>{m.add}</Text>
        </Pressable>
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    panel: {
      gap: space.sm,
      padding: space.lg,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      maxWidth: 900,
    },
    head: { flexDirection: "row", alignItems: "center", gap: space.sm },
    title: { color: theme.text, fontFamily: font.displaySemi, fontSize: type.lg },
    clear: { marginLeft: "auto" },
    clearText: { color: theme.muted, fontFamily: font.bodyBold, fontSize: type.xs },
    pending: { flexDirection: "row", alignItems: "center", gap: space.sm },
    pendingText: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.sm },
    empty: { color: theme.muted, fontFamily: font.body, fontSize: type.sm, fontStyle: "italic" },
    list: { gap: 6 },
    note: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    kind: {
      color: theme.accent,
      fontFamily: font.bodyBold,
      fontSize: type.xs,
      minWidth: 78,
    },
    text: { flex: 1, color: theme.text, fontFamily: font.body, fontSize: type.sm },
    kinds: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm },
    chip: {
      paddingHorizontal: space.md,
      paddingVertical: 4,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.border,
    },
    chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
    chipText: { color: theme.text, fontFamily: font.body, fontSize: type.xs },
    chipTextOn: { color: theme.accentText, fontFamily: font.bodyBold },
    addRow: { flexDirection: "row", gap: space.sm },
    input: {
      flex: 1,
      height: 42,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      color: theme.text,
      backgroundColor: theme.bg,
      fontFamily: font.body,
      fontSize: type.sm,
    },
    add: {
      height: 42,
      paddingHorizontal: space.lg,
      borderRadius: radius.md,
      backgroundColor: theme.accent,
      justifyContent: "center",
    },
    addText: { color: theme.accentText, fontFamily: font.bodyBold, fontSize: type.sm },
    error: { color: theme.danger, fontFamily: font.body, fontSize: type.xs },
    link: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      padding: space.md,
      borderRadius: radius.lg,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      maxWidth: 680,
    },
    linkHover: { borderColor: theme.accent },
    linkIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: theme.surfaceAlt,
      alignItems: "center",
      justifyContent: "center",
    },
    linkText: { flex: 1, minWidth: 0 },
    linkTitle: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.md },
    linkMeta: { color: theme.muted, fontFamily: font.body, fontSize: type.sm },
    linkCta: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.sm },
  });
