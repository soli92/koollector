import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton, TextButton } from "@/components/buttons";
import { CardImage } from "@/components/card";
import { Mark } from "@/components/logo";
import { ManaCost } from "@/components/mana";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { deckTint } from "@/src/decks/deckTint";
import { listDecks, type DeckSummary } from "@/src/decks/store";
import { useTheme } from "@/src/theme/ThemeContext";

export default function DecksScreen() {
  const { session } = useAuth();
  return session && <Decks userId={session.user.id} />;
}

function Decks({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [decks, setDecks] = useState<DeckSummary[]>();
  useFocusEffect(
    useCallback(() => {
      listDecks(userId)
        .then(setDecks)
        .catch((e) => console.warn("listDecks", e));
    }, [userId])
  );
  if (!decks) return null;

  const openImport = () => router.push("/import-decks");
  return (
    <ThemedView style={styles.screen}>
      <FlatList
        data={decks}
        keyExtractor={(d) => d.id}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        renderItem={({ item }) => (
          <DeckTile
            deck={item}
            onOpen={() => router.push({ pathname: "/deck", params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Mark size={112} />
            <ThemedText style={styles.centered}>
              Non hai ancora nessun mazzo. Importa il pacchetto preparato dalla factory.
            </ThemedText>
            <MainButton icon="import" label="Importa mazzi" onPress={openImport} />
          </View>
        }
        ListFooterComponent={
          decks.length ? (
            <TextButton icon="import" label="Importa mazzi" onPress={openImport} />
          ) : null
        }
      />
    </ThemedView>
  );
}

function DeckTile({ deck, onOpen }: { deck: DeckSummary; onOpen: () => void }) {
  const { isDark, radius } = useTheme();
  const tint = deckTint(deck.tinta, isDark);
  return (
    <Pressable
      accessibilityHint="Mostra il mazzo"
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: tint.background, borderRadius: Math.min(radius, 20) },
        pressed && styles.dimmed,
      ]}>
      <CardImage imageUrl={deck.img} width={96} />
      <View style={styles.info}>
        <ThemedText type="subtitle" style={{ color: tint.text }}>
          {deck.nome}
        </ThemedText>
        {deck.commander !== deck.nome && (
          <ThemedText style={{ color: tint.muted }}>{deck.commander}</ThemedText>
        )}
        <ManaCost cost={deck.ci.map((c) => `{${c}}`).join("")} label="Colori" />
        <ThemedText style={{ color: tint.accent, fontWeight: "600" }}>{deck.tot} carte</ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12 },
  empty: { alignItems: "center", gap: 16, paddingVertical: 32 },
  centered: { textAlign: "center" },
  tile: { flexDirection: "row", alignItems: "center", gap: 16, padding: 14 },
  info: { flex: 1, gap: 6 },
  dimmed: { opacity: 0.6 },
});
