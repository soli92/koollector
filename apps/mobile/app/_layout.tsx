import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import React from "react";

import { ApolloProvider } from "@apollo/client/react";
import { apolloClient } from "@/src/graphql/client";
import { AuthProvider, useAuth } from "@/src/auth/AuthContext";
import { AppThemeProvider, useTheme } from "@/src/theme/ThemeContext";

export default function RootLayout() {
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
      <AuthProvider>
        <RootStack />
      </AuthProvider>
      <StatusBar style={isDark ? "light" : "dark"} />
    </ThemeProvider>
  );
}

function RootStack() {
  const { isLoading, session } = useAuth();
  if (isLoading) return null;

  return (
    <Stack>
      <Stack.Protected guard={session !== null}>
        <Stack.Screen name="index" options={{ headerShown: false, title: "La mia collezione" }} />
        <Stack.Screen
          name="import"
          options={{ title: "Importa carte", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen
          name="decks"
          options={{ title: "I miei mazzi", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen
          name="import-decks"
          options={{ title: "Importa mazzi", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen
          name="deck"
          options={{ title: "Mazzo", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen
          name="scan"
          options={{ title: "Scansiona carte", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen
          name="settings"
          options={{ title: "Impostazioni", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen name="card" options={{ headerBackButtonDisplayMode: "minimal" }} />
        <Stack.Screen name="editions" options={{ headerBackButtonDisplayMode: "minimal" }} />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
