import type { CameraView } from "expo-camera";
import * as Haptics from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useRef, useState, type RefObject } from "react";
import { AppState, StyleSheet, View } from "react-native";

import { Chip, MainButton, TextButton } from "@/components/buttons";
import { CardImage } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import { readPhoto } from "@/components/read-photo";
import { editionLabel, throttled } from "@/src/collection/scryfall";
import { identify } from "@/src/scan/identify";
import { addScan, changeScan, copiesIn, type ScanSession } from "@/src/scan/session";
import { answer, look, START } from "@/src/scan/watch";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

const HINT = t`Tocca «Inizia» e passa le carte una alla volta nel riquadro: si contano da sole.`;
/** Senza carte nuove per tutto questo tempo la fotocamera smette di scattare. */
const IDLE_MS = 45_000;
const BREATH_MS = 100;
const MAX_FAILURES = 3;

/** I comandi della scansione continua, sotto la fotocamera. */
export function ContinuousScan(props: {
  camera: RefObject<CameraView | null>;
  isReady: boolean;
  session: ScanSession;
  onChange: (change: (session: ScanSession) => ScanSession) => void;
  onReview: () => void;
}) {
  const { camera, isReady, session, onChange } = props;
  const { muted } = useColors();
  const [isRunning, setIsRunning] = useState(false);
  const [message, setMessage] = useState(HINT);
  const [vibrates, setVibrates] = useState(true);
  const vibratesNow = useRef(vibrates);
  /** L'ultima carta letta da quando si e' qui: solo questa si annulla con un tocco. */
  const [canUndo, setCanUndo] = useState(false);
  const [last] = session.items;
  const count = copiesIn(session.items);

  useEffect(() => {
    vibratesNow.current = vibrates;
  }, [vibrates]);

  useEffect(() => {
    if (!isRunning || !isReady) return;
    const controller = new AbortController();
    const { signal } = controller;
    const run = throttled(signal);
    const pause = (why: string) => {
      controller.abort();
      setMessage(why);
      setIsRunning(false);
    };

    const read = async () => {
      let watch = START;
      let failures = 0;
      let lastNew = Date.now();
      while (!signal.aborted) {
        const start = Date.now();
        try {
          const lines = await readPhoto(camera.current!, true);
          if (signal.aborted) return;
          failures = 0;
          const seen = look(watch, lines);
          watch = seen.watch;
          if (seen.ask) {
            const match = await identify(lines, signal, run);
            if (signal.aborted) return;
            const result = answer(watch, lines, match);
            watch = result.watch;
            const { found } = result;
            if (found) {
              lastNew = Date.now();
              if (vibratesNow.current) buzz(found.sure);
              onChange((s) => ({ ...s, items: addScan(s.items, found) }));
              setCanUndo(true);
              setMessage(t`Contata. Passa alla prossima.`);
            } else if (result.gaveUp) {
              setMessage(t`Questa carta non si riconosce: raddrizzala, oppure aggiungila a mano.`);
            }
          }
        } catch (e) {
          if (signal.aborted) return;
          console.warn("continuous scan", e);
          // Uno scatto puo' fallire; se si ripete e' la rete o la fotocamera.
          if (++failures >= MAX_FAILURES) {
            return pause(t`In pausa: controlla la connessione e tocca «Riprendi».`);
          }
        }
        const ms = Date.now() - start;
        onChange((s) => ({ ...s, ms: s.ms + ms, reads: s.reads + 1 }));
        if (Date.now() - lastNew > IDLE_MS) {
          return pause(t`In pausa: da un po’ non arrivano carte nuove.`);
        }
        await new Promise((r) => setTimeout(r, BREATH_MS));
      }
    };
    void read();

    // Dallo sfondo la fotocamera non scatta.
    const background = AppState.addEventListener("change", (state) => {
      if (state !== "active") pause(t`In pausa.`);
    });
    activateKeepAwakeAsync().catch(() => {});
    return () => {
      controller.abort();
      background.remove();
      void deactivateKeepAwake().catch(() => {});
    };
  }, [isRunning, isReady, camera, onChange]);

  function toggle() {
    setMessage(
      isRunning ? t`In pausa.` : t`Tieni ferma ogni carta finché non viene contata, poi toglila.`
    );
    setIsRunning(!isRunning);
  }
  const change = (delta: 1 | -1) => {
    onChange((s) => ({ ...s, items: changeScan(s.items, last, delta) }));
    if (delta < 0) {
      setCanUndo(false);
      setMessage(t`Tolta: ${last.card.name}.`);
    }
  };

  return (
    <>
      <View style={styles.actions}>
        <MainButton
          disabled={!isReady}
          icon={isRunning ? "pause-circle" : "play-circle"}
          label={isRunning ? t`Pausa` : count > 0 ? t`Riprendi` : t`Inizia`}
          onPress={toggle}
        />
        {count > 0 && (
          <MainButton
            icon="unordered-list"
            label={t`Controlla (${count})`}
            onPress={() => {
              setIsRunning(false);
              props.onReview();
            }}
          />
        )}
      </View>
      <ThemedText accessibilityLiveRegion="polite">{message}</ThemedText>
      {last && (
        <View style={styles.last}>
          <CardImage key={last.card.cardId} imageUrl={last.card.imageUrl} width={56} />
          <View style={styles.grow}>
            <ThemedText type="defaultSemiBold">
              {last.card.name}
              {last.quantity > 1 && ` × ${last.quantity}`}
            </ThemedText>
            <ThemedText style={{ color: muted }}>
              {last.sure ? editionLabel(last.card) : t`Nome da controllare`}
            </ThemedText>
          </View>
        </View>
      )}
      {last && canUndo && (
        <View style={styles.actions}>
          <TextButton icon="undo" label={t`Annulla l’ultima`} onPress={() => change(-1)} />
          <TextButton icon="plus" label={t`Un’altra copia`} onPress={() => change(1)} />
        </View>
      )}
      <View style={styles.actions}>
        <Chip label={t`Vibrazione`} selected={vibrates} onPress={() => setVibrates(!vibrates)} />
      </View>
    </>
  );
}

function buzz(sure: boolean) {
  const { Success, Warning } = Haptics.NotificationFeedbackType;
  Haptics.notificationAsync(sure ? Success : Warning).catch(() => {}); // non tutti i telefoni vibrano
}

const styles = StyleSheet.create({
  last: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
});
