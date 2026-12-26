import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { MainButton, TextButton } from "@/components/buttons";
import { DeckJudgement, DeckWork } from "@/components/deck-judgement";
import { DeckMana } from "@/components/deck-mana";
import { DeckFan, DeckSection } from "@/components/deck-parts";
import { OwnershipNote, OwnershipSummary } from "@/components/deck-ownership";
import { DeckPiles } from "@/components/deck-piles";
import { DeckSwaps } from "@/components/deck-swaps";
import { DeckWants } from "@/components/deck-wants";
import { Loading } from "@/components/loading";
import { ManaCost, ManaText } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { downloadMana, savedMana } from "@/src/collection/details";
import { deckTint } from "@/src/decks/deckTint";
import {
  groupsOf,
  hasJudgement,
  listAsText,
  sectionsOf,
  type SectionId,
} from "@/src/decks/deckView";
import { landsToLookUp, withLandMana } from "@/src/decks/mana";
import {
  deckOwnership,
  onlyMissing,
  ownershipOf,
  summaryOf,
  type DeckOwnership,
} from "@/src/decks/ownership";
import { leaveShared, sharingError } from "@/src/decks/sharing";
import { deleteDeck, getDeck, getShared, type SavedDeck } from "@/src/decks/store";
import { FAN_CONTENT } from "@/src/fanContent";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
import { LANG, t, translate } from "@/src/i18n/t";

export type SectionProps = { deck: SavedDeck; onOpen: (cardId: string) => void };
/** Per le sezioni con le carte: `shown` ha solo quelle da mostrare; `owned` manca se non si legge. */
export type CardsProps = SectionProps & { shown: SavedDeck; owned?: DeckOwnership };

const CONTENT: Record<SectionId, (props: CardsProps) => React.ReactNode> = {
  pile: DeckPiles,
  mana: DeckMana,
  giudizi: DeckJudgement,
  lavori: DeckWork,
  scambi: DeckSwaps,
  desideri: DeckWants,
  lista: CardList,
  fonti: Sources,
};

type Props = {
  userId: string;
  id: string;
  /** Mazzo di un'altra persona: si legge soltanto, e `id` e' quello dell'accesso. */
  shared?: boolean;
  /** Chiamata dopo aver rimosso il mazzo, o rinunciato a uno condiviso. */
  onRemoved: () => void;
};

export function DeckDetails({ userId, id, shared = false, onRemoved }: Props) {
  const { freshSession } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { muted } = useColors();
  /** null: il mazzo non c'e' o non si legge. */
  const [deck, setDeck] = useState<SavedDeck | null>();
  const [owned, setOwned] = useState<DeckOwnership>();
  const [wantsMissing, setWantsMissing] = useState(false);
  const [ownerName, setOwnerName] = useState<string | null>(null);

  // Si rilegge a ogni ritorno: le carte e la collezione si cambiano in un'altra schermata.
  const reload = useCallback(() => {
    const controller = new AbortController();
    const load = async () => {
      const found = shared
        ? await getShared(userId, id)
        : { deck: await getDeck(userId, id), ownerName: null };
      const deck = found?.deck ?? null;
      // Il mazzo si legge anche se il confronto non riesce.
      const owned = deck && (await deckOwnership(userId, deck, shared).catch(warn));
      setOwnerName(found?.ownerName ?? null);
      setOwned(owned ?? undefined);
      const lands = deck ? landsToLookUp(deck) : [];
      const produced = await savedMana(userId, lands);
      setDeck(deck && withLandMana(deck, produced));
      // Il mazzo e' gia' aperto: la sezione sul mana si aggiunge appena arrivano i dati, una volta sola.
      const missing = lands.filter((id) => !produced.has(id));
      if (!deck || !missing.length) return;
      try {
        await downloadMana(userId, missing, controller.signal);
        const complete = await savedMana(userId, lands);
        if (!controller.signal.aborted) setDeck(withLandMana(deck, complete));
      } catch (e) {
        if (!controller.signal.aborted) console.warn("downloadMana", e);
      }
    };
    load().catch((e) => {
      console.warn("getDeck", e);
      setDeck(null);
    });
    return () => controller.abort();
  }, [userId, id, shared]);
  useFocusEffect(reload);

  if (deck === undefined) {
    return (
      <ThemedView style={styles.screen}>
        <Loading label={t`Apro il mazzo…`} />
      </ThemedView>
    );
  }
  if (deck === null) {
    return (
      <ThemedView style={[styles.screen, styles.padded]}>
        <ThemedText>{t`Questo mazzo non c’è più.`}</ThemedText>
      </ThemedView>
    );
  }

  const remove = () =>
    Alert.alert(
      t`Rimuovere il mazzo?`,
      t`«${deck.nome}» sparirà da tutti i tuoi dispositivi, e chi lo vedeva su invito non lo vedrà più. Le carte della collezione restano.`,
      [
        { text: t`Annulla`, style: "cancel" },
        {
          text: t`Rimuovi`,
          style: "destructive",
          onPress: () =>
            void deleteDeck(userId, id)
              .then(onRemoved)
              .catch((e) => {
                console.warn("deleteDeck", e);
                Alert.alert(t`Mazzo non rimosso`, t`Riprova.`);
              }),
        },
      ]
    );
  const leave = () =>
    Alert.alert(
      t`Togliere il mazzo condiviso?`,
      t`Non vedrai più «${deck.nome}». Per riaverlo servirà un nuovo invito.`,
      [
        { text: t`Annulla`, style: "cancel" },
        {
          text: t`Togli`,
          style: "destructive",
          onPress: () =>
            void freshSession()
              .then((session) => leaveShared(session, id))
              .then(onRemoved)
              .catch((e) => {
                console.warn("leaveShared", e);
                Alert.alert(t`Mazzo non tolto`, sharingError(e));
              }),
        },
      ]
    );
  const openCard = (cardId: string) => {
    const { oracleId, nome } = deck.carte[cardId];
    if (oracleId) router.push({ pathname: "/card", params: { oracleId, name: nome } });
  };
  // Se intanto le carte sono arrivate tutte, il filtro non c'e' piu'.
  const isFiltered = wantsMissing && !!owned && summaryOf(deck, owned).mancanti > 0;
  const shown = isFiltered ? onlyMissing(deck, owned) : deck;
  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Opening deck={deck} onOpen={openCard} />
        {owned && (
          <OwnershipSummary
            deck={deck}
            owned={owned}
            isFiltered={isFiltered}
            onFilter={() => setWantsMissing(!isFiltered)}
          />
        )}
        <View style={styles.access}>
          {shared ? (
            <ThemedText
              style={{
                color: muted,
              }}>{t`Condiviso da ${ownerName ?? t`un altro utente`} · sola lettura`}</ThemedText>
          ) : (
            <>
              {deck.origine === "app" && (
                <TextButton
                  icon="edit"
                  label={t`Modifica le carte`}
                  onPress={() => router.push({ pathname: "/build", params: { id } })}
                />
              )}
              <MainButton
                icon="user-add"
                label={t`Condividi il mazzo`}
                onPress={() => router.push({ pathname: "/share", params: { id, name: deck.nome } })}
              />
            </>
          )}
        </View>
        {sectionsOf(deck).map(({ id, title }) => {
          const Content = CONTENT[id];
          return (
            // La lista ripete le carte delle pile: si apre quando serve.
            <DeckSection key={id} title={title} startsClosed={id === "lista"}>
              <Content deck={deck} onOpen={openCard} shown={shown} owned={owned} />
            </DeckSection>
          );
        })}
        <View style={styles.remove}>
          {shared ? (
            <TextButton icon="close" label={t`Togli dai miei mazzi`} onPress={leave} />
          ) : (
            <TextButton icon="delete" label={t`Rimuovi il mazzo`} onPress={remove} />
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const warn = (e: unknown) => console.warn("deckOwnership", e);

function Opening({ deck, onOpen }: SectionProps) {
  // Lo spazio della pagina, che accanto a menu ed elenco non e' tutta la finestra.
  const [width, setWidth] = useState(0);
  const { isDark } = useTheme();
  const tint = deckTint(deck.tinta, isDark);
  const figures = [
    [String(deck.tot), t`carte`],
    [String(deck.terre), t`terre`],
    [String(deck.creature), t`creature`],
    [decimal(deck.media), t`costo medio`],
    ...(deck.bracket ? [[deck.bracket.valore, "Bracket"]] : []),
  ];
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.opening, { backgroundColor: tint.background }]}>
      <DeckFan deck={deck} width={Math.max(width - 32, 0)} onOpen={onOpen} />
      <ManaCost cost={deck.ci.map((c) => `{${c}}`).join("") || "{C}"} size={26} label={t`Colori`} />
      <View>
        <ThemedText type="title" accessibilityRole="header" style={{ color: tint.text }}>
          {deck.nome}
        </ThemedText>
        {deck.commander.nome !== deck.nome && (
          <ThemedText style={{ color: tint.muted }}>{deck.commander.nome}</ThemedText>
        )}
      </View>
      {!!deck.intro && <ManaText text={deck.intro} style={{ color: tint.text, maxWidth: 860 }} />}
      <View style={styles.figures}>
        {figures.map(([value, label]) => (
          <View key={label} accessible accessibilityLabel={`${label}: ${value}`}>
            <ThemedText type="title" style={[styles.figure, { color: tint.accent }]}>
              {value}
            </ThemedText>
            <ThemedText style={[styles.small, { color: tint.muted }]}>{label}</ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

function CardList({ deck, onOpen, shown, owned }: CardsProps) {
  const { divider } = useColors();
  return (
    <>
      <TextButton
        icon="share-alt"
        label={t`Invia la lista come testo`}
        onPress={() => {
          Share.share({ message: listAsText(deck) }).catch((e) => console.warn("share", e));
        }}
      />
      {groupsOf(shown).map((group) => (
        <View key={group.name} style={styles.group}>
          <ThemedText type="defaultSemiBold" accessibilityRole="header">
            {translate(group.name)} ({group.count})
          </ThemedText>
          {group.lines.map((line) => {
            const card = deck.carte[line.cardId];
            const copies = ownershipOf(deck, line.cardId, owned);
            return (
              <Pressable
                key={line.cardId}
                accessibilityHint={card.oracleId ? t`Mostra la carta` : undefined}
                accessibilityRole="button"
                disabled={!card.oracleId}
                onPress={() => onOpen(line.cardId)}
                style={({ pressed }) => [
                  styles.line,
                  { borderColor: divider },
                  pressed && styles.dimmed,
                ]}>
                <ThemedText style={styles.count}>{line.quantita}</ThemedText>
                <View style={styles.grow}>
                  <ThemedText>{line.nome}</ThemedText>
                  {copies && <OwnershipNote card={copies} />}
                </View>
                {/* Per le carte doppie basta il costo del fronte. */}
                <ManaCost cost={card.costo.split(" // ")[0]} size={18} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </>
  );
}

function Sources({ deck }: SectionProps) {
  const { muted } = useColors();
  return (
    <View style={styles.sources}>
      <ThemedText>
        {deck.origine === "app" ? t`Composto nell’app. Ultima modifica:` : t`Lista e giudizi al`}{" "}
        {longDate(deck.data)}.
      </ThemedText>
      {/* Con i giudizi, i limiti stanno accanto a loro. */}
      {!!deck.limiti && !hasJudgement(deck) && <ThemedText>{deck.limiti}</ThemedText>}
      {deck.fonti?.map((f) => (
        <ThemedText key={f.percorso} style={[styles.small, { color: muted }]}>
          {f.descrizione}: {f.percorso}
        </ThemedText>
      ))}
      <ThemedText
        style={[
          styles.small,
          { color: muted },
        ]}>{t`Immagini e dati delle carte: Scryfall. ${FAN_CONTENT}`}</ThemedText>
    </View>
  );
}

// Senza Intl: su Android dipende dalla versione del motore.
const decimal = (n: number) => n.toFixed(2).replace(".", LANG === "it" ? "," : ".");
const MONTHS =
  t`gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre`.split(
    " "
  );
function longDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return MONTHS[month - 1] && day ? `${day} ${MONTHS[month - 1]} ${year}` : iso;
}

const styles = StyleSheet.create({
  access: { padding: 16, gap: 8 },
  remove: { padding: 8, alignItems: "flex-start" },
  screen: { flex: 1 },
  padded: { padding: 16 },
  grow: { flex: 1 },
  small: { fontSize: 14, lineHeight: 20 },
  opening: { padding: 16, paddingBottom: 24, gap: 16, overflow: "hidden" },
  figures: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 8 },
  figure: { fontSize: 26, lineHeight: 34 },
  group: { paddingTop: 12, paddingBottom: 8 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  count: { minWidth: 24 },
  sources: { gap: 8, paddingBottom: 8 },
  dimmed: { opacity: 0.5 },
});
