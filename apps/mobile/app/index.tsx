import AntDesign from "@expo/vector-icons/AntDesign";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Pressable, SectionList, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton, TextButton } from "@/components/buttons";
import { CardImage, IconButton, Quantity } from "@/components/card";
import { FiltersModal } from "@/components/filters";
import { Mark } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import textReader from "@/modules/text-reader";
import { SessionExpiredError, useAuth } from "@/src/auth/AuthContext";
import {
  changeQuantity,
  countPending,
  hasEdition,
  listCards,
  type Card,
  type OwnedCard,
} from "@/src/collection/collection";
import { downloadDetails, listDetails, type Details } from "@/src/collection/details";
import { countFilters, filterCards, NO_FILTERS, type Filters } from "@/src/collection/filters";
import { editionLabel, searchCards } from "@/src/collection/scryfall";
import { syncPersonal } from "@/src/sync/syncService";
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

  const { cards, pending, reload } = useCards(userId);
  const sync = useSync(userId, reload);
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
    { title: others.length && matching.length ? "Nella collezione" : "", data: matching },
    { title: others.length ? "Da aggiungere" : "", data: others },
  ];
  const total = countCopies(owned);
  const isEmpty = cards?.length === 0 && !wanted;
  const found = countCopies(matching);

  function change(card: OwnedCard, delta: number) {
    const apply = () =>
      changeQuantity(userId, card, delta)
        .then(reload)
        .catch((e) => {
          console.warn("changeQuantity", e);
          Alert.alert("Modifica non salvata", "Riprova.");
        });
    if (card.quantity + delta > 0) return void apply();
    Alert.alert("Togliere la carta?", `${card.name}\n${editionLabel(card)}`, [
      { text: "Annulla", style: "cancel" },
      { text: "Togli", style: "destructive", onPress: () => void apply() },
    ]);
  }

  const openEditions = (card: OwnedCard) =>
    router.push({
      pathname: "/editions",
      // Per una carta posseduta si parte dalla sua lingua, per una nuova dall'ultima scelta.
      params: {
        oracleId: card.oracleId,
        name: card.name,
        ...(card.quantity > 0 && card.lang && { lang: card.lang }),
      },
    });

  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={[styles.row, styles.header]}>
        <Mark size={40} />
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.grow}>
          La mia collezione
        </ThemedText>
        <IconButton icon="setting" label="Impostazioni" onPress={() => router.push("/settings")} />
      </View>

      <View style={styles.row}>
        <View style={styles.grow}>
          <ThemedText>
            {(wanted || active) && total ? `${found} di ` : ""}
            {total === 1 ? "1 carta" : `${total} carte`}
          </ThemedText>
          <ThemedText accessibilityLiveRegion="polite" style={[styles.small, { color: muted }]}>
            {syncLabel(sync.state, pending)}
          </ThemedText>
        </View>
        <IconButton
          icon="sync"
          label="Sincronizza"
          disabled={sync.state === "running"}
          onPress={() => void sync.run()}
        />
        <TextButton icon="import" label="Importa" onPress={() => router.push("/import")} />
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
        </View>
        <TextButton
          icon="filter"
          label={active ? `Filtri (${active})` : "Filtri"}
          onPress={() => setShowFilters(true)}
        />
      </View>

      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        keyExtractor={(c) => c.cardId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        renderItem={({ item }) => <CardRow card={item} onChange={change} onOpen={openEditions} />}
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
            <ThemedText accessibilityLiveRegion="polite" style={[styles.message, { color: muted }]}>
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
        <View style={[styles.scan, { bottom: insets.bottom + 16 }]}>
          <MainButton label="Scansiona" icon="camera" onPress={() => router.push("/scan")} />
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

function CardRow({
  card,
  onChange,
  onOpen,
}: {
  card: OwnedCard;
  onChange: (card: OwnedCard, delta: number) => void;
  onOpen: (card: OwnedCard) => void;
}) {
  const { muted, divider } = useColors();
  const isOwned = card.quantity > 0;
  const details = [
    card.printedName !== card.name && card.printedName,
    isOwned && editionLabel(card),
  ].filter(Boolean);
  return (
    <View style={[styles.row, styles.card, { borderColor: divider }]}>
      <Pressable
        accessibilityHint="Mostra le edizioni"
        accessibilityRole="button"
        onPress={() => onOpen(card)}
        style={({ pressed }) => [styles.row, styles.open, pressed && styles.dimmed]}>
        <CardImage card={card} width={46} />
        <View style={styles.grow}>
          <ThemedText type="defaultSemiBold">{card.name}</ThemedText>
          {details.map((d) => (
            <ThemedText key={String(d)} style={[styles.small, { color: muted }]}>
              {d}
            </ThemedText>
          ))}
        </View>
      </Pressable>
      {isOwned && (
        <Quantity
          value={card.quantity}
          subject={hasEdition(card) ? `${card.name}, ${editionLabel(card)}` : card.name}
          onChange={(delta) => onChange(card, delta)}
        />
      )}
    </View>
  );
}

function useCards(userId: string) {
  const [cards, setCards] = useState<OwnedCard[] | null>(null);
  const [pending, setPending] = useState(0);
  const reload = useCallback(async () => {
    const [list, count] = await Promise.all([listCards(userId), countPending(userId)]);
    setCards(list);
    setPending(count);
  }, [userId]);

  // Anche al ritorno dalla schermata delle edizioni.
  useFocusEffect(
    useCallback(() => {
      reload().catch((e) => console.warn("listCards", e));
    }, [reload])
  );

  return { cards, pending, reload };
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

type SyncState = "idle" | "running" | "done" | "failed" | "expired";

function useSync(userId: string, onDone: () => Promise<void>) {
  const { freshSession } = useAuth();
  const [state, setState] = useState<SyncState>("idle");
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setState("running");
    try {
      const session = await freshSession();
      if (session.user.id !== userId) return;
      await syncPersonal(session);
      setState("done");
    } catch (e) {
      console.warn("sync", e);
      setState(e instanceof SessionExpiredError ? "expired" : "failed");
    } finally {
      running.current = false;
      // Anche dopo un errore: una parte delle modifiche puo' essere arrivata.
      await onDone().catch((e) => console.warn("reload", e));
    }
  }, [freshSession, onDone, userId]);

  // All'apertura e ogni volta che si torna nell'app.
  useEffect(() => {
    void run();
    const subscription = AppState.addEventListener("change", (s) => {
      if (s === "active") void run();
    });
    return () => subscription.remove();
  }, [run]);

  return { state, run };
}

function syncLabel(state: SyncState, pending: number): string {
  const waiting = pending === 1 ? "1 modifica da inviare" : `${pending} modifiche da inviare`;
  if (state === "running") return "Sincronizzazione in corso…";
  if (state === "expired") return "Accesso scaduto: esci e rientra per sincronizzare";
  if (state === "failed")
    return pending
      ? `Non sincronizzata. ${waiting}`
      : "Non sincronizzata. Controlla la connessione";
  if (pending) return waiting;
  return state === "done" ? "Sincronizzata" : "";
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
  screen: { flex: 1, paddingHorizontal: 16, gap: 8 },
  row: { flexDirection: "row", alignItems: "center" },
  header: { gap: 10 },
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
  card: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  open: { flex: 1, gap: 12 },
  dimmed: { opacity: 0.5 },
  footer: { alignItems: "center", gap: 16, paddingVertical: 24 },
  message: { textAlign: "center" },
});
