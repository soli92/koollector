import AntDesign from "@expo/vector-icons/AntDesign";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
import { SessionExpiredError, useAuth } from "@/src/auth/AuthContext";
import {
  changeQuantity,
  countPending,
  listCards,
  type Card,
  type OwnedCard,
} from "@/src/collection/collection";
import { searchCards } from "@/src/collection/scryfall";
import { syncPersonal } from "@/src/sync/syncService";

export default function CollectionScreen() {
  const { session } = useAuth();
  // La chiave azzera la schermata se cambia l'account.
  return session && <Collection key={session.user.id} userId={session.user.id} />;
}

function Collection({ userId }: { userId: string }) {
  const { signOut } = useAuth();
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
  const rows: OwnedCard[] = wanted ? [...matching, ...notYetListed(search.results, matching, owned)] : owned;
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
    Alert.alert("Togliere la carta?", `${card.name} non sarà più nella tua collezione.`, [
      { text: "Annulla", style: "cancel" },
      { text: "Togli", style: "destructive", onPress: () => void apply() },
    ]);
  }

  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.row}>
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.grow}>
          La mia collezione
        </ThemedText>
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
          <IconButton icon="close" label="Cancella la ricerca" color={muted} onPress={() => setQuery("")} />
        )}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(c) => c.cardId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => <CardRow card={item} onChange={change} />}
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

/** Risultati di Scryfall non gia' in elenco, con la quantita' posseduta. */
function notYetListed(results: Card[], listed: OwnedCard[], owned: OwnedCard[]): OwnedCard[] {
  const quantities = new Map(owned.map((c) => [c.cardId, c.quantity]));
  const shown = new Set(listed.map((c) => c.cardId));
  return results
    .filter((c) => !shown.has(c.cardId))
    .map((c) => ({ ...c, quantity: quantities.get(c.cardId) ?? 0 }));
}

function CardRow({
  card,
  onChange,
}: {
  card: OwnedCard;
  onChange: (card: OwnedCard, delta: number) => void;
}) {
  const muted = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");
  return (
    <View style={[styles.row, styles.card, { borderColor: muted }]}>
      <View style={styles.grow}>
        <ThemedText type="defaultSemiBold">{card.name}</ThemedText>
        {card.printedName && card.printedName !== card.name && (
          <ThemedText style={[styles.small, { color: muted }]}>{card.printedName}</ThemedText>
        )}
      </View>
      {card.quantity > 0 && (
        <>
          <IconButton
            icon="minus"
            label={`Togli una copia di ${card.name}`}
            color={text}
            onPress={() => onChange(card, -1)}
          />
          <ThemedText
            accessibilityLabel={`${card.quantity} possedute`}
            style={styles.quantity}>
            {card.quantity}
          </ThemedText>
        </>
      )}
      <IconButton
        icon="plus"
        label={`Aggiungi una copia di ${card.name}`}
        color={text}
        onPress={() => onChange(card, 1)}
      />
    </View>
  );
}

function IconButton(props: {
  icon: "plus" | "minus" | "close";
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [styles.icon, pressed && styles.dimmed]}>
      <AntDesign name={props.icon} size={20} color={props.color} />
    </Pressable>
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

  useEffect(() => {
    reload().catch((e) => console.warn("listCards", e));
  }, [reload]);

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
  card: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6, minHeight: 60 },
  quantity: { minWidth: 28, textAlign: "center", fontWeight: "600" },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  textButton: { minHeight: 48, justifyContent: "center", paddingHorizontal: 8 },
  dimmed: { opacity: 0.5 },
  message: { paddingVertical: 24, textAlign: "center" },
});
