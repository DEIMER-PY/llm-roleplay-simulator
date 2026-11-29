import Ionicons from "@expo/vector-icons/Ionicons";
import { type Language, LanguageSchema, type Speaker, USER } from "@sim/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  type FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useScenarios } from "../../api/useScenarios.ts";
import { Captions } from "../../call/Captions.tsx";
import { type Control, ControlBar } from "../../call/ControlBar.tsx";
import { Stage } from "../../call/Stage.tsx";
import { buildSeats } from "../../call/seats.ts";
import { Thread, type Who } from "../../call/Thread.tsx";
import { UI } from "../../i18n/ui.ts";
import { MetricsTable } from "../../room/MetricsTable.tsx";
import type { RoomTurn } from "../../room/reducer.ts";
import { useSession } from "../../room/useSession.ts";
import { Sidebar } from "../../shell/Sidebar.tsx";
import { useLanguage } from "../../ui/LanguageContext.tsx";
import { font, radius, space, studio, type Theme, type, useTheme } from "../../ui/theme.ts";
import { useBreakpoint } from "../../ui/useBreakpoint.ts";
import { useDictation } from "../../voice/useDictation.ts";
import { stopSpeaking, useVoiceOut } from "../../voice/useVoiceOut.ts";

/** A running call: the table (stage) with its controls, and the conversation thread. */
export default function CallRoom() {
  const params = useLocalSearchParams<{
    id: string;
    scenario: string;
    lang: string;
    /** Opened from the recordings list: don't read the whole call aloud. */
    replay?: string;
  }>();
  const replay = params.replay === "1";
  const language: Language = LanguageSchema.catch("es").parse(params.lang);
  // The call speaks the language it was created in; the sidebar follows the UI setting.
  const t = UI[language];
  const ui = useLanguage();
  const theme = useTheme();
  const s = styles(theme);
  const insets = useSafeAreaInsets();
  const bp = useBreakpoint();
  const compact = bp === "compact";
  const { scenarios } = useScenarios();
  const scenario = scenarios?.find((x) => x.id === params.scenario);
  const { room, connection, actionError, say, raiseHand, end } = useSession(params.id);
  const [draft, setDraft] = useState("");
  const [voiceOn, setVoiceOn] = useState(!replay);
  const [boardOn, setBoardOn] = useState(true);
  const list = useRef<FlatList<RoomTurn>>(null);
  const elapsed = useElapsed(room.status !== "ended");

  useVoiceOut(voiceOn, room.turns, scenario, language);
  const dictation = useDictation(language, (text) => {
    if (room.status === "awaiting_user") void say(text);
    else setDraft(text);
  });

  const userRole = scenario?.userRole ?? "observer";
  const myTurn = room.status === "awaiting_user";
  const live = room.status === "running" || room.status === "awaiting_user";

  const you: Who = { name: t.you, caption: t.seatRole[userRole], color: theme.accent };
  const who = (id: Speaker): Who => {
    if (id === USER) return you;
    const p = scenario?.cast.find((x) => x.id === id);
    return p
      ? { name: p.name, caption: p.role[language], color: p.color }
      : { name: id, caption: "", color: studio.seatMuted };
  };

  function send() {
    const text = draft.trim();
    if (!text || !myTurn) return;
    stopSpeaking();
    setDraft("");
    void say(text);
  }

  function finish() {
    stopSpeaking();
    dictation.stop();
    void end();
  }

  // ---- what the table says ----
  const aiTurns = room.turns.filter((x) => x.speaker !== USER).length;
  const subtitle = scenario ? t.turnOf(aiTurns, scenario.rules.maxTurns) : undefined;
  const current = room.speaking
    ? room.turns.findLast((x) => x.speaker === room.speaking)
    : undefined;
  let tableTitle: string;
  if (room.status === "ended") tableTitle = t.tableEnded;
  else if (room.status === "reporting") tableTitle = t.tableReporting;
  else if (myTurn) tableTitle = t.tableYourTurn;
  else if (current?.intent) {
    const target = current.addressing;
    const tail =
      !target || current.intent === "yield_to_user"
        ? ""
        : target === USER
          ? ` ${t.toYou}`
          : ` ${`${t.to} ${who(target).name}`.trim()}`;
    tableTitle = `${who(current.speaker).name} ${t.intents[current.intent]}${tail}`;
  } else tableTitle = t.tableWaiting;

  // ---- controls ----
  const controls: Control[] = [];
  if (userRole !== "observer" && dictation.available) {
    controls.push({
      key: "mic",
      icon: dictation.listening ? "mic" : "mic-outline",
      label: dictation.listening ? t.controls.micOn : t.controls.mic,
      on: dictation.listening,
      disabled: !myTurn,
      onPress: () => {
        stopSpeaking();
        if (dictation.listening) dictation.stop();
        else void dictation.start();
      },
    });
  }
  if (userRole === "audience") {
    controls.push({
      key: "hand",
      icon: "hand-left-outline",
      label: room.handRaised ? t.controls.handOn : t.controls.hand,
      on: room.handRaised,
      disabled: room.handRaised || myTurn || !live,
      onPress: () => {
        stopSpeaking();
        void raiseHand();
      },
    });
  }
  controls.push({
    key: "voice",
    icon: voiceOn ? "volume-high-outline" : "volume-mute-outline",
    label: voiceOn ? t.controls.voice : t.controls.voiceOff,
    onPress: () => setVoiceOn((v) => !v),
  });
  if (scenario?.kind === "benchmark") {
    controls.push({
      key: "board",
      icon: "stats-chart-outline",
      label: t.controls.board,
      on: boardOn,
      onPress: () => setBoardOn((v) => !v),
    });
  }

  const placeholder =
    userRole === "observer"
      ? t.placeholderObserver
      : myTurn
        ? t.placeholderTurn
        : userRole === "audience" && !room.handRaised
          ? t.placeholderHand
          : t.placeholderWait;

  const header = (
    <View style={[s.callBar, compact && { paddingTop: insets.top + space.sm }]}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        accessibilityRole="button"
        accessibilityLabel={t.back}
        style={s.iconButton}
      >
        <Ionicons name="chevron-back" size={20} color={studio.seatText} />
      </Pressable>
      <View style={s.callTitleBox}>
        <Text style={s.callChannel}># {params.scenario}</Text>
        <Text style={s.callTitle} numberOfLines={1}>
          {scenario?.title[language] ?? "…"}
        </Text>
      </View>
      {compact ? (
        <View style={s.livePill}>
          <View style={[s.liveDot, !live && { backgroundColor: studio.seatMuted }]} />
          <Text style={s.liveText}>
            {live ? `${t.live} ${elapsed}` : replay ? t.replay : t.ended}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const stage = (
    <View style={[s.stageWrap, compact && s.stageWrapCompact]}>
      <Stage
        compact={compact}
        title={tableTitle}
        subtitle={subtitle}
        seats={scenario ? buildSeats(scenario, language, room, you) : []}
      >
        {!compact && current && current.state === "streaming" && current.text ? (
          <Captions name={who(current.speaker).name} color={studio.onAir} text={current.text} />
        ) : null}
        {scenario?.kind === "benchmark" && boardOn && !compact ? (
          <MetricsTable scenario={scenario} turns={room.turns} t={t} />
        ) : null}
        {connection !== "live" && room.status !== "ended" ? (
          <View style={s.banner}>
            <Text style={s.bannerText}>
              {connection === "error" ? t.disconnected : t.connecting}
            </Text>
          </View>
        ) : null}
      </Stage>
    </View>
  );

  const thread = (
    <Thread
      ref={list}
      title={t.thread}
      turns={room.turns}
      report={room.report}
      who={who}
      t={t}
      composer={
        userRole !== "observer" && live
          ? { value: draft, onChange: setDraft, onSend: send, enabled: myTurn, placeholder }
          : undefined
      }
    />
  );

  const controlBar = (
    <ControlBar
      compact={compact}
      controls={controls}
      status={{
        live,
        label: live ? t.live : replay ? t.replay : t.ended,
        elapsed: live ? elapsed : "",
      }}
      end={live ? { label: t.controls.end, onPress: finish } : undefined}
    />
  );

  const notice =
    dictation.listening || actionError ? (
      <Text style={[s.notice, actionError ? { color: theme.danger } : null]}>
        {actionError ?? `${t.listening} ${dictation.partial}`}
      </Text>
    ) : null;

  if (compact) {
    return (
      <KeyboardAvoidingView
        style={s.callPage}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {header}
        <View style={s.compactStage}>{stage}</View>
        {notice}
        {controlBar}
        {scenario?.kind === "benchmark" && boardOn ? (
          <View style={s.boardCompact}>
            <MetricsTable scenario={scenario} turns={room.turns} t={t} floating={false} />
          </View>
        ) : null}
        <View style={[s.threadCompact, { paddingBottom: insets.bottom }]}>{thread}</View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={[s.callPage, s.row]}>
      {bp === "wide" && scenarios ? (
        <Sidebar
          scenarios={scenarios}
          activeId={params.scenario}
          liveId={live ? params.scenario : undefined}
          onSelect={(x) => router.navigate({ pathname: "/", params: { channel: x.id } })}
          language={ui.language}
          onLanguage={ui.setLanguage}
          t={ui.t}
        />
      ) : null}
      <View style={s.callColumn}>
        {header}
        {stage}
        {notice}
        {controlBar}
      </View>
      <View style={[s.threadSide, bp === "medium" && { width: 340 }]}>{thread}</View>
    </View>
  );
}

/** mm:ss since the call opened; freezes when it ends. */
function useElapsed(running: boolean): string {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const sec = Math.max(0, Math.floor((now - start) / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    callPage: { flex: 1, backgroundColor: studio.ink },
    row: { flexDirection: "row" },
    callColumn: { flex: 1, backgroundColor: studio.ink },
    callBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    iconButton: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: studio.control,
      alignItems: "center",
      justifyContent: "center",
    },
    callTitleBox: { flex: 1 },
    callChannel: { color: studio.seatMuted, fontFamily: font.body, fontSize: type.xs },
    callTitle: { color: studio.seatText, fontFamily: font.display, fontSize: type.lg },
    livePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: studio.control,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: studio.hangUp },
    liveText: {
      color: studio.seatText,
      fontFamily: font.bodyBold,
      fontSize: type.xs,
      fontVariant: ["tabular-nums"],
    },
    stageWrap: { flex: 1, paddingHorizontal: space.lg },
    stageWrapCompact: { paddingHorizontal: space.sm },
    boardCompact: { paddingHorizontal: space.sm, paddingBottom: space.sm },
    compactStage: { height: "44%", minHeight: 250 },
    banner: {
      position: "absolute",
      top: space.md,
      left: space.md,
      backgroundColor: "rgba(8, 14, 24, 0.85)",
      paddingHorizontal: space.md,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    bannerText: { color: studio.seatText, fontFamily: font.body, fontSize: type.xs },
    notice: {
      color: studio.onAir,
      fontFamily: font.body,
      fontSize: type.sm,
      textAlign: "center",
      paddingTop: space.sm,
      backgroundColor: studio.ink,
    },
    threadSide: {
      width: 400,
      borderLeftWidth: 1,
      borderLeftColor: theme.border,
      backgroundColor: theme.surface,
    },
    threadCompact: {
      flex: 1,
      backgroundColor: theme.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      overflow: "hidden",
    },
  });
