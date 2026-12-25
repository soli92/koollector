import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { Loading } from "@/components/loading";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { isGuest } from "@/src/auth/storage";
import {
  createInvite,
  endShare,
  listShares,
  sharingError,
  type DeckShare,
} from "@/src/decks/sharing";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export default function ShareScreen() {
  const router = useRouter();
  const { session } = useAuth();
  if (!session) return null;
  if (!isGuest(session)) return <DeckShares />;
  return (
    <ThemedView style={[styles.screen, styles.content]}>
      <ThemedText>{t`Per condividere un mazzo serve un account: chi inviti lo legge online, sempre aggiornato.`}</ThemedText>
      <MainButton icon="login" label={t`Accedi`} onPress={() => router.replace("/login")} />
    </ThemedView>
  );
}

/** Inviti a un mazzo e persone che lo vedono. */
function DeckShares() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const { freshSession } = useAuth();
  const insets = useSafeAreaInsets();
  const { muted, error: errorColor } = useColors();
  const [shares, setShares] = useState<DeckShare[]>();
  const [link, setLink] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  const reload = useCallback(
    async () => setShares(await listShares(await freshSession(), id)),
    [freshSession, id]
  );
  const report = useCallback((e: unknown) => {
    console.warn("share", e);
    setError(sharingError(e));
  }, []);
  useEffect(() => {
    reload().catch(report);
  }, [reload, report]);

  // Se il pannello di condivisione non c'e' o si chiude, il link resta visibile qui sotto.
  const send = (url: string) =>
    Share.share({
      message: t`Guarda il mio mazzo «${name}» su Koollector. L’invito vale per una persona, per 7 giorni: ${url}`,
    }).catch((e) => console.warn("share", e));

  async function change(action: () => Promise<void>) {
    setIsBusy(true);
    setError(undefined);
    try {
      await action();
      await reload();
    } catch (e) {
      report(e);
    } finally {
      setIsBusy(false);
    }
  }

  const create = () =>
    change(async () => {
      const url = await createInvite(await freshSession(), id);
      setLink(url);
      void send(url);
    });

  const end = async (share: DeckShare) => {
    await endShare(await freshSession(), share.id);
    setLink(undefined);
  };
  const remove = (share: DeckShare) => {
    if (!share.accepted) return void change(() => end(share));
    Alert.alert(t`Togliere l’accesso?`, t`${nameOf(share)} non vedrà più «${name}».`, [
      { text: t`Annulla`, style: "cancel" },
      { text: t`Togli`, style: "destructive", onPress: () => void change(() => end(share)) },
    ]);
  };

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <ThemedText type="subtitle" accessibilityRole="header">
          {name}
        </ThemedText>
        <ThemedText>{t`Chi inviti vede la lista e la presentazione del mazzo, sempre aggiornate, ma non può cambiarle. Non vede la tua collezione. Vede il nome del tuo account, non l’email.`}</ThemedText>
        <ThemedText
          style={{
            color: muted,
          }}>{t`Ogni invito vale per una persona e scade dopo 7 giorni. Per aprirlo serve l’app.`}</ThemedText>
        <MainButton
          busy={isBusy}
          disabled={isBusy}
          icon="user-add"
          label={t`Crea un invito`}
          onPress={() => void create()}
        />
        {link && (
          <View>
            <ThemedText selectable style={{ color: muted }}>
              {link}
            </ThemedText>
            <View style={styles.action}>
              <TextButton
                icon="share-alt"
                label={t`Manda il link`}
                onPress={() => void send(link)}
              />
            </View>
          </View>
        )}
        {error && (
          <ThemedText accessibilityRole="alert" style={{ color: errorColor }}>
            {error}
          </ThemedText>
        )}

        {!shares && !error && <Loading inline label={t`Controllo chi lo vede…`} />}
        {shares && (
          <View>
            <ThemedText
              type="defaultSemiBold"
              accessibilityRole="header">{t`Chi lo vede`}</ThemedText>
            {shares.length === 0 && (
              <ThemedText style={{ color: muted }}>{t`Per ora nessuno.`}</ThemedText>
            )}
            {shares.map((share) => (
              <Row key={share.id} share={share} disabled={isBusy} onRemove={() => remove(share)} />
            ))}
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const nameOf = (share: DeckShare) => share.memberName ?? t`Un altro utente`;

function Row(props: { share: DeckShare; disabled: boolean; onRemove: () => void }) {
  const { share, disabled, onRemove } = props;
  const { muted, divider } = useColors();
  return (
    <View style={[styles.row, { borderColor: divider }]}>
      <View style={styles.grow}>
        <ThemedText>{share.accepted ? nameOf(share) : t`Invito in attesa`}</ThemedText>
        {!share.accepted && (
          <ThemedText
            style={{ color: muted }}>{t`Scade il ${shortDate(share.expiresAt)}`}</ThemedText>
        )}
      </View>
      <TextButton
        label={share.accepted ? t`Togli` : t`Annulla`}
        disabled={disabled}
        onPress={onRemove}
      />
    </View>
  );
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, width: "100%", maxWidth: 640 },
  action: { alignItems: "flex-start", marginLeft: -8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1 },
});
