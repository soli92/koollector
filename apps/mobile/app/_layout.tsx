import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import { useColorScheme } from "@/hooks/use-color-scheme";
import React, { useEffect } from "react";
import { initDb } from "@/src/db/db";

import { ApolloProvider } from "@apollo/client/react";
import { apolloClient } from "@/src/graphql/client";
import { AuthProvider, useAuth } from "@/src/auth/AuthContext";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    void initDb().catch((e) => console.warn("initDb", e));
  }, []);

  return (
    <ApolloProvider client={apolloClient}>
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
        <AuthProvider>
          <RootStack />
        </AuthProvider>
        <StatusBar style="auto" />
      </ThemeProvider>
    </ApolloProvider>
  );
}

function RootStack() {
  const { isLoading, session } = useAuth();
  if (isLoading) return null;

  return (
    <Stack>
      <Stack.Protected guard={session !== null}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="modal"
          options={{ presentation: "modal", title: "Modal" }}
        />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
