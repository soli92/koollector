import AntDesign from "@expo/vector-icons/AntDesign";
import Constants from "expo-constants";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextButton, type IconName } from "@/components/buttons";
import { Logo } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { useColors, useThemeChoice } from "@/src/theme/ThemeContext";
import { THEME_IDS, THEMES, type Theme } from "@/src/theme/themes";

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const { theme, choice, choose } = useThemeChoice();
  const insets = useSafeAreaInsets();
  if (!session) return null;
  const { displayName, email } = session.user;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Title icon="bg-colors" text="Tema" />
        <View accessibilityRole="radiogroup" style={styles.themes}>
          <ThemeOption
            label="Come il telefono"
            theme={theme}
            selected={choice === null}
            onPress={() => choose(null)}
          />
          {THEME_IDS.map((id) => (
            <ThemeOption
              key={id}
              label={THEMES[id].label}
              theme={THEMES[id]}
              selected={choice === id}
              onPress={() => choose(id)}
            />
          ))}
        </View>

        <Title icon="user" text="Account" />
        <ThemedText>{[displayName, email].filter(Boolean).join(" · ")}</ThemedText>
        <View style={styles.signOut}>
          <TextButton
            icon="logout"
            label="Esci"
            onPress={() => void signOut().catch((e) => console.warn("signOut", e))}
          />
        </View>

        <View style={styles.about}>
          <Logo />
          <ThemedText style={{ color: theme.colors.muted }}>
            Versione {Constants.expoConfig?.version} ({Constants.expoConfig?.android?.versionCode})
          </ThemedText>
        </View>
        <ThemedText style={[styles.legal, { color: theme.colors.muted }]}>
          Koollector è un contenuto non ufficiale dei fan, consentito dalla Fan Content Policy. Non
          è approvato né sostenuto da Wizards. Immagini delle carte e simboli di mana sono di
          proprietà di Wizards of the Coast. ©Wizards of the Coast LLC.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

function Title({ icon, text }: { icon: IconName; text: string }) {
  const { primary } = useColors();
  return (
    <View style={styles.title}>
      <AntDesign name={icon} size={22} color={primary} />
      <ThemedText type="subtitle" accessibilityRole="header">
        {text}
      </ThemedText>
    </View>
  );
}

/** Ogni riga e' disegnata con i colori e il carattere del proprio tema. */
function ThemeOption(props: {
  label: string;
  theme: Theme;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, heading, radius } = props.theme;
  const current = useColors();
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="radio"
      aria-checked={props.selected}
      onPress={props.onPress}
      style={[styles.ring, { borderColor: props.selected ? current.primary : "transparent" }]}>
      <View
        style={[
          styles.theme,
          { backgroundColor: colors.background, borderColor: colors.outline, borderRadius: radius },
        ]}>
        <ThemedText
          style={[styles.label, { color: colors.text, fontFamily: heading?.bold ?? "System" }]}>
          {props.label}
        </ThemedText>
        {[colors.primary, colors.selected, colors.muted].map((color, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: color }]} />
        ))}
        <View style={styles.check}>
          {props.selected && <AntDesign name="check" size={18} color={colors.text} />}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12 },
  themes: { gap: 4 },
  ring: { borderWidth: 3, borderRadius: 18, padding: 3 },
  theme: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 52,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  label: { flex: 1 },
  dot: { width: 18, height: 18, borderRadius: 9 },
  check: { width: 18 },
  legal: { fontSize: 13, lineHeight: 18 },
  title: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8 },
  about: { alignItems: "center", gap: 12, paddingVertical: 24 },
  signOut: { marginLeft: -8, alignItems: "flex-start" },
});
