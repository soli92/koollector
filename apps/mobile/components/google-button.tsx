import AntDesign from "@expo/vector-icons/AntDesign";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { signInWithGoogle } from "@/src/auth/google";
import type { Session } from "@/src/auth/storage";
import { IS_GOOGLE_CONFIGURED } from "@/src/config";
import { t } from "@/src/i18n/t";

export type GoogleButtonProps = {
  onStart: () => void;
  onSession: (session: Session) => Promise<void>;
  onError: (error: unknown) => void;
};

/** Nel browser c'e' il pulsante di Google: `google-button.web.tsx`. */
export function GoogleButton({ onStart, onSession, onError }: GoogleButtonProps) {
  const [isBusy, setIsBusy] = useState(false);
  const disabled = isBusy || !IS_GOOGLE_CONFIGURED;

  async function onPress() {
    onStart();
    setIsBusy(true);
    try {
      const session = await signInWithGoogle();
      if (session) await onSession(session);
    } catch (e) {
      onError(e);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Pressable
      accessibilityLabel={t`Continua con Google`}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy: isBusy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}>
      {isBusy ? (
        <ActivityIndicator color="#1F1F1F" />
      ) : (
        <AntDesign name="google" size={20} color="#1F1F1F" />
      )}
      <ThemedText style={styles.text}>{t`Continua con Google`}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    minHeight: 48,
    minWidth: 260,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#747775",
    backgroundColor: "#FFFFFF",
  },
  text: { color: "#1F1F1F", fontWeight: "600" },
  dimmed: { opacity: 0.6 },
});
