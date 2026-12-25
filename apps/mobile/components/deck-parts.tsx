import AntDesign from "@expo/vector-icons/AntDesign";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { CardImage } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import { fanOf } from "@/src/decks/deckView";
import type { SavedDeck } from "@/src/decks/store";
import { useColors } from "@/src/theme/ThemeContext";

/** Sezione della pagina del mazzo, che si apre e si chiude toccando il titolo. */
export function DeckSection(props: {
  title: string;
  startsClosed?: boolean;
  children: ReactNode;
}) {
  const { title, startsClosed = false, children } = props;
  const { text, divider } = useColors();
  const [isOpen, setIsOpen] = useState(!startsClosed);
  return (
    <View style={[styles.section, { borderColor: divider }]}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={isOpen}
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

/** Inclinazione e abbassamento, in parte della larghezza della carta, da sinistra a destra. */
const FAN = [
  { rotate: "-6deg", y: 0.1 },
  { rotate: "-2deg", y: 0 },
  { rotate: "2deg", y: 0 },
  { rotate: "6deg", y: 0.1 },
];

/**
 * Il comandante e, sotto, fino a quattro carte del mazzo aperte ad arco. Nessuna ne copre un'altra:
 * Scryfall chiede che artista e copyright restino visibili.
 */
export function DeckFan(props: {
  deck: SavedDeck;
  /** Spazio disponibile. */
  width: number;
  onOpen: (cardId: string) => void;
}) {
  const { deck, width, onOpen } = props;
  const front = Math.min(width * 0.5, 220);
  const side = Math.round(Math.min(width * 0.19, 130));
  const { cardId, nome } = deck.commander;
  return (
    <View style={styles.fan}>
      <Pressable
        accessibilityLabel={nome}
        accessibilityRole="button"
        onPress={() => onOpen(cardId)}>
        <CardImage imageUrl={deck.carte[cardId].img} width={front} />
      </Pressable>
      <View style={[styles.arc, { gap: side * 0.16, paddingBottom: side * 0.1 }]}>
        {fanOf(deck).map(({ name, card }, i) => (
          <Pressable
            key={name}
            accessibilityLabel={name}
            accessibilityRole="button"
            onPress={() => onOpen(deck.ix[name])}
            style={{ transform: [{ translateY: FAN[i].y * side }, { rotate: FAN[i].rotate }] }}>
            <CardImage imageUrl={card.img} width={side} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingBottom: 8 },
  title: { flexDirection: "row", alignItems: "center", minHeight: 56, gap: 12 },
  dimmed: { opacity: 0.5 },
  fan: { alignItems: "center", gap: 16 },
  arc: { flexDirection: "row", justifyContent: "center" },
});
