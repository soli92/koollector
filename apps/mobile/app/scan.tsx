import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, MainButton, TextButton } from "@/components/buttons";
import { CardImage } from "@/components/card";
import { Loading } from "@/components/loading";
import { Mark } from "@/components/logo";
import { readPhoto } from "@/components/read-photo";
import { ContinuousScan } from "@/components/scan-continuous";
import { ScanReview } from "@/components/scan-review";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import {
  addEdition,
  changeQuantity,
  hasEdition,
  listCards,
  type Card,
} from "@/src/collection/collection";
import { editionLabel } from "@/src/collection/scryfall";
import { identify, type Match } from "@/src/scan/identify";
import { EMPTY_SESSION, loadSession, saveSession, type ScanSession } from "@/src/scan/session";
import { t } from "@/src/i18n/t";

type State =
  | { name: "ready"; message: string }
  | { name: "reading" }
  | { name: "saving" }
  | ({ name: "found"; owned: number; unassigned: number } & Match);

const HINT = t`Metti la carta intera nel riquadro, dritta e ben illuminata.`;

export default function ScanScreen() {
  const { session } = useAuth();
  const [permission, ask] = useCameraPermissions();
  if (!session || !permission) return null;
  if (permission.granted) return <WithSession userId={session.user.id} />;
  return (
    <ThemedView style={[styles.screen, styles.permission]}>
      <Mark size={96} />
      <ThemedText>{t`Per riconoscere le carte serve la fotocamera. Le foto vengono lette su questo telefono e poi cancellate: a Scryfall arriva solo il testo letto.`}</ThemedText>
      <MainButton
        icon={permission.canAskAgain ? "camera" : "setting"}
        label={permission.canAskAgain ? t`Consenti la fotocamera` : t`Apri le impostazioni`}
        onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings())}
      />
    </ThemedView>
  );
}

/** Aspetta l'elenco lasciato a meta' l'ultima volta. */
function WithSession({ userId }: { userId: string }) {
  const [saved, setSaved] = useState<ScanSession>();
  useEffect(() => {
    loadSession(userId)
      .then(setSaved)
      .catch((e) => {
        console.warn("loadSession", e);
        setSaved(EMPTY_SESSION);
      });
  }, [userId]);
  if (saved) return <Scanner userId={userId} saved={saved} />;
  return (
    <ThemedView style={styles.waiting}>
      <Loading />
    </ThemedView>
  );
}

function Scanner({ userId, saved }: { userId: string; saved: ScanSession }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isFocused = useIsFocused();
  const camera = useRef<CameraView>(null);
  const controller = useRef<AbortController>(undefined);
  const [cameraReady, setCameraReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [state, setState] = useState<State>({ name: "ready", message: HINT });
  const [added, setAdded] = useState(0);

  const [isContinuous, setIsContinuous] = useState(saved.items.length > 0);
  const [isReviewing, setIsReviewing] = useState(false);
  const [session, setSession] = useState(saved);
  const changeSession = useCallback(
    (change: (session: ScanSession) => ScanSession) => setSession(change),
    []
  );
  // A ogni carta, non a ogni lettura.
  const { items } = session;
  const latest = useRef(session);
  useEffect(() => {
    latest.current = session;
  }, [session]);
  useEffect(() => {
    saveSession(userId, { ...latest.current, items }).catch((e) => console.warn("saveSession", e));
  }, [userId, items]);

  useEffect(() => () => controller.current?.abort(), []);
  const ready = (message: string) => setState({ name: "ready", message });

  async function scan() {
    const current = new AbortController();
    controller.current = current;
    setState({ name: "reading" });
    try {
      const lines = await readPhoto(camera.current!);
      const match = await identify(lines, current.signal);
      if (current.signal.aborted) return;
      if (!match) return ready(t`Carta non riconosciuta. Avvicinati, evita i riflessi e riprova.`);
      const same = (await listCards(userId)).filter((c) => c.oracleId === match.card.oracleId);
      setState({
        name: "found",
        ...match,
        owned: same.reduce((sum, c) => sum + c.quantity, 0),
        unassigned: same.find((c) => !hasEdition(c))?.quantity ?? 0,
      });
    } catch (e) {
      if (current.signal.aborted) return;
      console.warn("scan", e);
      ready(t`Riconoscimento non riuscito. Controlla la connessione e riprova.`);
    }
  }

  async function save(card: Card, change: () => Promise<void>, done: string) {
    setState({ name: "saving" });
    try {
      await change();
      setAdded((n) => n + 1);
      ready(t`${done}: ${card.name}. Passa alla prossima.`);
    } catch (e) {
      console.warn("scan save", e);
      ready(t`Carta non salvata. Riprova.`);
    }
  }

  function openEditions(card: Card) {
    ready(HINT);
    router.push({
      pathname: "/editions",
      params: { oracleId: card.oracleId, name: card.name, ...(card.lang && { lang: card.lang }) },
    });
  }

  const add = (card: Card) => save(card, () => changeQuantity(userId, card, 1), t`Aggiunta`);
  const assign = (card: Card) => save(card, () => addEdition(userId, card), t`Edizione assegnata`);

  if (isReviewing) {
    return (
      <ScanReview
        userId={userId}
        session={session}
        onChange={changeSession}
        onClose={(message, count = 0) => {
          setIsReviewing(false);
          setCameraReady(false);
          if (!message) return;
          setIsContinuous(false);
          setAdded((n) => n + count);
          ready(message);
        }}
      />
    );
  }
  return (
    <ThemedView style={styles.screen}>
      <View style={styles.camera}>
        {isFocused && (
          <CameraView
            ref={camera}
            animateShutter={false}
            enableTorch={torch}
            onCameraReady={() => setCameraReady(true)}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View pointerEvents="none" style={styles.frame} />
      </View>

      <ScrollView
        style={styles.panel}
        contentContainerStyle={[styles.panelContent, { paddingBottom: insets.bottom + 16 }]}>
        {isContinuous ? (
          <ContinuousScan
            camera={camera}
            isReady={cameraReady && isFocused}
            session={session}
            onChange={changeSession}
            onReview={() => setIsReviewing(true)}
          />
        ) : state.name === "found" ? (
          <Found
            state={state}
            onAdd={() => void add(state.card)}
            onAssign={() => void assign(state.card)}
            onEditions={() => openEditions(state.card)}
            onDiscard={() => ready(HINT)}
          />
        ) : (
          <>
            <ThemedText accessibilityLiveRegion="polite">
              {state.name === "ready" ? state.message : t`Lettura della carta…`}
            </ThemedText>
            <View style={styles.actions}>
              <MainButton
                label={t`Scansiona`}
                disabled={state.name !== "ready" || !cameraReady}
                icon="camera"
                busy={state.name !== "ready"}
                onPress={() => void scan()}
              />
            </View>
            {added > 0 && <ThemedText>{t`Carte registrate ora: ${added}`}</ThemedText>}
          </>
        )}
        {state.name !== "found" && (
          <View style={styles.actions}>
            <Chip
              label={t`Una alla volta`}
              selected={!isContinuous}
              onPress={() => setIsContinuous(false)}
            />
            <Chip
              label={t`Continua|scansione`}
              selected={isContinuous}
              onPress={() => {
                controller.current?.abort();
                ready(HINT);
                setIsContinuous(true);
              }}
            />
            <TextButton
              icon="bulb"
              label={torch ? t`Spegni la luce` : t`Accendi la luce`}
              onPress={() => setTorch(!torch)}
            />
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function Found(props: {
  state: Extract<State, { name: "found" }>;
  onAdd: () => void;
  onAssign: () => void;
  onEditions: () => void;
  onDiscard: () => void;
}) {
  const { card, sure, owned, unassigned } = props.state;
  const known = hasEdition(card);
  return (
    <>
      <View style={styles.found}>
        <CardImage imageUrl={card.imageUrl} width={90} />
        <View style={styles.details} accessibilityLiveRegion="polite">
          <ThemedText type="defaultSemiBold">{card.name}</ThemedText>
          {card.printedName && card.printedName !== card.name && (
            <ThemedText>{card.printedName}</ThemedText>
          )}
          <ThemedText>{known ? editionLabel(card) : t`Edizione non letta`}</ThemedText>
          {owned > 0 && (
            <ThemedText>{t`Ne hai già ${owned}${unassigned > 0 && t`, di cui ${unassigned} senza edizione`}.`}</ThemedText>
          )}
        </View>
      </View>
      {!sure && (
        <ThemedText type="defaultSemiBold">{t`Il nome non si legge bene: controlla che sia la carta giusta.`}</ThemedText>
      )}
      <View style={styles.actions}>
        {!known && (
          <MainButton icon="picture" label={t`Scegli l’edizione`} onPress={props.onEditions} />
        )}
        {known && unassigned > 0 && (
          <MainButton icon="check" label={t`È una che ho già`} onPress={props.onAssign} />
        )}
        <MainButton
          icon="plus"
          label={
            !known ? t`Aggiungi senza edizione` : unassigned ? t`È una copia nuova` : t`Aggiungi`
          }
          onPress={props.onAdd}
        />
      </View>
      <View style={styles.actions}>
        <TextButton icon="close" label={t`Non è questa`} onPress={props.onDiscard} />
        {known && (
          <TextButton icon="picture" label={t`Altre edizioni`} onPress={props.onEditions} />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  permission: { padding: 16, gap: 16 },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  camera: { flex: 1, backgroundColor: "black", alignItems: "center", justifyContent: "center" },
  frame: {
    height: "92%",
    aspectRatio: 63 / 88,
    maxWidth: "94%",
    borderWidth: 3,
    borderColor: "white",
    borderRadius: 14,
  },
  panel: { flexGrow: 0, maxHeight: "50%" },
  panelContent: { padding: 16, gap: 12 },
  found: { flexDirection: "row", gap: 16 },
  details: { flex: 1, justifyContent: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
});
