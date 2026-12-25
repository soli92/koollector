import { useSyncExternalStore, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { MainButton } from "@/components/buttons";
import { Loading } from "@/components/loading";
import { Mark } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { t } from "@/src/i18n/t";
import { askForArchive, hasStorage, holdArchive } from "@/src/tabLock";

type State = "starting" | "blocked" | "waiting" | "asked" | "held";

// Fuori dal componente: «avanti» del browser lo ricrea, ma il posto della scheda resta lo stesso.
let state: State | null = null;
const listeners = new Set<() => void>();

function setState(next: State): void {
  state = next;
  listeners.forEach((notify) => notify());
}

const getState = (): State => state ?? "starting";

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  if (state === null) {
    state = "starting";
    void hasStorage().then((isGiven) => {
      if (!isGiven) return setState("blocked");
      holdArchive(
        () => setState("held"),
        () => setState("waiting")
      );
    });
  }
  return () => void listeners.delete(notify);
}

/** Mostra l'app in una scheda sola: due insieme non possono usare lo stesso archivio locale. */
export function OnlyTab({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, getState);

  if (state === "held") return children;
  if (state === "starting") {
    return (
      <ThemedView style={styles.full}>
        <Loading />
      </ThemedView>
    );
  }
  if (state === "blocked") {
    return (
      <ThemedView style={[styles.full, styles.message]}>
        <Mark size={96} />
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.text}>
          {t`Qui Koollector non può salvare i dati`}
        </ThemedText>
        <ThemedText style={styles.text}>
          {t`Succede nella navigazione privata. Apri il sito in una finestra normale.`}
        </ThemedText>
        <View>
          <MainButton
            icon="reload"
            label={t`Riprova`}
            onPress={() => window.location.reload()}
          />
        </View>
      </ThemedView>
    );
  }
  return (
    <ThemedView style={[styles.full, styles.message]}>
      <Mark size={96} />
      <ThemedText type="subtitle" accessibilityRole="header" style={styles.text}>
        {t`Koollector è aperto in un’altra scheda`}
      </ThemedText>
      <ThemedText style={styles.text}>
        {state === "asked"
          ? t`Se non si apre, chiudi l’altra scheda: qui continua da solo.`
          : t`Si può usare in una scheda alla volta.`}
      </ThemedText>
      <View>
        <MainButton
          busy={state === "asked"}
          disabled={state === "asked"}
          icon="swap"
          label={t`Usa qui`}
          onPress={() => {
            setState("asked");
            askForArchive();
          }}
        />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1 },
  message: { alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  text: { textAlign: "center", maxWidth: 400 },
});
