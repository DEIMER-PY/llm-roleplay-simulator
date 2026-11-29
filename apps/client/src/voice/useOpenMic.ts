import type { Language } from "@sim/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { isEcho, words } from "./echo.ts";
import { DEFAULT_LOCALE } from "./options.ts";

type RecognitionModule = typeof import("expo-speech-recognition");

/**
 * expo-speech-recognition needs a development build on iOS/Android (it is not part of
 * Expo Go). Loading it lazily lets the app run anywhere; the mic is simply hidden when
 * the native module or the browser API is missing.
 */
function loadRecognition(): RecognitionModule | null {
  try {
    const mod = require("expo-speech-recognition") as RecognitionModule;
    return mod.ExpoSpeechRecognitionModule.isRecognitionAvailable() ? mod : null;
  } catch {
    return null;
  }
}

/** Words heard before the user counts as cutting in. */
const BARGE_IN_WORDS = 2;

/** "open": always listening, like an unmuted call. "hold": push-to-talk while a key is down. */
export type MicMode = "off" | "open" | "hold";

interface Options {
  language: Language;
  /** The sentence the speakers are reading now: heard words that match it are echo. */
  speaking: string;
  /** The user started talking over a persona. */
  onBargeIn: () => void;
  /** A finished utterance from the user. */
  onFinal: (text: string) => void;
}

/**
 * The call microphone. In open mode it keeps recognizing (restarting after each pause),
 * ignores the personas' own voices coming back through the speakers, and reports a
 * barge-in as soon as the user says a couple of words of their own.
 */
export function useOpenMic({ language, speaking, onBargeIn, onFinal }: Options) {
  const mod = useRef<RecognitionModule | null | undefined>(undefined);
  if (mod.current === undefined) mod.current = loadRecognition();
  const [mode, setModeState] = useState<MicMode>("off");
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [error, setError] = useState<string | null>(null);

  const modeRef = useRef<MicMode>("off");
  const latest = useRef({ speaking, onBargeIn, onFinal, language });
  latest.current = { speaking, onBargeIn, onFinal, language };
  const barged = useRef(false);
  const granted = useRef(false);

  const setMode = useCallback((m: MicMode) => {
    modeRef.current = m;
    setModeState(m);
  }, []);

  const begin = useCallback(() => {
    mod.current?.ExpoSpeechRecognitionModule.start({
      lang: DEFAULT_LOCALE[latest.current.language],
      interimResults: true,
      continuous: modeRef.current === "open",
    });
  }, []);

  useEffect(() => {
    const m = mod.current;
    if (!m) return;
    const rec = m.ExpoSpeechRecognitionModule;
    let restart: ReturnType<typeof setTimeout> | undefined;
    const subs = [
      rec.addListener("start", () => setListening(true)),
      rec.addListener("end", () => {
        setListening(false);
        setPartial("");
        barged.current = false;
        if (modeRef.current === "open") restart = setTimeout(begin, 250);
        else if (modeRef.current === "hold") setMode("off");
      }),
      rec.addListener("result", (e) => {
        const text = (e.results[0]?.transcript ?? "").trim();
        if (!text || isEcho(text, latest.current.speaking)) return;
        if (!e.isFinal) {
          setPartial(text);
          if (!barged.current && words(text).length >= BARGE_IN_WORDS) {
            barged.current = true;
            latest.current.onBargeIn();
          }
          return;
        }
        setPartial("");
        barged.current = false;
        latest.current.onFinal(text);
      }),
      rec.addListener("error", (e) => {
        // Silence just ends an open-mic round; "end" restarts it.
        if (e.error === "no-speech" || e.error === "aborted") return;
        setError(e.message || e.error);
        setMode("off");
      }),
    ];
    return () => {
      clearTimeout(restart);
      for (const s of subs) s.remove();
    };
  }, [begin, setMode]);

  const allow = useCallback(async () => {
    const m = mod.current;
    if (!m) return false;
    if (granted.current) return true;
    const perm = await m.ExpoSpeechRecognitionModule.requestPermissionsAsync();
    granted.current = perm.granted;
    if (!perm.granted) setError("permission");
    return perm.granted;
  }, []);

  /** Toggles the open microphone. */
  const toggle = useCallback(async () => {
    if (modeRef.current === "open") {
      setMode("off");
      mod.current?.ExpoSpeechRecognitionModule.stop();
      return;
    }
    setError(null);
    if (!(await allow())) return;
    setMode("open");
    if (!listening) begin();
  }, [allow, begin, listening, setMode]);

  /** Push-to-talk: listen while held (does nothing when the mic is already open). */
  const hold = useCallback(async () => {
    if (modeRef.current !== "off") return;
    setError(null);
    if (!(await allow())) return;
    setMode("hold");
    begin();
  }, [allow, begin, setMode]);

  const release = useCallback(() => {
    if (modeRef.current !== "hold") return;
    mod.current?.ExpoSpeechRecognitionModule.stop(); // the final result still arrives
  }, []);

  /** Stops listening for good (hang-up). */
  const off = useCallback(() => {
    setMode("off");
    mod.current?.ExpoSpeechRecognitionModule.abort();
  }, [setMode]);

  useEffect(() => off, [off]);

  return {
    available: mod.current !== null,
    mode,
    listening,
    partial,
    error,
    toggle,
    hold,
    release,
    off,
  };
}
