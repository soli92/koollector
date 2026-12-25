import type { TextStyle } from "react-native";

import type { SectionProps } from "@/components/deck-details";
import { spoken, Symbol } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { piecesOf } from "@/src/decks/richText";
import { useColors } from "@/src/theme/ThemeContext";

/** Testo del report: simboli di mana come immagini e nomi delle carte che aprono la carta. */
export function DeckText({
  text,
  deck,
  onOpen,
  style,
}: SectionProps & { text: string; style?: TextStyle }) {
  const { primary } = useColors();
  const pieces = piecesOf(text, deck);
  // Con un'etichetta sul testo intero i lettori di schermo non troverebbero piu' le carte.
  const label = pieces.some((p) => p.kind === "symbol") ? spoken(text) : undefined;
  return (
    <ThemedText accessibilityLabel={label} style={style}>
      {pieces.map((p, i) =>
        p.kind === "symbol" ? (
          <Symbol key={i} name={p.text} size={16} />
        ) : p.kind === "card" ? (
          <ThemedText
            key={i}
            accessibilityRole="link"
            onPress={() => onOpen(p.cardId)}
            style={{ ...style, color: primary, textDecorationLine: "underline" }}>
            {p.text}
          </ThemedText>
        ) : (
          p.text
        )
      )}
    </ThemedText>
  );
}
