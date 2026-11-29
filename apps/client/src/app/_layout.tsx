import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { LanguageProvider } from "../ui/LanguageContext.tsx";
import { useTheme } from "../ui/theme.ts";

export default function RootLayout() {
  const theme = useTheme();
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.surface },
            headerTintColor: theme.text,
            contentStyle: { backgroundColor: theme.bg },
          }}
        />
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
