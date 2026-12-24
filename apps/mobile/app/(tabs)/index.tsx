import AntDesign from "@expo/vector-icons/AntDesign";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  SectionList,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton, TextButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { CardDetails } from "@/components/card-details";
import { FiltersModal } from "@/components/filters";
import { Mark } from "@/components/logo";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import textReader from "@/modules/text-reader";
import { useAuth } from "@/src/auth/AuthContext";
import { hasEdition, listCards, type Card, type OwnedCard } from "@/src/collection/collection";
import { downloadDetails, listDetails, type Details } from "@/src/collection/details";
import { countFilters, filterCards, NO_FILTERS, type Filters } from "@/src/collection/filters";
import { editionLabel, searchCards } from "@/src/collection/scryfall";
import { columnsFor, hasPanel, inRows, navWidth, PANEL_WIDTH } from "@/src/layout/sizeClass";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { syncLabel, useSync } from "@/src/sync/SyncContext";
import { useColors, useTheme } from "@/src/theme/ThemeContext";

export default function CollectionScreen() {
  const { session } = useAuth();
  // La chiave azzera la schermata se cambia l'account.
  return session && <Collection key={session.user.id} userId={session.user.id} />;
}

function Collection({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, body, radius } = useTheme();
  const { muted } = colors;

  const size = useSizeClass();
  const { width } = useWindowDimensions();
  const isSplit = hasPanel(size);
  const [isGrid, setIsGrid] = useState(true);
  const columns =
    size === "large" && isGrid ? columnsFor(width - navWidth(size) - PANEL_WIDTH - 32) : 1;
  const bottom = size === "compact" ? 0 : insets.bottom;

  const sync = useSync();
  const { cards, reload } = useCards(userId, sync);
  /** La carta nel riquadro del dettaglio, sugli schermi larghi. */
  const [chosen, setChosen] = useState<OwnedCard>();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const active = countFilters(filters);
  const details = useDetails(userId, cards);
  // I filtri riguardano solo la collezione: le carte da aggiungere si cercano senza.
  const search = useCardSearch(active ? "" : query);

  const wanted = query.trim();
  const owned = cards ?? [];
  const matching = filterCards(owned, details.known, query, filters);
  const others = wanted && !active ? notYetListed(search.results, matching) : [];
  const sections = [
    {
      title: others.length && matching.length ? "Nella collezione" : "",
      data: inRows(matching, columns),
    },
    { title: others.length ? "Da aggiungere" : "", data: inRows(others, columns) },
  ];
  const total = countCopies(owned);
  const isEmpty = cards?.length === 0 && !wanted;
  const found = countCopies(matching);

  // Una carta nuova si aggiunge scegliendo l'edizione; una posseduta si guarda.
  /** Se l'edizione non e' scelta si mostra una stampa di esempio. */
  const sampleOf = (card: OwnedCard) => details.known.get(card.oracleId)?.imageUrl ?? null;
  const open = (card: OwnedCard) => {
    const { oracleId, cardId, name, quantity } = card;
    if (quantity === 0) router.push({ pathname: "/editions", params: { oracleId, name } });
    else if (isSplit) setChosen(card);
    else router.push({ pathname: "/card", params: { oracleId, cardId, name } });
  };

  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.list}>
        <ScreenTitle title="Collezione">
          {size === "large" && (
            <IconButton
              icon={isGrid ? "unordered-list" : "appstore"}
              label={isGrid ? "Mostra come elenco" : "Mostra come griglia"}
              onPress={() => setIsGrid(!isGrid)}
            />
          )}
          <IconButton icon="import" label="Importa" onPress={() => router.push("/import")} />
        </ScreenTitle>

        <View style={styles.status}>
          <ThemedText accessibilityLiveRegion="polite" style={[styles.small, { color: muted }]}>
            {(wanted || active) && total ? `${found} di ` : ""}
            {[total === 1 ? "1 carta" : `${total} carte`, syncLabel(sync)]
              .filter(Boolean)
              .join(" · ")}
          </ThemedText>
          {active > 0 && (
            <TextButton
              icon="close"
              label={`Togli i filtri (${active})`}
              onPress={() => setFilters(NO_FILTERS)}
            />
          )}
        </View>

        <View style={styles.row}>
          <View style={[styles.search, { borderColor: colors.outline, borderRadius: radius }]}>
            <AntDesign name="search" size={18} color={muted} style={styles.lens} />
            <TextInput
              accessibilityLabel="Cerca una carta"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setQuery}
              placeholder="Cerca una carta"
              placeholderTextColor={muted}
              returnKeyType="search"
              style={[styles.input, { color: colors.text, fontFamily: body?.regular }]}
              value={query}
            />
            {query !== "" && (
              <IconButton icon="close" label="Cancella la ricerca" onPress={() => setQuery("")} />
            )}
            <IconButton icon="filter" label="Filtri" onPress={() => setShowFilters(true)} />
          </View>
        </View>

        <SectionList
          sections={sections}
          stickySectionHeadersEnabled={false}
          key={columns}
          keyExtractor={(row) => row[0].cardId}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: bottom + 96 }}
          renderItem={({ item: row }) =>
            columns === 1 ? (
              <CardRow
                card={row[0]}
                sample={sampleOf(row[0])}
                selected={isSplit && row[0].oracleId === chosen?.oracleId}
                onOpen={open}
              />
            ) : (
              <View style={styles.tiles}>
                {row.map((card) => (
                  <CardTile
                    key={card.cardId}
                    card={card}
                    sample={sampleOf(card)}
                    width={`${100 / columns}%`}
                    selected={card.oracleId === chosen?.oracleId}
                    onOpen={open}
                  />
                ))}
              </View>
            )
          }
          renderSectionHeader={({ section }) =>
            section.title ? (
              <ThemedText type="defaultSemiBold" accessibilityRole="header" style={styles.section}>
                {section.title}
              </ThemedText>
            ) : null
          }
          ListFooterComponent={
            <View style={styles.footer}>
              {isEmpty && <Mark size={112} />}
              <ThemedText
                accessibilityLiveRegion="polite"
                style={[styles.message, { color: muted }]}>
                {isEmpty
                  ? EMPTY
                  : active
                    ? matching.length === 0 && (details.note || NO_MATCH)
                    : wanted && searchLabel(search.state, matching.length + others.length)}
              </ThemedText>
            </View>
          }
        />

        {textReader && (
          <View style={[styles.scan, { bottom: bottom + 16 }]}>
            <MainButton label="Scansiona" icon="camera" onPress={() => router.push("/scan")} />
          </View>
        )}
      </View>

      {isSplit && (
        <View style={[styles.panel, { borderColor: colors.divider }]}>
          {chosen ? (
            <CardDetails
              key={chosen.cardId}
              inPanel
              userId={userId}
              oracleId={chosen.oracleId}
              cardId={chosen.cardId}
              name={chosen.name}
              revision={sync.finished}
              onChanged={reload}
            />
          ) : (
            <View style={styles.nothing}>
              <Mark size={96} />
              <ThemedText style={[styles.message, { color: muted }]}>
                Scegli una carta per vederla qui.
              </ThemedText>
            </View>
          )}
        </View>
      )}

      <FiltersModal
        visible={showFilters}
        cards={owned}
        found={found}
        filters={filters}
        note={details.note}
        onChange={setFilters}
        onClose={() => setShowFilters(false)}
      />
    </ThemedView>
  );
}

const EMPTY = "Non hai ancora nessuna carta. Cercane una per nome, in italiano o in inglese.";
const NO_MATCH = "Nessuna carta della collezione rispetta questi filtri.";

const countCopies = (cards: OwnedCard[]) => cards.reduce((sum, c) => sum + c.quantity, 0);

/** Carte trovate su Scryfall di cui non e' gia' in elenco un'edizione posseduta. */
function notYetListed(results: Card[], listed: OwnedCard[]): OwnedCard[] {
  const shown = new Set(listed.map((c) => c.oracleId));
  return results.filter((c) => !shown.has(c.oracleId)).map((c) => ({ ...c, quantity: 0 }));
}

type CardProps = {
  card: OwnedCard;
  sample: string | null;
  selected: boolean;
  onOpen: (card: OwnedCard) => void;
};

const copiesOf = (n: number) => (n === 1 ? "1 copia" : `${n} copie`);

/** Cio' che cambia fra una carta posseduta e una da aggiungere. */
const cardButton = ({ card, selected, onOpen }: CardProps) => ({
  accessibilityHint: card.quantity > 0 ? "Mostra la carta" : "Mostra le edizioni",
  accessibilityRole: "button" as const,
  accessibilityState: { selected },
  onPress: () => onOpen(card),
});

function CardRow(props: CardProps) {
  const { card, sample, selected } = props;
  const { muted, divider, selected: selectedColor, onSelected } = useColors();
  const isOwned = card.quantity > 0;
  const details = [
    card.printedName !== card.name && card.printedName,
    isOwned && editionLabel(card),
  ].filter(Boolean);
  const color = selected ? onSelected : undefined;
  return (
    <Pressable
      {...cardButton(props)}
      accessibilityLabel={[card.name, ...details, isOwned && copiesOf(card.quantity)]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed }) => [
        styles.row,
        styles.card,
        { borderColor: divider },
        selected && { backgroundColor: selectedColor },
        pressed && styles.dimmed,
      ]}>
      <CardImage imageUrl={card.imageUrl ?? sample} width={46} />
      <View style={styles.grow}>
        <ThemedText type="defaultSemiBold" style={color && { color }}>
          {card.name}
        </ThemedText>
        {details.map((d) => (
          <ThemedText key={String(d)} style={[styles.small, { color: color ?? muted }]}>
            {d}
          </ThemedText>
        ))}
      </View>
      {isOwned && (
        <ThemedText type="defaultSemiBold" style={color && { color }}>
          {card.quantity}
        </ThemedText>
      )}
    </Pressable>
  );
}

/** Carta intera; le copie stanno sotto, per non coprire l'immagine. */
function CardTile({ width, ...props }: CardProps & { width: `${number}%` }) {
  const { card, sample, selected } = props;
  const { muted, primary } = useColors();
  const [inner, setInner] = useState(0);
  const copies = card.quantity > 0 ? copiesOf(card.quantity) : "Da aggiungere";
  const edition = hasEdition(card) || card.quantity === 0 ? "" : "Edizione da scegliere";
  return (
    <Pressable
      {...cardButton(props)}
      accessibilityLabel={[card.name, copies, edition].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.tile,
        { width, borderColor: selected ? primary : "transparent" },
        pressed && styles.dimmed,
      ]}>
      <View onLayout={(e) => setInner(e.nativeEvent.layout.width)}>
        {inner > 0 && <CardImage imageUrl={card.imageUrl ?? sample} width={inner} />}
      </View>
      <ThemedText numberOfLines={1} style={styles.small}>
        {card.name}
      </ThemedText>
      <ThemedText style={[styles.small, { color: muted }]}>{copies}</ThemedText>
      {edition !== "" && (
        <ThemedText style={[styles.small, { color: muted }]}>{edition}</ThemedText>
      )}
    </Pressable>
  );
}

/** Le carte possedute, rilette al ritorno su questa schermata e dopo ogni sincronizzazione. */
function useCards(userId: string, { finished, noteChanges }: ReturnType<typeof useSync>) {
  const [cards, setCards] = useState<OwnedCard[] | null>(null);
  const reload = useCallback(async () => {
    setCards(await listCards(userId));
    await noteChanges();
  }, [userId, noteChanges]);

  useFocusEffect(
    useCallback(() => {
      reload().catch((e) => console.warn("listCards", e));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- finished chiede solo di rileggere
    }, [reload, finished])
  );

  return { cards, reload };
}

/** Colori e tipi per i filtri: quelli mancanti si scaricano quando cambia l'elenco. */
function useDetails(userId: string, cards: OwnedCard[] | null) {
  const [known, setKnown] = useState(new Map<string, Details>());
  const [state, setState] = useState<"loading" | "done" | "failed">("loading");

  useEffect(() => {
    if (!cards) return;
    const controller = new AbortController();
    const read = async () => {
      const details = await listDetails(userId);
      if (!controller.signal.aborted) setKnown(details);
    };
    (async () => {
      await read();
      if (await downloadDetails(userId, controller.signal)) await read();
      if (!controller.signal.aborted) setState("done");
    })().catch((e) => {
      if (controller.signal.aborted) return;
      console.warn("details", e);
      setState("failed");
    });
    return () => controller.abort();
  }, [userId, cards]);

  const isComplete = !cards || cards.every((c) => known.has(c.oracleId));
  const note = isComplete
    ? ""
    : state === "failed"
      ? "Colori e tipi di alcune carte non sono stati scaricati. Controlla la connessione."
      : "Sto scaricando colori e tipi delle carte: i filtri si completano da soli.";
  return { known, note };
}

type SearchState = "idle" | "loading" | "done" | "failed";
const MIN_LENGTH = 2;

function useCardSearch(query: string) {
  const [found, setFound] = useState<{ query: string; results: Card[]; failed: boolean }>();
  const wanted = query.trim();

  useEffect(() => {
    if (wanted.length < MIN_LENGTH) return;
    const controller = new AbortController();
    // Una pausa nella digitazione, per non mandare a Scryfall una richiesta per ogni lettera.
    const timer = setTimeout(() => {
      searchCards(wanted, controller.signal)
        .then((results) => setFound({ query: wanted, results, failed: false }))
        .catch((e) => {
          if (controller.signal.aborted) return;
          console.warn("searchCards", e);
          setFound({ query: wanted, results: [], failed: true });
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted]);

  const current = found?.query === wanted ? found : undefined;
  const state: SearchState =
    wanted.length < MIN_LENGTH ? "idle" : !current ? "loading" : current.failed ? "failed" : "done";
  return { state, results: current?.results ?? [] };
}

function searchLabel(state: SearchState, shown: number): string {
  if (state === "loading") return "Ricerca in corso…";
  if (state === "failed") return "Ricerca non riuscita. Controlla la connessione e riprova.";
  if (state === "done" && shown === 0) return "Nessuna carta trovata.";
  return "";
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: "row" },
  list: { flex: 1, paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  panel: { width: PANEL_WIDTH, borderLeftWidth: StyleSheet.hairlineWidth },
  nothing: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  status: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 },
  tiles: { flexDirection: "row" },
  tile: { padding: 6, gap: 2, borderWidth: 2, borderRadius: 16 },
  row: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1 },
  small: { fontSize: 14, lineHeight: 20 },
  section: { paddingTop: 16, paddingBottom: 4 },
  scan: { position: "absolute", right: 16 },
  search: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    minHeight: 50,
  },
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingHorizontal: 10, paddingVertical: 12 },
  lens: { paddingLeft: 14 },
  card: { borderBottomWidth: StyleSheet.hairlineWidth, padding: 8, gap: 12 },
  dimmed: { opacity: 0.5 },
  footer: { alignItems: "center", gap: 16, paddingVertical: 24 },
  message: { textAlign: "center" },
});
