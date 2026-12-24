import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MainButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { DeckDetails } from "@/components/deck-details";
import { Mark } from "@/components/logo";
import { ManaCost } from "@/components/mana";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { deckTint } from "@/src/decks/deckTint";
import { listDecks, type DeckSummary } from "@/src/decks/store";
import { hasPanel, PANEL_WIDTH } from "@/src/layout/sizeClass";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { useSync } from "@/src/sync/SyncContext";
import { useColors, useTheme } from "@/src/theme/ThemeContext";

export default function DecksScreen() {
  const { session } = useAuth();
  return session && <Decks userId={session.user.id} />;
}

function Decks({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [decks, setDecks] = useState<DeckSummary[]>();
  const { finished, noteChanges } = useSync();
  const reload = useCallback(async () => {
    setDecks(await listDecks(userId));
    await noteChanges();
  }, [userId, noteChanges]);
  useFocusEffect(
    useCallback(() => {
      reload().catch((e) => console.warn("listDecks", e));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- finished chiede solo di rileggere
    }, [reload, finished])
  );
  const size = useSizeClass();
  const isSplit = hasPanel(size);
  const [chosen, setChosen] = useState<string>();
  if (!decks) return null;

  const shown = decks.find((d) => d.id === chosen) ?? decks[0];
  const openImport = () => router.push("/import-decks");
  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top }]}>
      <FlatList
        style={isSplit ? styles.side : styles.list}
        data={decks}
        keyExtractor={(d) => d.id}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: (size === "compact" ? 0 : insets.bottom) + 24 },
        ]}
        renderItem={({ item }) => (
          <DeckTile
            deck={item}
            selected={isSplit && item.id === shown?.id}
            onOpen={() =>
              isSplit
                ? setChosen(item.id)
                : router.push({ pathname: "/deck", params: { id: item.id } })
            }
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
        ListHeaderComponent={
          <ScreenTitle title="Mazzi">
            <IconButton icon="import" label="Importa mazzi" onPress={openImport} />
          </ScreenTitle>
        }
      />
      {isSplit && shown && (
        <View style={[styles.panel, { borderColor: colors.divider }]}>
          <DeckDetails
            key={shown.id + shown.importedAt}
            userId={userId}
            id={shown.id}
            onRemoved={() => void reload().catch((e) => console.warn("listDecks", e))}
          />
        </View>
      )}
    </ThemedView>
  );
}

function DeckTile(props: { deck: DeckSummary; selected: boolean; onOpen: () => void }) {
  const { deck, selected, onOpen } = props;
  const { colors, isDark, radius } = useTheme();
  const tint = deckTint(deck.tinta, isDark);
  return (
    <Pressable
      accessibilityHint="Mostra il mazzo"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onOpen}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: tint.background,
          borderColor: selected ? colors.primary : "transparent",
          borderRadius: Math.min(radius, 20),
        },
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
  screen: { flex: 1, flexDirection: "row" },
  list: { flex: 1 },
  side: { flexGrow: 0, flexShrink: 0, flexBasis: PANEL_WIDTH },
  panel: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth },
  content: { padding: 16, paddingTop: 12, gap: 12, width: "100%", maxWidth: 640 },
  empty: { alignItems: "center", gap: 16, paddingVertical: 32 },
  centered: { textAlign: "center" },
  tile: { flexDirection: "row", alignItems: "center", gap: 16, padding: 12, borderWidth: 2 },
  info: { flex: 1, gap: 6 },
  dimmed: { opacity: 0.6 },
});
