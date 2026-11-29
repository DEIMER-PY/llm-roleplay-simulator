import { type Language, LanguageSchema, USER } from "@sim/contracts";
import { Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useScenarios } from "../../api/useScenarios.ts";
import { MetricsTable } from "../../room/MetricsTable.tsx";
import type { RoomTurn } from "../../room/reducer.ts";
import { useSession } from "../../room/useSession.ts";
import { Avatar } from "../../ui/Avatar.tsx";
import { useLanguage } from "../../ui/LanguageContext.tsx";
import { Markdown } from "../../ui/Markdown.tsx";
import { radius, space, type Theme, useTheme } from "../../ui/theme.ts";
import { useDictation } from "../../voice/useDictation.ts";
import { stopSpeaking, useVoiceOut } from "../../voice/useVoiceOut.ts";

export default function SessionRoom() {
  const params = useLocalSearchParams<{ id: string; scenario: string; lang: string }>();
  const language: Language = LanguageSchema.catch("es").parse(params.lang);
  const theme = useTheme();
  const s = styles(theme);
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { scenarios } = useScenarios();
  const scenario = scenarios?.find((x) => x.id === params.scenario);
  const { room, connection, actionError, say, raiseHand, end } = useSession(params.id);
  const [draft, setDraft] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const list = useRef<FlatList<RoomTurn>>(null);

  useVoiceOut(voiceOn, room.turns, scenario, language);
  const dictation = useDictation(language, (text) => {
    if (room.status === "awaiting_user") void say(text);
    else setDraft(text);
  });

  const userRole = scenario?.userRole ?? "observer";
  const myTurn = room.status === "awaiting_user";
  const live = room.status === "running" || room.status === "awaiting_user";
  const nameOf = (id: string) =>
    id === USER ? t.you : (scenario?.cast.find((p) => p.id === id)?.name ?? id);
  const colorOf = (id: string) =>
    id === USER
      ? theme.userBubble
      : (scenario?.cast.find((p) => p.id === id)?.color ?? theme.muted);

  function send() {
    const text = draft.trim();
    if (!text) return;
    stopSpeaking();
    setDraft("");
    void say(text);
  }

  function finish() {
    stopSpeaking();
    dictation.stop();
    void end();
  }

  function hand() {
    stopSpeaking();
    void raiseHand();
  }

  const statusText =
    room.status === "ended"
      ? t.ended
      : room.status === "reporting"
        ? t.reporting
        : myTurn
          ? t.yourTurn
          : userRole === "observer"
            ? t.observing
            : room.handRaised
              ? t.handRaised
              : userRole === "audience"
                ? t.waitTurn
                : t.othersSpeaking;

  return (
    <KeyboardAvoidingView
      style={s.page}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={insets.top + 44}
    >
      <Stack.Screen
        options={{
          title: scenario?.title[language] ?? "…",
          headerRight: () => (
            <View style={s.headerActions}>
              {live ? (
                <Pressable
                  onPress={finish}
                  accessibilityRole="button"
                  accessibilityLabel={t.endSession}
                  style={s.endButton}
                >
                  <Text style={s.endButtonText}>{t.endSession}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setVoiceOn((v) => !v)}
                accessibilityRole="switch"
                accessibilityState={{ checked: voiceOn }}
                accessibilityLabel={voiceOn ? t.voiceOn : t.voiceOff}
                style={s.headerButton}
              >
                <Text style={s.headerButtonText}>{voiceOn ? "🔊" : "🔇"}</Text>
              </Pressable>
            </View>
          ),
        }}
      />

      <ScrollView
        horizontal
        style={s.stageScroll}
        contentContainerStyle={s.stage}
        showsHorizontalScrollIndicator={false}
      >
        {scenario?.cast.map((p) => (
          <Avatar
            key={p.id}
            name={p.name}
            color={p.color}
            caption={p.role[language]}
            active={room.speaking === p.id}
          />
        ))}
        {userRole !== "observer" ? (
          <Avatar
            name={t.you}
            color={theme.userBubble}
            active={myTurn}
            caption={t.roles[userRole]}
          />
        ) : null}
      </ScrollView>

      {scenario?.kind === "benchmark" ? (
        <MetricsTable scenario={scenario} turns={room.turns} t={t} />
      ) : null}

      {connection !== "live" && room.status !== "ended" ? (
        <Text style={s.banner}>{connection === "error" ? t.disconnected : t.connecting}</Text>
      ) : null}

      <FlatList
        ref={list}
        style={s.transcript}
        contentContainerStyle={s.transcriptContent}
        data={room.turns}
        keyExtractor={(turn) => turn.id}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        ListFooterComponent={
          room.report.state === "none" ? undefined : (
            <View style={s.report} accessibilityLabel={t.report}>
              <Text style={s.reportTitle}>📋 {t.report}</Text>
              <Markdown text={room.report.text + (room.report.state === "streaming" ? " ▍" : "")} />
              {room.report.state === "error" ? (
                <Text style={s.errorSmall}>{t.reportFailed}</Text>
              ) : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          const mine = item.speaker === USER;
          return (
            <View style={[s.bubbleRow, mine && s.bubbleRowMine]}>
              <View
                style={[
                  s.bubble,
                  mine
                    ? { backgroundColor: theme.userBubble }
                    : { borderLeftColor: colorOf(item.speaker), borderLeftWidth: 4 },
                ]}
              >
                <Text
                  style={[s.speaker, { color: mine ? theme.accentText : colorOf(item.speaker) }]}
                >
                  {nameOf(item.speaker)}
                  {item.addressing ? ` → ${nameOf(item.addressing)}` : ""}
                </Text>
                <Text style={[s.text, mine && { color: "#fff" }]}>
                  {item.text}
                  {item.state === "streaming" ? " ▍" : ""}
                </Text>
                {item.state === "error" ? <Text style={s.errorSmall}>{t.failedTurn}</Text> : null}
              </View>
            </View>
          );
        }}
      />

      <View style={[s.composer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <Text style={s.status} accessibilityLiveRegion="polite">
          {dictation.listening ? `${t.listening} ${dictation.partial}` : statusText}
        </Text>
        {actionError ? <Text style={s.errorSmall}>{actionError}</Text> : null}

        {userRole === "audience" && !myTurn && live ? (
          <Pressable
            style={[s.secondary, room.handRaised && s.secondaryOn]}
            onPress={hand}
            disabled={room.handRaised}
            accessibilityRole="button"
          >
            <Text style={s.secondaryText}>✋ {room.handRaised ? t.handRaised : t.raiseHand}</Text>
          </Pressable>
        ) : null}

        {userRole !== "observer" && live ? (
          <View style={s.inputRow}>
            <TextInput
              style={s.input}
              value={draft}
              onChangeText={setDraft}
              placeholder={t.placeholder}
              placeholderTextColor={theme.muted}
              editable={myTurn}
              multiline
              onSubmitEditing={send}
              accessibilityLabel={t.placeholder}
            />
            {dictation.available ? (
              <Pressable
                style={[s.iconButton, dictation.listening && { backgroundColor: theme.danger }]}
                onPress={() => {
                  stopSpeaking();
                  if (dictation.listening) dictation.stop();
                  else void dictation.start();
                }}
                disabled={!myTurn}
                accessibilityRole="button"
                accessibilityLabel={t.speak}
              >
                <Text style={s.iconText}>🎤</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={[s.iconButton, !(myTurn && draft.trim()) && { opacity: 0.4 }]}
              onPress={send}
              disabled={!(myTurn && draft.trim())}
              accessibilityRole="button"
              accessibilityLabel={t.send}
            >
              <Text style={s.iconText}>➤</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.bg },
    headerActions: { flexDirection: "row", alignItems: "center" },
    headerButton: { paddingHorizontal: space.md },
    endButton: {
      borderWidth: 1,
      borderColor: theme.danger,
      borderRadius: radius.pill,
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
    },
    endButtonText: { color: theme.danger, fontWeight: "600", fontSize: 13 },
    report: {
      marginTop: space.md,
      padding: space.lg,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.accent,
      gap: space.sm,
    },
    reportTitle: { color: theme.accent, fontWeight: "700", fontSize: 13 },
    headerButtonText: { fontSize: 20 },
    stageScroll: { flexGrow: 0, flexShrink: 0 },
    stage: {
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      backgroundColor: theme.surface,
      minWidth: "100%",
      justifyContent: "center",
    },
    banner: { textAlign: "center", color: theme.muted, padding: space.xs, fontSize: 12 },
    transcript: { flex: 1 },
    transcriptContent: {
      padding: space.lg,
      gap: space.md,
      maxWidth: 860,
      width: "100%",
      alignSelf: "center",
    },
    bubbleRow: { flexDirection: "row" },
    bubbleRowMine: { justifyContent: "flex-end" },
    bubble: {
      maxWidth: "86%",
      backgroundColor: theme.surface,
      borderRadius: radius.md,
      padding: space.md,
      gap: 2,
    },
    speaker: { fontWeight: "700", fontSize: 12 },
    text: { color: theme.text, fontSize: 15, lineHeight: 21 },
    errorSmall: { color: theme.danger, fontSize: 12 },
    composer: {
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.surface,
      paddingHorizontal: space.lg,
      paddingTop: space.sm,
      gap: space.sm,
    },
    status: { color: theme.muted, fontSize: 13, textAlign: "center" },
    inputRow: { flexDirection: "row", alignItems: "flex-end", gap: space.sm },
    input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      color: theme.text,
      backgroundColor: theme.bg,
      fontSize: 15,
    },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: theme.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    iconText: { fontSize: 18, color: theme.accentText },
    secondary: {
      alignSelf: "center",
      borderWidth: 1,
      borderColor: theme.accent,
      borderRadius: radius.pill,
      paddingHorizontal: space.xl,
      paddingVertical: space.sm,
    },
    secondaryOn: { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
    secondaryText: { color: theme.text, fontWeight: "600" },
  });
