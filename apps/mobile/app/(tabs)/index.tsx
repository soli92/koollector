import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, SectionList, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { currentState } from "@/components/a11y";
import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { CardDetails } from "@/components/card-details";
import { FiltersModal } from "@/components/filters";
import { GuestData } from "@/components/guest-data";
import { Loading } from "@/components/loading";
import { Mark } from "@/components/logo";
import { saveFile } from "@/components/save-file";
import { ScreenTitle, TitleAction } from "@/components/screen-title";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { ViewChoice } from "@/components/view-choice";
import textReader from "@/modules/text-reader";
import { useAuth } from "@/src/auth/AuthContext";
import { isGuest } from "@/src/auth/storage";
import { hasEdition, listCards, type Card, type OwnedCard } from "@/src/collection/collection";
import { toCsv } from "@/src/collection/exportFile";
import { countFilters, filterCards, NO_FILTERS, type Filters } from "@/src/collection/filters";
import { editionLabel } from "@/src/collection/scryfall";
import { searchLabel, useCardSearch } from "@/src/collection/useCardSearch";
import { useDetails } from "@/src/collection/useDetails";
import { columnsFor, hasPanel, inRows, navWidth, PANEL_WIDTH } from "@/src/layout/sizeClass";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { keepChoice, readChoice } from "@/src/keepChoice";
import { syncLabel, useSync } from "@/src/sync/SyncContext";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export default function CollectionScreen() {
  const { session } = useAuth();
  // La chiave azzera la schermata se cambia l'account.
  return (
    session && (
      <Collection
        key={session.user.id}
        userId={session.user.id}
        hasHistory={!isGuest(session)}
      />
    )
  );
}

function Collection({ userId, hasHistory }: { userId: string; hasHistory: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { muted } = colors;

  const size = useSizeClass();
  const { width } = useWindowDimensions();
  const isSplit = hasPanel(size);
  const [view, setView] = useState(readView);
  const isGrid = view ? view === "grid" : size === "large";
  const available = width - navWidth(size) - (isSplit ? PANEL_WIDTH : 0) - 32;
  const columns = isGrid ? columnsFor(available, size === "large" ? 180 : 150) : 1;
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
      title: others.length && matching.length ? t`Nella collezione` : "",
      data: inRows(matching, columns),
    },
    { title: others.length ? t`Da aggiungere` : "", data: inRows(others, columns) },
  ];
  const total = countCopies(owned);
  // Su un dispositivo nuovo le carte arrivano con la prima sincronizzazione.
  const isLoading =
    !cards || (!cards.length && (sync.state === "idle" || sync.state === "running"));
  const isEmpty = !isLoading && !cards.length && !wanted;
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

  function chooseView(grid: boolean) {
    const next = grid ? "grid" : "list";
    setView(next);
    keepChoice("collectionView", next).catch((e) => console.warn("view", e)); // vale fino alla chiusura
  }

  /** Tutta la collezione, anche con una ricerca o dei filtri attivi. */
  async function exportAll() {
    try {
      const day = new Date().toLocaleDateString("sv"); // AAAA-MM-GG, nell'ora locale
      await saveFile(`koollector-${day}.csv`, toCsv(await listCards(userId)));
    } catch (e) {
      console.warn("export", e);
      Alert.alert(t`Esportazione non riuscita`, t`Riprova.`);
    }
  }

  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.list}>
        <ScreenTitle title={t`Collezione`}>
          {hasHistory && (
            <TitleAction
              icon="history"
              label={t`Modifiche`}
              spoken={t`Modifiche alla collezione`}
              onPress={() => router.push("/history")}
            />
          )}
          <TitleAction icon="import" label={t`Importa`} onPress={() => router.push("/import")} />
          <TitleAction
            icon="export"
            label={t`Esporta`}
            spoken={t`Esporta la collezione`}
            disabled={!owned.length}
            onPress={() => void exportAll()}
          />
        </ScreenTitle>

        <View style={styles.status}>
          <ThemedText
            accessibilityLiveRegion="polite"
            style={[styles.small, styles.grow, { color: muted }]}>
            {(wanted || active) && total ? t`${found} di ` : ""}
            {[!isLoading && (total === 1 ? t`1 carta` : t`${total} carte`), syncLabel(sync)]
              .filter(Boolean)
              .join(" · ")}
          </ThemedText>
          {active > 0 && (
            <TextButton
              icon="close"
              label={t`Togli i filtri (${active})`}
              onPress={() => setFilters(NO_FILTERS)}
            />
          )}
          <ViewChoice isGrid={isGrid} onChange={chooseView} />
        </View>

        <GuestData userId={userId} onMoved={() => void reload()} />

        <SearchField label={t`Cerca una carta`} value={query} onChange={setQuery}>
          <IconButton icon="filter" label={t`Filtri`} onPress={() => setShowFilters(true)} />
        </SearchField>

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
                    estimate={available / columns - 16}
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
              {isLoading && !wanted && <Loading label={t`Carico la tua collezione…`} />}
              {search.state === "loading" && <Loading inline label={t`Cerco altre carte…`} />}
              {isEmpty && <Mark size={112} />}
              <ThemedText
                accessibilityLiveRegion="polite"
                style={[styles.message, { color: muted }]}>
                {isEmpty
                  ? EMPTY
                  : active
                    ? matching.length === 0 && (details.note || NO_MATCH)
                    : wanted &&
                      search.state !== "loading" &&
                      searchLabel(search.state, matching.length + others.length)}
              </ThemedText>
            </View>
          }
        />

        <View style={[styles.add, { bottom: bottom + 16 }]}>
          <MainButton label={t`Aggiungi`} icon="plus" onPress={() => router.push("/add")} />
          {textReader && (
            <MainButton label={t`Scansiona`} icon="camera" onPress={() => router.push("/scan")} />
          )}
        </View>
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
              <ThemedText
                style={[
                  styles.message,
                  { color: muted },
                ]}>{t`Scegli una carta per vederla qui.`}</ThemedText>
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

function readView(): string | null {
  try {
    return readChoice("collectionView");
  } catch (e) {
    console.warn("view", e);
    return null;
  }
}

const EMPTY = t`Non hai ancora nessuna carta. Tocca «Aggiungi» per cercarla per nome.`;
const NO_MATCH = t`Nessuna carta della collezione rispetta questi filtri.`;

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

const copiesOf = (n: number) => (n === 1 ? t`1 copia` : t`${n} copie`);

/** Cio' che cambia fra una carta posseduta e una da aggiungere. */
const cardButton = ({ card, selected, onOpen }: CardProps) => ({
  accessibilityHint: card.quantity > 0 ? t`Mostra la carta` : t`Mostra le edizioni`,
  accessibilityRole: "button" as const,
  ...currentState(selected),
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
function CardTile({
  width,
  estimate,
  ...props
}: CardProps & { width: `${number}%`; estimate: number }) {
  const { card, sample, selected } = props;
  const { muted, primary } = useColors();
  // La misura vera puo' differire di poco, per esempio per la barra di scorrimento del browser.
  const [inner, setInner] = useState(estimate);
  const copies = card.quantity > 0 ? copiesOf(card.quantity) : t`Da aggiungere`;
  const edition = hasEdition(card) || card.quantity === 0 ? "" : t`Edizione da scegliere`;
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
        <CardImage imageUrl={card.imageUrl ?? sample} width={inner} />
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
  add: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8,
    pointerEvents: "box-none",
  },
  card: { borderBottomWidth: StyleSheet.hairlineWidth, padding: 8, gap: 12 },
  dimmed: { opacity: 0.5 },
  footer: { alignItems: "center", gap: 16, paddingVertical: 24 },
  message: { textAlign: "center" },
});
