import AntDesign from "@expo/vector-icons/AntDesign";
import { useState, type ReactNode } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { IconButton } from "@/components/card";
import { useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Campo di ricerca; `children` sono altre azioni, in fondo al campo. */
export function SearchField(props: {
  label: string;
  value: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
  children?: ReactNode;
}) {
  const { colors, body, radius } = useTheme();
  const [hasFocus, setHasFocus] = useState(false);
  return (
    <View
      style={[
        styles.field,
        { borderColor: hasFocus ? colors.primary : colors.outline, borderRadius: radius },
        // Tutto il campo, non solo il testo, come farebbe il browser.
        hasFocus && { outlineWidth: 1, outlineColor: colors.primary },
      ]}>
      <AntDesign name="search" size={18} color={colors.muted} style={styles.lens} />
      <TextInput
        accessibilityLabel={props.label}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={props.autoFocus}
        onBlur={() => setHasFocus(false)}
        onChangeText={props.onChange}
        onFocus={() => setHasFocus(true)}
        placeholder={props.label}
        placeholderTextColor={colors.muted}
        returnKeyType="search"
        style={[styles.input, { color: colors.text, fontFamily: body?.regular }]}
        value={props.value}
      />
      {props.value !== "" && (
        <IconButton
          icon="close"
          label={t`Cancella la ricerca`}
          onPress={() => props.onChange("")}
        />
      )}
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", borderWidth: 1, minHeight: 50 },
  input: {
    flex: 1,
    minWidth: 0,
    outlineStyle: "solid",
    outlineWidth: 0,
    fontSize: 16,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  lens: { paddingLeft: 14 },
});
