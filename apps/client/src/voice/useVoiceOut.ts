import {
  type Language,
  type ScenarioDefinition,
  speakingBudgetMs,
  TTS_TEXT_MAX,
} from "@sim/contracts";
import * as Speech from "expo-speech";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { api, apiBaseUrl } from "../api/client.ts";
import type { RoomTurn } from "../room/reducer.ts";
import { createGeminiEngine, playInBrowser } from "./gemini.ts";
import { castVoices, type SystemVoice, speechOptionsFor } from "./options.ts";
import { type SpeechEngine, SpeechQueue, type Utterance } from "./queue.ts";
import { packSentences, splitSentences } from "./sentences.ts";

/**
 * expo-speech, guarded by a timeout: some platforms never report the end of an utterance
 * (no voice installed, tab in the background), and the queue must not stall on them.
 */
const expoEngine: SpeechEngine = {
  speak(text, options, done) {
    let fired = false;
    const finish = () => {
      if (fired) return;
      fired = true;
      clearTimeout(timer);
      done();
    };
    const timer = setTimeout(finish, speakingBudgetMs(text));
    const { gemini: _gemini, ...device } = options;
    Speech.speak(text, { ...device, onDone: finish, onStopped: finish, onError: finish });
  },
  stop() {
    void Speech.stop();
  },
};

/** Set from the server's speech settings: Gemini voices on and a key available. */
let geminiReady = false;

/**
 * On the web, personas speak with their Gemini voices when those are on (audio comes from
 * the server, which holds the key); the device voices cover everything else. Native apps
 * use the device voices only, for now.
 */
const engine: SpeechEngine =
  Platform.OS === "web"
    ? createGeminiEngine({
        fallback: expoEngine,
        enabled: () => geminiReady,
        fetchAudio: (body) =>
          fetch(`${apiBaseUrl()}/tts`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
        play: playInBrowser,
      })
    : expoEngine;

const queue = new SpeechQueue(engine);

/**
 * The installed voices. Browsers fill the list lazily (after their first request), so an
 * empty answer is retried a few times before settling for the platform default voice.
 */
function useSystemVoices(): readonly SystemVoice[] {
  const [voices, setVoices] = useState<readonly SystemVoice[]>([]);
  useEffect(() => {
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      Speech.getAvailableVoicesAsync()
        .then((list) => {
          if (!alive) return;
          if (list.length > 0) setVoices(list);
          else if (++tries < 5) timer = setTimeout(load, 500);
        })
        .catch(() => {});
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return voices;
}

/** Silences the call at once (the user cut in, muted or hung up). */
export function stopSpeaking(): void {
  queue.clear();
}

/**
 * Reads persona turns aloud sentence by sentence while they stream, each with its
 * persona's voice, and reports when a turn has been fully heard (`onTurnSpoken`), so the
 * server can pace the call like people taking turns. Returns what is being said now.
 */
export function useVoiceOut(
  enabled: boolean,
  turns: readonly RoomTurn[],
  scenario: ScenarioDefinition | undefined,
  language: Language,
  onTurnSpoken: (turnId: string) => void,
): Utterance | null {
  /** Characters of each turn already queued; -1 once the turn is fully handled. */
  const progress = useRef(new Map<string, number>());
  const spokenRef = useRef(onTurnSpoken);
  spokenRef.current = onTurnSpoken;
  const voices = useSystemVoices();
  useEffect(() => {
    let alive = true;
    api.speech.get
      .query()
      .then((s) => {
        if (alive) geminiReady = s.engine === "gemini" && s.ready;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const cast = useMemo(
    () => castVoices(scenario?.cast ?? [], voices, language),
    [scenario, voices, language],
  );

  useEffect(() => {
    if (!scenario) return;
    for (const turn of turns) {
      const persona = scenario.cast.find((p) => p.id === turn.speaker);
      const at = progress.current.get(turn.id) ?? 0;
      if (!persona || at < 0) continue;
      const streaming = turn.state === "streaming";
      if (!enabled) {
        // Muted: skip it, so unmuting never reads a backlog.
        progress.current.set(turn.id, streaming ? turn.text.length : -1);
        continue;
      }
      const options = speechOptionsFor(persona.voice, language, turn.mood, cast.get(persona.id));
      const say = (text: string) =>
        queue.push({ turnId: turn.id, speaker: turn.speaker, text, options });
      // Gemini voices: the free quota counts requests, so a turn is spoken in one request
      // once it is complete, instead of one per sentence while it streams.
      if (Platform.OS === "web" && geminiReady && options.gemini) {
        if (streaming) continue;
        for (const piece of packSentences(turn.text.slice(at), TTS_TEXT_MAX)) say(piece);
        progress.current.set(turn.id, -1);
        queue.finish(turn.id, () => spokenRef.current(turn.id));
        continue;
      }
      const { done, rest } = splitSentences(turn.text.slice(at));
      for (const sentence of done) say(sentence);
      if (streaming) {
        progress.current.set(turn.id, turn.text.length - rest.length);
        continue;
      }
      if (rest.trim()) say(rest.trim());
      progress.current.set(turn.id, -1);
      queue.finish(turn.id, () => spokenRef.current(turn.id));
    }
  }, [enabled, turns, scenario, language, cast]);

  useEffect(() => {
    if (!enabled) queue.clear();
  }, [enabled]);

  useEffect(() => () => queue.clear(), []);

  return useSyncExternalStore(
    queue.subscribe,
    () => queue.current,
    () => null,
  );
}
