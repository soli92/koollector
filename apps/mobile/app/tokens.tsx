import { randomUUID } from "expo-crypto";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { Chip, TextButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { Loading } from "@/components/loading";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { TokenGroup } from "@/components/token-group";
import { useAuth } from "@/src/auth/AuthContext";
import type { Card } from "@/src/collection/collection";
import { findTokens, imageAt, searchCards, searchTokens } from "@/src/collection/scryfall";
import { searchLabel, useSearch } from "@/src/collection/useCardSearch";
import { savedDecks, type SavedDeck } from "@/src/decks/store";
import {
  addToken,
  changeGroup,
  isCopyToken,
  searchWords,
  splitGroup,
  untapAll,
  type Board,
  type Token,
} from "@/src/game/tokens";
import { deckTokens, loadBoard, saveBoard } from "@/src/game/tokenStore";
import { hasPanel, PANEL_WIDTH } from "@/src/layout/sizeClass";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export default function TokensScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [loaded, setLoaded] = useState<{ board: Board; decks: SavedDeck[] }>();
  useEffect(() => {
    if (!userId) return;
    Promise.all([loadBoard(userId), savedDecks(userId)])
      .then(([board, decks]) =>
        setLoaded({
          board,
          decks: decks.sort((a, b) => a.nome.localeCompare(b.nome, "it")),
        })
      )
      .catch((e) => console.warn("loadBoard", e));
  }, [userId]);
  if (!userId) return null;
  if (loaded) return <Tokens userId={userId} saved={loaded.board} decks={loaded.decks} />;
  return (
    <ThemedView style={styles.waiting}>
      <Loading />
    </ThemedView>
  );
}

type TokensProps = { userId: string; saved: Board; decks: SavedDeck[] };

function Tokens({ userId, saved, decks }: TokensProps) {
  const insets = useSafeAreaInsets();
  const { muted, divider } = useColors();
  /** Su schermi larghi il campo resta in vista mentre si scelgono i token. */
  const isSplit = hasPanel(useSizeClass());
  /** L'ultimo e' quello mostrato; gli altri servono ad annullare. */
  const [states, setStates] = useState([saved]);
  const [isCopying, setIsCopying] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const board = states[states.length - 1];
  const deck = decks.find((d) => d.id === board.deckId);

  useEffect(() => {
    saveBoard(userId, board).catch((e) => console.warn("saveBoard", e));
  }, [userId, board]);

  const change = (next: (board: Board) => Board) =>
    setStates((all) => [...all.slice(-100), next(all[all.length - 1])]);
  const add = (token: Token, isCopy = false) => {
    const id = randomUUID();
    change((b) => addToken(b, token, id, isCopy));
  };
  const inPlay = (token: Token) =>
    board.groups
      .filter((g) => !g.isCopy && g.token.oracleId === token.oracleId)
      .reduce((sum, g) => sum + g.count, 0);
  const chooseCopy = () => {
    setIsCopying(true);
    scroll.current?.scrollToEnd();
  };

  const field = (
    <>
      <Title text={t`In campo`} />
      {board.groups.length === 0 && (
        <ThemedText
          style={{
            color: muted,
          }}>{t`Nessun token in campo. Restano qui finché non inizi una nuova partita.`}</ThemedText>
      )}
      {(board.groups.length > 0 || states.length > 1) && (
        <View style={styles.options}>
          <TextButton
            icon="reload"
            label={t`Stappa tutto`}
            disabled={!board.groups.some((g) => g.tapped)}
            onPress={() => change(untapAll)}
          />
          <TextButton
            icon="undo"
            label={t`Annulla|modifica`}
            disabled={states.length < 2}
            onPress={() => setStates((all) => all.slice(0, -1))}
          />
        </View>
      )}
      <View style={styles.groups}>
        {board.groups.map((group) => (
          <TokenGroup
            key={group.id}
            group={group}
            onChange={(part) => change((b) => changeGroup(b, group.id, part))}
            onSplit={() => {
              const id = randomUUID();
              change((b) => splitGroup(b, group.id, id));
            }}
          />
        ))}
      </View>
    </>
  );
  const adding = (
    <>
      <Title text={t`Dal mazzo`} />
      {!deck && (
        <ThemedText style={{ color: muted }}>
          {decks.length
            ? t`Scegli un mazzo: vedrai i token e gli emblemi che le sue carte possono creare.`
            : t`Importa o componi un mazzo per vedere qui i suoi token.`}
        </ThemedText>
      )}
      <View style={styles.options}>
        {decks.map((d) => (
          <Chip
            key={d.id}
            label={d.nome}
            selected={d.id === deck?.id}
            onPress={() => change((b) => ({ ...b, deckId: d.id }))}
          />
        ))}
      </View>
      {deck && (
        <DeckTokens
          key={deck.id}
          userId={userId}
          deck={deck}
          inPlay={inPlay}
          onAdd={(token) => (isCopyToken(token) ? chooseCopy() : add(token))}
        />
      )}

      <Title text={t`Cerca un altro token`} />
      <View style={styles.options}>
        <Chip label={t`Un token`} selected={!isCopying} onPress={() => setIsCopying(false)} />
        <Chip
          label={t`Copia di una carta`}
          selected={isCopying}
          onPress={() => setIsCopying(true)}
        />
      </View>
      {isCopying ? (
        <CopySearch onAdd={(token) => add(token, true)} />
      ) : (
        <TokenSearch inPlay={inPlay} onAdd={add} />
      )}
    </>
  );
  const page = {
    keyboardShouldPersistTaps: "handled" as const,
    contentContainerStyle: [styles.content, { paddingBottom: insets.bottom + 32 }],
  };
  if (isSplit) {
    return (
      <ThemedView style={[styles.screen, styles.split]}>
        <ScrollView {...page} style={styles.screen}>
          {field}
        </ScrollView>
        <ScrollView {...page} ref={scroll} style={[styles.panel, { borderColor: divider }]}>
          {adding}
        </ScrollView>
      </ThemedView>
    );
  }
  return (
    <ThemedView style={styles.screen}>
      <ScrollView {...page} ref={scroll}>
        {field}
        {adding}
      </ScrollView>
    </ThemedView>
  );
}

function Title({ text }: { text: string }) {
  return (
    <ThemedText type="subtitle" accessibilityRole="header">
      {text}
    </ThemedText>
  );
}

type Adding = {
  inPlay: (token: Token) => number;
  onAdd: (token: Token) => void;
};

function DeckTokens(props: Adding & { userId: string; deck: SavedDeck }) {
  const { userId, deck, inPlay, onAdd } = props;
  const { muted } = useColors();
  const [tokens, setTokens] = useState<Token[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    deckTokens(userId, deck, controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return;
        setTokens(found);
        // Le immagini si scaricano subito: al tavolo la rete puo' mancare.
        const urls = found.flatMap((token) =>
          token.sides.flatMap(({ imageUrl }) => [
            imageAt(imageUrl, "small"),
            imageAt(imageUrl, "normal"),
          ])
        );
        Image.prefetch(
          urls.filter((url) => url !== null),
          "disk"
        ).catch(() => {});
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        console.warn("deckTokens", e);
        setFailed(true);
      });
    return () => controller.abort();
  }, [userId, deck, attempt]);

  if (failed) {
    return (
      <View style={styles.failed}>
        <ThemedText>{t`Token non scaricati. Controlla la connessione.`}</ThemedText>
        <TextButton
          icon="reload"
          label={t`Riprova`}
          onPress={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        />
      </View>
    );
  }
  if (!tokens) return <Loading inline label={t`Cerco i token del mazzo…`} />;
  if (!tokens.length) {
    return (
      <ThemedText
        style={{ color: muted }}>{t`Le carte di questo mazzo non creano token.`}</ThemedText>
    );
  }
  return tokens.map((token) => (
    <TokenRow key={token.oracleId} token={token} count={inPlay(token)} onAdd={onAdd} />
  ));
}

const byName = (text: string, signal: AbortSignal) => searchTokens(searchWords(text), signal);

function TokenSearch({ inPlay, onAdd }: Adding) {
  const [query, setQuery] = useState("");
  const { state, results } = useSearch(query, byName);
  return (
    <>
      <SearchField label={t`Nome del token`} value={query} onChange={setQuery} />
      <SearchState state={state} none={results.length === 0} />
      {results.map((token) => (
        <TokenRow key={token.oracleId} token={token} count={inPlay(token)} onAdd={onAdd} />
      ))}
    </>
  );
}

function CopySearch({ onAdd }: { onAdd: (token: Token) => void }) {
  const [query, setQuery] = useState("");
  const { state, results } = useSearch(query, searchCards);
  async function copy(card: Card) {
    try {
      const [token] = await findTokens([card.cardId]);
      if (!token) throw new Error("carta non trovata");
      onAdd(token);
      setQuery("");
    } catch (e) {
      console.warn("copy", e);
      Alert.alert(t`Token non aggiunto`, t`Controlla la connessione e riprova.`);
    }
  }
  return (
    <>
      <ThemedText>{t`Scegli la carta da copiare`}</ThemedText>
      <SearchField label={t`Nome della carta`} value={query} onChange={setQuery} />
      <SearchState state={state} none={false} />
      {state === "done" && results.length === 0 && <ThemedText>{searchLabel(state, 0)}</ThemedText>}
      {results.slice(0, 30).map((card) => (
        <Row
          key={card.oracleId}
          imageUrl={card.imageUrl}
          name={card.name}
          detail={card.printedName !== card.name ? (card.printedName ?? "") : ""}
          onAdd={() => void copy(card)}
        />
      ))}
    </>
  );
}

function SearchState(props: { state: Parameters<typeof searchLabel>[0]; none: boolean }) {
  if (props.state === "loading") return <Loading inline />;
  if (props.state === "failed") return <ThemedText>{searchLabel("failed", 0)}</ThemedText>;
  if (props.state !== "done" || !props.none) return null;
  return <ThemedText>{t`Nessun token trovato. Prova con il nome inglese.`}</ThemedText>;
}

function TokenRow(props: { token: Token; count: number; onAdd: (token: Token) => void }) {
  const { token, count, onAdd } = props;
  const [front] = token.sides;
  return (
    <Row
      imageUrl={front.imageUrl}
      name={token.sides.map((s) => s.name).join(" // ")}
      detail={[front.stats, front.typeLine].filter(Boolean).join(" · ")}
      note={count > 0 ? t`${count} in campo` : undefined}
      onAdd={() => onAdd(token)}
    />
  );
}

function Row(props: {
  imageUrl: string | null;
  name: string;
  detail: string;
  note?: string;
  onAdd: () => void;
}) {
  const { divider, muted } = useColors();
  return (
    <View style={[styles.row, { borderColor: divider }]}>
      <CardImage imageUrl={props.imageUrl} width={56} />
      <View style={styles.screen}>
        <ThemedText type="defaultSemiBold">{props.name}</ThemedText>
        {props.detail !== "" && (
          <ThemedText style={[styles.small, { color: muted }]}>{props.detail}</ThemedText>
        )}
        {props.note && <ThemedText style={styles.small}>{props.note}</ThemedText>}
      </View>
      <IconButton icon="plus" label={t`Metti in campo ${props.name}`} onPress={props.onAdd} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { gap: 14, padding: 16 },
  split: { flexDirection: "row" },
  panel: { flexGrow: 0, flexShrink: 0, flexBasis: PANEL_WIDTH, borderLeftWidth: 1 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  failed: { alignItems: "flex-start" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    paddingBottom: 10,
  },
  small: { fontSize: 14, lineHeight: 20 },
});
