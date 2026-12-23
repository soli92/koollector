import { Pressable, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";

export default function HomeScreen() {
  const { session, signOut } = useAuth();

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title">Ciao, {session?.user.displayName}</ThemedText>
      <ThemedText>{session?.user.email}</ThemedText>
      <Pressable
        accessibilityRole="button"
        onPress={() => void signOut().catch((e) => console.warn("signOut", e))}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <ThemedText type="link">Esci</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  button: { minHeight: 48, justifyContent: "center", alignSelf: "flex-start" },
  pressed: { opacity: 0.6 },
});
