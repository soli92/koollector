import { Alert } from "react-native";

import { changeQuantity, type OwnedCard } from "@/src/collection/collection";
import { editionLabel } from "@/src/collection/scryfall";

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
        Alert.alert("Modifica non salvata", "Riprova.");
      });
  if (card.quantity + delta > 0) return void apply();
  Alert.alert("Togliere la carta?", `${card.name}\n${editionLabel(card)}`, [
    { text: "Annulla", style: "cancel" },
    { text: "Togli", style: "destructive", onPress: () => void apply() },
  ]);
}
