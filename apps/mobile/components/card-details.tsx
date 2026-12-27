import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { currentState } from "@/components/a11y";
import { TextButton } from "@/components/buttons";
import { CardImage, Quantity } from "@/components/card";
import { changeCopies } from "@/components/change-copies";
import { Loading } from "@/components/loading";
import { ManaCost, ManaText } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { isGuest } from "@/src/auth/storage";
import { viewCard } from "@/src/collection/cardView";
import { hasEdition, listCards, type OwnedCard } from "@/src/collection/collection";
import { fetchDetails, getDetails, type Details, type Face } from "@/src/collection/details";
import { backOf, editionLabel } from "@/src/collection/scryfall";
import { PANEL_WIDTH } from "@/src/layout/sizeClass";
import { decksContaining } from "@/src/decks/store";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

type Props = {
  userId: string;
  oracleId: string;
  cardId?: string;
  name: string;
  /** Nel riquadro accanto all'elenco, invece che a pagina intera. */
  inPanel?: boolean;
  /** Cambia quando le carte vanno rilette, per esempio dopo una sincronizzazione. */
  revision?: number;
  onChanged?: () => Promise<void>;
};

export function CardDetails(props: Props) {
  const { userId, oracleId, cardId, name, inPanel, revision, onChanged } = props;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { muted, divider, primary } = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const width = inPanel ? PANEL_WIDTH : windowWidth;
  const { session } = useAuth();
  const hasHistory = !!session && !isGuest(session);
  const [chosen, setChosen] = useState(cardId);
  const [isBack, setIsBack] = useState(false);
  const { owned, reload } = useOwned(userId, revision);
  const decks = useDecks(userId, oracleId);
  const { details, failed, retry } = useCardDetails(userId, oracleId);
  if (!owned) {
    return (
      <ThemedView style={styles.screen}>
        <Loading />
      </ThemedView>
    );
  }
  const refresh = async () => {
    await Promise.all([reload(), onChanged?.()]);
  };

  const { copies, total, shown } = viewCard(owned, oracleId, chosen);
  const hasPrint = shown !== undefined && hasEdition(shown);
  const front = (hasPrint ? shown.imageUrl : details?.imageUrl) ?? null;
  const canFlip = details?.twoSided && front !== null;
  const printedName = copies.find((c) => c.printedName && c.printedName !== c.name)?.printedName;

  const openEditions = () =>
    router.push({
      pathname: "/editions",
      params: { oracleId, name, ...(shown?.lang && { lang: shown.lang }) },
    });

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.image}>
          <CardImage
            imageUrl={canFlip && isBack ? backOf(front) : front}
            width={Math.min(width - 64, 320)}
          />
          {canFlip && (
            <TextButton
              icon="swap"
              label={isBack ? t`Mostra il fronte` : t`Mostra il retro`}
              onPress={() => setIsBack(!isBack)}
            />
          )}
          {!hasPrint && front && (
            <ThemedText
              style={[
                styles.small,
                { color: muted },
              ]}>{t`Una stampa di esempio${total > 0 && t`: l’edizione non è scelta`}.`}</ThemedText>
          )}
        </View>

        {details?.faces?.map((face, i) => (
          <FaceText key={i} face={face} isFirst={i === 0} />
        ))}
        {printedName && (
          <ThemedText style={{ color: muted }}>{t`Nome sulla carta: ${printedName}`}</ThemedText>
        )}
        {!details?.faces?.length && (
          <View>
            {!!details?.typeLine && <ThemedText>{details.typeLine}</ThemedText>}
            {!details?.faces && !failed ? (
              <Loading inline label={t`Carico il testo…`} />
            ) : (
              <ThemedText accessibilityLiveRegion="polite" style={{ color: muted }}>
                {details?.faces
                  ? t`Scryfall non ha il testo di questa carta.`
                  : t`Testo non ancora scaricato. Serve la connessione solo la prima volta.`}
              </ThemedText>
            )}
            {failed && <TextButton icon="reload" label={t`Riprova`} onPress={retry} />}
          </View>
        )}

        <View>
          <ThemedText type="defaultSemiBold" accessibilityRole="header">
            {total === 0 ? t`Non è nella collezione` : t`Le tue copie: ${total}`}
          </ThemedText>
          {copies.map((copy) => (
            <View key={copy.cardId} style={[styles.copy, { borderColor: divider }]}>
              <Pressable
                accessibilityHint={t`Mostra questa edizione`}
                accessibilityRole="button"
                {...currentState(copy === shown)}
                onPress={() => {
                  setChosen(copy.cardId);
                  setIsBack(false);
                }}
                style={({ pressed }) => [styles.edition, pressed && styles.dimmed]}>
                <ThemedText
                  style={
                    copy === shown && copies.length > 1 && { color: primary, fontWeight: "600" }
                  }>
                  {hasEdition(copy) ? editionLabel(copy) : t`Edizione non scelta`}
                </ThemedText>
              </Pressable>
              <Quantity
                value={copy.quantity}
                subject={`${copy.name}, ${editionLabel(copy)}`}
                onChange={(delta) => changeCopies(userId, copy, delta, refresh)}
              />
            </View>
          ))}
          <TextButton
            icon="appstore"
            label={copies.some((c) => !hasEdition(c)) ? t`Scegli l’edizione` : t`Tutte le edizioni`}
            onPress={openEditions}
          />
          {hasHistory && (
            <TextButton
              icon="history"
              label={t`Modifiche a questa carta`}
              onPress={() => router.push({ pathname: "/history", params: { oracleId, name } })}
            />
          )}
        </View>

        <View>
          <ThemedText type="defaultSemiBold" accessibilityRole="header">{t`Nei mazzi`}</ThemedText>
          {decks?.length === 0 && (
            <ThemedText
              style={{ color: muted }}>{t`Nessuno dei tuoi mazzi usa questa carta.`}</ThemedText>
          )}
          {decks?.map((d) => (
            <Pressable
              key={d.id}
              accessibilityHint={t`Mostra il mazzo`}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/deck", params: { id: d.id } })}
              style={({ pressed }) => [
                styles.copy,
                { borderColor: divider },
                pressed && styles.dimmed,
              ]}>
              <ThemedText style={styles.deck}>{d.nome}</ThemedText>
              <ThemedText style={{ color: muted }}>
                {d.quantita === 1 ? t`1 copia` : t`${d.quantita} copie`}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

function FaceText({ face, isFirst }: { face: Face; isFirst: boolean }) {
  const { divider } = useColors();
  return (
    <View style={[styles.face, !isFirst && [styles.nextFace, { borderColor: divider }]]}>
      <View style={styles.faceTitle}>
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.faceName}>
          {face.name}
        </ThemedText>
        <ManaCost cost={face.manaCost} />
      </View>
      <ThemedText style={styles.type}>{face.typeLine}</ThemedText>
      {face.text !== "" && face.text.split("\n").map((line, i) => <ManaText key={i} text={line} />)}
      {face.stats !== "" && <ThemedText type="defaultSemiBold">{face.stats}</ThemedText>}
    </View>
  );
}

/** Si rilegge a ogni ritorno: l'edizione si sceglie in un'altra schermata. */
function useOwned(userId: string, revision = 0) {
  const [owned, setOwned] = useState<OwnedCard[]>();
  const reload = useCallback(async () => setOwned(await listCards(userId)), [userId]);
  useFocusEffect(
    useCallback(() => {
      reload().catch((e) => console.warn("listCards", e));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision chiede solo di rileggere
    }, [reload, revision])
  );
  return { owned, reload };
}

function useDecks(userId: string, oracleId: string) {
  const [decks, setDecks] = useState<Awaited<ReturnType<typeof decksContaining>>>();
  useEffect(() => {
    decksContaining(userId, oracleId)
      .then(setDecks)
      .catch((e) => console.warn("decksContaining", e));
  }, [userId, oracleId]);
  return decks;
}

/** Prima cio' che c'e' sul telefono, poi la rete solo se manca qualcosa. */
function useCardDetails(userId: string, oracleId: string) {
  const [details, setDetails] = useState<Details | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const show = (d: Details | null) => !controller.signal.aborted && setDetails(d);
    (async () => {
      const saved = await getDetails(userId, oracleId);
      show(saved);
      if (!saved?.faces) show(await fetchDetails(userId, oracleId, controller.signal));
    })().catch((e) => {
      if (controller.signal.aborted) return;
      console.warn("details", e);
      setFailed(true);
    });
    return () => controller.abort();
  }, [userId, oracleId, attempt]);

  return {
    details,
    failed,
    retry: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 24, width: "100%", maxWidth: 720 },
  image: { alignItems: "center", gap: 8 },
  small: { fontSize: 14, lineHeight: 20, textAlign: "center" },
  face: { gap: 8 },
  nextFace: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  faceTitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  faceName: { flexShrink: 1 },
  type: { fontStyle: "italic" },
  copy: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
  edition: { flex: 1, minHeight: 48, paddingVertical: 6, justifyContent: "center" },
  deck: { flex: 1, paddingVertical: 12 },
  dimmed: { opacity: 0.5 },
});
