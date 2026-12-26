import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { Chip, TextButton } from "@/components/buttons";
import { CardImage, Quantity } from "@/components/card";
import { Loading } from "@/components/loading";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { addEdition, changeQuantity, listCards, type Card } from "@/src/collection/collection";
import { editionLabel, editionsUrl, LANGUAGES, listEditions } from "@/src/collection/scryfall";
import { useColumns } from "@/src/layout/useColumns";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

// Chi aggiunge piu' carte di seguito di solito le ha nella stessa lingua.
let lastLang = "it";

export default function EditionsScreen() {
  const { session } = useAuth();
  const { oracleId, name, lang } = useLocalSearchParams<Record<string, string>>();
  if (!session || !oracleId) return null;
  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <Editions
        userId={session.user.id}
        oracleId={oracleId}
        initialLang={lang && lang in LANGUAGES ? lang : lastLang}
      />
    </>
  );
}

function Editions(props: { userId: string; oracleId: string; initialLang: string }) {
  const { list, count, cell } = useColumns();
  const { userId, oracleId } = props;
  const insets = useSafeAreaInsets();
  const { muted, divider } = useColors();
  const [lang, setLang] = useState(props.initialLang);
  const { editions, state, more, retry } = useEditions(oracleId, lang);
  const { quantities, reload } = useQuantities(userId);
  const unassigned = quantities.get(oracleId) ?? 0;

  function change(card: Card, delta: 1 | -1) {
    (delta > 0 ? addEdition(userId, card) : changeQuantity(userId, card, delta))
      .then(reload)
      .catch((e) => {
        console.warn("change", e);
        Alert.alert(t`Modifica non salvata`, t`Riprova.`);
      });
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.languages}
        contentContainerStyle={styles.languagesContent}>
        {Object.entries(LANGUAGES).map(([code, label]) => (
          <Chip
            key={code}
            label={label}
            selected={code === lang}
            onPress={() => {
              lastLang = code;
              setLang(code);
            }}
          />
        ))}
      </ScrollView>

      {unassigned > 0 && (
        <ThemedText accessibilityLiveRegion="polite" style={styles.note}>
          {unassigned === 1
            ? t`Hai 1 copia senza edizione. Tocca + sull’edizione giusta per assegnarla.`
            : t`Hai ${unassigned} copie senza edizione. Tocca + sull’edizione giusta per assegnarle una alla volta.`}
        </ThemedText>
      )}

      <FlatList
        key={`${lang}-${count}`}
        {...list}
        data={editions}
        keyExtractor={(c) => c.cardId}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        onEndReached={more}
        renderItem={({ item }) => (
          <View style={[styles.edition, cell, { borderColor: divider }]}>
            <CardImage imageUrl={item.imageUrl} width={130} />
            <View style={styles.details}>
              <ThemedText type="defaultSemiBold">{item.setName}</ThemedText>
              <ThemedText style={[styles.small, { color: muted }]}>
                {item.setCode?.toUpperCase()} · n. {item.collectorNumber}
              </ThemedText>
              <View style={styles.quantity}>
                <Quantity
                  value={quantities.get(item.cardId) ?? 0}
                  subject={`${item.name}, ${editionLabel(item)}`}
                  onChange={(delta) => change(item, delta)}
                />
              </View>
            </View>
          </View>
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            {state === "loading" && <Loading inline label={t`Cerco le edizioni…`} />}
            <ThemedText
              accessibilityLiveRegion="polite"
              style={{ color: muted, textAlign: "center" }}>
              {state === "failed" && t`Edizioni non caricate. Controlla la connessione.`}
              {state === "done" &&
                !editions.length &&
                t`Nessuna edizione in questa lingua. Provane un’altra.`}
            </ThemedText>
            {state === "failed" && <TextButton icon="reload" label={t`Riprova`} onPress={retry} />}
          </View>
        }
      />
    </ThemedView>
  );
}

function useQuantities(userId: string) {
  const [quantities, setQuantities] = useState(new Map<string, number>());
  const reload = useCallback(async () => {
    setQuantities(new Map((await listCards(userId)).map((c) => [c.cardId, c.quantity])));
  }, [userId]);

  useEffect(() => {
    reload().catch((e) => console.warn("listCards", e));
  }, [reload]);

  return { quantities, reload };
}

type Loaded = { first: string; editions: Card[]; nextUrl: string | null };

function useEditions(oracleId: string, lang: string) {
  const first = editionsUrl(oracleId, lang);
  // Pagina da scaricare; `attempt` fa ripartire la stessa dopo un errore.
  const [request, setRequest] = useState({ first, url: first, attempt: 0 });
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState<object>();
  const wanted = request.first === first ? request : undefined;

  useEffect(() => {
    if (!wanted) return setRequest({ first, url: first, attempt: 0 });
    const controller = new AbortController();
    listEditions(wanted.url, controller.signal)
      .then(({ editions, nextUrl }) =>
        setLoaded((old) => ({
          first,
          editions: wanted.url === first || !old ? editions : [...old.editions, ...editions],
          nextUrl,
        }))
      )
      .catch((e) => {
        if (controller.signal.aborted) return;
        console.warn("listEditions", e);
        setFailed(wanted);
      });
    return () => controller.abort();
  }, [first, wanted]);

  const current = loaded?.first === first ? loaded : undefined;
  const isDone = current && current.nextUrl !== request.url;
  const state = wanted && failed === wanted ? "failed" : isDone ? "done" : "loading";
  return {
    state,
    editions: current?.editions ?? [],
    more: () => {
      if (state === "done" && current?.nextUrl) {
        setRequest({ first, url: current.nextUrl, attempt: 0 });
      }
    },
    retry: () => setRequest((r) => ({ ...r, attempt: r.attempt + 1 })),
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  languages: { flexGrow: 0, flexShrink: 0 },
  languagesContent: { gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  note: { paddingHorizontal: 16, paddingBottom: 8 },
  small: { fontSize: 14, lineHeight: 20 },
  edition: {
    flexDirection: "row",
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  details: { flex: 1, justifyContent: "center", alignItems: "flex-start" },
  quantity: { marginLeft: -14 }, // allinea l'icona al testo, non il bordo del pulsante
  footer: { paddingVertical: 24, alignItems: "center" },
});
