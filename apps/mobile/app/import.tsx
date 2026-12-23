import { getDocumentAsync, type DocumentPickerAsset } from "expo-document-picker";
import { File } from "expo-file-system";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/src/auth/AuthContext";
import {
  hasEdition,
  importCards,
  listCards,
  planImport,
  type OwnedCard,
} from "@/src/collection/collection";
import { parseCards, resolveCards, type ImportResult } from "@/src/collection/importFile";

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
      const picked = await getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      if (picked.canceled) return;
      setStep({ name: "reading", done: 0 });
      const text = await readText(picked.assets[0]);
      const file = text === null ? null : parseCards(text);
      if (!file?.rows.length) {
        return setStep({
          name: "start",
          error: "Nel file non ci sono carte leggibili. Serve un CSV o una lista di testo.",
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
      setStep({ name: "start", error: "Lettura non riuscita. Controlla la connessione e riprova." });
    }
  }

  async function save(cards: OwnedCard[]) {
    setStep({ name: "saving" });
    try {
      await importCards(userId, cards);
      setStep({ name: "done", total: count(await listCards(userId)) });
    } catch (e) {
      console.warn("importCards", e);
      setStep({ name: "start", error: "Importazione non riuscita: nessuna carta è stata aggiunta." });
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {step.name === "start" && (
          <>
            <ThemedText>
              Scegli un file CSV, per esempio quello esportato da ManaBox, oppure una lista di testo
              con una carta per riga, come «2 Lightning Bolt (M10) 146».
            </ThemedText>
            <ThemedText>
              Prima di salvare vedrai un riepilogo. Le carte che hai già non vengono sommate: la
              collezione arriva almeno alle quantità del file.
            </ThemedText>
            {step.error && <ThemedText accessibilityRole="alert">{step.error}</ThemedText>}
            <MainButton label="Scegli il file" onPress={() => void pick()} />
          </>
        )}

        {step.name === "reading" && (
          <ThemedText accessibilityLiveRegion="polite">
            Ricerca delle carte su Scryfall… {Math.round(step.done * 100)}%
          </ThemedText>
        )}

        {step.name === "review" && <Review step={step} onSave={() => void save(step.result.cards)} />}

        {step.name === "saving" && <ThemedText>Salvataggio in corso…</ThemedText>}

        {step.name === "done" && (
          <>
            <ThemedText type="subtitle">Importazione completata</ThemedText>
            <ThemedText>
              La tua collezione ha {plural(step.total, "carta", "carte")}. Torna all’elenco e tocca
              «Sincronizza» per salvarle online.
            </ThemedText>
            <MainButton label="Torna alla collezione" onPress={() => router.back()} />
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function Review({
  step,
  onSave,
}: {
  step: Extract<Step, { name: "review" }>;
  onSave: () => void;
}) {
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
      <ThemedText type="subtitle">Riepilogo</ThemedText>
      <ThemedText>
        Nel file: {plural(inFile, "carta riconosciuta", "carte riconosciute")}, di cui {withEdition}{" "}
        con edizione e {inFile - withEdition} con edizione da scegliere.
      </ThemedText>
      <ThemedText type="defaultSemiBold">
        {changes.length
          ? `Da aggiungere: ${plural(added, "carta", "carte")}.`
          : "Hai già tutte queste carte: non c’è nulla da aggiungere."}
        {assigned > 0 && ` Copie a cui assegnare l’edizione: ${assigned}.`}
      </ThemedText>
      {changes.length > 0 && <MainButton label="Importa" onPress={onSave} />}
      <Lines
        title="Edizione dubbia"
        hint="La carta è riconosciuta, l’edizione no: potrai sceglierla dopo."
        lines={result.doubtful}
      />
      <Lines
        title="Non riconosciute"
        hint="Queste righe non verranno importate."
        lines={result.unknown}
      />
    </>
  );
}

const MAX_LINES = 100;

function Lines(props: { title: string; hint: string; lines: string[] }) {
  const muted = useThemeColor({}, "icon");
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
      {lines.length > MAX_LINES && <ThemedText>…e altre {lines.length - MAX_LINES}.</ThemedText>}
    </View>
  );
}

function MainButton(props: { label: string; onPress: () => void }) {
  const text = useThemeColor({}, "text");
  const background = useThemeColor({}, "background");
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: text }, pressed && styles.dimmed]}>
      <ThemedText style={{ color: background, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

/** null se il file e' troppo grande per essere una lista di carte. */
async function readText(asset: DocumentPickerAsset): Promise<string | null> {
  if ((asset.size ?? 0) > MAX_FILE_BYTES) return null;
  return asset.file ? asset.file.text() : new File(asset.uri).text(); // `file` c'e' solo sul web
}

const count = (cards: OwnedCard[]) => cards.reduce((sum, c) => sum + c.quantity, 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16 },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  dimmed: { opacity: 0.6 },
});
