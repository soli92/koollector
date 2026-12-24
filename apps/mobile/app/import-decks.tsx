import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton } from "@/components/buttons";
import { Mark } from "@/components/logo";
import { pickText } from "@/components/pick-text";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { downloadDetails } from "@/src/collection/details";
import {
  compareDecks,
  parsePackage,
  unknownCards,
  type DeckChange,
} from "@/src/decks/importPackage";
import { getDeck, saveDecks } from "@/src/decks/store";
import { useColors } from "@/src/theme/ThemeContext";

const MAX_FILE_BYTES = 2_000_000;

type Step =
  | { name: "start"; error?: string }
  | { name: "busy" }
  | { name: "review"; changes: DeckChange[] }
  | { name: "done"; saved: number };

export default function ImportDecksScreen() {
  const { session } = useAuth();
  return session && <ImportDecks userId={session.user.id} />;
}

function ImportDecks({ userId }: { userId: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "start" });

  async function pick() {
    try {
      const picked = await pickText(MAX_FILE_BYTES, () => setStep({ name: "busy" }));
      if (!picked) return;
      if (picked.text === null) {
        return setStep({ name: "start", error: "Il file supera 2 MB: è troppo grande." });
      }
      const file = parsePackage(picked.text);
      if (!file.ok) return setStep({ name: "start", error: file.error });
      const saved = await Promise.all(file.decks.map((d) => getDeck(userId, d.id)));
      setStep({ name: "review", changes: compareDecks(saved, file.decks) });
    } catch (e) {
      console.warn("import-decks", e);
      setStep({ name: "start", error: "Lettura del file non riuscita. Riprova." });
    }
  }

  async function save(changes: DeckChange[]) {
    setStep({ name: "busy" });
    try {
      const decks = changes.map((c) => c.deck);
      await saveDecks(userId, decks);
      setStep({ name: "done", saved: decks.length });
      downloadTexts(
        userId,
        decks.flatMap((d) => Object.values(d.carte))
      );
    } catch (e) {
      console.warn("saveDecks", e);
      setStep({ name: "start", error: "Importazione non riuscita: i mazzi sono come prima." });
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {step.name === "start" && (
          <>
            <ThemedText>
              Scegli il pacchetto dei mazzi preparato dalla factory: è un file JSON, per esempio
              «koollector-mazzi-2026-12-24.json».
            </ThemedText>
            <ThemedText>
              Prima di salvare vedrai un riepilogo. La tua collezione non cambia.
            </ThemedText>
            {step.error && (
              <ThemedText accessibilityRole="alert" style={{ color: colors.error }}>
                {step.error}
              </ThemedText>
            )}
            <MainButton icon="folder-open" label="Scegli il file" onPress={() => void pick()} />
          </>
        )}

        {step.name === "busy" && (
          <ThemedText accessibilityLiveRegion="polite">Un momento…</ThemedText>
        )}

        {step.name === "review" && (
          <Review changes={step.changes} onSave={(changed) => void save(changed)} />
        )}

        {step.name === "done" && (
          <>
            <Mark size={96} />
            <ThemedText type="subtitle">Importazione completata</ThemedText>
            <ThemedText>
              {step.saved === 1 ? "1 mazzo salvato" : `${step.saved} mazzi salvati`} su questo
              telefono, leggibili anche senza rete.
            </ThemedText>
            <MainButton
              icon="switcher"
              label="Vai ai mazzi"
              onPress={() => router.dismissTo("/decks")}
            />
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const STATUS = { new: "nuovo", updated: "da aggiornare", same: "già salvato, identico" };

function Review(props: { changes: DeckChange[]; onSave: (changed: DeckChange[]) => void }) {
  const { muted, error } = useColors();
  const changed = props.changes.filter((c) => c.status !== "same");
  const unknown = unknownCards(props.changes.map((c) => c.deck));
  return (
    <>
      <ThemedText type="subtitle">Riepilogo</ThemedText>
      {props.changes.map(({ deck, status, isOlder }) => (
        <View key={deck.id}>
          <ThemedText type="defaultSemiBold">{deck.nome}</ThemedText>
          <ThemedText style={{ color: muted }}>
            {deck.tot} carte, {STATUS[status]}
          </ThemedText>
          {isOlder && (
            <ThemedText style={{ color: error }}>
              Il mazzo che hai già viene da un report più recente: importando torni indietro.
            </ThemedText>
          )}
        </View>
      ))}
      {unknown.length > 0 && (
        <View>
          <ThemedText type="defaultSemiBold">Carte non riconosciute: {unknown.length}</ThemedText>
          <ThemedText style={{ color: muted }}>
            Restano nel mazzo, ma il loro dettaglio non si può aprire.
          </ThemedText>
          <ThemedText>{unknown.join(", ")}</ThemedText>
        </View>
      )}
      {changed.length ? (
        <MainButton
          icon="import"
          label={changed.length === 1 ? "Importa 1 mazzo" : `Importa ${changed.length} mazzi`}
          onPress={() => props.onSave(changed)}
        />
      ) : (
        <ThemedText type="defaultSemiBold">Hai già questi mazzi: non c’è nulla da fare.</ThemedText>
      )}
    </>
  );
}

/** Continua anche se si cambia schermata. Se manca la rete, ogni carta si scarica quando si apre. */
function downloadTexts(userId: string, cards: { oracleId: string | null }[]) {
  const ids = [...new Set(cards.flatMap((c) => c.oracleId ?? []))];
  downloadDetails(userId, new AbortController().signal, ids).catch((e) =>
    console.warn("deck details", e)
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16 },
});
