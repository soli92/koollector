import AntDesign from "@expo/vector-icons/AntDesign";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { DeckCardImage } from "@/components/deck-card";
import type { SectionProps } from "@/components/deck-details";
import { Points } from "@/components/deck-judgement";
import { DeckText } from "@/components/deck-text";
import { ThemedText } from "@/components/themed-text";
import { swapAsText } from "@/src/decks/deckView";
import { useColors } from "@/src/theme/ThemeContext";
import { t, translate } from "@/src/i18n/t";

const CONFIDENCE: Record<string, string> = {
  alta: t`Fiducia alta`,
  media: t`Fiducia media`,
  bassa: t`Fiducia bassa`,
};

/** «Scambi proposti»: carta che esce, carta che entra e perche'; sotto, l'effetto di tutti insieme. */
export function DeckSwaps({ deck, onOpen }: SectionProps) {
  const { text, muted, divider } = useColors();
  const [isOpen, setIsOpen] = useState(false);
  const { scambi = [], effetto, pari, scartate, confronto } = deck;
  const link = { deck, onOpen };
  return (
    <View style={styles.all}>
      <ThemedText style={{ color: muted }}>{t`Le carte che entrano sono già in collezione. Il mazzo non è cambiato: decidi tu.`}</ThemedText>
      <View style={styles.swaps}>
        {scambi.map(({ esce, entra, fiducia, motivo }) => (
          <View key={`${esce}/${entra}`} style={styles.swap}>
            <View style={styles.pair}>
              <DeckCardImage {...link} name={esce} width={100} />
              <AntDesign name="arrow-right" size={20} color={text} accessible={false} />
              <DeckCardImage {...link} name={entra} width={140} />
            </View>
            <ThemedText type="defaultSemiBold" accessibilityRole="header">
              {t`${entra} al posto di ${esce}`}
            </ThemedText>
            <DeckText {...link} text={motivo} />
            {!!fiducia && (
              <ThemedText style={[styles.small, { color: muted }]}>
                {CONFIDENCE[fiducia] ?? fiducia}
              </ThemedText>
            )}
          </View>
        ))}
      </View>
      {!!effetto?.length && (
        <View>
          <ThemedText type="defaultSemiBold" accessibilityRole="header">
            {t`Con tutti gli scambi`}
          </ThemedText>
          {effetto.map(({ voce, prima, dopo }) => (
            <ThemedText key={voce}>
              {prima === dopo
                ? t`${translate(voce)}: ${prima}, nessun cambio`
                : t`${translate(voce)}: da ${prima} a ${dopo}`}
            </ThemedText>
          ))}
        </View>
      )}
      {[pari, scartate, confronto].some((part) => part?.length) && (
        <View style={[styles.more, { borderColor: divider }]}>
          <Pressable
            accessibilityRole="button"
            aria-expanded={isOpen}
            onPress={() => setIsOpen(!isOpen)}
            style={({ pressed }) => [styles.head, pressed && styles.dimmed]}>
            <ThemedText type="defaultSemiBold" style={styles.grow}>
              {t`Alternative e confronti`}
            </ThemedText>
            <AntDesign name={isOpen ? "up" : "down"} size={16} color={text} />
          </Pressable>
          {isOpen && (
            <View style={styles.all}>
              <Points {...link} title={t`Alternative alla pari`} points={pari?.map(swapAsText)} />
              <Points {...link} title={t`Valutate e non proposte`} points={scartate} />
              {confronto?.map(({ titolo, testo }) => (
                <View key={titolo}>
                  <ThemedText type="defaultSemiBold" accessibilityRole="header">
                    {titolo}
                  </ThemedText>
                  <DeckText {...link} text={testo} />
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 16, paddingBottom: 12 },
  // Una colonna sul telefono, piu' colonne dove c'e' posto.
  swaps: { flexDirection: "row", flexWrap: "wrap", columnGap: 32, rowGap: 28 },
  swap: { width: 340, maxWidth: "100%", gap: 6 },
  pair: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 4 },
  small: { fontSize: 14, lineHeight: 20 },
  more: { borderTopWidth: StyleSheet.hairlineWidth, maxWidth: 760 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  grow: { flex: 1 },
  dimmed: { opacity: 0.5 },
});
