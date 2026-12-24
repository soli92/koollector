import AntDesign from "@expo/vector-icons/AntDesign";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";

import { Logo } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { signInWithGoogle } from "@/src/auth/google";
import { IS_GOOGLE_CONFIGURED } from "@/src/config";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disabled = isBusy || !IS_GOOGLE_CONFIGURED;

  async function onGooglePress() {
    setError(null);
    setIsBusy(true);
    try {
      const session = await signInWithGoogle();
      if (session) await signIn(session);
    } catch (e) {
      console.warn("google sign-in", e);
      setError("Accesso non riuscito. Controlla la connessione e riprova.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <Logo />
      <ThemedText style={styles.intro}>
        La tua collezione di carte, sempre con te. Se è la prima volta, creiamo il tuo account
        automaticamente.
      </ThemedText>

      <Pressable
        accessibilityLabel="Continua con Google"
        accessibilityRole="button"
        accessibilityState={{ disabled, busy: isBusy }}
        disabled={disabled}
        onPress={onGooglePress}
        style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}>
        {isBusy ? (
          <ActivityIndicator color="#1F1F1F" />
        ) : (
          <AntDesign name="google" size={20} color="#1F1F1F" />
        )}
        <ThemedText style={styles.buttonText}>Continua con Google</ThemedText>
      </Pressable>

      {!IS_GOOGLE_CONFIGURED && (
        <ThemedText style={styles.message}>
          Accesso con Google non configurato: manca il client ID (vedi README).
        </ThemedText>
      )}
      {error && (
        <ThemedText accessibilityRole="alert" style={styles.message}>
          {error}
        </ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 24 },
  intro: { textAlign: "center", maxWidth: 320 },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    minHeight: 48,
    minWidth: 260,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#747775",
    backgroundColor: "#FFFFFF",
  },
  buttonText: { color: "#1F1F1F", fontWeight: "600" },
  dimmed: { opacity: 0.6 },
  message: { textAlign: "center", maxWidth: 320 },
});
