import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Alert } from "@/components/alert";
import { MainButton } from "@/components/buttons";
import { ThemedText } from "@/components/themed-text";
import { GUEST_ID } from "@/src/auth/storage";
import {
  countGuestData,
  moveGuestData,
  type GuestCount,
} from "@/src/auth/guest";
import { useSync } from "@/src/sync/SyncContext";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

const NOTHING: GuestCount = { cards: 0, decks: 0, games: 0 };

/** Cio' che si e' salvato senza account su questo dispositivo, se c'e'. */
export function GuestData({
  userId,
  onMoved,
}: {
  userId: string;
  onMoved?: () => void;
}) {
  const { muted, container } = useColors();
  const { state, finished, noteChanges } = useSync();
  const [found, setFound] = useState(NOTHING);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    countGuestData()
      .then(setFound)
      .catch((e) => console.warn("countGuestData", e));
  }, [finished]);

  async function move() {
    setIsBusy(true);
    try {
      await moveGuestData(userId);
      setFound(NOTHING);
      onMoved?.();
      await noteChanges();
    } catch (e) {
      console.warn("moveGuestData", e);
      Alert.alert(t`Dati non spostati`, t`Riprova.`);
    } finally {
      setIsBusy(false);
    }
  }

  if (userId === GUEST_ID || (!found.cards && !found.decks && !found.games))
    return null;
  return (
    <View style={[styles.box, { backgroundColor: container }]}>
      <ThemedText
        type="defaultSemiBold"
        accessibilityRole="header"
      >{t`Salvati senza account`}</ThemedText>
      <ThemedText style={{ color: muted }}>
        {[
          found.cards > 0 &&
            (found.cards === 1 ? t`1 carta` : t`${found.cards} carte`),
          found.decks > 0 &&
            (found.decks === 1 ? t`1 mazzo` : t`${found.decks} mazzi`),
          found.games > 0 &&
            (found.games === 1 ? t`1 partita` : t`${found.games} partite`),
        ]
          .filter(Boolean)
          .join(", ")}
      </ThemedText>
      <ThemedText
        style={{
          color: muted,
        }}
      >{t`Sono solo su questo dispositivo. Portandoli nel tuo account, le copie si sommano a quelle che hai già.`}</ThemedText>
      <MainButton
        busy={isBusy}
        // Prima deve arrivare cio' che l'account ha gia' online.
        disabled={isBusy || state !== "done"}
        icon="cloud-upload"
        label={t`Porta nel tuo account`}
        onPress={() => void move()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "flex-start", gap: 8, borderRadius: 16, padding: 16 },
});
