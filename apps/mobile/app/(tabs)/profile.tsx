import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { GoogleButton } from "@/components/google-button";
import { GuestData } from "@/components/guest-data";
import { Loading } from "@/components/loading";
import { saveFile } from "@/components/save-file";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { SessionExpiredError, useAuth } from "@/src/auth/AuthContext";
import { ERASES_ON_SIGN_OUT } from "@/src/auth/departure";
import { isGuest, type Session } from "@/src/auth/storage";
import { listCards } from "@/src/collection/collection";
import { toCsv } from "@/src/collection/exportFile";
import { PRIVACY_URL } from "@/src/config";
import { syncLabel, useSync } from "@/src/sync/SyncContext";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export default function ProfileScreen() {
  const { session, deleteAccount } = useAuth();
  const insets = useSafeAreaInsets();
  const [isDeleting, setIsDeleting] = useState(false);
  if (!session) return null;

  async function confirmedDelete() {
    setIsDeleting(true);
    try {
      await deleteAccount();
    } catch (e) {
      console.warn("deleteAccount", e);
      setIsDeleting(false);
      Alert.alert(
        t`Account non eliminato`,
        e instanceof SessionExpiredError
          ? t`Accesso scaduto: rientra con Google, poi riprova.`
          : t`Controlla la connessione e riprova.`
      );
    }
  }

  if (isDeleting) {
    return (
      <ThemedView style={styles.screen}>
        <Loading label={t`Elimino l’account…`} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <ScreenTitle title={t`Profilo`} />
        {isGuest(session) ? (
          <Guest />
        ) : (
          <Account user={session.user} onDelete={() => void confirmedDelete()} />
        )}
        <ExportCards userId={session.user.id} />
        <Block>
          <TextButton
            icon="safety"
            label={t`Informativa sulla privacy`}
            onPress={() => void Linking.openURL(PRIVACY_URL)}
          />
        </Block>
      </ScrollView>
    </ThemedView>
  );
}

function Guest() {
  const router = useRouter();
  const { muted } = useColors();
  return (
    <Block title={t`Senza account`}>
      <ThemedText
        style={{
          color: muted,
        }}>
        {Platform.OS === "web"
          ? t`Carte e mazzi restano solo in questo browser: si perdono se cancelli i dati di navigazione, e alcuni browser li cancellano da soli se non apri il sito per qualche giorno. Con un account li ritrovi ovunque e puoi condividere i mazzi.`
          : t`Carte e mazzi restano solo su questo dispositivo: se lo perdi o disinstalli l’app, si perdono. Con un account li ritrovi ovunque e puoi condividere i mazzi.`}
      </ThemedText>
      <View style={styles.main}>
        <MainButton icon="login" label={t`Accedi`} onPress={() => router.push("/login")} />
      </View>
    </Block>
  );
}

function Account({ user, onDelete }: { user: Session["user"]; onDelete: () => void }) {
  const { signIn, signOut } = useAuth();
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string>();
  const colors = useColors();
  const sync = useSync();
  const { displayName, email } = user;
  const name = displayName || email || t`Il tuo account`;

  const leave = () =>
    signOut().catch((e) => {
      console.warn("signOut", e);
      setIsLeaving(false);
    });

  async function onSignOut() {
    setIsLeaving(true);
    // Dove l'uscita cancella l'archivio, prima si invia cio' che manca. Se non si sa, si avvisa.
    const left = ERASES_ON_SIGN_OUT ? await sync.flush().catch(() => 1) : 0;
    if (!left) return leave();
    Alert.alert(
      t`Uscire senza salvare online?`,
      t`Alcune modifiche potrebbero non essere arrivate online. Uscendo, i dati si cancellano da questo browser e quelle modifiche si perdono.`,
      [
        { text: t`Annulla`, style: "cancel", onPress: () => setIsLeaving(false) },
        { text: t`Esci`, style: "destructive", onPress: () => void leave() },
      ]
    );
  }

  /** Accesso scaduto: si rientra con lo stesso account, senza toccare l'archivio locale. */
  async function onReturn(next: Session) {
    if (next.user.id !== user.id) {
      setError(t`Hai scelto un altro account. Per usarlo, prima esci da questo.`);
      return;
    }
    await signIn(next);
    await sync.run();
  }

  const askDelete = () =>
    Alert.alert(
      t`Eliminare l’account?`,
      t`Collezione, mazzi e condivisioni spariranno per sempre, da qui e online. Non si può annullare.`,
      [
        { text: t`Annulla`, style: "cancel" },
        { text: t`Elimina tutto`, style: "destructive", onPress: onDelete },
      ]
    );

  return (
    <>
      <View style={styles.person}>
        <View accessible={false} style={[styles.initial, { backgroundColor: colors.primary }]}>
          <ThemedText type="subtitle" style={{ color: colors.onPrimary }}>
            {name[0].toUpperCase()}
          </ThemedText>
        </View>
        <View style={styles.grow}>
          <ThemedText type="defaultSemiBold">{name}</ThemedText>
          {!!email && email !== name && (
            <ThemedText style={{ color: colors.muted }}>{email}</ThemedText>
          )}
        </View>
      </View>

      <Block title={t`Sincronizzazione`}>
        <ThemedText accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
          {syncLabel(sync) || t`In attesa`}
        </ThemedText>
        <ThemedText
          style={{
            color: colors.muted,
          }}>{t`Collezione e mazzi si salvano online da soli e seguono il tuo account.`}</ThemedText>
        <TextButton
          icon="sync"
          label={t`Sincronizza ora`}
          disabled={sync.state === "running"}
          onPress={() => void sync.run()}
        />
        {sync.state === "expired" && (
          <GoogleButton
            onStart={() => setError(undefined)}
            onSession={onReturn}
            onError={(e) => {
              console.warn("google sign-in", e);
              setError(t`Accesso non riuscito. Controlla la connessione e riprova.`);
            }}
          />
        )}
        {error && (
          <ThemedText accessibilityRole="alert" style={{ color: colors.error }}>
            {error}
          </ThemedText>
        )}
      </Block>

      <GuestData userId={user.id} />

      <Block>
        <TextButton
          icon="logout"
          label={t`Esci`}
          disabled={isLeaving}
          onPress={() => void onSignOut()}
        />
        <TextButton icon="delete" label={t`Elimina l’account`} onPress={askDelete} />
      </Block>
    </>
  );
}

function ExportCards({ userId }: { userId: string }) {
  const { muted } = useColors();
  const [isBusy, setIsBusy] = useState(false);

  async function exportAll() {
    setIsBusy(true);
    try {
      const cards = await listCards(userId);
      if (!cards.length) {
        return Alert.alert(t`Nulla da esportare`, t`La collezione è ancora vuota.`);
      }
      const day = new Date().toLocaleDateString("sv"); // AAAA-MM-GG, nell'ora locale
      await saveFile(`koollector-${day}.csv`, toCsv(cards));
    } catch (e) {
      console.warn("export", e);
      Alert.alert(t`Esportazione non riuscita`, t`Riprova.`);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Block title={t`La tua collezione`}>
      <ThemedText
        style={{
          color: muted,
        }}>{t`Un file CSV con tutte le carte: una copia di sicurezza, che si può importare di nuovo o aprire con altre app.`}</ThemedText>
      <TextButton
        icon="export"
        label={t`Esporta la collezione`}
        disabled={isBusy}
        onPress={() => void exportAll()}
      />
    </Block>
  );
}

function Block({ title, children }: { title?: string; children: ReactNode }) {
  const { divider } = useColors();
  return (
    <View style={[styles.block, { borderColor: divider }]}>
      {title && (
        <ThemedText type="defaultSemiBold" accessibilityRole="header">
          {title}
        </ThemedText>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, width: "100%", maxWidth: 640 },
  grow: { flex: 1 },
  person: { flexDirection: "row", alignItems: "center", gap: 14 },
  initial: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  block: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    gap: 4,
    alignItems: "flex-start",
  },
  main: { paddingVertical: 8 },
});
