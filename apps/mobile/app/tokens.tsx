import AntDesign from "@expo/vector-icons/AntDesign";
import { Image } from "expo-image";
import { Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { Chip, TextButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { Loading } from "@/components/loading";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { TokenField, TokenSummary } from "@/components/token-field";
import { Amounts, GroupSheet, StrengthenSheet } from "@/components/token-sheet";
import { useAuth } from "@/src/auth/AuthContext";
import type { Card } from "@/src/collection/collection";
import { findTokens, imageAt, searchCards, searchTokens } from "@/src/collection/scryfall";
import { searchLabel, useSearch } from "@/src/collection/useCardSearch";
import { savedDecks, type SavedDeck } from "@/src/decks/store";
import {
  addToken,
  attack,
  countOf,
  endTurn,
  isCopyToken,
  keyOf,
  mainUse,
  newTurn,
  removeTokens,
  searchWords,
  summaryOf,
  tapTokens,
  type Board,
  type Token,
} from "@/src/game/tokens";
import { deckTokens, loadBoard, saveBoard } from "@/src/game/tokenStore";
import { HAS_MOUSE } from "@/src/layout/pointer";
import { hasPanel, PANEL_WIDTH } from "@/src/layout/sizeClass";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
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

const AMOUNTS = [1, 2, 3, 5, 10];

function Tokens({ userId, saved, decks }: TokensProps) {
  const insets = useSafeAreaInsets();
  const { divider } = useColors();
  const { height } = useWindowDimensions();
  /** Su schermi larghi la ricerca resta accanto al campo. */
  const isSplit = hasPanel(useSizeClass());
  /** Telefono coricato: le parti fisse coprirebbero il campo, quindi scorre tutto insieme. */
  const isShort = height < 520;
  /** L'ultimo e' quello mostrato; gli altri servono ad annullare. */
  const [states, setStates] = useState([saved]);
  const [amount, setAmount] = useState(1);
  const [opened, setOpened] = useState<string>();
  const [isStrengthening, setIsStrengthening] = useState(false);
  const [searching, setSearching] = useState<"token" | "copy">();
  const [created, showCreated] = useCreated();
  const board = states[states.length - 1];
  const group = board.groups.find((g) => keyOf(g) === opened);
  const deck = decks.find((d) => d.id === board.deckId);
  const canUndo = states.length > 1;

  useEffect(() => {
    saveBoard(userId, board).catch((e) => console.warn("saveBoard", e));
  }, [userId, board]);

  const change = (next: (board: Board) => Board) =>
    setStates((all) => [...all.slice(-100), next(all[all.length - 1])]);
  const undo = () => setStates((all) => (all.length > 1 ? all.slice(0, -1) : all));
  /** Un gruppo uscito dal campo chiude il pannello: annullando dopo, non deve riaprirsi da solo. */
  const openIn = (next: Board, key?: string) =>
    setOpened(next.groups.some((g) => keyOf(g) === key) ? key : undefined);
  const add = (token: Token, isCopy = false) => {
    change((b) => addToken(b, token, amount, isCopy));
    showCreated(`+${amount} ${token.sides[0].name}`);
    setAmount(1);
  };
  const inPlay = (token: Token) =>
    board.groups
      .filter((g) => !g.isCopy && g.token.oracleId === token.oracleId)
      .reduce((sum, g) => sum + countOf(g), 0);

  const amounts = (
    <Amounts label={created || t`Crea`} amounts={AMOUNTS} value={amount} onChange={setAmount} />
  );
  const search = (kind: "token" | "copy") => (
    <AddTokens
      key={kind}
      decks={decks}
      deck={deck}
      startsCopying={kind === "copy"}
      inPlay={inPlay}
      onAdd={add}
      onDeck={(id) => {
        if (id !== deck?.id) change((b) => ({ ...b, deckId: id }));
        setSearching(undefined);
      }}
    />
  );
  const field = (
    <TokenField
      board={board}
      onOpen={setOpened}
      onUse={(g) =>
        change((b) => (mainUse(g) === "tap" ? tapTokens : removeTokens)(b, keyOf(g), 1))
      }
      onStrengthen={() => setIsStrengthening(true)}
    />
  );
  const controls = (
    <View style={[styles.controls, { borderColor: divider, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.side}>{amounts}</View>
      <Shelf
        key={deck?.id}
        userId={userId}
        deck={deck}
        onAdd={(token) => (isCopyToken(token) ? setSearching("copy") : add(token))}
        onMore={() => setSearching("token")}
        hasMore={!isSplit}
      />
      <TurnButtons board={board} onChange={change} />
    </View>
  );
  const content = (
    <View style={styles.screen}>
      {isShort ? (
        <ScrollView>
          <TokenSummary board={board} />
          <View style={styles.side}>{field}</View>
          {controls}
        </ScrollView>
      ) : (
        <>
          <TokenSummary board={board} />
          <ScrollView style={styles.screen} contentContainerStyle={styles.field}>
            {field}
          </ScrollView>
          {controls}
        </>
      )}
    </View>
  );
  const page = {
    keyboardShouldPersistTaps: "handled" as const,
    contentContainerStyle: [styles.content, { paddingBottom: insets.bottom + 32 }],
  };
  return (
    <ThemedView style={[styles.screen, isSplit && styles.split]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <TextButton
              icon="undo"
              label={t`Annulla|modifica`}
              disabled={!canUndo}
              onPress={undo}
            />
          ),
        }}
      />
      {content}
      {isSplit && (
        <ScrollView {...page} style={[styles.panel, { borderColor: divider }]}>
          {search(searching ?? "token")}
        </ScrollView>
      )}
      {!isSplit && searching && (
        <Modal
          animationType="slide"
          navigationBarTranslucent
          onRequestClose={() => setSearching(undefined)}
          statusBarTranslucent
          visible>
          <ThemedView style={[styles.screen, { paddingTop: insets.top + 8 }]}>
            <View style={styles.header}>
              <ThemedText
                type="subtitle"
                accessibilityRole="header"
                style={styles.screen}>{t`Altri token`}</ThemedText>
              <TextButton icon="check" label={t`Fatto`} onPress={() => setSearching(undefined)} />
            </View>
            <View style={styles.side}>{amounts}</View>
            <ScrollView {...page}>{search(searching)}</ScrollView>
          </ThemedView>
        </Modal>
      )}
      {group && (
        <GroupSheet
          group={group}
          canUndo={canUndo}
          onChange={(next, key) => {
            change(next);
            openIn(next(board), key);
          }}
          onUndo={() => {
            undo();
            openIn(states[states.length - 2], opened);
          }}
          onClose={() => setOpened(undefined)}
        />
      )}
      {isStrengthening && (
        <StrengthenSheet onChange={change} onClose={() => setIsStrengthening(false)} />
      )}
    </ThemedView>
  );
}

/** Conferma di cio' che si e' appena creato: il gruppo puo' essere fuori dallo schermo. */
function useCreated() {
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(""), 2500);
  };
  return [text, show] as const;
}

function TurnButtons(props: { board: Board; onChange: (next: (board: Board) => Board) => void }) {
  const { board, onChange } = props;
  const { ready, power } = summaryOf(board);
  return (
    <View style={[styles.side, styles.turn]}>
      <TurnButton
        isMain
        label={t`Attacca con tutti`}
        detail={
          ready === 0
            ? t`nessuno pronto`
            : ready === 1
              ? t`1 pronto, forza ${power}`
              : t`${ready} pronti, forza ${power}`
        }
        disabled={ready === 0}
        onPress={() => onChange(attack)}
      />
      {board.ended ? (
        <TurnButton
          label={t`Nuovo turno`}
          detail={t`stappa tutto`}
          onPress={() => onChange(newTurn)}
        />
      ) : (
        <TurnButton
          label={t`Fine turno`}
          detail={t`via i bonus`}
          onPress={() => onChange(endTurn)}
        />
      )}
    </View>
  );
}

function TurnButton(props: {
  label: string;
  detail: string;
  isMain?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const color = props.isMain ? colors.onPrimary : colors.onSelected;
  return (
    <Pressable
      accessibilityLabel={`${props.label}: ${props.detail}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.turnButton,
        { backgroundColor: props.isMain ? colors.primary : colors.selected },
        (pressed || props.disabled) && styles.dimmed,
      ]}>
      <ThemedText maxFontSizeMultiplier={1.3} style={{ color, fontWeight: "600" }}>
        {props.label}
      </ThemedText>
      <ThemedText maxFontSizeMultiplier={1.3} style={[styles.detail, { color }]}>
        {props.detail}
      </ThemedText>
    </Pressable>
  );
}

/** Mazzo da cui prendere i token e ricerca di tutti gli altri. */
function AddTokens(
  props: Adding & {
    decks: SavedDeck[];
    deck?: SavedDeck;
    startsCopying: boolean;
    onDeck: (id: string) => void;
  }
) {
  const { decks, deck, inPlay, onAdd } = props;
  const { muted } = useColors();
  const [isCopying, setIsCopying] = useState(props.startsCopying);
  return (
    <>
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
        <CopySearch onAdd={(token) => onAdd(token, true)} />
      ) : (
        <TokenSearch inPlay={inPlay} onAdd={onAdd} />
      )}
      <Title text={t`Dal mazzo`} />
      <ThemedText style={{ color: muted }}>
        {decks.length
          ? t`Scegli un mazzo: vedrai i token e gli emblemi che le sue carte possono creare.`
          : t`Importa o componi un mazzo per vedere qui i suoi token.`}
      </ThemedText>
      <View style={styles.options}>
        {decks.map((d) => (
          <Chip
            key={d.id}
            label={d.nome}
            selected={d.id === deck?.id}
            onPress={() => props.onDeck(d.id)}
          />
        ))}
      </View>
    </>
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
  onAdd: (token: Token, isCopy?: boolean) => void;
};

/** I token del mazzo, sempre a portata di pollice: un tocco li crea. */
function Shelf(props: {
  userId: string;
  deck?: SavedDeck;
  hasMore: boolean;
  onAdd: (token: Token) => void;
  onMore: () => void;
}) {
  const { deck, hasMore, onMore } = props;
  const { colors, radius } = useTheme();
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={HAS_MOUSE}
      contentContainerStyle={styles.shelf}>
      {hasMore && (
        <Pressable
          accessibilityLabel={t`Altri token e mazzi`}
          accessibilityRole="button"
          onPress={onMore}
          style={({ pressed }) => [styles.token, pressed && styles.dimmed]}>
          <View
            style={[styles.more, { backgroundColor: colors.container, borderRadius: radius / 3 }]}>
            <AntDesign name="search" size={20} color={colors.primary} />
          </View>
          <ThemedText
            maxFontSizeMultiplier={1.2}
            style={styles.tokenName}>{t`Altri|mazzi`}</ThemedText>
        </Pressable>
      )}
      {deck ? (
        <DeckTokens userId={props.userId} deck={deck} onAdd={props.onAdd} />
      ) : (
        <View style={styles.message}>
          <ThemedText style={{ color: colors.muted }}>
            {hasMore ? t`Tocca «Altri» per scegliere un mazzo.` : t`Scegli un mazzo qui accanto.`}
          </ThemedText>
        </View>
      )}
    </ScrollView>
  );
}

function DeckTokens(props: { userId: string; deck: SavedDeck; onAdd: (token: Token) => void }) {
  const { userId, deck, onAdd } = props;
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
        style={[
          styles.message,
          { color: muted },
        ]}>{t`Le carte di questo mazzo non creano token.`}</ThemedText>
    );
  }
  return tokens.map((token) => {
    const [front] = token.sides;
    const name = token.sides.map((s) => s.name).join(" // ");
    return (
      <Pressable
        key={token.oracleId}
        accessibilityLabel={t`Crea ${[name, front.stats, front.text].filter(Boolean).join(" ")}`}
        accessibilityRole="button"
        onPress={() => onAdd(token)}
        style={({ pressed }) => [styles.token, pressed && styles.dimmed]}>
        <CardImage imageUrl={front.imageUrl} width={46} />
        <ThemedText maxFontSizeMultiplier={1.2} numberOfLines={1} style={styles.tokenName}>
          {front.name}
        </ThemedText>
        {front.stats !== "" && (
          <ThemedText maxFontSizeMultiplier={1.2} style={styles.tokenName}>
            {front.stats}
          </ThemedText>
        )}
      </Pressable>
    );
  });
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
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  field: { paddingHorizontal: 16, paddingBottom: 12 },
  side: { paddingHorizontal: 16 },
  controls: { borderTopWidth: 1, paddingTop: 4 },
  shelf: { flexGrow: 1, gap: 4, paddingHorizontal: 12, paddingVertical: 4 },
  token: { width: 68, minHeight: 104, alignItems: "center", gap: 2 },
  tokenName: { fontSize: 13, lineHeight: 16, textAlign: "center" },
  more: { width: 46, height: 64, alignItems: "center", justifyContent: "center" },
  message: { alignSelf: "center", justifyContent: "center", paddingHorizontal: 8 },
  turn: { flexDirection: "row", gap: 8, paddingTop: 4 },
  turnButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  detail: { fontSize: 13, lineHeight: 16, textAlign: "center" },
  dimmed: { opacity: 0.5 },
  failed: { alignSelf: "center", alignItems: "flex-start" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    paddingBottom: 10,
  },
  small: { fontSize: 14, lineHeight: 20 },
});
