import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton, TextButton } from "@/components/buttons";
import { Mark } from "@/components/logo";
import { pickText } from "@/components/pick-text";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import {
  hasEdition,
  importCards,
  listCards,
  planImport,
  type OwnedCard,
} from "@/src/collection/collection";
import { parseCards, resolveCards, type ImportResult } from "@/src/collection/importFile";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

const MAX_FILE_BYTES = 5_000_000;

type Step =
  | { name: "start"; error?: string }
  | { name: "reading"; done: number }
  | { name: "review"; result: ImportResult; before: OwnedCard[]; changes: OwnedCard[] }
  | { name: "saving" }
  | { name: "done"; total: number };

export default function ImportScreen() {
  const { session } = useAuth();
  return session && <Import userId={session.user.id} />;
}

function Import({ userId }: { userId: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "start" });
  const controller = useRef<AbortController>(undefined);

  // Chi torna indietro a meta' non deve lasciare la ricerca in corso.
  useEffect(() => () => controller.current?.abort(), []);

  async function pick() {
    const current = new AbortController();
    controller.current = current;
    try {
      const picked = await pickText(MAX_FILE_BYTES, () => setStep({ name: "reading", done: 0 }));
      if (!picked) return;
      const file = picked.text === null ? null : parseCards(picked.text);
      if (!file?.rows.length) {
        return setStep({
          name: "start",
          error: t`Nel file non ci sono carte leggibili. Serve un CSV o una lista di testo.`,
        });
      }
      const result = await resolveCards(
        file,
        (done) => setStep({ name: "reading", done }),
        current.signal
      );
      const before = await listCards(userId);
      if (current.signal.aborted) return;
      setStep({ name: "review", result, before, changes: planImport(before, result.cards) });
    } catch (e) {
      if (current.signal.aborted) return;
      console.warn("import", e);
      setStep({
        name: "start",
        error: t`Lettura non riuscita. Controlla la connessione e riprova.`,
      });
    }
  }

  async function save(cards: OwnedCard[]) {
    setStep({ name: "saving" });
    try {
      await importCards(userId, cards);
      setStep({ name: "done", total: count(await listCards(userId)) });
    } catch (e) {
      console.warn("importCards", e);
      setStep({
        name: "start",
        error: t`Importazione non riuscita: nessuna carta è stata aggiunta.`,
      });
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {step.name === "start" && (
          <>
            <ThemedText>{t`Scegli un file CSV, per esempio quello esportato da ManaBox, oppure una lista di testo con una carta per riga, come «2 Lightning Bolt (M10) 146».`}</ThemedText>
            <ThemedText>{t`Prima di salvare vedrai un riepilogo. Le carte che hai già non vengono sommate: la collezione arriva almeno alle quantità del file.`}</ThemedText>
            {step.error && (
              <ThemedText accessibilityRole="alert" style={{ color: colors.error }}>
                {step.error}
              </ThemedText>
            )}
            <MainButton icon="folder-open" label={t`Scegli il file`} onPress={() => void pick()} />
            <TextButton
              icon="switcher"
              label={t`Importa invece dei mazzi`}
              onPress={() => router.replace("/import-decks")}
            />
          </>
        )}

        {step.name === "reading" && (
          <ThemedText accessibilityLiveRegion="polite">{t`Ricerca delle carte su Scryfall… ${Math.round(step.done * 100)}%`}</ThemedText>
        )}

        {step.name === "review" && (
          <Review step={step} onSave={() => void save(step.result.cards)} />
        )}

        {step.name === "saving" && <ThemedText>{t`Salvataggio in corso…`}</ThemedText>}

        {step.name === "done" && (
          <>
            <Mark size={96} />
            <ThemedText type="subtitle">{t`Importazione completata`}</ThemedText>
            <ThemedText>{t`La tua collezione ha ${copiesOf(step.total)}.`}</ThemedText>
            <MainButton
              icon="arrow-left"
              label={t`Torna alla collezione`}
              onPress={() => router.back()}
            />
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function Review({ step, onSave }: { step: Extract<Step, { name: "review" }>; onSave: () => void }) {
  const { result, before, changes } = step;
  const inFile = count(result.cards);
  const withEdition = count(result.cards.filter(hasEdition));
  const old = new Map(before.map((c) => [c.cardId, c.quantity]));
  const added = changes.reduce((sum, c) => sum + c.quantity - (old.get(c.cardId) ?? 0), 0);
  const assigned = changes
    .filter((c) => !hasEdition(c))
    .reduce((sum, c) => sum + Math.max(0, (old.get(c.cardId) ?? 0) - c.quantity), 0);

  return (
    <>
      <ThemedText type="subtitle">{t`Riepilogo`}</ThemedText>
      <ThemedText>{t`Carte riconosciute nel file: ${inFile}. Con edizione: ${withEdition}. Con edizione da scegliere: ${inFile - withEdition}.`}</ThemedText>
      <ThemedText type="defaultSemiBold">
        {changes.length
          ? t`Da aggiungere: ${copiesOf(added)}.`
          : t`Hai già tutte queste carte: non c’è nulla da aggiungere.`}
        {assigned > 0 && t` Copie a cui assegnare l’edizione: ${assigned}.`}
      </ThemedText>
      {changes.length > 0 && <MainButton icon="import" label={t`Importa`} onPress={onSave} />}
      <Lines
        title={t`Edizione dubbia`}
        hint={t`La carta è riconosciuta, l’edizione no: potrai sceglierla dopo.`}
        lines={result.doubtful}
      />
      <Lines
        title={t`Non riconosciute`}
        hint={t`Queste righe non verranno importate.`}
        lines={result.unknown}
      />
    </>
  );
}

const MAX_LINES = 100;

function Lines(props: { title: string; hint: string; lines: string[] }) {
  const { muted } = useColors();
  const { lines } = props;
  if (!lines.length) return null;
  return (
    <View>
      <ThemedText type="defaultSemiBold">
        {props.title}: {lines.length}
      </ThemedText>
      <ThemedText style={{ color: muted }}>{props.hint}</ThemedText>
      {lines.slice(0, MAX_LINES).map((line, i) => (
        <ThemedText key={i} numberOfLines={2}>
          {line}
        </ThemedText>
      ))}
      {lines.length > MAX_LINES && (
        <ThemedText>{t`…e altre ${lines.length - MAX_LINES}.`}</ThemedText>
      )}
    </View>
  );
}

const count = (cards: OwnedCard[]) => cards.reduce((sum, c) => sum + c.quantity, 0);
const copiesOf = (n: number) => (n === 1 ? t`1 carta` : t`${n} carte`);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, maxWidth: 760 },
});
