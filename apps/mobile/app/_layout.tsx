import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import { useColorScheme } from "@/hooks/use-color-scheme";
import React from "react";

import { ApolloProvider } from "@apollo/client/react";
import { apolloClient } from "@/src/graphql/client";
import { AuthProvider, useAuth } from "@/src/auth/AuthContext";

export default function RootLayout() {
  const colorScheme = useColorScheme();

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
        <Stack.Screen name="index" options={{ headerShown: false, title: "La mia collezione" }} />
        <Stack.Screen
          name="import"
          options={{ title: "Importa carte", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen
          name="scan"
          options={{ title: "Scansiona carte", headerBackButtonDisplayMode: "minimal" }}
        />
        <Stack.Screen name="editions" options={{ headerBackButtonDisplayMode: "minimal" }} />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
