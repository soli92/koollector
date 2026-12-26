import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { CardImage, Quantity } from "@/components/card";
import { Loading } from "@/components/loading";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import {
  addCards,
  importCards,
  listCards,
  withoutEdition,
  type Card,
} from "@/src/collection/collection";
import { editionLabel } from "@/src/collection/scryfall";
import { searchLabel, useCardSearch } from "@/src/collection/useCardSearch";
import {
  changeScan,
  copiesIn,
  EMPTY_SESSION,
  settleScan,
  toCards,
  type ScanItem,
  type ScanSession,
} from "@/src/scan/session";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Le carte lette, prima di registrarle: niente entra nella collezione senza passare da qui. */
export function ScanReview(props: {
  userId: string;
  session: ScanSession;
  onChange: (change: (session: ScanSession) => ScanSession) => void;
  /** Con `done`, l'elenco e' stato registrato; `added`: quante copie nuove. */
  onClose: (done?: string, added?: number) => void;
}) {
  const { userId, session, onChange, onClose } = props;
  const { items, ms, reads } = session;
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [owned, setOwned] = useState<Set<string>>();
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    listCards(userId)
      .then((cards) => setOwned(new Set(cards.map((c) => c.oracleId))))
      .catch((e) => {
        console.warn("listCards", e);
        setOwned(new Set());
      });
  }, [userId]);

  const update = (change: (items: ScanItem[]) => ScanItem[]) =>
    onChange((s) => ({ ...s, items: change(s.items) }));
  const doubtful = items.filter((i) => !i.sure);
  const count = copiesIn(items);
  const known = items.filter((i) => owned?.has(i.card.oracleId)).length;

  async function save(register: typeof addCards) {
    setIsSaving(true);
    try {
      await register(userId, toCards(items));
      onChange(() => EMPTY_SESSION);
      if (register === importCards) onClose(t`Collezione aggiornata.`);
      else onClose(count === 1 ? t`1 carta registrata.` : t`${count} carte registrate.`, count);
    } catch (e) {
      console.warn("scan review", e);
      setIsSaving(false);
      Alert.alert(t`Carte non registrate`, t`L’elenco è ancora qui. Riprova.`);
    }
  }
  const askClear = () =>
    Alert.alert(t`Eliminare l’elenco?`, t`Le carte lette non saranno registrate.`, [
      { text: t`Annulla`, style: "cancel" },
      {
        text: t`Elimina`,
        style: "destructive",
        onPress: () => {
          onChange(() => EMPTY_SESSION);
          onClose();
        },
      },
    ]);

  if (isSaving || !owned) {
    return (
      <ThemedView style={styles.waiting}>
        <Loading />
      </ThemedView>
    );
  }
  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <ThemedText type="subtitle" accessibilityRole="header">{t`Riepilogo`}</ThemedText>
        <ThemedText>
          {count === 1 ? t`1 carta letta.` : t`${count} carte lette.`}{" "}
          {doubtful.length > 0 && t`Nomi da controllare: ${doubtful.length}.`}
        </ThemedText>
        {reads > 0 && (
          <ThemedText style={{ color: colors.muted }}>
            {t`Tempo di scansione: ${duration(ms)}. Letture: ${reads}, in media ${decimal(ms / reads)} secondi l’una.`}
          </ThemedText>
        )}
        <TextButton icon="camera" label={t`Continua a scansionare`} onPress={() => onClose()} />

        {[...doubtful, ...items.filter((i) => i.sure)].map((item) => (
          <Row
            key={`${item.card.cardId} ${item.sure}`}
            item={item}
            onQuantity={(delta) => update((all) => changeScan(all, item, delta))}
            onSettle={(card) => update((all) => settleScan(all, item, card))}
          />
        ))}

        {count === 0 ? (
          <ThemedText>{t`L’elenco è vuoto.`}</ThemedText>
        ) : doubtful.length > 0 ? (
          <ThemedText type="defaultSemiBold">{t`Prima di registrare, conferma o correggi i nomi da controllare.`}</ThemedText>
        ) : (
          <>
            {known > 0 && (
              <ThemedText>{t`Alcune di queste carte sono già nella collezione. Se sono copie nuove, aggiungile. Se stai ripassando carte già registrate, scegli «Le avevo già»: si completano le edizioni e si aggiungono solo le copie che mancano.`}</ThemedText>
            )}
            <MainButton
              icon="plus"
              label={known > 0 ? t`Sono copie nuove` : t`Aggiungi alla collezione`}
              onPress={() => void save(addCards)}
            />
            {known > 0 && (
              <MainButton
                icon="check"
                label={t`Le avevo già`}
                onPress={() => void save(importCards)}
              />
            )}
          </>
        )}
        {count > 0 && <TextButton icon="delete" label={t`Elimina l’elenco`} onPress={askClear} />}
      </ScrollView>
    </ThemedView>
  );
}

function Row(props: {
  item: ScanItem;
  onQuantity: (delta: 1 | -1) => void;
  onSettle: (card: Card) => void;
}) {
  const { card, sure, quantity } = props.item;
  const colors = useColors();
  const [isFixing, setIsFixing] = useState(false);
  return (
    <View style={[styles.row, { borderColor: colors.divider }]}>
      <View style={styles.card}>
        <CardImage imageUrl={card.imageUrl} width={56} />
        <View style={styles.grow}>
          <ThemedText type="defaultSemiBold">{card.name}</ThemedText>
          {card.printedName && card.printedName !== card.name && (
            <ThemedText>{card.printedName}</ThemedText>
          )}
          <ThemedText style={{ color: colors.muted }}>{editionLabel(card)}</ThemedText>
          {!sure && (
            <ThemedText style={{ color: colors.error }}>{t`Nome da controllare`}</ThemedText>
          )}
        </View>
        <Quantity value={quantity} subject={card.name} onChange={props.onQuantity} />
      </View>
      <View style={styles.actions}>
        {!sure && (
          <TextButton icon="check" label={t`È giusta`} onPress={() => props.onSettle(card)} />
        )}
        <TextButton
          icon={isFixing ? "close" : "edit"}
          label={isFixing ? t`Lascia com’è` : t`Correggi`}
          onPress={() => setIsFixing(!isFixing)}
        />
      </View>
      {isFixing && (
        <Fix
          onPick={(found) => {
            setIsFixing(false);
            // L'edizione letta era di un'altra carta: si sceglie poi dalla collezione.
            props.onSettle(withoutEdition(found));
          }}
        />
      )}
    </View>
  );
}

const MAX_RESULTS = 6;

/** La carta giusta, cercata per nome. */
function Fix({ onPick }: { onPick: (card: Card) => void }) {
  const colors = useColors();
  const [query, setQuery] = useState("");
  const { state, results } = useCardSearch(query);
  return (
    <View style={styles.fix}>
      <SearchField
        autoFocus
        label={t`Nome della carta, in italiano o in inglese`}
        value={query}
        onChange={setQuery}
      />
      {results.slice(0, MAX_RESULTS).map((card) => (
        <Pressable
          key={card.oracleId}
          accessibilityRole="button"
          onPress={() => onPick(card)}
          style={({ pressed }) => [styles.card, pressed && styles.dimmed]}>
          <CardImage imageUrl={card.imageUrl} width={40} />
          <ThemedText style={styles.grow}>{card.name}</ThemedText>
        </Pressable>
      ))}
      <ThemedText accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
        {state === "loading" ? t`Cerco la carta…` : searchLabel(state, results.length)}
      </ThemedText>
    </View>
  );
}

const decimal = (n: number) => (n / 1000).toFixed(1).replace(".", t`,|decimali`);
const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 12, width: "100%", maxWidth: 760 },
  row: { borderBottomWidth: 1, paddingBottom: 4 },
  card: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap" },
  fix: { gap: 10, paddingBottom: 12 },
  dimmed: { opacity: 0.5 },
});
