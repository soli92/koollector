import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextButton } from "@/components/buttons";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { syncLabel, useSync } from "@/src/sync/SyncContext";
import { useColors } from "@/src/theme/ThemeContext";

export default function ProfileScreen() {
  const { session, signOut } = useAuth();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const sync = useSync();
  if (!session) return null;
  const { displayName, email } = session.user;
  const name = displayName || email || "Il tuo account";

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <ScreenTitle title="Profilo" />
        <View style={styles.person}>
          <View accessible={false} style={[styles.initial, { backgroundColor: colors.primary }]}>
            <ThemedText type="subtitle" style={{ color: colors.onPrimary }}>
              {name[0].toUpperCase()}
            </ThemedText>
          </View>
          <View style={styles.grow}>
            <ThemedText type="defaultSemiBold">{name}</ThemedText>
            {!!email && email !== name && (
              <ThemedText style={{ color: colors.muted }}>{email}</ThemedText>
            )}
          </View>
        </View>

        <View style={[styles.block, { borderColor: colors.divider }]}>
          <ThemedText type="defaultSemiBold" accessibilityRole="header">
            Sincronizzazione
          </ThemedText>
          <ThemedText accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
            {syncLabel(sync) || "In attesa"}
          </ThemedText>
          <ThemedText style={{ color: colors.muted }}>
            La collezione si salva online da sola e segue il tuo account. I mazzi, per ora, restano
            sul dispositivo su cui li importi.
          </ThemedText>
          <View style={styles.action}>
            <TextButton
              icon="sync"
              label="Sincronizza ora"
              disabled={sync.state === "running"}
              onPress={() => void sync.run()}
            />
          </View>
        </View>

        <View style={[styles.block, { borderColor: colors.divider }]}>
          <View style={styles.action}>
            <TextButton
              icon="logout"
              label="Esci"
              onPress={() => void signOut().catch((e) => console.warn("signOut", e))}
            />
          </View>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, width: "100%", maxWidth: 640 },
  grow: { flex: 1 },
  person: { flexDirection: "row", alignItems: "center", gap: 14 },
  initial: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  block: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, gap: 4 },
  action: { alignItems: "flex-start", marginLeft: -8 },
});
