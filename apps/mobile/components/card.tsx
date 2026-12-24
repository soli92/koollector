import AntDesign from "@expo/vector-icons/AntDesign";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import type { IconName } from "@/components/buttons";
import { ThemedText } from "@/components/themed-text";
import { imageAt } from "@/src/collection/scryfall";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Carta intera, senza ritagli: Scryfall chiede che artista e copyright restino visibili. */
export function CardImage({ imageUrl, width }: { imageUrl: string | null; width: number }) {
  const { muted, outline, container } = useColors();
  const [loaded, setLoaded] = useState<string>();
  const [failed, setFailed] = useState<string>(); // per esempio senza rete
  const uri = imageAt(imageUrl, width > 100 ? "normal" : "small");
  const size = { width, height: Math.round((width * 680) / 488), borderRadius: width / 20 };
  // Il nome e' sempre scritto accanto: per un lettore di schermo l'immagine sarebbe un doppione.
  if (uri && uri !== failed) {
    const isLoading = loaded !== uri;
    return (
      <View style={[size, isLoading && { backgroundColor: container }]}>
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          accessible={false}
          onLoad={() => setLoaded(uri)}
          onError={() => setFailed(uri)}
        />
        {isLoading && width > 100 && (
          <ActivityIndicator color={muted} style={StyleSheet.absoluteFill} />
        )}
      </View>
    );
  }
  return (
    <View style={[size, styles.noImage, { borderColor: outline }]}>
      <ThemedText accessible={false} style={[styles.small, { color: muted }]}>
        {width > 100 ? t`Immagine non disponibile` : "?"}
      </ThemedText>
    </View>
  );
}

export function IconButton(props: {
  icon: IconName;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { text: color } = useColors();
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.icon, (pressed || props.disabled) && styles.dimmed]}>
      <AntDesign name={props.icon} size={20} color={color} />
    </Pressable>
  );
}

/** `subject` completa l'etichetta: «Aggiungi una copia di Lightning Bolt, Magic 2010…». */
export function Quantity(props: {
  value: number;
  subject: string;
  onChange: (delta: 1 | -1) => void;
}) {
  return (
    <View style={styles.row}>
      {props.value > 0 && (
        <>
          <IconButton
            icon="minus"
            label={t`Togli una copia di ${props.subject}`}
            onPress={() => props.onChange(-1)}
          />
          <ThemedText accessibilityLabel={`${props.value} possedute`} style={styles.quantity}>
            {props.value}
          </ThemedText>
        </>
      )}
      <IconButton
        icon="plus"
        label={t`Aggiungi una copia di ${props.subject}`}
        onPress={() => props.onChange(1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  small: { fontSize: 14, lineHeight: 20, textAlign: "center" },
  noImage: { borderWidth: 1, justifyContent: "center", padding: 4 },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  quantity: { minWidth: 28, textAlign: "center", fontWeight: "600" },
  dimmed: { opacity: 0.5 },
});
