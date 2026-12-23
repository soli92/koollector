import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CardImage, IconButton, Quantity } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
import { SessionExpiredError, useAuth } from "@/src/auth/AuthContext";
import {
  changeQuantity,
  countPending,
  hasEdition,
  listCards,
  type Card,
  type OwnedCard,
} from "@/src/collection/collection";
import { editionLabel, searchCards } from "@/src/collection/scryfall";
import { syncPersonal } from "@/src/sync/syncService";

export default function CollectionScreen() {
  const { session } = useAuth();
  // La chiave azzera la schermata se cambia l'account.
  return session && <Collection key={session.user.id} userId={session.user.id} />;
}

function Collection({ userId }: { userId: string }) {
  const { signOut } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const text = useThemeColor({}, "text");
  const muted = useThemeColor({}, "icon");

  const { cards, pending, reload } = useCards(userId);
  const sync = useSync(userId, reload);
  const [query, setQuery] = useState("");
  const search = useCardSearch(query);

  const wanted = query.trim().toLowerCase();
  const owned = cards ?? [];
  const matching = owned.filter((c) =>
    [c.name, c.printedName ?? ""].some((n) => n.toLowerCase().includes(wanted))
  );
  const rows: OwnedCard[] = wanted ? [...matching, ...notYetListed(search.results, matching)] : owned;
  const total = owned.reduce((sum, c) => sum + c.quantity, 0);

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
      <View style={styles.row}>
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.grow}>
          La mia collezione
        </ThemedText>
        <TextButton label="Importa" onPress={() => router.push("/import")} />
        <TextButton
          label="Esci"
          onPress={() => void signOut().catch((e) => console.warn("signOut", e))}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.grow}>
          <ThemedText>{total === 1 ? "1 carta" : `${total} carte`}</ThemedText>
          <ThemedText accessibilityLiveRegion="polite" style={[styles.small, { color: muted }]}>
            {syncLabel(sync.state, pending)}
          </ThemedText>
        </View>
        <TextButton
          label="Sincronizza"
          disabled={sync.state === "running"}
          onPress={() => void sync.run()}
        />
      </View>

      <View style={[styles.search, { borderColor: muted }]}>
        <TextInput
          accessibilityLabel="Cerca una carta"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setQuery}
          placeholder="Cerca una carta da aggiungere"
          placeholderTextColor={muted}
          returnKeyType="search"
          style={[styles.input, { color: text }]}
          value={query}
        />
        {query !== "" && (
          <IconButton icon="close" label="Cancella la ricerca" onPress={() => setQuery("")} />
        )}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(c) => c.cardId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => <CardRow card={item} onChange={change} onOpen={openEditions} />}
        ListFooterComponent={
          <ThemedText accessibilityLiveRegion="polite" style={[styles.message, { color: muted }]}>
            {wanted ? searchLabel(search.state, rows.length) : cards?.length === 0 ? EMPTY : ""}
          </ThemedText>
        }
      />
    </ThemedView>
  );
}

const EMPTY = "Non hai ancora nessuna carta. Cercane una per nome, in italiano o in inglese.";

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
  const muted = useThemeColor({}, "icon");
  const isOwned = card.quantity > 0;
  const details = [
    card.printedName !== card.name && card.printedName,
    isOwned && editionLabel(card),
  ].filter(Boolean);
  return (
    <View style={[styles.row, styles.card, { borderColor: muted }]}>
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

function TextButton(props: { label: string; disabled?: boolean; onPress: () => void }) {
  const tint = useThemeColor({}, "tint");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.textButton, (pressed || props.disabled) && styles.dimmed]}>
      <ThemedText style={{ color: tint, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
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
    return pending ? `Non sincronizzata. ${waiting}` : "Non sincronizzata. Controlla la connessione";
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
  grow: { flex: 1 },
  small: { fontSize: 14, lineHeight: 20 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 50,
  },
  input: { flex: 1, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  card: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  open: { flex: 1, gap: 12 },
  textButton: { minHeight: 48, justifyContent: "center", paddingHorizontal: 8 },
  dimmed: { opacity: 0.5 },
  message: { paddingVertical: 24, textAlign: "center" },
});
