import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import React, { useEffect } from "react";
import { Dimensions, Platform, StyleSheet, View } from "react-native";

import { ApolloProvider } from "@apollo/client/react";
import { apolloClient } from "@/src/graphql/client";
import { Loading } from "@/components/loading";
import { SideBar } from "@/components/navigation";
import { OnlyTab } from "@/components/only-tab";
import { ThemedView } from "@/components/themed-view";
import { AuthProvider, useAuth } from "@/src/auth/AuthContext";
import { isGuest } from "@/src/auth/storage";
import { followWatch } from "@/src/game/watch";
import { sizeClass } from "@/src/layout/sizeClass";
import { AppThemeProvider, useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Anche aprendo direttamente una carta o un mazzo, sotto ci sono le sezioni. */
export const unstable_settings = { anchor: "(tabs)" };

/** I telefoni restano in verticale; tablet e finestre seguono l'orientamento. */
function useUprightPhone() {
  useEffect(() => {
    const { width, height } = Dimensions.get("screen");
    if (Platform.OS === "web" || sizeClass(Math.min(width, height)) !== "compact") return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch((e) =>
      console.warn("orientation", e)
    );
  }, []);
}

export default function RootLayout() {
  useUprightPhone();
  return (
    <ApolloProvider client={apolloClient}>
      <AppThemeProvider>
        <Navigation />
      </AppThemeProvider>
    </ApolloProvider>
  );
}

function Navigation() {
  const { colors, heading, isDark } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;
  const navigation = {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.divider,
      notification: colors.error,
    },
    fonts: heading
      ? { ...base.fonts, medium: { fontFamily: heading.bold, fontWeight: "normal" as const } }
      : base.fonts,
  };
  return (
    <ThemeProvider value={navigation}>
      <OnlyTab>
        <AuthProvider>
          <RootStack />
        </AuthProvider>
      </OnlyTab>
      <StatusBar style={isDark ? "light" : "dark"} />
    </ThemeProvider>
  );
}

function RootStack() {
  const { isLoading, session } = useAuth();
  const userId = session?.user.id;
  useEffect(() => (userId ? followWatch(userId) : undefined), [userId]);
  if (isLoading) {
    return (
      <ThemedView style={styles.page}>
        <Loading />
      </ThemedView>
    );
  }

  return (
    <View style={styles.window}>
      {session && <SideBar />}
      <View style={styles.page}>
        <Stack>
          <Stack.Protected guard={session !== null}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Koollector" }} />
            <Stack.Screen
              name="add"
              options={{ title: t`Aggiungi carte`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="build"
              options={{ title: t`Componi il mazzo`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="import"
              options={{ title: t`Importa carte`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="import-decks"
              options={{ title: t`Importa mazzi`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="deck"
              options={{ title: t`Mazzo`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="share"
              options={{ title: t`Condividi il mazzo`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="access"
              options={{
                title: t`Accessi alla collezione`,
                headerBackButtonDisplayMode: "minimal",
              }}
            />
            <Stack.Screen name="history" options={{ headerBackButtonDisplayMode: "minimal" }} />
            <Stack.Screen
              name="scan"
              options={{ title: t`Scansiona carte`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="new-game"
              options={{ title: t`Nuova partita`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="game"
              options={{ title: t`Partita`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen
              name="tokens"
              options={{ title: t`I miei token`, headerBackButtonDisplayMode: "minimal" }}
            />
            <Stack.Screen name="card" options={{ headerBackButtonDisplayMode: "minimal" }} />
            <Stack.Screen name="editions" options={{ headerBackButtonDisplayMode: "minimal" }} />
          </Stack.Protected>
          <Stack.Protected guard={session === null || isGuest(session)}>
            <Stack.Screen
              name="login"
              options={{
                headerShown: session !== null,
                title: t`Accedi`,
                headerBackButtonDisplayMode: "minimal",
              }}
            />
          </Stack.Protected>
          {/* Il link dell'invito si apre anche prima dell'accesso. In fondo: la prima e' quella iniziale. */}
          <Stack.Screen name="invite" options={{ headerShown: false }} />
        </Stack>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, flexDirection: "row" },
  page: { flex: 1 },
});
