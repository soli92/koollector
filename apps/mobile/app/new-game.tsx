import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { Chip, MainButton } from "@/components/buttons";
import { Loading } from "@/components/loading";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { listDecks, type DeckSummary } from "@/src/decks/store";
import {
  LIVES,
  MAX_PLAYERS,
  ME,
  MIN_PLAYERS,
  newGame,
  type Game,
  type Seat,
} from "@/src/game/game";
import { listGames, removeGame, saveGame } from "@/src/game/store";
import { EMPTY_BOARD } from "@/src/game/tokens";
import { saveBoard } from "@/src/game/tokenStore";
import { HAS_MOUSE } from "@/src/layout/pointer";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);
const nameFor = (i: number) => (i === ME ? t`Io` : t`Giocatore ${i + 1}`);
const emptySeat = (): Seat => ({ name: "", deckId: null, deckName: "" });

type Setup = { mode: Game["mode"]; count: number; life: number; seats: Seat[] };

/** Si riparte dall'ultima partita: spesso il tavolo e' lo stesso. */
function setupFrom(last: Game | undefined): Setup {
  const seats = (last?.players ?? []).map(({ name, deckId, deckName }, i): Seat => ({
    name: name === nameFor(i) ? "" : name,
    deckId,
    deckName,
  }));
  return {
    mode: last?.mode ?? "table",
    count: last?.players.length ?? 4,
    life: LIVES[0],
    seats: Array.from({ length: MAX_PLAYERS }, (_, i) => seats[i] ?? emptySeat()),
  };
}

export default function NewGameScreen() {
  const { session } = useAuth();
  return session && <NewGame userId={session.user.id} />;
}

function NewGame({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { muted } = useColors();
  const [setup, setSetup] = useState<Setup>();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    Promise.all([listGames(userId), listDecks(userId)])
      .then(([games, found]) => {
        setDecks(found);
        setSetup(setupFrom(games[0]));
      })
      .catch((e) => {
        console.warn("new game", e);
        setSetup(setupFrom(undefined));
      });
  }, [userId]);

  if (!setup) {
    return (
      <ThemedView style={styles.waiting}>
        <Loading />
      </ThemedView>
    );
  }
  const { mode, count, life, seats } = setup;
  const set = (part: Partial<Setup>) => setSetup({ ...setup, ...part });
  const setSeat = (index: number, part: Partial<Seat>) =>
    set({ seats: seats.map((s, i) => (i === index ? { ...s, ...part } : s)) });

  async function start() {
    setIsStarting(true);
    try {
      const named = seats.slice(0, count).map((s, i) => ({
        ...s,
        name: s.name.trim() || nameFor(i),
        deckName: s.deckName.trim(),
      }));
      // Una sola partita in corso: chi arriva qui ha gia' confermato di lasciare l'altra.
      for (const game of await listGames(userId)) {
        if (!game.endedAt) await removeGame(userId, game.id);
      }
      await saveBoard(userId, { ...EMPTY_BOARD, deckId: named[ME].deckId });
      await saveGame(userId, newGame(randomUUID(), mode, life, named));
      router.replace("/game");
    } catch (e) {
      console.warn("start game", e);
      setIsStarting(false);
      Alert.alert(t`Partita non iniziata`, t`Riprova.`);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <Group title={t`Chi segna i punti`}>
          <Chip
            label={t`Tutto il tavolo`}
            selected={mode === "table"}
            onPress={() => set({ mode: "table" })}
          />
          <Chip
            label={t`Solo io`}
            selected={mode === "solo"}
            onPress={() => set({ mode: "solo" })}
          />
        </Group>
        <ThemedText style={{ color: muted }}>
          {mode === "table"
            ? HAS_MOUSE
              ? t`Un riquadro per ogni giocatore, tutti dritti. Su telefono e tablet sono girati verso chi gioca.`
              : t`Metti il dispositivo in mezzo: ogni riquadro è girato verso il suo giocatore.`
            : t`Vedi solo i tuoi punti. Gli altri servono per i danni da comandante e per lo storico.`}
        </ThemedText>
        <Group title={t`Giocatori`}>
          {COUNTS.map((n) => (
            <Chip
              key={n}
              label={String(n)}
              selected={count === n}
              onPress={() => set({ count: n })}
            />
          ))}
        </Group>
        <Group title={t`Punti vita iniziali`}>
          {LIVES.map((n) => (
            <Chip
              key={n}
              label={n === 40 ? t`40, Commander` : String(n)}
              selected={life === n}
              onPress={() => set({ life: n })}
            />
          ))}
        </Group>
        <View style={styles.seats}>
          {seats.slice(0, count).map((seat, i) => (
            <View key={i} style={styles.player}>
              <ThemedText type="defaultSemiBold" accessibilityRole="header">
                {nameFor(i)}
              </ThemedText>
              <Field
                label={t`Nome (facoltativo)`}
                owner={nameFor(i)}
                value={seat.name}
                onChange={(name) => setSeat(i, { name })}
              />
              {i === ME && decks.length > 0 ? (
                <>
                  <ThemedText style={{ color: muted }}>{t`Il tuo mazzo (facoltativo)`}</ThemedText>
                  <View style={styles.options}>
                    {decks.map((deck) => (
                      <Chip
                        key={deck.id}
                        label={deck.nome}
                        selected={seat.deckId === deck.id}
                        onPress={() =>
                          setSeat(
                            i,
                            seat.deckId === deck.id
                              ? { deckId: null, deckName: "" }
                              : { deckId: deck.id, deckName: deck.nome }
                          )
                        }
                      />
                    ))}
                  </View>
                </>
              ) : (
                <Field
                  label={t`Mazzo o comandante (facoltativo)`}
                  owner={nameFor(i)}
                  value={seat.deckName}
                  onChange={(deckName) => setSeat(i, { deckId: null, deckName })}
                />
              )}
            </View>
          ))}
        </View>
        <MainButton
          busy={isStarting}
          disabled={isStarting}
          icon="play-circle"
          label={t`Inizia`}
          onPress={() => void start()}
        />
      </ScrollView>
    </ThemedView>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.seat}>
      <ThemedText type="defaultSemiBold" accessibilityRole="header">
        {title}
      </ThemedText>
      <View style={styles.options}>{children}</View>
    </View>
  );
}

function Field(props: {
  label: string;
  owner: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { colors, body, radius } = useTheme();
  return (
    <TextInput
      accessibilityLabel={`${props.owner}: ${props.label}`}
      maxLength={60}
      onChangeText={props.onChange}
      placeholder={props.label}
      placeholderTextColor={colors.muted}
      style={[
        styles.field,
        {
          borderColor: colors.outline,
          borderRadius: radius,
          color: colors.text,
          fontFamily: body?.regular,
        },
      ]}
      value={props.value}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: {
    gap: 20,
    padding: 16,
    width: "100%",
    maxWidth: 1080,
  },
  seat: { gap: 8 },
  seats: { flexDirection: "row", flexWrap: "wrap", columnGap: 32, rowGap: 20 },
  player: { flexGrow: 1, flexBasis: 360, maxWidth: 508, gap: 8 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { borderWidth: 1, minHeight: 48, fontSize: 16, paddingHorizontal: 14 },
});
