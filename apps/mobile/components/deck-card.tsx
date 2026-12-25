import { Pressable, StyleSheet } from "react-native";

import { CardImage } from "@/components/card";
import type { SectionProps } from "@/components/deck-details";
import { t } from "@/src/i18n/t";

/** Immagine di una carta citata nel report, che apre la carta. Senza dati della carta non c'e' nulla. */
export function DeckCardImage({ deck, onOpen, name, width }: SectionProps & { name: string; width: number }) {
  const cardId = deck.ix[name];
  const card = deck.carte[cardId];
  if (!card) return null;
  return (
    <Pressable
      accessibilityHint={card.oracleId ? t`Mostra la carta` : undefined}
      accessibilityLabel={name}
      accessibilityRole="button"
      disabled={!card.oracleId}
      onPress={() => onOpen(cardId)}
      style={({ pressed }) => pressed && styles.dimmed}>
      <CardImage imageUrl={card.img} width={width} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ dimmed: { opacity: 0.5 } });
