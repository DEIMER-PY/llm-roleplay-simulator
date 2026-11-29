import type { Language, ScenarioDefinition } from "@sim/contracts";
import * as Speech from "expo-speech";
import { useEffect, useRef } from "react";
import type { RoomTurn } from "../room/reducer.ts";
import { speechOptionsFor } from "./options.ts";

/**
 * Reads finished persona turns aloud, each with its persona's voice. The server already
 * serializes turns, and expo-speech queues utterances, so playback never overlaps.
 */
export function useVoiceOut(
  enabled: boolean,
  turns: readonly RoomTurn[],
  scenario: ScenarioDefinition | undefined,
  language: Language,
) {
  const spoken = useRef(new Set<string>());

  useEffect(() => {
    if (!scenario) return;
    for (const turn of turns) {
      if (turn.state !== "done" || spoken.current.has(turn.id)) continue;
      spoken.current.add(turn.id);
      const persona = scenario.cast.find((p) => p.id === turn.speaker);
      if (enabled && persona && turn.text.trim()) {
        Speech.speak(turn.text, speechOptionsFor(persona.voice, language));
      }
    }
  }, [enabled, turns, scenario, language]);

  useEffect(() => {
    if (!enabled) void Speech.stop();
  }, [enabled]);

  useEffect(() => () => void Speech.stop(), []);
}

export function stopSpeaking() {
  void Speech.stop();
}
