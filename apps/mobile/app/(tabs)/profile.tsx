import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Linking, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton, TextButton } from "@/components/buttons";
import { GuestData } from "@/components/guest-data";
import { Loading } from "@/components/loading";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { isGuest, type Session } from "@/src/auth/storage";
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
      Alert.alert(t`Account non eliminato`, t`Controlla la connessione e riprova.`);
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
        }}>{t`Carte e mazzi restano solo su questo dispositivo: se lo perdi o disinstalli l’app, si perdono. Con un account li ritrovi ovunque e puoi condividere i mazzi.`}</ThemedText>
      <View style={styles.main}>
        <MainButton icon="login" label={t`Accedi`} onPress={() => router.push("/login")} />
      </View>
    </Block>
  );
}

function Account({ user, onDelete }: { user: Session["user"]; onDelete: () => void }) {
  const { signOut } = useAuth();
  const colors = useColors();
  const sync = useSync();
  const { displayName, email } = user;
  const name = displayName || email || t`Il tuo account`;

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
      </Block>

      <GuestData userId={user.id} />

      <Block>
        <TextButton
          icon="logout"
          label={t`Esci`}
          onPress={() => void signOut().catch((e) => console.warn("signOut", e))}
        />
        <TextButton icon="delete" label={t`Elimina l’account`} onPress={askDelete} />
      </Block>
    </>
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
