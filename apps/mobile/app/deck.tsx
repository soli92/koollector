import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextButton } from "@/components/buttons";
import { DeckFan, DeckSection } from "@/components/deck-parts";
import { ManaCost, ManaText } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { deckTint } from "@/src/decks/deckTint";
import { groupsOf, listAsText, sectionsOf, type SectionId } from "@/src/decks/deckView";
import { getDeck, type SavedDeck } from "@/src/decks/store";
import { FAN_CONTENT } from "@/src/fanContent";
import { useColors, useTheme } from "@/src/theme/ThemeContext";

export default function DeckScreen() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  return session && <DeckPage key={id} userId={session.user.id} id={id} />;
}

type SectionProps = { deck: SavedDeck; onOpen: (cardId: string) => void };

const CONTENT: Record<SectionId, (props: SectionProps) => React.ReactNode> = {
  lista: CardList,
  fonti: Sources,
};

function DeckPage({ userId, id }: { userId: string; id: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /** null: il mazzo non c'e' o non si legge. */
  const [deck, setDeck] = useState<SavedDeck | null>();

  useEffect(() => {
    getDeck(userId, id)
      .then(setDeck)
      .catch((e) => {
        console.warn("getDeck", e);
        setDeck(null);
      });
  }, [userId, id]);

  if (deck === undefined) return null;
  if (deck === null) {
    return (
      <ThemedView style={[styles.screen, styles.padded]}>
        <ThemedText>Questo mazzo non è più sul telefono. Importalo di nuovo.</ThemedText>
      </ThemedView>
    );
  }

  const openCard = (cardId: string) => {
    const { oracleId, nome } = deck.carte[cardId];
    if (oracleId) router.push({ pathname: "/card", params: { oracleId, name: nome } });
  };
  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Opening deck={deck} onOpen={openCard} />
        {sectionsOf(deck).map(({ id, title }) => {
          const Content = CONTENT[id];
          return (
            <DeckSection key={id} title={title}>
              <Content deck={deck} onOpen={openCard} />
            </DeckSection>
          );
        })}
      </ScrollView>
    </ThemedView>
  );
}

function Opening({ deck, onOpen }: SectionProps) {
  const { isDark } = useTheme();
  const { width } = useWindowDimensions();
  const tint = deckTint(deck.tinta, isDark);
  const figures = [
    [String(deck.tot), "carte"],
    [String(deck.terre), "terre"],
    [String(deck.creature), "creature"],
    [decimal(deck.media), "costo medio"],
    ...(deck.bracket ? [[deck.bracket.valore, "Bracket"]] : []),
  ];
  return (
    <View style={[styles.opening, { backgroundColor: tint.background }]}>
      <DeckFan deck={deck} width={Math.min(width * 0.4, 220)} onOpen={onOpen} />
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
        label="Condividi la lista"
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
      <ThemedText>Lista e giudizi al {longDate(deck.data)}.</ThemedText>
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
