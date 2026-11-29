import type { Language, ScenarioDefinition } from "@sim/contracts";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../api/client.ts";
import { useScenarios } from "../api/useScenarios.ts";
import { useLanguage } from "../ui/LanguageContext.tsx";
import { radius, space, type Theme, useTheme } from "../ui/theme.ts";

export default function ScenarioList() {
  const theme = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { scenarios, error } = useScenarios();
  const [creating, setCreating] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  async function enter(scenario: ScenarioDefinition) {
    setCreating(scenario.id);
    setCreateError(null);
    try {
      const { sessionId } = await api.session.create.mutate({ scenarioId: scenario.id, language });
      router.push({
        pathname: "/session/[id]",
        params: { id: sessionId, scenario: scenario.id, lang: language },
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(null);
    }
  }

  const s = styles(theme);
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Stack.Screen options={{ title: t.appTitle }} />
      <Text style={s.subtitle}>{t.subtitle}</Text>

      <View style={s.langRow} accessibilityRole="radiogroup" accessibilityLabel={t.language}>
        {(["es", "en"] as Language[]).map((l) => (
          <Pressable
            key={l}
            onPress={() => setLanguage(l)}
            accessibilityRole="radio"
            accessibilityState={{ selected: language === l }}
            style={[s.langChip, language === l && s.langChipOn]}
          >
            <Text style={[s.langText, language === l && s.langTextOn]}>
              {l === "es" ? "Español" : "English"}
            </Text>
          </Pressable>
        ))}
      </View>

      {error ? <Text style={s.error}>{t.serverDown}</Text> : null}
      {createError ? <Text style={s.error}>{createError}</Text> : null}
      {!scenarios && !error ? (
        <View style={s.center}>
          <ActivityIndicator color={theme.accent} />
          <Text style={s.muted}>{t.loading}</Text>
        </View>
      ) : null}

      {scenarios?.map((scenario) => (
        <View key={scenario.id} style={s.card}>
          <Text style={s.kind}>{t.kinds[scenario.kind]}</Text>
          <Text style={s.title}>{scenario.title[language]}</Text>
          <Text style={s.premise}>{scenario.premise[language]}</Text>
          <View style={s.castRow}>
            {scenario.cast.map((p) => (
              <View key={p.id} style={[s.castChip, { borderColor: p.color }]}>
                <View style={[s.dot, { backgroundColor: p.color }]} />
                <Text style={s.castText}>
                  {p.name} · {p.role[language]}
                </Text>
              </View>
            ))}
          </View>
          <View style={s.cardFooter}>
            <Text style={s.muted}>{t.roles[scenario.userRole]}</Text>
            <Pressable
              onPress={() => enter(scenario)}
              disabled={creating !== null}
              accessibilityRole="button"
              style={({ pressed }) => [s.button, pressed && { opacity: 0.8 }]}
            >
              <Text style={s.buttonText}>{creating === scenario.id ? t.starting : t.start}</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    page: { padding: space.lg, gap: space.lg, maxWidth: 860, width: "100%", alignSelf: "center" },
    subtitle: { color: theme.muted, fontSize: 15 },
    langRow: { flexDirection: "row", gap: space.sm },
    langChip: {
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    langChipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
    langText: { color: theme.text, fontWeight: "600" },
    langTextOn: { color: theme.accentText },
    center: { alignItems: "center", gap: space.sm, padding: space.xl },
    error: { color: theme.danger },
    card: {
      backgroundColor: theme.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.border,
      padding: space.lg,
      gap: space.sm,
    },
    kind: { color: theme.accent, fontWeight: "700", fontSize: 12, textTransform: "uppercase" },
    title: { color: theme.text, fontSize: 19, fontWeight: "700" },
    premise: { color: theme.muted, fontSize: 14, lineHeight: 20 },
    castRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.xs },
    castChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderWidth: 1,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    dot: { width: 8, height: 8, borderRadius: 4 },
    castText: { color: theme.text, fontSize: 12 },
    cardFooter: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: space.sm,
      gap: space.sm,
    },
    muted: { color: theme.muted, fontSize: 13, flexShrink: 1 },
    button: {
      backgroundColor: theme.accent,
      paddingHorizontal: space.xl,
      paddingVertical: space.sm + 2,
      borderRadius: radius.pill,
    },
    buttonText: { color: theme.accentText, fontWeight: "700" },
  });
