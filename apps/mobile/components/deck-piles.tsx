import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { CardImage } from "@/components/card";
import type { CardsProps } from "@/components/deck-details";
import { OwnershipNote, spokenOwnership } from "@/components/deck-ownership";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { findIn } from "@/src/decks/deckView";
import { ownershipOf } from "@/src/decks/ownership";
import { useColors } from "@/src/theme/ThemeContext";
import { t, translate } from "@/src/i18n/t";

const GAP = 8;
/** Fino a 100 punti le immagini sono quelle piccole: un mazzo intero ne mostra piu' di settanta. */
const IMAGE = 100;

/** Le carte del mazzo divise per tipo, con l'immagine. Nessuna ne copre un'altra, come nel ventaglio. */
export function DeckPiles({ deck, onOpen, shown, owned }: CardsProps) {
  const { primary, onPrimary } = useColors();
  const [text, setText] = useState("");
  const [width, setWidth] = useState(0);
  const columns = Math.max(2, Math.floor((width + GAP) / (IMAGE + GAP)));
  const tile = Math.floor((width - GAP * (columns - 1)) / columns);
  const groups = findIn(shown, text);
  const found = groups.reduce((sum, g) => sum + g.lines.length, 0);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.all}>
      <SearchField label={t`Cerca nome o tipo`} value={text} onChange={setText} />
      <View accessibilityLiveRegion="polite">
        {text.trim() !== "" && (
          <ThemedText>
            {found === 0
              ? t`Nessuna carta trovata.`
              : found === 1
                ? t`1 carta trovata`
                : t`${found} carte trovate`}
          </ThemedText>
        )}
      </View>
      {width > 0 &&
        groups.map((group) => (
          <View key={group.name} style={styles.group}>
            <ThemedText type="defaultSemiBold" accessibilityRole="header">
              {translate(group.name)} ({group.count})
            </ThemedText>
            <View style={styles.tiles}>
              {group.lines.map(({ cardId, nome, quantita }) => {
                const card = deck.carte[cardId];
                const copies = ownershipOf(deck, cardId, owned);
                const label = quantita > 1 ? t`${nome}, ${quantita} copie` : nome;
                return (
                  <Pressable
                    key={cardId}
                    accessibilityHint={card.oracleId ? t`Mostra la carta` : undefined}
                    accessibilityLabel={copies ? `${label}, ${spokenOwnership(copies)}` : label}
                    accessibilityRole="button"
                    disabled={!card.oracleId}
                    onPress={() => onOpen(cardId)}
                    style={({ pressed }) => [
                      styles.tile,
                      { width: tile },
                      pressed && styles.dimmed,
                    ]}>
                    <View>
                      <CardImage imageUrl={card.img} width={Math.min(tile, IMAGE)} />
                      {quantita > 1 && (
                        <View style={[styles.count, { backgroundColor: primary }]}>
                          <ThemedText style={[styles.number, { color: onPrimary }]}>
                            {quantita}
                          </ThemedText>
                        </View>
                      )}
                    </View>
                    <ThemedText numberOfLines={2} style={styles.name}>
                      {nome}
                    </ThemedText>
                    {copies && <OwnershipNote card={copies} centered />}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 8, paddingBottom: 12 },
  group: { gap: 8, paddingTop: 8 },
  tiles: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 12 },
  tile: { alignItems: "center", gap: 4 },
  name: { fontSize: 13, lineHeight: 17, textAlign: "center" },
  // In alto, dove sta il nome della carta: in basso ci sono artista e copyright.
  count: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  number: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  dimmed: { opacity: 0.5 },
});
