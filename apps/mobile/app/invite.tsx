import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { MainButton, TextButton } from "@/components/buttons";
import { Mark } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { downloadTexts } from "@/src/decks/texts";
import { acceptInvite, readInvite, sharingError, type DeckInvite } from "@/src/decks/sharing";
import { syncShared } from "@/src/sync/syncShared";
import { useColors } from "@/src/theme/ThemeContext";

import LoginScreen from "./login";

/** Si arriva dal link di un invito. Senza accesso lo chiede qui, cosi' l'invito non si perde. */
export default function InviteScreen() {
  const { session } = useAuth();
  const { token } = useLocalSearchParams<{ token?: string }>();
  if (!session) return <LoginScreen />;
  return <Invite key={token} token={token ?? ""} />;
}

function Invite({ token }: { token: string }) {
  const router = useRouter();
  const { error: errorColor } = useColors();
  const { freshSession } = useAuth();
  const [invite, setInvite] = useState<DeckInvite>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    freshSession()
      .then((session) => readInvite(session, token))
      .then(setInvite)
      .catch((e) => {
        console.warn("readInvite", e);
        setError(sharingError(e));
      });
  }, [freshSession, token]);

  async function accept() {
    setIsBusy(true);
    setError(undefined);
    try {
      const session = await freshSession();
      const id = await acceptInvite(session, token);
      downloadTexts(session.user.id, await syncShared(session));
      // Prima l'elenco: «indietro» dal mazzo deve portare li', non all'invito.
      router.replace("/decks");
      router.push({ pathname: "/deck", params: { id, shared: "1" } });
    } catch (e) {
      console.warn("acceptInvite", e);
      setError(sharingError(e));
      setIsBusy(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <Mark size={96} />
      {invite && (
        <>
          <ThemedText type="subtitle" accessibilityRole="header" style={styles.centered}>
            {invite.deckName}
          </ThemedText>
          <ThemedText style={styles.centered}>
            {invite.ownerName ?? "Un altro utente"} ti invita a vedere questo mazzo, in sola
            lettura. Se accetti, vedrà il nome del tuo account.
          </ThemedText>
          <View>
            <MainButton
              busy={isBusy}
              disabled={isBusy}
              icon="check"
              label="Accetta l’invito"
              onPress={() => void accept()}
            />
          </View>
        </>
      )}
      {!invite && !error && (
        <ThemedText accessibilityLiveRegion="polite">Apro l’invito…</ThemedText>
      )}
      {error && (
        <ThemedText accessibilityRole="alert" style={[styles.centered, { color: errorColor }]}>
          {error}
        </ThemedText>
      )}
      <TextButton
        label={invite ? "Non ora" : "Vai ai mazzi"}
        onPress={() => router.replace("/decks")}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  centered: { textAlign: "center", maxWidth: 400 },
});
