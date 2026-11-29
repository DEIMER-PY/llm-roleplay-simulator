import Ionicons from "@expo/vector-icons/Ionicons";
import {
  type Language,
  type ScenarioDefinition,
  type ScenarioKind,
  ScenarioKindSchema,
} from "@sim/contracts";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useHistory } from "../api/useHistory.ts";
import type { UiCopy } from "../i18n/ui.ts";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";

const KIND_ICON: Record<ScenarioKind, ComponentProps<typeof Ionicons>["name"]> = {
  meeting: "people-outline",
  panel: "briefcase-outline",
  debate: "mic-outline",
  immersion: "chatbubbles-outline",
  benchmark: "speedometer-outline",
};

const KIND_ORDER = ScenarioKindSchema.options;

interface Props {
  scenarios: readonly ScenarioDefinition[];
  activeId?: string;
  /** Channel whose call is running right now (shows a live dot). */
  liveId?: string;
  onSelect: (scenario: ScenarioDefinition) => void;
  language: Language;
  onLanguage: (l: Language) => void;
  t: UiCopy;
  /** Fill the screen (phones) instead of a fixed-width rail. */
  full?: boolean;
}

/**
 * Workspace rail: channels grouped by kind (one per scenario), recordings of past calls,
 * settings and the language switch.
 */
export function Sidebar({
  scenarios,
  activeId,
  liveId,
  onSelect,
  language,
  onLanguage,
  t,
  full = false,
}: Props) {
  const s = styles(useTheme());
  const history = useHistory();
  const nameOf = (id: string) => scenarios.find((x) => x.id === id)?.title[language] ?? id;
  const when = (ms: number) =>
    new Date(ms).toLocaleString(language, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <View style={[s.rail, full && s.full]}>
      <View style={s.brand}>
        <View style={s.logo}>
          <Ionicons name="people" size={18} color="#101C2E" />
        </View>
        <View style={s.brandText}>
          <Text style={s.workspace}>{t.workspace}</Text>
          <Text style={s.hint} numberOfLines={2}>
            {t.workspaceHint}
          </Text>
        </View>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.groups}>
        {KIND_ORDER.map((kind) => {
          const items = scenarios.filter((x) => x.kind === kind);
          if (!items.length) return null;
          return (
            <View key={kind} style={s.group} accessibilityRole="list">
              <View style={s.groupHead}>
                <Ionicons name={KIND_ICON[kind]} size={14} color={s.groupText.color} />
                <Text style={s.groupText}>{t.kinds[kind]}</Text>
              </View>
              {items.map((sc) => {
                const active = sc.id === activeId;
                return (
                  <Pressable
                    key={sc.id}
                    onPress={() => onSelect(sc)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ hovered }: { hovered?: boolean }) => [
                      s.channel,
                      (active || hovered) && s.channelActive,
                    ]}
                  >
                    <Text style={[s.hash, active && s.channelTextActive]}>#</Text>
                    <Text style={[s.channelText, active && s.channelTextActive]} numberOfLines={1}>
                      {sc.id}
                    </Text>
                    {sc.id === liveId ? <View style={s.liveDot} /> : null}
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        <View style={s.group} accessibilityRole="list">
          <View style={s.groupHead}>
            <Ionicons name="recording-outline" size={14} color={s.groupText.color} />
            <Text style={s.groupText}>{t.history}</Text>
          </View>
          {history.items.length === 0 ? <Text style={s.empty}>{t.noHistory}</Text> : null}
          {history.items.slice(0, 12).map((h) => (
            <View key={h.id} style={s.recording}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/session/[id]",
                    params: { id: h.id, scenario: h.scenarioId, lang: h.language, replay: "1" },
                  })
                }
                accessibilityRole="button"
                style={({ hovered }: { hovered?: boolean }) => [
                  s.recordingMain,
                  hovered && s.channelActive,
                ]}
              >
                <Text style={s.channelText} numberOfLines={1}>
                  {nameOf(h.scenarioId)}
                </Text>
                <Text style={s.recordingMeta} numberOfLines={1}>
                  {when(h.createdAt)} · {t.historyTurns(h.turns)}
                  {h.status === "interrupted" ? ` · ${t.interrupted}` : ""}
                </Text>
              </Pressable>
              {h.status !== "live" ? (
                <Pressable
                  onPress={() => void history.remove(h.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t.deleteCall}
                  style={s.trash}
                >
                  <Ionicons name="trash-outline" size={14} color={s.recordingMeta.color} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>

      <Pressable
        onPress={() => router.push("/settings")}
        accessibilityRole="button"
        style={({ hovered }: { hovered?: boolean }) => [s.settings, hovered && s.channelActive]}
      >
        <Ionicons name="settings-outline" size={16} color={s.groupText.color} />
        <Text style={s.channelText}>{t.settings.open}</Text>
      </Pressable>

      <View style={s.footer} accessibilityRole="radiogroup" accessibilityLabel={t.language}>
        {(["es", "en"] as Language[]).map((l) => (
          <Pressable
            key={l}
            onPress={() => onLanguage(l)}
            accessibilityRole="radio"
            accessibilityState={{ selected: language === l }}
            style={[s.lang, language === l && s.langOn]}
          >
            <Text style={[s.langText, language === l && s.langTextOn]}>
              {l === "es" ? "Español" : "English"}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    rail: { width: 264, backgroundColor: theme.rail, paddingTop: space.lg },
    full: { width: "100%", flex: 1 },
    brand: {
      flexDirection: "row",
      gap: space.md,
      alignItems: "center",
      paddingHorizontal: space.lg,
      paddingBottom: space.lg,
      borderBottomWidth: 1,
      borderBottomColor: "rgba(255,255,255,0.08)",
    },
    logo: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: "#F5B940",
      alignItems: "center",
      justifyContent: "center",
    },
    brandText: { flex: 1 },
    workspace: { color: "#FFFFFF", fontFamily: font.display, fontSize: type.lg },
    hint: { color: theme.railText, fontFamily: font.body, fontSize: type.xs, opacity: 0.8 },
    scroll: { flex: 1 },
    groups: { padding: space.sm, gap: space.lg, paddingTop: space.lg },
    group: { gap: 2 },
    groupHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: space.sm,
      paddingBottom: 4,
    },
    groupText: {
      color: theme.railText,
      fontFamily: font.bodyBold,
      fontSize: type.xs,
      opacity: 0.75,
    },
    channel: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: space.sm,
      paddingVertical: 7,
      borderRadius: radius.sm,
    },
    channelActive: { backgroundColor: theme.railActive },
    hash: { color: theme.railText, fontFamily: font.body, fontSize: type.md, opacity: 0.6 },
    channelText: { color: theme.railText, fontFamily: font.body, fontSize: type.sm, flex: 1 },
    channelTextActive: { color: "#FFFFFF", fontFamily: font.bodyBold, opacity: 1 },
    empty: {
      color: theme.railText,
      fontFamily: font.body,
      fontSize: type.xs,
      opacity: 0.6,
      paddingHorizontal: space.sm,
    },
    recording: { flexDirection: "row", alignItems: "center" },
    recordingMain: {
      flex: 1,
      paddingHorizontal: space.sm,
      paddingVertical: 6,
      borderRadius: radius.sm,
    },
    recordingMeta: { color: "#8796AA", fontFamily: font.body, fontSize: 11 },
    trash: { padding: 6 },
    settings: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      marginHorizontal: space.md,
      marginTop: space.sm,
      paddingHorizontal: space.sm,
      paddingVertical: 8,
      borderRadius: radius.sm,
    },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#E5484D" },
    footer: {
      flexDirection: "row",
      gap: 4,
      margin: space.md,
      padding: 4,
      borderRadius: radius.md,
      backgroundColor: "rgba(255,255,255,0.06)",
    },
    lang: { flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: radius.sm },
    langOn: { backgroundColor: theme.railActive },
    langText: { color: theme.railText, fontFamily: font.body, fontSize: type.sm },
    langTextOn: { color: "#FFFFFF", fontFamily: font.bodyBold },
  });
