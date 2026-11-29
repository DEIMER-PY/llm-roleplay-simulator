import Ionicons from "@expo/vector-icons/Ionicons";
import {
  GEMINI_TTS_MODELS,
  MOOD_STYLE,
  PROVIDER_PRESETS,
  type SpeechEngineId,
  type SpeechSettingsView,
} from "@sim/contracts";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, Text, TextInput, View } from "react-native";
import { api, apiBaseUrl } from "../api/client.ts";
import type { UiCopy } from "../i18n/ui.ts";
import { type Feedback, FeedbackNote, formStyles, message } from "../settings/form.tsx";
import { space, useTheme } from "../ui/theme.ts";
import { playInBrowser } from "../voice/gemini.ts";

type Model = (typeof GEMINI_TTS_MODELS)[number];
const KEY_URL = PROVIDER_PRESETS.find((p) => p.id === "gemini")?.keyUrl ?? "";

/** Settings > Voices: the device's voices or Gemini's, with its key and model. */
export function SpeechPanel({ t }: { t: UiCopy }) {
  const theme = useTheme();
  const s = formStyles(theme);
  const c = t.speech;
  const [saved, setSaved] = useState<SpeechSettingsView | null>(null);
  const [engine, setEngine] = useState<SpeechEngineId>("system");
  const [model, setModel] = useState<Model>(GEMINI_TTS_MODELS[0]);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "listen" | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    api.speech.get
      .query()
      .then((v) => {
        setSaved(v);
        setEngine(v.engine);
        setModel(v.model);
      })
      .catch((err: unknown) => setFeedback({ kind: "error", text: message(err) }));
  }, []);

  const gemini = engine === "gemini";
  const shared = saved?.ready && !saved.hasKey;

  async function store(): Promise<SpeechSettingsView> {
    const view = await api.speech.update.mutate({
      engine,
      model,
      ...(apiKey ? { apiKey: apiKey.trim() } : {}),
    });
    setSaved(view);
    setApiKey("");
    return view;
  }

  async function save() {
    setBusy("save");
    setFeedback(null);
    try {
      const view = await store();
      setFeedback(
        view.engine === "gemini" && !view.ready
          ? { kind: "error", text: c.needKey }
          : { kind: "ok", text: c.saved },
      );
    } catch (err) {
      setFeedback({ kind: "error", text: message(err) });
    } finally {
      setBusy(null);
    }
  }

  /** Saves, then speaks a sample line with a Gemini voice, so the key is proven end to end. */
  async function listen() {
    setBusy("listen");
    setFeedback(null);
    try {
      const view = await store();
      if (!view.ready) throw new Error(c.needKey);
      const res = await fetch(`${apiBaseUrl()}/tts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: c.sample, voice: "Sulafat", style: MOOD_STYLE.happy }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      await playInBrowser(await res.blob()).ended;
      setFeedback({ kind: "ok", text: c.sampleOk });
    } catch (err) {
      setFeedback({ kind: "error", text: message(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: space.md }}>
      <Text style={[s.title, s.sectionGap]}>{c.title}</Text>
      <Text style={s.intro}>{c.intro}</Text>

      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={c.title}>
        {(["system", "gemini"] as const).map((id) => (
          <Pressable
            key={id}
            onPress={() => {
              setEngine(id);
              setFeedback(null);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: engine === id }}
            style={[s.chip, engine === id && s.chipOn]}
          >
            <Text style={[s.chipText, engine === id && s.chipTextOn]}>{c.engines[id]}</Text>
          </Pressable>
        ))}
      </View>

      {gemini ? (
        <View style={s.card}>
          <Text style={s.hint}>{c.geminiNote}</Text>
          <Text style={s.label}>{c.model}</Text>
          <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={c.model}>
            {GEMINI_TTS_MODELS.map((id) => (
              <Pressable
                key={id}
                onPress={() => setModel(id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: model === id }}
                style={[s.chip, model === id && s.chipOn]}
              >
                <Text style={[s.chipText, model === id && s.chipTextOn]}>{c.models[id]}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.label}>{c.apiKey}</Text>
          <TextInput
            style={s.input}
            value={apiKey}
            onChangeText={setApiKey}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={saved?.hasKey ? saved.keyHint : "AIza…"}
            placeholderTextColor={theme.muted}
            accessibilityLabel={c.apiKey}
          />
          {saved?.hasKey ? <Text style={s.hint}>{c.keySaved(saved.keyHint)}</Text> : null}
          {shared ? <Text style={s.hint}>{c.sharedKey}</Text> : null}
          <Pressable onPress={() => void Linking.openURL(KEY_URL)} accessibilityRole="link">
            <Text style={s.link}>
              <Ionicons name="open-outline" size={14} /> {c.getKey}
            </Text>
          </Pressable>
          {Platform.OS === "web" ? (
            <Pressable
              onPress={listen}
              disabled={busy !== null}
              accessibilityRole="button"
              style={[s.secondary, busy !== null && s.dim]}
            >
              <Ionicons name="volume-high-outline" size={18} color={theme.accent} />
              <Text style={s.secondaryText}>{busy === "listen" ? c.listening : c.listen}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <Text style={s.note}>{c.systemNote}</Text>
      )}

      {feedback ? <FeedbackNote feedback={feedback} /> : null}

      <Pressable
        onPress={save}
        disabled={busy !== null}
        accessibilityRole="button"
        style={[s.primary, busy !== null && s.dim]}
      >
        <Text style={s.primaryText}>{busy === "save" ? c.saving : c.save}</Text>
      </Pressable>
    </View>
  );
}
