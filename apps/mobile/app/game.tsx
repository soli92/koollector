import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { IconButton } from "@/components/card";
import { GameCounters } from "@/components/game-counters";
import { GameSeat, type SeatTokens } from "@/components/game-seat";
import { Loading } from "@/components/loading";
import { useSections } from "@/components/navigation";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Turned } from "@/components/turned";
import { useAuth } from "@/src/auth/AuthContext";
import {
  after,
  changeLife,
  finish,
  ME,
  revOf,
  tableRows,
  type Game,
  type Place,
} from "@/src/game/game";
import { currentGame, listGames } from "@/src/game/store";
import { summaryOf, type Board } from "@/src/game/tokens";
import { loadBoard } from "@/src/game/tokenStore";
import { dropGame, keepGame, onWatchGames } from "@/src/game/watch";
import { HAS_MOUSE } from "@/src/layout/pointer";
import { t } from "@/src/i18n/t";

export default function GameScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const router = useRouter();
  const [game, setGame] = useState<Game | null>();
  useEffect(() => {
    if (!userId) return;
    currentGame(userId)
      .then((found) => setGame(found ?? null))
      .catch((e) => {
        console.warn("currentGame", e);
        setGame(null);
      });
  }, [userId]);

  if (!userId) return null;
  if (game) return <Playing userId={userId} saved={game} />;
  return (
    <ThemedView style={styles.waiting}>
      <Stack.Screen options={{ title: t`Partita` }} />
      {game === undefined ? (
        <Loading />
      ) : (
        <>
          <ThemedText>{t`Nessuna partita in corso.`}</ThemedText>
          <MainButton label={t`Nuova partita`} onPress={() => router.replace("/new-game")} />
        </>
      )}
    </ThemedView>
  );
}

function Playing({ userId, saved }: { userId: string; saved: Game }) {
  const router = useRouter();
  const { open } = useSections();
  const openTokens = () => router.push("/tokens");
  const insets = useSafeAreaInsets();
  /** L'ultima e' quella mostrata; le altre servono ad annullare. */
  const [states, setStates] = useState([saved]);
  const [isEnding, setIsEnding] = useState(false);
  const [opened, setOpened] = useState<Place>();
  const [board, setBoard] = useState<Board>();
  const game = states[states.length - 1];
  // Si rilegge tornando dalla schermata dei token.
  useFocusEffect(
    useCallback(() => {
      loadBoard(userId)
        .then(setBoard)
        .catch((e) => console.warn("loadBoard", e));
    }, [userId])
  );
  const tokens = board && board.groups.length > 0 && { ...summaryOf(board), onOpen: openTokens };

  useEffect(() => {
    keepGame(userId, game).catch((e) => console.warn("keepGame", e));
  }, [userId, game]);
  const leaving = useRef(() => {});
  useEffect(
    () =>
      onWatchGames(() => {
        listGames(userId)
          .then((games) => {
            const found = games.find((g) => g.id === saved.id);
            // Finita o eliminata dall'orologio.
            if (!found || found.endedAt) return leaving.current();
            setStates((all) =>
              revOf(found) > revOf(all[all.length - 1]) ? [...all.slice(-100), found] : all
            );
          })
          .catch((e) => console.warn("watch game", e));
      }),
    [userId, saved.id]
  );
  useEffect(() => {
    // Alcuni browser non lo permettono: si gioca lo stesso.
    activateKeepAwakeAsync().catch(() => {});
    return () => void deactivateKeepAwake().catch(() => {});
  }, []);

  const change = (next: (game: Game) => Game) =>
    setStates((all) => {
      const last = all[all.length - 1];
      const changed = next(last);
      return changed === last ? all : [...all.slice(-100), after(last, changed)];
    });
  const undo = () =>
    setStates((all) =>
      all.length < 2 ? all : [...all.slice(0, -2), after(all[all.length - 1], all[all.length - 2])]
    );
  const canUndo = states.length > 1;
  // Non «indietro»: dopo una ricarica della pagina porterebbe altrove.
  const leave = () => open("/play");
  useEffect(() => {
    leaving.current = leave;
  });

  async function close(action: () => Promise<void>) {
    try {
      await action();
      leave();
    } catch (e) {
      console.warn("close game", e);
      Alert.alert(t`Partita non salvata`, t`Riprova.`);
    }
  }

  const isTable = game.mode === "table";
  const edges = {
    paddingTop: insets.top + 4,
    paddingRight: insets.right + 4,
    paddingBottom: insets.bottom + 4,
    paddingLeft: insets.left + 4,
  };

  if (isEnding) {
    return (
      <ThemedView style={styles.screen}>
        <Stack.Screen options={{ title: t`Fine partita`, headerShown: false }} />
        <ScrollView
          contentContainerStyle={[
            styles.ending,
            { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
          ]}>
          <ThemedText type="title" accessibilityRole="header">{t`Chi ha vinto?`}</ThemedText>
          {game.players.map((player, i) => (
            <MainButton
              key={i}
              label={player.name}
              onPress={() => void close(() => keepGame(userId, after(game, finish(game, i))))}
            />
          ))}
          <TextButton
            label={t`Nessun vincitore`}
            onPress={() => void close(() => keepGame(userId, after(game, finish(game, null))))}
          />
          <TextButton
            icon="arrow-left"
            label={t`Torna alla partita`}
            onPress={() => setIsEnding(false)}
          />
          <TextButton
            icon="delete"
            label={t`Elimina la partita`}
            onPress={() =>
              Alert.alert(t`Eliminare la partita?`, t`Non resterà nello storico.`, [
                { text: t`Annulla`, style: "cancel" },
                {
                  text: t`Elimina`,
                  style: "destructive",
                  onPress: () => void close(() => dropGame(userId, game)),
                },
              ])
            }
          />
        </ScrollView>
      </ThemedView>
    );
  }

  if (!isTable) {
    return (
      <ThemedView style={styles.screen}>
        <Stack.Screen options={{ title: t`Partita`, headerShown: true }} />
        <ScrollView contentContainerStyle={[styles.solo, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.mine}>
            <Turned turn={0}>
              {(size) => (
                <GameSeat
                  game={game}
                  index={ME}
                  onLife={(by) => change((g) => changeLife(g, ME, by))}
                  tokens={tokens || undefined}
                  {...size}
                />
              )}
            </Turned>
          </View>
          <View style={styles.actions}>
            <TextButton
              icon="undo"
              label={t`Annulla|modifica`}
              disabled={!canUndo}
              onPress={undo}
            />
            <TextButton icon="appstore" label={t`I miei token`} onPress={openTokens} />
            <TextButton icon="flag" label={t`Fine partita`} onPress={() => setIsEnding(true)} />
          </View>
          <GameCounters game={game} index={ME} onChange={change} />
        </ScrollView>
      </ThemedView>
    );
  }

  if (opened) {
    return (
      <ThemedView style={[styles.screen, edges]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Turned turn={opened.turn}>
          {() => (
            <>
              <View style={styles.header}>
                <ThemedText
                  type="subtitle"
                  accessibilityRole="header"
                  numberOfLines={1}
                  style={styles.grow}>
                  {t`${game.players[opened.player].name}: ${game.players[opened.player].life} punti vita`}
                </ThemedText>
                <TextButton
                  icon="undo"
                  label={t`Annulla|modifica`}
                  disabled={!canUndo}
                  onPress={undo}
                />
                <TextButton icon="check" label={t`Fatto`} onPress={() => setOpened(undefined)} />
              </View>
              <ScrollView style={styles.screen} contentContainerStyle={styles.counters}>
                <GameCounters game={game} index={opened.player} onChange={change} />
              </ScrollView>
            </>
          )}
        </Turned>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={[styles.screen, edges]}>
      <Stack.Screen options={{ headerShown: false }} />
      <Table game={game} tokens={tokens || undefined} onChange={change} onOpen={setOpened}>
        <View style={styles.bar}>
          <IconButton icon="arrow-left" label={t`Esci: la partita resta salvata`} onPress={leave} />
          <IconButton
            icon="undo"
            label={t`Annulla l’ultima modifica`}
            disabled={!canUndo}
            onPress={undo}
          />
          <IconButton icon="appstore" label={t`I miei token`} onPress={openTokens} />
          <IconButton icon="flag" label={t`Fine partita`} onPress={() => setIsEnding(true)} />
        </View>
      </Table>
    </ThemedView>
  );
}

/** I riquadri di tutti; in mezzo, a portata di chiunque, la barra dei comandi. */
function Table(props: {
  game: Game;
  tokens: SeatTokens | undefined;
  onChange: (change: (game: Game) => Game) => void;
  onOpen: (place: Place) => void;
  children: React.ReactNode;
}) {
  const { game, onChange, onOpen } = props;
  const { width, height } = useWindowDimensions();
  const rows = tableRows(game.players.length, width > height, HAS_MOUSE);
  const row = (places: Place[]) => (
    <View key={places[0].player} style={styles.row}>
      {places.map((place) => (
        <Turned key={place.player} turn={place.turn}>
          {(size) => (
            <GameSeat
              game={game}
              index={place.player}
              onLife={(by) => onChange((g) => changeLife(g, place.player, by))}
              onOpen={() => onOpen(place)}
              tokens={place.player === ME ? props.tokens : undefined}
              {...size}
            />
          )}
        </Turned>
      ))}
    </View>
  );
  const half = Math.floor(rows.length / 2);
  return (
    <>
      {rows.slice(0, half).map(row)}
      {props.children}
      {rows.slice(half).map(row)}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  row: { flex: 1, flexDirection: "row", gap: 4, marginVertical: 2 },
  bar: { flexDirection: "row", justifyContent: "center", gap: 24 },
  solo: {
    gap: 16,
    padding: 16,
    width: "100%",
    maxWidth: 760,
  },
  mine: { height: 260 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  grow: { flex: 1 },
  counters: { padding: 16, width: "100%", maxWidth: 960 },
  ending: { alignItems: "flex-start", gap: 14, padding: 24 },
});
