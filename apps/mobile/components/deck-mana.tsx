import { StyleSheet, View } from "react-native";

import type { SectionProps } from "@/components/deck-details";
import { ManaCost } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { manaOf } from "@/src/decks/mana";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Per ogni colore del comandante: quanto ne chiedono le carte e quante terre lo danno. */
export function DeckMana({ deck }: SectionProps) {
  const { muted, primary, text } = useColors();
  const sources = manaOf(deck);
  const most = Math.max(...sources.map((s) => s.symbols), 1);
  return (
    <View style={styles.all}>
      {sources.map(({ color, symbols, lands }) => (
        <View key={color} style={styles.color}>
          <ManaCost cost={`{${color}}`} size={36} label={t`Colori`} />
          <View style={styles.bars}>
            <Bar
              share={symbols / most}
              color={primary}
              label={symbols === 1 ? t`1 simbolo nei costi` : t`${symbols} simboli nei costi`}
            />
            <Bar
              share={lands / deck.terre}
              color={text}
              label={lands === 1 ? t`1 terra su ${deck.terre}` : t`${lands} terre su ${deck.terre}`}
            />
          </View>
        </View>
      ))}
      <ThemedText
        style={[
          styles.note,
          { color: muted },
        ]}>{t`Le terre che cercano altre terre non sono contate come fonti. Quelle che danno mana di qualsiasi colore contano per tutti, anche se con condizioni.`}</ThemedText>
    </View>
  );
}

/** Il numero e' scritto accanto: la barra e' solo per l'occhio. */
function Bar({ share, color, label }: { share: number; color: string; label: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${share * 100}%`, backgroundColor: color }]} />
      </View>
      <ThemedText style={styles.label}>{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 16, paddingBottom: 12, maxWidth: 640 },
  color: { flexDirection: "row", alignItems: "center", gap: 12 },
  bars: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  track: { flex: 1 },
  bar: { height: 10, borderRadius: 5 },
  label: { width: 158, fontSize: 14, lineHeight: 20 },
  note: { fontSize: 14, lineHeight: 20 },
});
