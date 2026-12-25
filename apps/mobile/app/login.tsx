import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, StyleSheet } from "react-native";

import { TextButton } from "@/components/buttons";
import { GoogleButton } from "@/components/google-button";
import { Logo } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { IS_GOOGLE_CONFIGURED, PRIVACY_URL } from "@/src/config";
import { t } from "@/src/i18n/t";

/** Accesso, oppure uso senza account. `forInvite`: per un mazzo condiviso l'account serve. */
export default function LoginScreen({ forInvite = false }: { forInvite?: boolean }) {
  const router = useRouter();
  const { session, signIn, continueAsGuest } = useAuth();
  const [error, setError] = useState<string | null>(null);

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

      <GoogleButton
        onStart={() => setError(null)}
        onSession={signIn}
        onError={(e) => {
          console.warn("google sign-in", e);
          setError(t`Accesso non riuscito. Controlla la connessione e riprova.`);
        }}
      />

      {!session && !forInvite && (
        <>
          <TextButton label={t`Continua senza account`} onPress={() => void onGuestPress()} />
          <ThemedText
            style={
              styles.message
            }>{Platform.OS === "web" ? t`Senza account carte e mazzi restano solo in questo browser: si perdono se cancelli i dati di navigazione, e alcuni browser li cancellano da soli se non apri il sito per qualche giorno. Puoi accedere anche dopo e portarli con te.` : t`Senza account carte e mazzi restano solo su questo dispositivo: se lo perdi o disinstalli l’app, si perdono. Puoi accedere anche dopo e portarli con te.`}</ThemedText>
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
  message: { textAlign: "center", maxWidth: 320 },
});
