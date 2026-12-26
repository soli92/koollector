import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { IconButton } from "@/components/card";
import { Loading } from "@/components/loading";
import { pickText } from "@/components/pick-text";
import { saveFile } from "@/components/save-file";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { ME, tally, type Game, type Tally } from "@/src/game/game";
import { readHistory, restoreHistory, toHistory } from "@/src/game/historyFile";
import { clearHistory, listGames } from "@/src/game/store";
import { dropGame, hasWatch, onWatchGames } from "@/src/game/watch";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
import { LANG, t } from "@/src/i18n/t";

const MAX_FILE_BYTES = 20_000_000;

export default function PlayScreen() {
  const { session } = useAuth();
  return session && <Play userId={session.user.id} />;
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(LANG, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

function Play({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, radius } = useTheme();
  const [games, setGames] = useState<Game[]>();
  const reload = useCallback(
    () =>
      listGames(userId)
        .then(setGames)
        .catch((e) => console.warn("listGames", e)),
    [userId]
  );
  useFocusEffect(
    useCallback(() => {
      void reload();
      return onWatchGames(() => void reload());
    }, [reload])
  );
  if (!games) {
    return (
      <ThemedView style={styles.waiting}>
        <Loading />
      </ThemedView>
    );
  }

  const current = games.find((g) => !g.endedAt);
  const played = games.filter((g) => g.endedAt);
  const { total, decks } = tally(played);
  const box = [styles.box, { backgroundColor: colors.container, borderRadius: radius }];

  const startNew = () => {
    if (!current) return router.push("/new-game");
    Alert.alert(
      t`Iniziare una nuova partita?`,
      t`Quando la inizi, quella in corso viene eliminata. Per tenerla nello storico, riprendila e scegli «Fine partita».`,
      [
        { text: t`Annulla`, style: "cancel" },
        { text: t`Continua`, onPress: () => router.push("/new-game") },
      ]
    );
  };
  async function keepHistory() {
    try {
      const today = new Date().toLocaleDateString("sv"); // AAAA-MM-GG, nell'ora locale
      await saveFile(`koollector-partite-${today}.json`, toHistory(played), "application/json");
    } catch (e) {
      console.warn("saveHistory", e);
      Alert.alert(t`Storico non salvato`, t`Riprova.`);
    }
  }

  async function bringBack() {
    const failed = (why: string) => Alert.alert(t`Storico non ripristinato`, why);
    try {
      const picked = await pickText(MAX_FILE_BYTES, () => {});
      if (!picked) return;
      const file = readHistory(picked.text ?? "");
      if (!file.ok) return failed(file.error);
      const added = await restoreHistory(userId, file.games);
      await reload();
      Alert.alert(
        t`Storico ripristinato`,
        added === 0
          ? t`Le partite del file c’erano già tutte.`
          : added === 1
            ? t`1 partita aggiunta.`
            : t`${added} partite aggiunte.`
      );
    } catch (e) {
      console.warn("restoreHistory", e);
      failed(t`Lettura del file non riuscita. Riprova.`);
    }
  }
  const restore = (
    <TextButton
      icon="import"
      label={t`Ripristina lo storico da un file`}
      onPress={() => void bringBack()}
    />
  );

  const askRemove = (title: string, detail: string, remove: () => Promise<void>) =>
    Alert.alert(title, detail, [
      { text: t`Annulla`, style: "cancel" },
      {
        text: t`Elimina`,
        style: "destructive",
        onPress: () => {
          remove()
            .then(reload)
            .catch((e) => {
              console.warn("removeGame", e);
              Alert.alert(t`Partita non eliminata`, t`Riprova.`);
            });
        },
      },
    ]);

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <ScreenTitle title={t`Partita`} />
        <View style={styles.columns}>
          <View style={styles.column}>
            {current && (
              <View style={box}>
                <ThemedText
                  type="subtitle"
                  accessibilityRole="header">{t`Partita in corso`}</ThemedText>
                <ThemedText style={{ color: colors.muted }}>
                  {current.players.map((p) => `${p.name} ${p.life}`).join(" · ")}
                </ThemedText>
                <MainButton
                  icon="play-circle"
                  label={t`Riprendi`}
                  onPress={() => router.push("/game")}
                />
                <TextButton
                  icon="delete"
                  label={t`Elimina la partita`}
                  onPress={() =>
                    askRemove(t`Eliminare la partita?`, t`Non resterà nello storico.`, () =>
                      dropGame(userId, current)
                    )
                  }
                />
              </View>
            )}
            {!current && (
              <ThemedText
                style={{
                  color: colors.muted,
                }}>{t`Segna punti vita, danni da comandante e segnalini: solo i tuoi, o quelli di tutto il tavolo.`}</ThemedText>
            )}
            <MainButton icon="plus" label={t`Nuova partita`} onPress={startNew} />
            {hasWatch() && (
              <ThemedText
                style={{
                  color: colors.muted,
                }}>{t`Orologio collegato: segui la stessa partita da qui e dal polso.`}</ThemedText>
            )}
            <TextButton
              icon="appstore"
              label={t`I miei token`}
              onPress={() => router.push("/tokens")}
            />
            {played.length === 0 && restore}
          </View>
          {played.length > 0 && (
            <View style={styles.column}>
              <ThemedText
                type="subtitle"
                accessibilityRole="header">{t`Le tue vittorie`}</ThemedText>
              <View style={box}>
                <TallyRow name={t`Tutte le partite`} tally={total} />
                {decks.map((deck, i) => (
                  <TallyRow key={i} name={deck.name} tally={deck} />
                ))}
              </View>
              <ThemedText type="subtitle" accessibilityRole="header">{t`Storico`}</ThemedText>
              {played.map((game) => (
                <View key={game.id} style={[styles.game, { borderColor: colors.divider }]}>
                  <View style={styles.grow}>
                    <ThemedText type="defaultSemiBold">{resultOf(game)}</ThemedText>
                    <ThemedText style={[styles.small, { color: colors.muted }]}>
                      {day(game.startedAt)}
                    </ThemedText>
                    <ThemedText style={styles.small}>
                      {game.players
                        .map((p) => (p.deckName ? `${p.name} (${p.deckName})` : p.name))
                        .join(", ")}
                    </ThemedText>
                  </View>
                  <IconButton
                    icon="delete"
                    label={t`Elimina la partita del ${day(game.startedAt)}`}
                    onPress={() =>
                      askRemove(t`Eliminare la partita dallo storico?`, day(game.startedAt), () =>
                        dropGame(userId, game)
                      )
                    }
                  />
                </View>
              ))}
              <ThemedText
                style={[
                  styles.small,
                  { color: colors.muted },
                ]}>{t`Lo storico resta solo su questo dispositivo. Salvalo in un file prima di disinstallare l’app o cambiare telefono.`}</ThemedText>
              <TextButton
                icon="export"
                label={t`Salva lo storico in un file`}
                onPress={() => void keepHistory()}
              />
              {restore}
              <TextButton
                icon="delete"
                label={t`Elimina tutto lo storico`}
                onPress={() =>
                  askRemove(
                    t`Eliminare tutto lo storico?`,
                    played.length === 1
                      ? t`Una partita e le tue vittorie spariranno da questo dispositivo.`
                      : t`${played.length} partite e le tue vittorie spariranno da questo dispositivo.`,
                    () => clearHistory(userId)
                  )
                }
              />
            </View>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

function resultOf({ winner, players }: Game): string {
  if (winner === null) return t`Nessun vincitore`;
  return winner === ME ? t`Hai vinto` : t`Ha vinto ${players[winner].name}`;
}

function TallyRow({ name, tally: { played, won } }: { name: string; tally: Tally }) {
  const { muted } = useColors();
  return (
    <View style={styles.tally}>
      <ThemedText style={styles.grow}>{name}</ThemedText>
      <ThemedText style={{ color: muted }}>{t`${won} su ${played}`}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: {
    alignItems: "stretch",
    gap: 14,
    padding: 16,
    width: "100%",
    maxWidth: 1080,
  },
  /** Su schermi larghi: a sinistra la partita, a destra lo storico. */
  columns: { flexDirection: "row", flexWrap: "wrap", columnGap: 48, rowGap: 14 },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 400, gap: 14 },
  box: { gap: 10, padding: 16 },
  game: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    paddingBottom: 12,
  },
  tally: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  grow: { flex: 1 },
  small: { fontSize: 14, lineHeight: 20 },
});
