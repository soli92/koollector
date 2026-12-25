import { StyleSheet, View } from "react-native";

import { Chip } from "@/components/buttons";
import { ThemedText } from "@/components/themed-text";
import { summaryOf, type DeckOwnership, type Ownership } from "@/src/decks/ownership";
import type { SavedDeck } from "@/src/decks/store";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Cio' che c'e' da dire oltre al conto delle copie. */
const remarks = ({ mancanti, senzaEdizione, condivisaCon: { length } }: Ownership) => [
  ...(mancanti ? [mancanti === 1 ? t`Ne manca 1` : t`Ne mancano ${mancanti}`] : []),
  ...(senzaEdizione ? [t`Senza edizione`] : []),
  ...(length ? [length === 1 ? t`Condivisa con 1 mazzo` : t`Condivisa con ${length} mazzi`] : []),
];

/** Le copie in piu' non servono a questo mazzo: «1/1», non «6/1». */
const usable = (o: Ownership) => Math.min(o.possedute, o.richieste);

/** Per i lettori di schermo, che «0/1» lo leggono male. */
export const spokenOwnership = (o: Ownership) =>
  [t`ne hai ${usable(o)} su ${o.richieste}`, ...remarks(o)].join(", ");

/** «0/1 · Ne manca 1» sotto una carta. */
export function OwnershipNote({ card, centered }: { card: Ownership; centered?: boolean }) {
  const { muted, error } = useColors();
  return (
    <ThemedText
      accessibilityLabel={spokenOwnership(card)}
      style={[
        styles.note,
        centered && styles.centered,
        { color: card.mancanti ? error : muted },
        card.mancanti > 0 && styles.strong,
      ]}>
      {[`${usable(card)}/${card.richieste}`, ...remarks(card)].join(" · ")}
    </ThemedText>
  );
}

/** Quante carte mancano, con il filtro che mostra solo quelle. */
export function OwnershipSummary(props: {
  deck: SavedDeck;
  owned: DeckOwnership;
  isFiltered: boolean;
  onFilter: () => void;
}) {
  const { muted } = useColors();
  const { mancanti, inTutto, sconosciute } = summaryOf(props.deck, props.owned);
  const small = [styles.small, { color: muted }];
  return (
    <View style={styles.summary}>
      <ThemedText type="subtitle" accessibilityLiveRegion="polite">
        {mancanti === 0
          ? t`Hai tutte le carte`
          : mancanti === 1
            ? t`Manca 1 carta`
            : t`Mancano ${mancanti} carte`}
      </ThemedText>
      {inTutto > 0 && (
        <ThemedText style={small}>
          {inTutto === 1
            ? t`Per montare insieme tutti i tuoi mazzi serve un’altra copia di queste carte.`
            : t`Per montare insieme tutti i tuoi mazzi servono altre ${inTutto} copie di queste carte.`}
        </ThemedText>
      )}
      {sconosciute > 0 && (
        <ThemedText style={small}>
          {sconosciute === 1
            ? t`1 carta non è riconosciuta: non si può confrontare.`
            : t`${sconosciute} carte non sono riconosciute: non si possono confrontare.`}
        </ThemedText>
      )}
      {mancanti > 0 && (
        <>
          <ThemedText style={small}>{t`Le terre base non sono contate.`}</ThemedText>
          <View style={styles.filter}>
            <Chip
              label={t`Solo le mancanti`}
              selected={props.isFiltered}
              onPress={props.onFilter}
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 17 },
  centered: { textAlign: "center" },
  strong: { fontWeight: "600" },
  small: { fontSize: 14, lineHeight: 20 },
  summary: { paddingHorizontal: 16, paddingTop: 16, gap: 4 },
  filter: { flexDirection: "row", paddingTop: 8 },
});
