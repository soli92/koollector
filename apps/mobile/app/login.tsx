import AntDesign from "@expo/vector-icons/AntDesign";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet } from "react-native";

import { TextButton } from "@/components/buttons";
import { Logo } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { signInWithGoogle } from "@/src/auth/google";
import { IS_GOOGLE_CONFIGURED, PRIVACY_URL } from "@/src/config";
import { t } from "@/src/i18n/t";

/** Accesso, oppure uso senza account. `forInvite`: per un mazzo condiviso l'account serve. */
export default function LoginScreen({ forInvite = false }: { forInvite?: boolean }) {
  const router = useRouter();
  const { session, signIn, continueAsGuest } = useAuth();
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
      setError(t`Accesso non riuscito. Controlla la connessione e riprova.`);
    } finally {
      setIsBusy(false);
    }
  }

  // Questa schermata resta aperta anche a chi usa l'app senza account: dopo la scelta si esce da qui.
  const [isGuestChosen, setIsGuestChosen] = useState(false);
  useEffect(() => {
    if (isGuestChosen && session) router.replace("/");
  }, [isGuestChosen, session, router]);

  async function onGuestPress() {
    setIsGuestChosen(true);
    try {
      await continueAsGuest();
    } catch (e) {
      console.warn("continueAsGuest", e);
      setIsGuestChosen(false);
      setError(t`Operazione non riuscita. Riprova.`);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <Logo />
      <ThemedText style={styles.intro}>
        {forInvite
          ? t`Per vedere un mazzo condiviso serve un account. Se è la prima volta, lo creiamo automaticamente.`
          : t`Con un account ritrovi collezione e mazzi su ogni dispositivo e puoi condividerli. Se è la prima volta, lo creiamo automaticamente.`}
      </ThemedText>

      <Pressable
        accessibilityLabel={t`Continua con Google`}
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
        <ThemedText style={styles.buttonText}>{t`Continua con Google`}</ThemedText>
      </Pressable>

      {!session && !forInvite && (
        <>
          <TextButton label={t`Continua senza account`} onPress={() => void onGuestPress()} />
          <ThemedText
            style={
              styles.message
            }>{t`Senza account carte e mazzi restano solo su questo dispositivo: se lo perdi o disinstalli l’app, si perdono. Puoi accedere anche dopo e portarli con te.`}</ThemedText>
        </>
      )}
      {session && forInvite && (
        <TextButton label={t`Non ora`} onPress={() => router.replace("/decks")} />
      )}

      {!IS_GOOGLE_CONFIGURED && (
        <ThemedText
          style={
            styles.message
          }>{t`Accesso con Google non configurato: manca il client ID (vedi README).`}</ThemedText>
      )}
      <TextButton
        label={t`Informativa sulla privacy`}
        onPress={() => void Linking.openURL(PRIVACY_URL)}
      />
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
