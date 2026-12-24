import AntDesign from "@expo/vector-icons/AntDesign";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { CardImage } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import { fanOf } from "@/src/decks/deckView";
import type { SavedDeck } from "@/src/decks/store";
import { useColors } from "@/src/theme/ThemeContext";

/** Sezione della pagina del mazzo, che si apre e si chiude toccando il titolo. */
export function DeckSection({ title, children }: { title: string; children: ReactNode }) {
  const { text, divider } = useColors();
  const [isOpen, setIsOpen] = useState(true);
  return (
    <View style={[styles.section, { borderColor: divider }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(!isOpen)}
        style={({ pressed }) => [styles.title, pressed && styles.dimmed]}>
        <ThemedText type="subtitle" style={styles.grow}>
          {title}
        </ThemedText>
        <AntDesign name={isOpen ? "up" : "down"} size={18} color={text} />
      </Pressable>
      {isOpen && children}
    </View>
  );
}

// Come nei report: inclinazione e spostamento, in percentuale della larghezza della carta.
const FAN = [
  { rotate: "-25deg", x: -0.34 },
  { rotate: "25deg", x: 0.34 },
  { rotate: "-13deg", x: -0.19 },
  { rotate: "13deg", x: 0.19 },
];
const SIDE = 0.78;

/** Il comandante davanti e fino a quattro carte del mazzo aperte dietro. */
export function DeckFan(props: {
  deck: SavedDeck;
  /** Larghezza della carta davanti. */
  width: number;
  onOpen: (cardId: string) => void;
}) {
  const { deck, width, onOpen } = props;
  const side = Math.round(width * SIDE);
  const { cardId, nome } = deck.commander;
  return (
    <View style={[styles.fan, { height: width * 1.55 }]}>
      {fanOf(deck).map(({ name, card }, i) => (
        <Pressable
          key={name}
          accessibilityLabel={name}
          accessibilityRole="button"
          onPress={() => onOpen(deck.ix[name])}
          style={[
            styles.side,
            { transform: [{ translateX: FAN[i].x * width }, { rotate: FAN[i].rotate }] },
          ]}>
          <CardImage imageUrl={card.img} width={side} />
        </Pressable>
      ))}
      <Pressable
        accessibilityLabel={nome}
        accessibilityRole="button"
        onPress={() => onOpen(cardId)}>
        <CardImage imageUrl={deck.carte[cardId].img} width={width} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingBottom: 8 },
  title: { flexDirection: "row", alignItems: "center", minHeight: 56, gap: 12 },
  dimmed: { opacity: 0.5 },
  fan: { alignItems: "center", justifyContent: "center" },
  side: { position: "absolute", transformOrigin: "50% 118%" },
});
