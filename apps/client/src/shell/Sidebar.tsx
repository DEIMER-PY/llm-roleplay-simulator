import Ionicons from "@expo/vector-icons/Ionicons";
import {
  type Language,
  type ScenarioDefinition,
  type ScenarioKind,
  ScenarioKindSchema,
} from "@sim/contracts";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useHistory } from "../api/useHistory.ts";
import type { UiCopy } from "../i18n/ui.ts";
import { type IconName, KIND_ICON } from "../ui/emblems.ts";
import { Logo } from "../ui/Logo.tsx";
import { font, radius, space, studio, type Theme, type, useTheme } from "../ui/theme.ts";

const KIND_ORDER = ScenarioKindSchema.options;
/** Recordings listed before "show all": the rail stays a menu, not an archive. */
const RECENT = 4;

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
  /** A workspace page shown instead of a channel. */
  page?: "memory";
}

/**
 * Workspace rail in the style of a voice-chat app: the mark, workspace pages, channels
 * grouped by kind (each with its own colour and icon), recordings, settings and language.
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
  page,
}: Props) {
  const theme = useTheme();
  const s = styles(theme);
  const history = useHistory();
  const [allRecordings, setAllRecordings] = useState(false);
  const channels = [...scenarios].sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
  );
  const recordings = allRecordings ? history.items : history.items.slice(0, RECENT);
  const find = (id: string) => scenarios.find((x) => x.id === id);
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
        <Logo size={36} />
        <View style={s.brandText}>
          <Text style={s.workspace} numberOfLines={1}>
            {t.workspace}
          </Text>
          <Text style={s.hint} numberOfLines={1}>
            {t.workspaceHint}
          </Text>
        </View>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.groups}>
        <NavRow
          icon="bookmarks"
          label={t.memory.title}
          active={page === "memory"}
          onPress={() => router.push("/memory")}
          s={s}
        />

        <View style={s.group} accessibilityRole="list">
          <SectionHeader label={t.channels} count={channels.length} s={s} />
          {channels.map((sc) => (
            <Row
              key={sc.id}
              active={!page && sc.id === activeId}
              onPress={() => onSelect(sc)}
              s={s}
              leading={<KindTile kind={sc.kind} size={32} />}
              title={sc.title[language]}
              meta={t.kinds[sc.kind]}
              trailing={sc.id === liveId ? <View style={s.liveDot} /> : null}
            />
          ))}
        </View>

        <View style={s.group} accessibilityRole="list">
          <SectionHeader label={t.history} count={history.items.length} s={s} />
          {history.items.length === 0 ? <Text style={s.empty}>{t.noHistory}</Text> : null}
          {recordings.map((h) => {
            const sc = find(h.scenarioId);
            const cut = h.status === "interrupted";
            return (
              <Row
                key={h.id}
                s={s}
                onPress={() =>
                  router.push({
                    pathname: "/session/[id]",
                    params: { id: h.id, scenario: h.scenarioId, lang: h.language, replay: "1" },
                  })
                }
                leading={
                  <View style={s.recTile}>
                    <Ionicons name="play" size={11} color={theme.railText} />
                    {cut ? <View style={s.cutDot} accessibilityLabel={t.interrupted} /> : null}
                  </View>
                }
                title={sc?.title[language] ?? h.scenarioId}
                meta={`${when(h.createdAt)} · ${t.historyTurns(h.turns)}`}
                trailing={
                  h.status !== "live" ? (
                    <Pressable
                      onPress={() => void history.remove(h.id)}
                      accessibilityRole="button"
                      accessibilityLabel={t.deleteCall}
                      hitSlop={6}
                      style={({ hovered }: { hovered?: boolean }) => [
                        s.trash,
                        hovered && s.trashHover,
                      ]}
                    >
                      <Ionicons name="trash-outline" size={14} color={s.meta.color} />
                    </Pressable>
                  ) : null
                }
              />
            );
          })}
          {history.items.length > RECENT ? (
            <Pressable
              onPress={() => setAllRecordings((v) => !v)}
              accessibilityRole="button"
              style={({ hovered }: { hovered?: boolean }) => [s.more, hovered && s.rowHover]}
            >
              <Ionicons
                name={allRecordings ? "chevron-up" : "chevron-down"}
                size={14}
                color={s.meta.color}
              />
              <Text style={s.moreText}>
                {allRecordings ? t.showLess : t.showAll(history.items.length)}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <View style={s.bottom}>
        <View style={s.settings}>
          <NavRow
            icon="settings"
            label={t.settings.open}
            onPress={() => router.push("/settings")}
            s={s}
          />
        </View>
        <View style={s.langs} accessibilityRole="radiogroup" accessibilityLabel={t.language}>
          {(["es", "en"] as Language[]).map((l) => (
            <Pressable
              key={l}
              onPress={() => onLanguage(l)}
              accessibilityRole="radio"
              accessibilityLabel={l === "es" ? "Español" : "English"}
              accessibilityState={{ selected: language === l }}
              style={[s.lang, language === l && s.langOn]}
            >
              <Text style={[s.langText, language === l && s.langTextOn]}>{l.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * The room's mark: a monochrome glyph on a graphite tile, like a server icon, so the
 * list reads as one family in every theme instead of a row of competing colours.
 */
export function KindTile({ kind, size }: { kind: ScenarioKind; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: "#232327",
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.08)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons name={KIND_ICON[kind]} size={Math.round(size * 0.52)} color="#F4F4F5" />
    </View>
  );
}

type S = ReturnType<typeof styles>;

function SectionHeader({ label, count, s }: { label: string; count: number; s: S }) {
  return (
    <View style={s.groupHead}>
      <Text style={s.groupText}>{label}</Text>
      {count ? <Text style={s.count}>{count}</Text> : null}
    </View>
  );
}

function Row({
  leading,
  title,
  meta,
  trailing,
  active = false,
  onPress,
  s,
}: {
  leading: ReactNode;
  title: string;
  meta: string;
  trailing?: ReactNode;
  active?: boolean;
  onPress: () => void;
  s: S;
}) {
  return (
    <View style={[s.rowWrap, s.rowLine, active && s.rowActive]}>
      {active ? <View style={s.pill} /> : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={({ hovered }: { hovered?: boolean }) => [
          s.row,
          !!trailing && s.rowRoom,
          hovered && s.rowHover,
        ]}
      >
        {leading}
        <View style={s.rowText}>
          <Text style={[s.title, active && s.titleActive]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </Pressable>
      {/* outside the row's button: a button may not contain another one */}
      {trailing ? <View style={s.trailing}>{trailing}</View> : null}
    </View>
  );
}

function NavRow({
  icon,
  label,
  active = false,
  onPress,
  s,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
  s: S;
}) {
  return (
    <View style={s.rowWrap}>
      {active ? <View style={s.pill} /> : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={({ hovered }: { hovered?: boolean }) => [
          s.nav,
          hovered && s.rowHover,
          active && s.rowActive,
        ]}
      >
        <Ionicons name={icon} size={18} color={active ? "#FFFFFF" : s.meta.color} />
        <Text style={[s.title, active && s.titleActive]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    rail: { width: 288, backgroundColor: theme.rail },
    full: { width: "100%", flex: 1 },
    brand: {
      flexDirection: "row",
      gap: space.md,
      alignItems: "center",
      paddingHorizontal: space.lg,
      paddingVertical: space.lg,
      backgroundColor: theme.railPanel,
      borderBottomWidth: 1,
      borderBottomColor: "rgba(255,255,255,0.06)",
    },
    brandText: { flex: 1 },
    workspace: { color: "#FFFFFF", fontFamily: font.display, fontSize: type.lg },
    hint: { color: theme.railText, fontFamily: font.body, fontSize: type.xs, opacity: 0.85 },
    scroll: { flex: 1 },
    groups: { paddingHorizontal: space.sm, paddingVertical: space.md, gap: space.lg },
    group: { gap: 2 },
    groupHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: space.md,
      paddingBottom: 6,
    },
    groupText: {
      color: theme.railText,
      fontFamily: font.bodyBold,
      fontSize: type.xs,
      opacity: 0.7,
    },
    count: {
      color: theme.railText,
      fontFamily: font.bodyBold,
      fontSize: 11,
      opacity: 0.6,
      minWidth: 20,
      textAlign: "center",
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radius.pill,
      backgroundColor: "rgba(255,255,255,0.06)",
      overflow: "hidden",
    },
    more: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingVertical: 8,
      borderRadius: radius.md,
    },
    moreText: { color: theme.railText, fontFamily: font.bodyBold, fontSize: type.xs, opacity: 0.8 },
    rowWrap: { justifyContent: "center" },
    rowLine: { flexDirection: "row", alignItems: "center", borderRadius: radius.md },
    trailing: { position: "absolute", right: space.sm },
    rowRoom: { paddingRight: 36 },
    pill: {
      position: "absolute",
      left: -space.sm,
      width: 4,
      height: 24,
      borderTopRightRadius: 4,
      borderBottomRightRadius: 4,
      backgroundColor: "#FFFFFF",
    },
    row: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      paddingHorizontal: space.sm,
      paddingVertical: 6,
      borderRadius: radius.md,
    },
    nav: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      paddingHorizontal: space.md,
      paddingVertical: 10,
      borderRadius: radius.md,
    },
    rowHover: { backgroundColor: "rgba(255,255,255,0.05)" },
    rowActive: { backgroundColor: theme.railActive },
    rowText: { flex: 1, minWidth: 0 },
    title: { color: theme.railText, fontFamily: font.bodyBold, fontSize: type.sm },
    titleActive: { color: "#FFFFFF" },
    meta: { color: "#7E86AA", fontFamily: font.body, fontSize: 11 },
    empty: {
      color: theme.railText,
      fontFamily: font.body,
      fontSize: type.xs,
      opacity: 0.6,
      paddingHorizontal: space.md,
    },
    recTile: {
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      backgroundColor: "rgba(255,255,255,0.06)",
      alignItems: "center",
      justifyContent: "center",
    },
    trash: { padding: 5, borderRadius: radius.sm },
    trashHover: { backgroundColor: "rgba(255,255,255,0.08)" },
    cutDot: {
      position: "absolute",
      right: 0,
      bottom: 0,
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: "#F59E0B",
      borderWidth: 2,
      borderColor: theme.rail,
    },
    liveDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: studio.hangUp,
      boxShadow: `0 0 0 3px ${theme.railActive}`,
    },
    bottom: {
      flexDirection: "row",
      alignItems: "center",
      padding: space.sm,
      gap: space.sm,
      backgroundColor: theme.railPanel,
      borderTopWidth: 1,
      borderTopColor: "rgba(255,255,255,0.06)",
    },
    settings: { flex: 1 },
    langs: {
      flexDirection: "row",
      gap: 4,
      padding: 4,
      borderRadius: radius.md,
      backgroundColor: "rgba(255,255,255,0.05)",
    },
    lang: {
      alignItems: "center",
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: radius.sm,
    },
    langOn: { backgroundColor: theme.railActive },
    langText: { color: theme.railText, fontFamily: font.body, fontSize: type.sm },
    langTextOn: { color: "#FFFFFF", fontFamily: font.bodyBold },
  });
