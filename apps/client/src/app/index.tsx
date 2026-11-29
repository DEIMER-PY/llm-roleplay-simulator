import Ionicons from "@expo/vector-icons/Ionicons";
import { type ScenarioDefinition, TOPIC_MAX } from "@sim/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../api/client.ts";
import { useScenarios } from "../api/useScenarios.ts";
import { Avatar } from "../avatar/Avatar.tsx";
import { avatarTraits } from "../avatar/traits.ts";
import { Stage } from "../call/Stage.tsx";
import { buildSeats } from "../call/seats.ts";
import { initialRoom } from "../room/reducer.ts";
import { MemoryPanel } from "../shell/MemoryPanel.tsx";
import { Sidebar } from "../shell/Sidebar.tsx";
import { useLanguage } from "../ui/LanguageContext.tsx";
import { font, radius, space, studio, type Theme, type, useTheme } from "../ui/theme.ts";
import { useBreakpoint } from "../ui/useBreakpoint.ts";

/** Workspace home: channels on the left, the selected channel's table and "join" on the right. */
export default function Lobby() {
  const theme = useTheme();
  const s = styles(theme);
  const insets = useSafeAreaInsets();
  const bp = useBreakpoint();
  const params = useLocalSearchParams<{ channel?: string }>();
  const { language, setLanguage, t } = useLanguage();
  const { scenarios, error } = useScenarios();
  const [selectedId, setSelectedId] = useState<string | null>(params.channel ?? null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [topic, setTopic] = useState("");

  const compact = bp === "compact";
  const selected =
    scenarios?.find((x) => x.id === selectedId) ?? (compact ? undefined : scenarios?.[0]);

  async function join(scenario: ScenarioDefinition) {
    setJoining(true);
    setJoinError(null);
    try {
      const { sessionId } = await api.session.create.mutate({
        scenarioId: scenario.id,
        language,
        topic: topic.trim() || undefined,
        voice: true, // calls open with audio on; the room tells the server if it is muted
      });
      router.push({
        pathname: "/session/[id]",
        params: { id: sessionId, scenario: scenario.id, lang: language },
      });
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : String(err));
    } finally {
      setJoining(false);
    }
  }

  if (!scenarios) {
    return (
      <View style={[s.center, { paddingTop: insets.top }]}>
        {error ? (
          <>
            <Ionicons name="cloud-offline-outline" size={32} color={theme.muted} />
            <Text style={s.message}>{t.serverDown}</Text>
          </>
        ) : (
          <>
            <ActivityIndicator color={theme.accent} />
            <Text style={s.message}>{t.loading}</Text>
          </>
        )}
      </View>
    );
  }

  const sidebar = (
    <Sidebar
      scenarios={scenarios}
      activeId={selected?.id}
      onSelect={(x) => {
        setSelectedId(x.id);
        setJoinError(null);
      }}
      language={language}
      onLanguage={setLanguage}
      t={t}
      full={compact}
    />
  );

  const needsTopic = !!selected?.topicRequired && !topic.trim();
  const canJoin = !joining && !needsTopic;

  if (compact && !selected) {
    return <View style={[s.page, { paddingTop: insets.top }]}>{sidebar}</View>;
  }

  return (
    <View style={[s.page, s.row, { paddingTop: compact ? insets.top : 0 }]}>
      {!compact ? sidebar : null}
      {selected ? (
        <ScrollView style={s.main} contentContainerStyle={s.mainContent}>
          <View style={s.channelBar}>
            {compact ? (
              <Pressable
                onPress={() => setSelectedId(null)}
                accessibilityRole="button"
                accessibilityLabel={t.back}
                style={s.backButton}
              >
                <Ionicons name="chevron-back" size={22} color={theme.text} />
              </Pressable>
            ) : null}
            <Text style={s.channelName}># {selected.id}</Text>
            <Text style={s.kind}>{t.kinds[selected.kind]}</Text>
          </View>

          <Text style={s.title}>{selected.title[language]}</Text>
          <Text style={s.premise}>{selected.premise[language]}</Text>

          <View style={[s.preview, { height: compact ? 300 : 380 }]}>
            <Stage
              compact={compact}
              seats={buildSeats(selected, language, initialRoom, {
                name: t.you,
                caption: t.seatRole[selected.userRole],
                color: theme.accent,
              })}
              title={t.seatRole[selected.userRole]}
            />
          </View>

          <View style={s.agenda}>
            <Text style={s.agendaLabel} nativeID="agenda-label">
              {t.agendaLobby}
            </Text>
            <TextInput
              value={topic}
              onChangeText={setTopic}
              maxLength={TOPIC_MAX}
              placeholder={t.agendaPlaceholder}
              placeholderTextColor={theme.muted}
              style={s.agendaInput}
              accessibilityLabelledBy="agenda-label"
              onSubmitEditing={() => canJoin && join(selected)}
            />
            <Text style={[s.agendaHint, needsTopic && { color: theme.accent }]}>
              {selected.topicRequired ? t.agendaRequired : t.agendaOptional}
            </Text>
          </View>

          <View style={s.joinRow}>
            <Pressable
              onPress={() => join(selected)}
              disabled={!canJoin}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canJoin }}
              style={({ pressed }) => [
                s.join,
                (pressed || joining) && { opacity: 0.85 },
                needsTopic && s.joinOff,
              ]}
            >
              <Ionicons name="videocam" size={20} color={theme.accentText} />
              <Text style={s.joinText}>{joining ? t.joining : t.join}</Text>
            </Pressable>
            {joinError ? <Text style={s.error}>{joinError}</Text> : null}
          </View>

          {selected.kind === "meeting" ? (
            <MemoryPanel key={selected.id} scenarioId={selected.id} t={t} />
          ) : null}

          <Text style={s.section}>{t.whoIsHere}</Text>
          <View style={s.cast}>
            {selected.cast.map((p) => (
              <View key={p.id} style={s.person}>
                <View style={[s.avatar, { backgroundColor: p.color }]}>
                  <Avatar
                    traits={avatarTraits(p)}
                    mood="neutral"
                    speaking={false}
                    lookX={0}
                    size={44}
                    reduced
                  />
                </View>
                <View style={s.personText}>
                  <Text style={s.personName}>{p.name}</Text>
                  <Text style={s.personRole} numberOfLines={2}>
                    {p.role[language]}
                  </Text>
                  <Text style={s.model} numberOfLines={1}>
                    {p.model.id}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.bg },
    row: { flexDirection: "row" },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: space.md,
      padding: space.xl,
      backgroundColor: theme.bg,
    },
    message: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.md,
      textAlign: "center",
      maxWidth: 420,
    },
    main: { flex: 1 },
    mainContent: {
      padding: space.xl,
      gap: space.md,
      maxWidth: 980,
      width: "100%",
      alignSelf: "center",
    },
    channelBar: { flexDirection: "row", alignItems: "center", gap: space.md },
    backButton: { marginLeft: -space.sm, padding: 4 },
    channelName: { color: theme.muted, fontFamily: font.bodyBold, fontSize: type.sm },
    kind: {
      color: theme.accent,
      fontFamily: font.bodyBold,
      fontSize: type.xs,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: space.sm,
      paddingVertical: 2,
      borderRadius: radius.sm,
      overflow: "hidden",
    },
    title: {
      color: theme.text,
      fontFamily: font.display,
      fontSize: type.xxl,
      lineHeight: 36,
      letterSpacing: -0.5,
    },
    premise: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.md,
      lineHeight: 24,
      maxWidth: 680,
    },
    preview: {
      marginTop: space.sm,
      borderRadius: radius.lg,
      backgroundColor: studio.wall,
      boxShadow: "0 16px 40px rgba(10, 18, 31, 0.25)",
    },
    joinRow: { flexDirection: "row", alignItems: "center", gap: space.md, flexWrap: "wrap" },
    join: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      backgroundColor: theme.accent,
      paddingHorizontal: space.xl,
      height: 48,
      borderRadius: radius.pill,
    },
    joinText: { color: theme.accentText, fontFamily: font.bodyBold, fontSize: type.md },
    error: { color: theme.danger, fontFamily: font.body, fontSize: type.sm },
    section: {
      color: theme.text,
      fontFamily: font.displaySemi,
      fontSize: type.lg,
      marginTop: space.lg,
    },
    cast: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
    person: {
      flexDirection: "row",
      gap: space.md,
      width: 290,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      overflow: "hidden",
    },
    agenda: { gap: space.xs, maxWidth: 680 },
    agendaLabel: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.sm },
    agendaInput: {
      height: 46,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      color: theme.text,
      backgroundColor: theme.surface,
      fontFamily: font.body,
      fontSize: type.md,
    },
    agendaHint: { color: theme.muted, fontFamily: font.body, fontSize: type.xs },
    joinOff: { opacity: 0.45 },
    personText: { flex: 1, gap: 1 },
    personName: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.md },
    personRole: { color: theme.muted, fontFamily: font.body, fontSize: type.sm },
    model: { color: theme.accent, fontFamily: font.body, fontSize: type.xs, marginTop: 2 },
  });
