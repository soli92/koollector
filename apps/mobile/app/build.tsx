import { randomUUID } from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { Chip, MainButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { FiltersModal } from "@/components/filters";
import { Loading } from "@/components/loading";
import { ManaCost } from "@/components/mana";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { listCards, type OwnedCard } from "@/src/collection/collection";
import { countFilters, filterCards, NO_FILTERS, type Filters } from "@/src/collection/filters";
import { useDetails } from "@/src/collection/useDetails";
import {
  BASIC_LANDS,
  basicEntries,
  copiesIn,
  DECK_SIZE,
  entriesOf,
  newDeck,
  withCopies,
  type Entry,
} from "@/src/decks/build";
import { decksByCard, getDeck, saveDecks, type SavedDeck } from "@/src/decks/store";
import { useColumns } from "@/src/layout/useColumns";
import { useTheme } from "@/src/theme/ThemeContext";
import { LANG, t } from "@/src/i18n/t";

const BASIC_IDS = BASIC_LANDS.map((l) => l.oracleId);

export default function BuildScreen() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return session && <Build key={id} userId={session.user.id} id={id} />;
}

type Tab = "collection" | "basics" | "deck";

/** Prima il comandante, poi le carte. Ogni modifica si salva subito: si puo' uscire e riprendere. */
function Build({ userId, id }: { userId: string; id?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  /** null: il comandante non e' ancora scelto. */
  const [deck, setDeck] = useState<SavedDeck | null | undefined>(id ? undefined : null);
  const [cards, setCards] = useState<OwnedCard[] | null>(null);
  const [usedIn, setUsedIn] = useState(new Map<string, string[]>());
  const columns = useColumns();
  const details = useDetails(userId, cards, BASIC_IDS);
  const [view, setView] = useState<Tab>("collection");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    listCards(userId)
      .then(setCards)
      .catch((e) => console.warn("listCards", e));
    decksByCard(userId, id)
      .then(setUsedIn)
      .catch((e) => console.warn("decksByCard", e));
    if (id) {
      getDeck(userId, id)
        .then(setDeck)
        .catch((e) => console.warn("getDeck", e));
    }
  }, [userId, id]);

  function save(next: SavedDeck) {
    setDeck(next);
    // In fila: l'ultima modifica deve restare l'ultima anche nell'archivio.
    saving.current = saving.current
      .then(() => saveDecks(userId, [next]))
      .catch((e) => {
        console.warn("saveDecks", e);
        Alert.alert(t`Modifica non salvata`, t`Riprova.`);
      });
  }

  async function finish() {
    await saving.current;
    if (id && router.canGoBack()) router.back();
    else if (deck) router.replace({ pathname: "/deck", params: { id: deck.id } });
  }

  // I dati delle carte servono tutti insieme: con l'elenco a meta' mancherebbero delle scelte.
  const isReady =
    cards && deck !== undefined && (details.note === "" || details.state !== "loading");
  if (!isReady) {
    return (
      <ThemedView style={styles.screen}>
        <Loading
          label={
            details.note && cards ? t`Scarico i dati delle tue carte…` : t`Preparo le tue carte…`
          }
        />
      </ThemedView>
    );
  }

  const owned = entriesOf(cards, details.known);
  const matching = filterCards(cards, details.known, query, filters);
  const found = new Set(matching.map((c) => c.oracleId));
  const listed = owned.filter((e) => found.has(e.card.oracleId));
  const active = countFilters(filters);
  const unknown = details.state === "failed" && details.note !== "";

  const search = (
    <SearchField
      label={deck ? t`Cerca nella collezione` : t`Cerca il comandante`}
      value={query}
      onChange={setQuery}>
      {deck && (
        <IconButton
          icon="filter"
          label={active ? t`Filtri, ${active} attivi` : t`Filtri`}
          onPress={() => setShowFilters(true)}
        />
      )}
    </SearchField>
  );
  const list = {
    ...columns.list,
    keyExtractor: (e: Entry) => e.card.oracleId,
    keyboardShouldPersistTaps: "handled" as const,
    contentContainerStyle: { paddingBottom: insets.bottom + 96 },
  };
  const message = (text: string) => (
    <ThemedText accessibilityLiveRegion="polite" style={[styles.message, { color: colors.muted }]}>
      {[text, unknown && t`Alcune carte mancano: serve la connessione per scaricarne i dati.`]
        .filter(Boolean)
        .join(" ")}
    </ThemedText>
  );

  if (!deck) {
    const leaders = listed.filter((e) => e.canLead);
    return (
      <ThemedView style={styles.screen}>
        <ThemedText
          type="subtitle"
          accessibilityRole="header">{t`Scegli il comandante`}</ThemedText>
        {search}
        <FlatList
          {...list}
          key={columns.count}
          data={leaders}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityHint={t`Crea il mazzo con questo comandante`}
              onPress={() => {
                save(newDeck(`app-${randomUUID()}`, item, today()));
                setQuery("");
              }}
              style={({ pressed }) => [columns.cell, pressed && styles.dimmed]}>
              <EntryRow entry={item} usedIn={usedIn.get(item.card.oracleId)} />
            </Pressable>
          )}
          ListFooterComponent={message(
            leaders.length
              ? ""
              : query
                ? t`Nessuna carta leggendaria della collezione ha questo nome.`
                : t`Nella collezione non c’è ancora una carta che possa fare da comandante.`
          )}
        />
      </ThemedView>
    );
  }

  const copies = copiesIn(deck);
  const allowed = (e: Entry) => [...e.identity].every((c) => deck.ci.includes(c));
  const known = new Map(owned.map((e) => [e.card.oracleId, e]));
  const basics = basicEntries(details.known).filter(allowed);
  for (const e of basics) known.set(e.card.oracleId, e);
  const usable = listed.filter(allowed);
  const hidden = listed.length - usable.length;
  const inDeck = deck.lista.map((line): Entry => {
    const card = deck.carte[line.cardId];
    const oracleId = card.oracleId ?? line.cardId;
    // Una carta non piu' nella collezione resta nel mazzo e si puo' solo togliere.
    return (
      known.get(oracleId) ?? {
        cardId: line.cardId,
        card: { ...card, oracleId },
        printedName: null,
        identity: "",
        canLead: false,
        max: line.quantita,
      }
    );
  });
  const rows = { collection: usable, basics, deck: inDeck }[view];
  const leaderId = deck.carte[deck.commander.cardId].oracleId;
  const extra = deck.tot - DECK_SIZE;

  const notes: Record<Tab, string> = {
    collection: [
      !usable.length && t`Nessuna carta da mostrare.`,
      hidden > 0 &&
        (hidden === 1
          ? t`1 carta ha colori che il comandante non ammette.`
          : t`${hidden} carte hanno colori che il comandante non ammette.`),
    ]
      .filter(Boolean)
      .join(" "),
    basics: basics.length
      ? t`Le terre base si possono usare anche se non le hai registrate nella collezione.`
      : deck.ci.length
        ? t`Per le terre base serve la connessione, solo la prima volta.`
        : t`Il comandante è incolore: nessuna di queste terre base è ammessa.`,
    deck: "",
  };

  return (
    <ThemedView style={styles.screen}>
      <NameField name={deck.nome} onChange={(nome) => save({ ...deck, nome, data: today() })} />
      <ThemedText
        accessibilityLiveRegion="polite"
        style={{
          color: extra > 0 ? colors.error : colors.muted,
        }}>{t`${deck.tot} di ${DECK_SIZE} carte${extra > 0 ? t` · ${extra} di troppo` : ""} · ${deck.terre} terre · costo medio ${deck.media.toFixed(2).replace(".", LANG === "it" ? "," : ".")}`}</ThemedText>
      <View style={styles.views}>
        <Chip
          label={t`Collezione`}
          selected={view === "collection"}
          onPress={() => setView("collection")}
        />
        <Chip
          label={t`Terre base`}
          selected={view === "basics"}
          onPress={() => setView("basics")}
        />
        <Chip label={t`Nel mazzo`} selected={view === "deck"} onPress={() => setView("deck")} />
      </View>
      {view === "collection" && search}
      <FlatList
        {...list}
        key={`${view}-${columns.count}`}
        data={rows}
        extraData={deck}
        renderItem={({ item }) => {
          const { oracleId } = item.card;
          const count = copies.get(oracleId) ?? 0;
          return (
            <EntryRow
              entry={item}
              style={columns.cell}
              usedIn={view === "basics" ? undefined : usedIn.get(oracleId)}
              isLeader={oracleId === leaderId}>
              {oracleId !== leaderId && (
                <Copies
                  name={item.card.nome}
                  count={count}
                  max={item.max}
                  onChange={(n) => save(withCopies(deck, item, n, today()))}
                />
              )}
            </EntryRow>
          );
        }}
        ListFooterComponent={message(notes[view])}
      />
      <View style={[styles.done, { bottom: insets.bottom + 16 }]}>
        <MainButton icon="check" label={t`Fatto`} onPress={() => void finish()} />
      </View>
      <FiltersModal
        visible={showFilters}
        cards={cards}
        found={matching.reduce((sum, c) => sum + c.quantity, 0)}
        filters={filters}
        note={details.note}
        onChange={setFilters}
        onClose={() => setShowFilters(false)}
      />
    </ThemedView>
  );
}

/** Mentre si scrive il nome puo' restare vuoto; il mazzo tiene l'ultimo valido. */
function NameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  const { colors, body, radius } = useTheme();
  const [text, setText] = useState(name);
  return (
    <TextInput
      accessibilityLabel={t`Nome del mazzo`}
      maxLength={100}
      onBlur={() => setText(name)}
      onChangeText={(value) => {
        setText(value);
        if (value.trim()) onChange(value.trim());
      }}
      placeholder={t`Nome del mazzo`}
      placeholderTextColor={colors.muted}
      style={[
        styles.name,
        {
          borderColor: colors.outline,
          borderRadius: radius,
          color: colors.text,
          fontFamily: body?.bold,
        },
      ]}
      value={text}
    />
  );
}

function EntryRow(props: {
  entry: Entry;
  usedIn?: string[];
  isLeader?: boolean;
  style?: ViewStyle;
  children?: React.ReactNode;
}) {
  const { entry, usedIn, isLeader, children } = props;
  const { card, printedName } = entry;
  const { colors } = useTheme();
  return (
    <View style={[styles.row, props.style, { borderColor: colors.divider }]}>
      <CardImage imageUrl={card.img || null} width={46} />
      <View style={styles.grow}>
        <ThemedText type="defaultSemiBold">{card.nome}</ThemedText>
        {printedName && printedName !== card.nome && (
          <ThemedText style={[styles.small, { color: colors.muted }]}>{printedName}</ThemedText>
        )}
        <ManaCost cost={card.costo.split(" // ")[0]} size={16} />
        {isLeader && <ThemedText style={styles.small}>{t`Comandante`}</ThemedText>}
        {usedIn && (
          <ThemedText
            style={[
              styles.small,
              { color: colors.muted },
            ]}>{t`Già in: ${usedIn.join(", ")}`}</ThemedText>
        )}
      </View>
      {children}
    </View>
  );
}

function Copies(props: {
  name: string;
  count: number;
  max: number;
  onChange: (count: number) => void;
}) {
  const { name, count, max, onChange } = props;
  return (
    <View style={styles.copies}>
      {count > 0 && (
        <>
          <IconButton
            icon="minus"
            label={t`Togli dal mazzo una copia di ${name}`}
            onPress={() => onChange(count - 1)}
          />
          <ThemedText accessibilityLabel={t`${count} nel mazzo`} style={styles.count}>
            {count}
          </ThemedText>
        </>
      )}
      <IconButton
        icon="plus"
        label={t`Metti nel mazzo una copia di ${name}`}
        disabled={count >= max}
        onPress={() => onChange(count + 1)}
      />
    </View>
  );
}

/** Data locale, come nei report: «2026-12-24». */
function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, paddingBottom: 0, gap: 8 },
  name: { maxWidth: 640, borderWidth: 1, minHeight: 50, paddingHorizontal: 14, fontSize: 18 },
  views: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1 },
  small: { fontSize: 14, lineHeight: 20 },
  copies: { flexDirection: "row", alignItems: "center" },
  count: { minWidth: 24, textAlign: "center", fontWeight: "600" },
  message: { textAlign: "center", paddingVertical: 24 },
  done: { position: "absolute", right: 16 },
  dimmed: { opacity: 0.5 },
});
