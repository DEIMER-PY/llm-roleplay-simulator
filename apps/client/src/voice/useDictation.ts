import type { Language } from "@sim/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_LOCALE } from "./options.ts";

type RecognitionModule = typeof import("expo-speech-recognition");

/**
 * expo-speech-recognition needs a development build on iOS/Android (it is not part of
 * Expo Go). Loading it lazily lets the app run anywhere; dictation is simply hidden
 * when the native module or the browser API is missing.
 */
function loadRecognition(): RecognitionModule | null {
  try {
    const mod = require("expo-speech-recognition") as RecognitionModule;
    return mod.ExpoSpeechRecognitionModule.isRecognitionAvailable() ? mod : null;
  } catch {
    return null;
  }
}

export function useDictation(language: Language, onFinal: (text: string) => void) {
  const mod = useRef<RecognitionModule | null | undefined>(undefined);
  if (mod.current === undefined) mod.current = loadRecognition();
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;

  useEffect(() => {
    const m = mod.current;
    if (!m) return;
    const subs = [
      m.ExpoSpeechRecognitionModule.addListener("start", () => setListening(true)),
      m.ExpoSpeechRecognitionModule.addListener("end", () => setListening(false)),
      m.ExpoSpeechRecognitionModule.addListener("result", (e) => {
        const text = e.results[0]?.transcript ?? "";
        if (e.isFinal) {
          setPartial("");
          if (text.trim()) finalRef.current(text.trim());
        } else {
          setPartial(text);
        }
      }),
      m.ExpoSpeechRecognitionModule.addListener("error", (e) => {
        setListening(false);
        setError(e.message || e.error);
      }),
    ];
    return () => {
      for (const s of subs) s.remove();
    };
  }, []);

  const start = useCallback(async () => {
    const m = mod.current;
    if (!m) return;
    setError(null);
    const perm = await m.ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      setError("permission");
      return;
    }
    m.ExpoSpeechRecognitionModule.start({
      lang: DEFAULT_LOCALE[language],
      interimResults: true,
      continuous: false,
    });
  }, [language]);

  const stop = useCallback(() => mod.current?.ExpoSpeechRecognitionModule.stop(), []);

  return { available: mod.current !== null, listening, partial, error, start, stop };
}
