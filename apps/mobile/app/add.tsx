import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CardImage } from "@/components/card";
import { Loading } from "@/components/loading";
import { SearchField } from "@/components/search-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { listCards, type Card } from "@/src/collection/collection";
import { searchLabel, useCardSearch } from "@/src/collection/useCardSearch";
import { useColumns } from "@/src/layout/useColumns";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export default function AddScreen() {
  const { session } = useAuth();
  return session && <AddCards userId={session.user.id} />;
}

/** Inserimento a mano: si cerca il nome, poi si sceglie l'edizione. */
function AddCards({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { muted } = useColors();
  const [query, setQuery] = useState("");
  const { state, results } = useCardSearch(query);
  const owned = useOwnedCopies(userId);
  const { list, count, cell } = useColumns();

  return (
    <ThemedView style={styles.screen}>
      <SearchField
        autoFocus
        label={t`Nome della carta, in italiano o in inglese`}
        value={query}
        onChange={setQuery}
      />
      <FlatList
        key={count}
        {...list}
        data={results}
        keyExtractor={(c) => c.oracleId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => (
          <Result
            card={item}
            style={cell}
            owned={owned.get(item.oracleId) ?? 0}
            onOpen={() =>
              router.push({
                pathname: "/editions",
                params: { oracleId: item.oracleId, name: item.name },
              })
            }
          />
        )}
        ListFooterComponent={
          state === "loading" ? (
            <Loading inline label={t`Cerco la carta…`} />
          ) : (
            <ThemedText accessibilityLiveRegion="polite" style={[styles.message, { color: muted }]}>
              {state === "idle"
                ? t`Scrivi il nome, scegli la carta e poi l’edizione che hai in mano.`
                : searchLabel(state, results.length)}
            </ThemedText>
          )
        }
      />
    </ThemedView>
  );
}

type ResultProps = { card: Card; owned: number; style: ViewStyle; onOpen: () => void };

function Result({ card, owned, style, onOpen }: ResultProps) {
  const { muted, divider } = useColors();
  const copies = owned === 0 ? "" : owned === 1 ? t`Ne hai 1 copia` : t`Ne hai ${owned} copie`;
  return (
    <Pressable
      accessibilityHint={t`Mostra le edizioni`}
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        styles.result,
        style,
        { borderColor: divider },
        pressed && { opacity: 0.5 },
      ]}>
      <CardImage imageUrl={card.imageUrl} width={46} />
      <View style={styles.name}>
        <ThemedText type="defaultSemiBold">{card.name}</ThemedText>
        {card.printedName && card.printedName !== card.name && (
          <ThemedText style={{ color: muted }}>{card.printedName}</ThemedText>
        )}
        {copies !== "" && <ThemedText style={{ color: muted }}>{copies}</ThemedText>}
      </View>
    </Pressable>
  );
}

/** Copie possedute di ogni carta, in tutte le edizioni; rilette al ritorno dalle edizioni. */
function useOwnedCopies(userId: string) {
  const [owned, setOwned] = useState(new Map<string, number>());
  useFocusEffect(
    useCallback(() => {
      listCards(userId)
        .then((cards) => {
          const copies = new Map<string, number>();
          for (const c of cards) copies.set(c.oracleId, (copies.get(c.oracleId) ?? 0) + c.quantity);
          setOwned(copies);
        })
        .catch((e) => console.warn("listCards", e));
    }, [userId])
  );
  return owned;
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, paddingBottom: 0, gap: 8 },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  name: { flex: 1 },
  message: { textAlign: "center", paddingVertical: 24 },
});
