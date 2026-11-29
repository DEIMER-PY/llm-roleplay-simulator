import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useScenarios } from "../api/useScenarios.ts";
import { MemoryPanel } from "../shell/MemoryPanel.tsx";
import { KindTile, Sidebar } from "../shell/Sidebar.tsx";
import { useLanguage } from "../ui/LanguageContext.tsx";
import { font, radius, space, type Theme, type, useTheme } from "../ui/theme.ts";
import { useBreakpoint } from "../ui/useBreakpoint.ts";

/** Team memory, one meeting room at a time: what the next call of that room starts from. */
export default function MemoryPage() {
  const theme = useTheme();
  const s = styles(theme);
  const insets = useSafeAreaInsets();
  const compact = useBreakpoint() === "compact";
  const { language, setLanguage, t } = useLanguage();
  const { scenarios } = useScenarios();
  const params = useLocalSearchParams<{ scenario?: string }>();

  const rooms = scenarios?.filter((x) => x.kind === "meeting") ?? [];
  const selected = rooms.find((x) => x.id === params.scenario) ?? rooms[0];

  return (
    <View style={[s.page, s.row, { paddingTop: compact ? insets.top : 0 }]}>
      {!compact && scenarios ? (
        <Sidebar
          scenarios={scenarios}
          page="memory"
          onSelect={(x) => router.navigate({ pathname: "/", params: { channel: x.id } })}
          language={language}
          onLanguage={setLanguage}
          t={t}
        />
      ) : null}
      <ScrollView style={s.main} contentContainerStyle={s.content}>
        <View style={s.head}>
          {compact ? (
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              accessibilityRole="button"
              accessibilityLabel={t.back}
              style={s.back}
            >
              <Ionicons name="chevron-back" size={22} color={theme.text} />
            </Pressable>
          ) : null}
          <Text style={s.title}>{t.memory.title}</Text>
        </View>
        <Text style={s.hint}>{t.memory.pageHint}</Text>

        <View style={s.tabs} accessibilityRole="tablist">
          {rooms.map((room) => {
            const on = room.id === selected?.id;
            return (
              <Pressable
                key={room.id}
                onPress={() => router.setParams({ scenario: room.id })}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={({ hovered }: { hovered?: boolean }) => [
                  s.tab,
                  hovered && s.tabHover,
                  on && s.tabOn,
                ]}
              >
                <KindTile kind={room.kind} size={30} />
                <Text style={[s.tabText, on && s.tabTextOn]} numberOfLines={1}>
                  {room.title[language]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selected ? <MemoryPanel key={selected.id} scenarioId={selected.id} t={t} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.bg },
    row: { flexDirection: "row" },
    main: { flex: 1 },
    content: {
      padding: space.xl,
      gap: space.md,
      maxWidth: 900,
      width: "100%",
      alignSelf: "center",
    },
    head: { flexDirection: "row", alignItems: "center", gap: space.sm },
    back: { marginLeft: -space.sm, padding: 4 },
    title: {
      color: theme.text,
      fontFamily: font.display,
      fontSize: type.xxl,
      letterSpacing: -0.5,
    },
    hint: {
      color: theme.muted,
      fontFamily: font.body,
      fontSize: type.md,
      lineHeight: 24,
      maxWidth: 680,
    },
    tabs: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm },
    tab: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingLeft: 6,
      paddingRight: space.lg,
      paddingVertical: 6,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
      maxWidth: "100%",
    },
    tabHover: { borderColor: theme.accent },
    tabOn: { borderColor: theme.accent, backgroundColor: theme.surfaceAlt },
    tabText: { color: theme.muted, fontFamily: font.bodyBold, fontSize: type.sm, flexShrink: 1 },
    tabTextOn: { color: theme.text },
  });
