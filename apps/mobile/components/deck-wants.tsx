import { StyleSheet, View } from "react-native";

import { DeckCardImage } from "@/components/deck-card";
import type { SectionProps } from "@/components/deck-details";
import { DeckText } from "@/components/deck-text";
import { ManaCost } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** «Carte da cercare»: nome, costo e perche' servirebbe. Nessun prezzo. */
export function DeckWants({ deck, onOpen }: SectionProps) {
  const { muted } = useColors();
  return (
    <View style={styles.all}>
      <ThemedText style={{ color: muted }}>{t`Non c’è una copia libera in collezione.`}</ThemedText>
      <View style={styles.wants}>
        {deck.desideri?.map(({ nome, motivo }) => (
          <View key={nome} style={styles.want}>
            <DeckCardImage deck={deck} onOpen={onOpen} name={nome} width={72} />
            <View style={styles.grow}>
              <ThemedText type="defaultSemiBold">{nome}</ThemedText>
              <ManaCost cost={deck.carte[deck.ix[nome]]?.costo ?? ""} />
              <DeckText deck={deck} onOpen={onOpen} text={motivo} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 16, paddingBottom: 12 },
  wants: { flexDirection: "row", flexWrap: "wrap", columnGap: 32, rowGap: 16 },
  want: { flexDirection: "row", width: 340, maxWidth: "100%", gap: 12 },
  grow: { flex: 1, gap: 2 },
});
