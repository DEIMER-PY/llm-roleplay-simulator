import type { AppRouter } from "@sim/server";
import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from "@trpc/client";
import Constants from "expo-constants";
import { Platform } from "react-native";
import RNEventSource from "react-native-sse";

const API_PORT = 8787;

/**
 * Resolves the API base URL without manual setup: an explicit EXPO_PUBLIC_API_URL wins;
 * an exported web build is served by the server itself (desktop app, single executable),
 * so it uses its own origin; in development the page host or the Expo dev-server host
 * (same LAN, for phones) is used with the API port.
 */
export function apiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (!__DEV__) return window.location.origin;
    return `${window.location.protocol}//${window.location.hostname}:${API_PORT}`;
  }
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return `http://${host ?? "localhost"}:${API_PORT}`;
}

const url = `${apiBaseUrl()}/trpc`;

export const api = createTRPCClient<AppRouter>({
  links: [
    splitLink({
      condition: (op) => op.type === "subscription",
      true: httpSubscriptionLink({
        url,
        // React Native has no EventSource; the web build uses the browser's.
        ...(Platform.OS === "web"
          ? {}
          : { EventSource: RNEventSource as unknown as typeof EventSource }),
      }),
      false: httpBatchLink({ url }),
    }),
  ],
});
