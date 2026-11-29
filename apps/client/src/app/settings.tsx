import Ionicons from "@expo/vector-icons/Ionicons";
import {
  type LlmSettingsPatch,
  type LlmSettingsView,
  PROVIDER_PRESETS,
  type ProviderId,
} from "@sim/contracts";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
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
import { modelSlots, suggest } from "../settings/slots.ts";
import { AppearancePanel } from "../shell/AppearancePanel.tsx";
import { useLanguage } from "../ui/LanguageContext.tsx";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";

type Feedback = { kind: "ok" | "error"; text: string } | null;

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Provider settings: where the models come from, the user's own key, and model mapping. */
export default function Settings() {
  const theme = useTheme();
  const s = styles(theme);
  const insets = useSafeAreaInsets();
  const { t: ui } = useLanguage();
  const t = ui.settings;
  const { scenarios } = useScenarios();

  const [saved, setSaved] = useState<LlmSettingsView | null>(null);
  const [provider, setProvider] = useState<ProviderId>("mock");
  const [baseURL, setBaseURL] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [aliases, setAliases] = useState<Record<string, string>>({});
  const [models, setModels] = useState<string[]>([]);
  const [focused, setFocused] = useState<string | null>(null);
  const [busy, setBusy] = useState<"test" | "save" | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    api.settings.get
      .query()
      .then((v) => {
        setSaved(v);
        setProvider(v.provider);
        setBaseURL(v.baseURL);
        setAliases(v.aliases);
      })
      .catch((err: unknown) => setFeedback({ kind: "error", text: message(err) }));
  }, []);

  const preset = PROVIDER_PRESETS.find((p) => p.id === provider);
  const demo = provider === "mock";
  const slots = useMemo(
    () => modelSlots(scenarios ?? [], { director: t.director, reporter: t.reporter }),
    [scenarios, t.director, t.reporter],
  );

  function choose(id: ProviderId) {
    setProvider(id);
    setFeedback(null);
    setModels([]);
    const p = PROVIDER_PRESETS.find((x) => x.id === id);
    if (p && (p.baseURL || id === "custom")) setBaseURL(p.baseURL);
  }

  /** Only send the key when the user typed one, so the saved key is kept otherwise. */
  function patch(): LlmSettingsPatch {
    const cleaned = Object.fromEntries(
      Object.entries(aliases).filter(([, v]) => v.trim().length > 0),
    );
    return {
      provider,
      baseURL: demo ? "" : baseURL.trim(),
      aliases: cleaned,
      ...(apiKey ? { apiKey: apiKey.trim() } : {}),
    };
  }

  async function test() {
    setBusy("test");
    setFeedback(null);
    try {
      const list = await api.settings.models.mutate(patch());
      setModels(list);
      setFeedback({ kind: "ok", text: t.testOk(list.length) });
    } catch (err) {
      setFeedback({ kind: "error", text: message(err) });
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    setFeedback(null);
    try {
      const view = await api.settings.update.mutate(patch());
      setSaved(view);
      setApiKey("");
      setFeedback({ kind: "ok", text: t.saved });
    } catch (err) {
      setFeedback({ kind: "error", text: message(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[s.page, { paddingTop: insets.top }]}>
      <View style={s.bar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          accessibilityRole="button"
          accessibilityLabel={ui.back}
          style={s.back}
        >
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </Pressable>
        <Text style={s.barTitle}>{t.open}</Text>
      </View>

      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <AppearancePanel t={ui} />
        <Text style={[s.title, s.sectionGap]}>{t.title}</Text>
        <Text style={s.intro}>{t.intro}</Text>

        {!saved && !feedback ? <ActivityIndicator color={theme.accent} /> : null}

        <Text style={s.label}>{t.provider}</Text>
        <View style={s.chips} accessibilityRole="radiogroup">
          {PROVIDER_PRESETS.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => choose(p.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: provider === p.id }}
              style={[s.chip, provider === p.id && s.chipOn]}
            >
              <Text style={[s.chipText, provider === p.id && s.chipTextOn]}>{p.label}</Text>
            </Pressable>
          ))}
        </View>

        {demo ? (
          <Text style={s.note}>{t.demo}</Text>
        ) : (
          <View style={s.card}>
            <Text style={s.label}>{t.baseURL}</Text>
            <TextInput
              style={s.input}
              value={baseURL}
              onChangeText={setBaseURL}
              autoCapitalize="none"
              autoCorrect={false}
              inputMode="url"
              placeholder="https://…/v1"
              placeholderTextColor={theme.muted}
              accessibilityLabel={t.baseURL}
            />
            <Text style={s.label}>{t.apiKey}</Text>
            <TextInput
              style={s.input}
              value={apiKey}
              onChangeText={setApiKey}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={saved?.hasKey ? saved.keyHint : "sk-…"}
              placeholderTextColor={theme.muted}
              accessibilityLabel={t.apiKey}
            />
            {saved?.hasKey && saved.provider === provider ? (
              <Text style={s.hint}>{t.keySaved(saved.keyHint)}</Text>
            ) : null}
            {preset?.keyUrl ? (
              <Pressable
                onPress={() => void Linking.openURL(preset.keyUrl)}
                accessibilityRole="link"
              >
                <Text style={s.link}>
                  <Ionicons name="open-outline" size={14} /> {t.getKey}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={test}
              disabled={busy !== null}
              accessibilityRole="button"
              style={[s.secondary, busy !== null && s.dim]}
            >
              <Ionicons name="pulse-outline" size={18} color={theme.accent} />
              <Text style={s.secondaryText}>{busy === "test" ? t.testing : t.test}</Text>
            </Pressable>
          </View>
        )}

        {!demo ? (
          <>
            <Text style={s.section}>{t.models}</Text>
            <Text style={s.intro}>{t.modelsIntro}</Text>
            {slots.map((slot) => {
              const value = aliases[slot.id] ?? "";
              const hints = focused === slot.id ? suggest(models, value) : [];
              return (
                <View key={slot.id} style={s.slot}>
                  <View style={s.slotHead}>
                    <Text style={s.slotId}>{slot.id}</Text>
                    <Text style={s.slotUsers} numberOfLines={1}>
                      {slot.users.join(", ")}
                    </Text>
                  </View>
                  <TextInput
                    style={s.input}
                    value={value}
                    onChangeText={(v) => setAliases((a) => ({ ...a, [slot.id]: v }))}
                    onFocus={() => setFocused(slot.id)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder={slot.id}
                    placeholderTextColor={theme.muted}
                    accessibilityLabel={slot.id}
                  />
                  {hints.length ? (
                    <View style={s.chips}>
                      {hints.map((m) => (
                        <Pressable
                          key={m}
                          onPress={() => setAliases((a) => ({ ...a, [slot.id]: m }))}
                          style={s.suggestion}
                        >
                          <Text style={s.suggestionText}>{m}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}

        {feedback ? (
          <View style={[s.feedback, feedback.kind === "error" && s.feedbackError]}>
            <Ionicons
              name={feedback.kind === "ok" ? "checkmark-circle" : "alert-circle"}
              size={18}
              color={feedback.kind === "ok" ? theme.accent : theme.danger}
            />
            <Text style={s.feedbackText}>{feedback.text}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={save}
          disabled={busy !== null}
          accessibilityRole="button"
          style={[s.primary, busy !== null && s.dim]}
        >
          <Text style={s.primaryText}>{busy === "save" ? t.saving : t.save}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.bg },
    bar: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      backgroundColor: theme.surface,
    },
    back: { padding: 4, marginLeft: -space.sm },
    barTitle: { color: theme.text, fontFamily: font.displaySemi, fontSize: type.lg },
    content: {
      padding: space.xl,
      gap: space.md,
      maxWidth: 720,
      width: "100%",
      alignSelf: "center",
      paddingBottom: space.xxl * 2,
    },
    title: { color: theme.text, fontFamily: font.display, fontSize: type.xxl, lineHeight: 36 },
    sectionGap: { marginTop: space.xl },
    intro: { color: theme.muted, fontFamily: font.body, fontSize: type.md, lineHeight: 23 },
    label: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.sm, marginTop: space.sm },
    section: {
      color: theme.text,
      fontFamily: font.displaySemi,
      fontSize: type.xl,
      marginTop: space.xl,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    chip: {
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
    chipText: { color: theme.text, fontFamily: font.body, fontSize: type.sm },
    chipTextOn: { color: theme.accentText, fontFamily: font.bodyBold },
    note: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.sm,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: theme.surfaceAlt,
    },
    card: {
      gap: space.sm,
      padding: space.lg,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
    },
    input: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.sm,
      paddingHorizontal: space.md,
      color: theme.text,
      backgroundColor: theme.bg,
      fontFamily: font.body,
      fontSize: type.md,
    },
    hint: { color: theme.muted, fontFamily: font.body, fontSize: type.xs },
    link: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.sm },
    secondary: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: space.sm,
      marginTop: space.sm,
      paddingHorizontal: space.lg,
      height: 40,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.accent,
    },
    secondaryText: { color: theme.accent, fontFamily: font.bodyBold, fontSize: type.sm },
    slot: { gap: 6 },
    slotHead: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
    slotId: { color: theme.text, fontFamily: font.bodyBold, fontSize: type.sm },
    slotUsers: { color: theme.muted, fontFamily: font.body, fontSize: type.xs, flex: 1 },
    suggestion: {
      paddingHorizontal: space.md,
      paddingVertical: 4,
      borderRadius: radius.sm,
      backgroundColor: theme.surfaceAlt,
    },
    suggestionText: { color: theme.text, fontFamily: font.body, fontSize: type.xs },
    feedback: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: theme.surfaceAlt,
      marginTop: space.md,
    },
    feedbackError: { borderLeftWidth: 4, borderLeftColor: theme.danger },
    feedbackText: { color: theme.text, fontFamily: font.body, fontSize: type.sm, flex: 1 },
    primary: {
      alignSelf: "flex-start",
      marginTop: space.lg,
      paddingHorizontal: space.xxl,
      height: 48,
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: theme.accent,
    },
    primaryText: { color: theme.accentText, fontFamily: font.bodyBold, fontSize: type.md },
    dim: { opacity: 0.6 },
  });
