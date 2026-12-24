import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton, TextButton } from "@/components/buttons";
import { DeckFan, DeckSection } from "@/components/deck-parts";
import { Loading } from "@/components/loading";
import { ManaCost, ManaText } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { deckTint } from "@/src/decks/deckTint";
import { groupsOf, listAsText, sectionsOf, type SectionId } from "@/src/decks/deckView";
import { leaveShared, sharingError } from "@/src/decks/sharing";
import { deleteDeck, getDeck, getShared, type SavedDeck } from "@/src/decks/store";
import { FAN_CONTENT } from "@/src/fanContent";
import { useColors, useTheme } from "@/src/theme/ThemeContext";

type SectionProps = { deck: SavedDeck; onOpen: (cardId: string) => void };

const CONTENT: Record<SectionId, (props: SectionProps) => React.ReactNode> = {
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
  const [ownerName, setOwnerName] = useState<string | null>(null);

  // Si rilegge a ogni ritorno: le carte si cambiano in un'altra schermata.
  const reload = useCallback(() => {
    const load = async () => {
      if (!shared) return setDeck(await getDeck(userId, id));
      const found = await getShared(userId, id);
      setOwnerName(found?.ownerName ?? null);
      setDeck(found?.deck ?? null);
    };
    load().catch((e) => {
      console.warn("getDeck", e);
      setDeck(null);
    });
  }, [userId, id, shared]);
  useFocusEffect(reload);

  if (deck === undefined) {
    return (
      <ThemedView style={styles.screen}>
        <Loading label="Apro il mazzo…" />
      </ThemedView>
    );
  }
  if (deck === null) {
    return (
      <ThemedView style={[styles.screen, styles.padded]}>
        <ThemedText>Questo mazzo non c’è più.</ThemedText>
      </ThemedView>
    );
  }

  const remove = () =>
    Alert.alert(
      "Rimuovere il mazzo?",
      `«${deck.nome}» sparirà da tutti i tuoi dispositivi, e chi lo vedeva su invito non lo vedrà più. Le carte della collezione restano.`,
      [
        { text: "Annulla", style: "cancel" },
        {
          text: "Rimuovi",
          style: "destructive",
          onPress: () =>
            void deleteDeck(userId, id)
              .then(onRemoved)
              .catch((e) => {
                console.warn("deleteDeck", e);
                Alert.alert("Mazzo non rimosso", "Riprova.");
              }),
        },
      ]
    );
  const leave = () =>
    Alert.alert(
      "Togliere il mazzo condiviso?",
      `Non vedrai più «${deck.nome}». Per riaverlo servirà un nuovo invito.`,
      [
        { text: "Annulla", style: "cancel" },
        {
          text: "Togli",
          style: "destructive",
          onPress: () =>
            void freshSession()
              .then((session) => leaveShared(session, id))
              .then(onRemoved)
              .catch((e) => {
                console.warn("leaveShared", e);
                Alert.alert("Mazzo non tolto", sharingError(e));
              }),
        },
      ]
    );
  const openCard = (cardId: string) => {
    const { oracleId, nome } = deck.carte[cardId];
    if (oracleId) router.push({ pathname: "/card", params: { oracleId, name: nome } });
  };
  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Opening deck={deck} onOpen={openCard} />
        <View style={styles.access}>
          {shared ? (
            <ThemedText style={{ color: muted }}>
              Condiviso da {ownerName ?? "un altro utente"} · sola lettura
            </ThemedText>
          ) : (
            <>
              {deck.origine === "app" && (
                <TextButton
                  icon="edit"
                  label="Modifica le carte"
                  onPress={() => router.push({ pathname: "/build", params: { id } })}
                />
              )}
              <MainButton
                icon="user-add"
                label="Condividi il mazzo"
                onPress={() => router.push({ pathname: "/share", params: { id, name: deck.nome } })}
              />
            </>
          )}
        </View>
        {sectionsOf(deck).map(({ id, title }) => {
          const Content = CONTENT[id];
          return (
            <DeckSection key={id} title={title}>
              <Content deck={deck} onOpen={openCard} />
            </DeckSection>
          );
        })}
        <View style={styles.remove}>
          {shared ? (
            <TextButton icon="close" label="Togli dai miei mazzi" onPress={leave} />
          ) : (
            <TextButton icon="delete" label="Rimuovi il mazzo" onPress={remove} />
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

function Opening({ deck, onOpen }: SectionProps) {
  // Lo spazio della pagina, che accanto a menu ed elenco non e' tutta la finestra.
  const [width, setWidth] = useState(0);
  const { isDark } = useTheme();
  const tint = deckTint(deck.tinta, isDark);
  const figures = [
    [String(deck.tot), "carte"],
    [String(deck.terre), "terre"],
    [String(deck.creature), "creature"],
    [decimal(deck.media), "costo medio"],
    ...(deck.bracket ? [[deck.bracket.valore, "Bracket"]] : []),
  ];
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.opening, { backgroundColor: tint.background }]}>
      <DeckFan deck={deck} width={Math.max(width - 32, 0)} onOpen={onOpen} />
      <ManaCost cost={deck.ci.map((c) => `{${c}}`).join("") || "{C}"} size={26} label="Colori" />
      <View>
        <ThemedText type="title" accessibilityRole="header" style={{ color: tint.text }}>
          {deck.nome}
        </ThemedText>
        {deck.commander.nome !== deck.nome && (
          <ThemedText style={{ color: tint.muted }}>{deck.commander.nome}</ThemedText>
        )}
      </View>
      {!!deck.intro && <ManaText text={deck.intro} style={{ color: tint.text }} />}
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

function CardList({ deck, onOpen }: SectionProps) {
  const { divider } = useColors();
  return (
    <>
      <TextButton
        icon="share-alt"
        label="Invia la lista come testo"
        onPress={() => {
          Share.share({ message: listAsText(deck) }).catch((e) => console.warn("share", e));
        }}
      />
      {groupsOf(deck).map((group) => (
        <View key={group.name} style={styles.group}>
          <ThemedText type="defaultSemiBold" accessibilityRole="header">
            {group.name} ({group.count})
          </ThemedText>
          {group.lines.map((line) => {
            const card = deck.carte[line.cardId];
            return (
              <Pressable
                key={line.cardId}
                accessibilityHint={card.oracleId ? "Mostra la carta" : undefined}
                accessibilityRole="button"
                disabled={!card.oracleId}
                onPress={() => onOpen(line.cardId)}
                style={({ pressed }) => [
                  styles.line,
                  { borderColor: divider },
                  pressed && styles.dimmed,
                ]}>
                <ThemedText style={styles.count}>{line.quantita}</ThemedText>
                <ThemedText style={styles.grow}>{line.nome}</ThemedText>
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
        {deck.origine === "app" ? "Composto nell’app. Ultima modifica:" : "Lista e giudizi al"}{" "}
        {longDate(deck.data)}.
      </ThemedText>
      {!!deck.limiti && <ThemedText>{deck.limiti}</ThemedText>}
      {deck.fonti?.map((f) => (
        <ThemedText key={f.percorso} style={[styles.small, { color: muted }]}>
          {f.descrizione}: {f.percorso}
        </ThemedText>
      ))}
      <ThemedText style={[styles.small, { color: muted }]}>
        Immagini e dati delle carte: Scryfall. {FAN_CONTENT}
      </ThemedText>
    </View>
  );
}

// Senza Intl: su Android dipende dalla versione del motore.
const decimal = (n: number) => n.toFixed(2).replace(".", ",");
const MONTHS =
  "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(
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
