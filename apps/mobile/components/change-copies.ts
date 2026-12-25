import { Alert } from "@/components/alert";

import { changeQuantity, type OwnedCard } from "@/src/collection/collection";
import { editionLabel } from "@/src/collection/scryfall";
import { t } from "@/src/i18n/t";

/** Aggiunge o toglie copie; prima di togliere l'ultima chiede conferma. */
export function changeCopies(
  userId: string,
  card: OwnedCard,
  delta: number,
  onDone: () => Promise<void>
) {
  const apply = () =>
    changeQuantity(userId, card, delta)
      .then(onDone)
      .catch((e) => {
        console.warn("changeQuantity", e);
        Alert.alert(t`Modifica non salvata`, t`Riprova.`);
      });
  if (card.quantity + delta > 0) return void apply();
  Alert.alert(t`Togliere la carta?`, `${card.name}\n${editionLabel(card)}`, [
    { text: t`Annulla`, style: "cancel" },
    { text: t`Togli`, style: "destructive", onPress: () => void apply() },
  ]);
}
