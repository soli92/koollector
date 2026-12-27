import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, SectionList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextButton } from "@/components/buttons";
import { Loading } from "@/components/loading";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { onlineError } from "@/src/auth/expired";
import { isGuest } from "@/src/auth/storage";
import { byDay, describe, type Change } from "@/src/collection/history";
import { loadHistory } from "@/src/collection/loadHistory";
import { editionLabel } from "@/src/collection/scryfall";
import { t } from "@/src/i18n/t";
import { useColors } from "@/src/theme/ThemeContext";

export default function HistoryScreen() {
  const { session } = useAuth();
  return session && !isGuest(session) ? <History /> : null;
}

/** Le modifiche alla collezione, o a una sola carta se c'e' `oracleId`. */
function History() {
  const { oracleId, name } = useLocalSearchParams<{ oracleId?: string; name?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { muted, divider, error: errorColor } = useColors();
  const { changes, hasMore, isLoading, error, more } = useHistory(oracleId);

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: name || t`Modifiche alla collezione` }} />
      <SectionList
        sections={byDay(changes)}
        keyExtractor={(c) => c.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        ListHeaderComponent={
          <ThemedText
            style={{
              color: muted,
            }}>{t`Compaiono quando arrivano online. Per le più vecchie non si sa chi le ha fatte.`}</ThemedText>
        }
        renderSectionHeader={({ section }) => (
          <ThemedText type="defaultSemiBold" accessibilityRole="header" style={styles.day}>
            {section.title}
          </ThemedText>
        )}
        renderItem={({ item }) => (
          <ChangeRow
            change={item}
            divider={divider}
            muted={muted}
            onOpen={
              oracleId
                ? undefined
                : () =>
                    router.push({
                      pathname: "/card",
                      params: { oracleId: item.oracleId, cardId: item.cardId, name: item.name },
                    })
            }
          />
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            {isLoading && (
              <Loading
                inline
                label={changes.length ? t`Carico altre modifiche…` : t`Carico le modifiche…`}
              />
            )}
            {error && (
              <ThemedText accessibilityRole="alert" style={{ color: errorColor }}>
                {error}
              </ThemedText>
            )}
            {!isLoading && !error && !changes.length && (
              <ThemedText style={{ color: muted }}>{t`Nessuna modifica, per ora.`}</ThemedText>
            )}
            {!isLoading && (error || hasMore) && (
              <TextButton
                icon={error ? "reload" : "down"}
                label={error ? t`Riprova` : t`Mostra altre modifiche`}
                onPress={more}
              />
            )}
          </View>
        }
      />
    </ThemedView>
  );
}

type RowProps = { change: Change; divider: string; muted: string; onOpen?: () => void };

function ChangeRow({ change, divider, muted, onOpen }: RowProps) {
  const { what, when } = describe(change);
  const lines = (
    <>
      {onOpen && <ThemedText>{change.name}</ThemedText>}
      <ThemedText style={{ color: muted }}>
        {change.setName ? editionLabel(change) : t`Edizione non scelta`}
      </ThemedText>
      <ThemedText>
        {what}
        <ThemedText style={{ color: muted }}>{` · ${when}`}</ThemedText>
      </ThemedText>
    </>
  );
  const row = [styles.row, { borderColor: divider }];
  if (!onOpen) return <View style={row}>{lines}</View>;
  return (
    <Pressable
      accessibilityHint={t`Mostra la carta`}
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [row, pressed && styles.dimmed]}>
      {lines}
    </Pressable>
  );
}

function useHistory(oracleId: string | undefined) {
  const { freshSession } = useAuth();
  const [changes, setChanges] = useState<Change[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = useCallback(
    async (before: string | null) => {
      setIsLoading(true);
      setError(undefined);
      try {
        const page = await loadHistory(await freshSession(), oracleId, before);
        setChanges((old) => (before ? [...old, ...page.changes] : page.changes));
        setNext(page.nextBefore);
      } catch (e) {
        console.warn("history", e);
        setError(onlineError(e));
      } finally {
        setIsLoading(false);
      }
    },
    [freshSession, oracleId]
  );
  useEffect(() => {
    void load(null);
  }, [load]);

  return { changes, hasMore: next !== null, isLoading, error, more: () => void load(next) };
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, width: "100%", maxWidth: 720 },
  day: { paddingTop: 24, paddingBottom: 4 },
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  footer: { paddingTop: 16, gap: 8, alignItems: "flex-start" },
  dimmed: { opacity: 0.5 },
});
