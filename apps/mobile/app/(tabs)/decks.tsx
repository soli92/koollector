import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { currentState } from "@/components/a11y";
import { MainButton, TextButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { DeckDetails } from "@/components/deck-details";
import { Loading } from "@/components/loading";
import { Mark } from "@/components/logo";
import { ManaCost } from "@/components/mana";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { deckTint } from "@/src/decks/deckTint";
import { listDecks, listShared, type DeckSummary, type SharedSummary } from "@/src/decks/store";
import { hasPanel, PANEL_WIDTH } from "@/src/layout/sizeClass";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { useSync } from "@/src/sync/SyncContext";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export default function DecksScreen() {
  const { session } = useAuth();
  return session && <Decks userId={session.user.id} />;
}

function Decks({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [decks, setDecks] = useState<DeckSummary[]>();
  const [shared, setShared] = useState<SharedSummary[]>([]);
  const { state, finished, noteChanges } = useSync();
  const reload = useCallback(async () => {
    setShared(await listShared(userId));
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
  // Su un dispositivo nuovo i mazzi arrivano con la prima sincronizzazione.
  const isSyncing = state === "idle" || state === "running";
  if (!decks || (!decks.length && !shared.length && isSyncing)) {
    return (
      <ThemedView style={styles.screen}>
        <Loading label={t`Carico i tuoi mazzi…`} />
      </ThemedView>
    );
  }

  const received = shared.find((d) => d.id === chosen) ?? (decks.length ? undefined : shared[0]);
  const shown = received ?? decks.find((d) => d.id === chosen) ?? decks[0];
  const tile = (deck: DeckSummary, ownerName?: string | null) => (
    <DeckTile
      key={deck.id}
      deck={deck}
      // null: chi condivide non ha un nome da mostrare.
      note={
        ownerName === undefined ? undefined : t`Condiviso da ${ownerName ?? t`un altro utente`}`
      }
      selected={isSplit && deck.id === shown?.id}
      onOpen={() => {
        if (isSplit) setChosen(deck.id);
        else if (ownerName === undefined)
          router.push({ pathname: "/deck", params: { id: deck.id } });
        else router.push({ pathname: "/deck", params: { id: deck.id, shared: "1" } });
      }}
    />
  );
  const openImport = () => router.push("/import-decks");
  const bottom = size === "compact" ? 0 : insets.bottom;
  return (
    <ThemedView style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={isSplit ? styles.side : styles.list}>
        <FlatList
          data={decks}
          keyExtractor={(d) => d.id}
          contentContainerStyle={[styles.content, { paddingBottom: bottom + 96 }]}
          renderItem={({ item }) => tile(item)}
          ListFooterComponent={
            shared.length > 0 ? (
              <View style={styles.shared}>
                <ThemedText
                  type="subtitle"
                  accessibilityRole="header">{t`Condivisi con me`}</ThemedText>
                {shared.map((d) => tile(d, d.ownerName))}
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Mark size={112} />
              <ThemedText
                style={
                  styles.centered
                }>{t`Non hai ancora nessun mazzo. Creane uno con le carte della tua collezione.`}</ThemedText>
              <View>
                <TextButton icon="import" label={t`Importa mazzi`} onPress={openImport} />
              </View>
            </View>
          }
          ListHeaderComponent={
            <ScreenTitle title={t`Mazzi`}>
              <IconButton icon="import" label={t`Importa mazzi`} onPress={openImport} />
            </ScreenTitle>
          }
        />
        <View style={[styles.create, { bottom: bottom + 16 }]}>
          <MainButton icon="plus" label={t`Crea un mazzo`} onPress={() => router.push("/build")} />
        </View>
      </View>
      {isSplit && shown && (
        <View style={[styles.panel, { borderColor: colors.divider }]}>
          <DeckDetails
            key={shown.id + shown.importedAt}
            userId={userId}
            id={shown.id}
            shared={received !== undefined}
            onRemoved={() => void reload().catch((e) => console.warn("listDecks", e))}
          />
        </View>
      )}
    </ThemedView>
  );
}

function DeckTile(props: {
  deck: DeckSummary;
  note?: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const { deck, note, selected, onOpen } = props;
  const { colors, isDark, radius } = useTheme();
  const tint = deckTint(deck.tinta, isDark);
  return (
    <Pressable
      accessibilityHint={t`Mostra il mazzo`}
      accessibilityRole="button"
      {...currentState(selected)}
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
        <ManaCost cost={deck.ci.map((c) => `{${c}}`).join("")} label={t`Colori`} />
        <ThemedText
          style={{ color: tint.accent, fontWeight: "600" }}>{t`${deck.tot} carte`}</ThemedText>
        {note && <ThemedText style={{ color: tint.muted }}>{note}</ThemedText>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  create: { position: "absolute", right: 16 },
  shared: { gap: 12, paddingTop: 16 },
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
