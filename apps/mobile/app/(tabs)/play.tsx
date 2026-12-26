import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { IconButton } from "@/components/card";
import { Loading } from "@/components/loading";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { ME, tally, type Game, type Tally } from "@/src/game/game";
import { listGames, removeGame } from "@/src/game/store";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
import { LANG, t } from "@/src/i18n/t";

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
    [userId],
  );
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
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
  const box = [
    styles.box,
    { backgroundColor: colors.container, borderRadius: radius },
  ];

  const startNew = () => {
    if (!current) return router.push("/new-game");
    Alert.alert(
      t`Iniziare una nuova partita?`,
      t`Quando la inizi, quella in corso viene eliminata. Per tenerla nello storico, riprendila e scegli «Fine partita».`,
      [
        { text: t`Annulla`, style: "cancel" },
        { text: t`Continua`, onPress: () => router.push("/new-game") },
      ],
    );
  };
  const askRemove = (game: Game) =>
    Alert.alert(t`Togliere la partita dallo storico?`, day(game.startedAt), [
      { text: t`Annulla`, style: "cancel" },
      {
        text: t`Togli`,
        style: "destructive",
        onPress: () => {
          removeGame(userId, game.id)
            .then(reload)
            .catch((e) => {
              console.warn("removeGame", e);
              Alert.alert(t`Partita non tolta`, t`Riprova.`);
            });
        },
      },
    ]);

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12 },
        ]}
      >
        <ScreenTitle title={t`Partita`} />
        {current && (
          <View style={box}>
            <ThemedText
              type="subtitle"
              accessibilityRole="header"
            >{t`Partita in corso`}</ThemedText>
            <ThemedText style={{ color: colors.muted }}>
              {current.players.map((p) => `${p.name} ${p.life}`).join(" · ")}
            </ThemedText>
            <MainButton
              icon="play-circle"
              label={t`Riprendi`}
              onPress={() => router.push("/game")}
            />
          </View>
        )}
        {!current && (
          <ThemedText
            style={{
              color: colors.muted,
            }}
          >{t`Segna punti vita, danni da comandante e segnalini: solo i tuoi, o quelli di tutto il tavolo.`}</ThemedText>
        )}
        <MainButton icon="plus" label={t`Nuova partita`} onPress={startNew} />
        <TextButton
          icon="appstore"
          label={t`I miei token`}
          onPress={() => router.push("/tokens")}
        />

        {played.length > 0 && (
          <>
            <ThemedText
              type="subtitle"
              accessibilityRole="header"
            >{t`Le tue vittorie`}</ThemedText>
            <View style={box}>
              <TallyRow name={t`Tutte le partite`} tally={total} />
              {decks.map((deck, i) => (
                <TallyRow key={i} name={deck.name} tally={deck} />
              ))}
            </View>
            <ThemedText
              type="subtitle"
              accessibilityRole="header"
            >{t`Storico`}</ThemedText>
            {played.map((game) => (
              <View
                key={game.id}
                style={[styles.game, { borderColor: colors.divider }]}
              >
                <View style={styles.grow}>
                  <ThemedText type="defaultSemiBold">
                    {resultOf(game)}
                  </ThemedText>
                  <ThemedText style={[styles.small, { color: colors.muted }]}>
                    {day(game.startedAt)}
                  </ThemedText>
                  <ThemedText style={styles.small}>
                    {game.players
                      .map((p) =>
                        p.deckName ? `${p.name} (${p.deckName})` : p.name,
                      )
                      .join(", ")}
                  </ThemedText>
                </View>
                <IconButton
                  icon="delete"
                  label={t`Togli la partita del ${day(game.startedAt)}`}
                  onPress={() => askRemove(game)}
                />
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function resultOf({ winner, players }: Game): string {
  if (winner === null) return t`Nessun vincitore`;
  return winner === ME ? t`Hai vinto` : t`Ha vinto ${players[winner].name}`;
}

function TallyRow({
  name,
  tally: { played, won },
}: {
  name: string;
  tally: Tally;
}) {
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
    maxWidth: 760,
    alignSelf: "center",
  },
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
