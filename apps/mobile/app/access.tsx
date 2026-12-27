import { useCallback, useEffect, useState } from "react";
import { Platform, ScrollView, Share, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert } from "@/components/alert";
import { Chip, MainButton, TextButton } from "@/components/buttons";
import { Loading } from "@/components/loading";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import {
  createCredential,
  credentialError,
  listCredentials,
  revokeCredential,
  type Credential,
} from "@/src/auth/credentials";
import { isGuest } from "@/src/auth/storage";
import { API_URL } from "@/src/config";
import { LANG, t } from "@/src/i18n/t";
import { useTheme } from "@/src/theme/ThemeContext";

/** Dove si collegano gli assistenti (docs/api/mcp.md). */
const MCP_URL = `${API_URL}/mcp`;

export default function AccessScreen() {
  const { session } = useAuth();
  return session && !isGuest(session) ? <Accesses /> : null;
}

/** Programmi e assistenti che possono leggere la collezione, o anche modificarla. */
function Accesses() {
  const { freshSession } = useAuth();
  const insets = useSafeAreaInsets();
  const { colors, body, radius } = useTheme();
  const [list, setList] = useState<Credential[]>();
  const [name, setName] = useState("");
  const [canWrite, setCanWrite] = useState(false);
  const [canReadDecks, setCanReadDecks] = useState(false);
  const [secret, setSecret] = useState<{ code: string; canWrite: boolean; canReadDecks: boolean }>();
  const [copied, setCopied] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  const reload = useCallback(
    async () => setList(await listCredentials(await freshSession())),
    [freshSession]
  );
  const report = useCallback((e: unknown) => {
    console.warn("access", e);
    setError(credentialError(e));
  }, []);
  useEffect(() => {
    reload().catch(report);
  }, [reload, report]);

  async function change(action: () => Promise<void>) {
    setIsBusy(true);
    setError(undefined);
    try {
      await action();
      await reload();
    } catch (e) {
      report(e);
    } finally {
      setIsBusy(false);
    }
  }

  const create = () =>
    change(async () => {
      const code = await createCredential(await freshSession(), name, { canWrite, canReadDecks });
      setSecret({ code, canWrite, canReadDecks });
      setCopied(undefined);
      setName("");
      setCanWrite(false);
      setCanReadDecks(false);
    });

  const revoke = (item: Credential) =>
    Alert.alert(t`Revocare l’accesso?`, t`«${item.name}» non potrà più usare la tua collezione.`, [
      { text: t`Annulla`, style: "cancel" },
      {
        text: t`Revoca`,
        style: "destructive",
        onPress: () =>
          void change(async () => {
            await revokeCredential(await freshSession(), item.id);
            setSecret(undefined);
          }),
      },
    ]);

  // Se la copia non riesce, il codice resta selezionabile.
  const copy = (text: string) =>
    (Platform.OS === "web"
      ? navigator.clipboard.writeText(text).then(() => setCopied(text))
      : Share.share({ message: text })
    ).catch(() => console.warn("copy"));

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <ThemedText>{t`Puoi permettere a un programma o a un assistente di leggere la tua collezione e, se vuoi, di modificarla. Vede i mazzi solo se lo permetti, mai partite, nome o email.`}</ThemedText>
        <ThemedText
          style={{
            color: colors.muted,
          }}>{t`Ogni accesso dura 90 giorni e puoi revocarlo quando vuoi.`}</ThemedText>

        {secret ? (
          <View style={[styles.secret, { borderColor: colors.primary, borderRadius: radius }]}>
            <ThemedText
              type="defaultSemiBold"
              accessibilityRole="header">{t`Copia il codice adesso`}</ThemedText>
            <ThemedText>
              {secret.canWrite
                ? t`Non lo vedrai più. Chi lo ha può leggere e modificare la tua collezione: non mandarlo in chat e non pubblicarlo.`
                : t`Non lo vedrai più. Chi lo ha può leggere la tua collezione: non mandarlo in chat e non pubblicarlo.`}
            </ThemedText>
            {secret.canReadDecks && <ThemedText>{t`Può anche leggere i tuoi mazzi.`}</ThemedText>}
            <ThemedText selectable style={styles.code}>
              {secret.code}
            </ThemedText>
            <View style={styles.actions}>
              <TextButton
                icon={copied === secret.code ? "check" : "copy"}
                label={copied === secret.code ? t`Copiato` : t`Copia il codice`}
                onPress={() => void copy(secret.code)}
              />
              <TextButton label={t`Ho finito`} onPress={() => setSecret(undefined)} />
            </View>
          </View>
        ) : (
          <View style={styles.form}>
            <ThemedText type="defaultSemiBold">{t`A chi serve`}</ThemedText>
            <TextInput
              accessibilityLabel={t`A chi serve`}
              maxLength={60}
              onChangeText={setName}
              placeholder={t`Per esempio: il mio assistente`}
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                {
                  borderColor: colors.outline,
                  borderRadius: radius,
                  color: colors.text,
                  fontFamily: body?.regular,
                },
              ]}
              value={name}
            />
            <ThemedText type="defaultSemiBold">{t`Che cosa può fare`}</ThemedText>
            <View style={styles.choice}>
              <Chip
                label={t`Solo leggere`}
                selected={!canWrite}
                onPress={() => setCanWrite(false)}
              />
              <Chip
                label={t`Leggere e modificare`}
                selected={canWrite}
                onPress={() => setCanWrite(true)}
              />
            </View>
            {canWrite && (
              <ThemedText
                style={{
                  color: colors.muted,
                }}>{t`Potrà aggiungere carte, cambiare le quantità e togliere carte. Dallo solo a persone o programmi di cui ti fidi.`}</ThemedText>
            )}
            <ThemedText type="defaultSemiBold">{t`I tuoi mazzi`}</ThemedText>
            <View style={styles.choice}>
              <Chip
                label={t`Non li vede`}
                selected={!canReadDecks}
                onPress={() => setCanReadDecks(false)}
              />
              <Chip
                label={t`Li legge`}
                selected={canReadDecks}
                onPress={() => setCanReadDecks(true)}
              />
            </View>
            {canReadDecks && (
              <ThemedText
                style={{
                  color: colors.muted,
                }}>{t`Vedrà nomi, carte e carte mancanti di tutti i tuoi mazzi, senza poterli modificare. I mazzi che altri condividono con te restano esclusi.`}</ThemedText>
            )}
            <MainButton
              busy={isBusy}
              disabled={isBusy || !name.trim()}
              icon="plus"
              label={t`Crea un accesso`}
              onPress={() => void create()}
            />
          </View>
        )}
        {error && (
          <ThemedText accessibilityRole="alert" style={{ color: colors.error }}>
            {error}
          </ThemedText>
        )}

        {!list && !error && <Loading inline label={t`Controllo gli accessi…`} />}
        {list && (
          <View>
            <ThemedText
              type="defaultSemiBold"
              accessibilityRole="header">{t`Accessi creati`}</ThemedText>
            {list.length === 0 && (
              <ThemedText style={{ color: colors.muted }}>{t`Per ora nessuno.`}</ThemedText>
            )}
            {list.map((item) => (
              <View key={item.id} style={[styles.row, { borderColor: colors.divider }]}>
                <View style={styles.grow}>
                  <ThemedText>{item.name}</ThemedText>
                  <ThemedText style={{ color: colors.muted }}>{detailOf(item)}</ThemedText>
                  {alertOf(item) && (
                    <ThemedText style={{ color: colors.error }}>{alertOf(item)}</ThemedText>
                  )}
                </View>
                <TextButton label={t`Revoca`} disabled={isBusy} onPress={() => revoke(item)} />
              </View>
            ))}
          </View>
        )}

        <View style={styles.form}>
          <ThemedText
            type="defaultSemiBold"
            accessibilityRole="header">{t`Collegare Claude o un altro assistente`}</ThemedText>
          <ThemedText>{t`Nelle impostazioni dell’assistente aggiungi un connettore personalizzato con questo indirizzo. Come accesso scegli la chiave API, inviata come «Authorization: Bearer», e incolla il codice.`}</ThemedText>
          <ThemedText selectable style={styles.address}>
            {MCP_URL}
          </ThemedText>
          <View style={styles.actions}>
            <TextButton
              icon={copied === MCP_URL ? "check" : "copy"}
              label={copied === MCP_URL ? t`Copiato` : t`Copia l’indirizzo`}
              onPress={() => void copy(MCP_URL)}
            />
          </View>
          <ThemedText
            style={{
              color: colors.muted,
            }}>{t`Prima di cambiare la collezione l’assistente deve mostrarti le modifiche e aspettare il tuo sì.`}</ThemedText>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString(LANG, { day: "numeric", month: "long" });

function detailOf({ canWrite, canReadDecks, expiresAt, lastUsedAt }: Credential): string {
  const isExpired = Date.parse(expiresAt) <= Date.now();
  return [
    canWrite ? t`legge e modifica` : t`solo lettura`,
    ...(canReadDecks ? [t`legge i mazzi`] : []),
    isExpired ? t`Scaduto il ${dateOf(expiresAt)}` : t`Scade il ${dateOf(expiresAt)}`,
    lastUsedAt ? t`ultimo uso il ${dateOf(lastUsedAt)}` : t`mai usato`,
  ].join(" · ");
}

/** Un programma impazzito o un codice finito in mani sbagliate: decide la persona. */
function alertOf({ limitedAt, refusedAt }: Credential): string | null {
  if (limitedAt)
    return t`Uso insolito il ${dateOf(limitedAt)}: troppe richieste in poco tempo. Se non te lo spieghi, revocalo.`;
  if (refusedAt)
    return t`Uso insolito il ${dateOf(refusedAt)}: molte richieste rifiutate. Se non te lo spieghi, revocalo.`;
  return null;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, width: "100%", maxWidth: 640 },
  form: { gap: 8 },
  choice: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  input: { borderWidth: 1, minHeight: 50, fontSize: 16, paddingHorizontal: 14 },
  secret: { borderWidth: 2, padding: 14, gap: 8 },
  code: { fontSize: 18, lineHeight: 26, fontWeight: "600" },
  address: { fontWeight: "600" },
  actions: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, marginLeft: -8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1 },
});
