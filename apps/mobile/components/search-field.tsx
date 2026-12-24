import AntDesign from "@expo/vector-icons/AntDesign";
import type { ReactNode } from "react";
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
  return (
    <View style={[styles.field, { borderColor: colors.outline, borderRadius: radius }]}>
      <AntDesign name="search" size={18} color={colors.muted} style={styles.lens} />
      <TextInput
        accessibilityLabel={props.label}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={props.autoFocus}
        onChangeText={props.onChange}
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
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingHorizontal: 10, paddingVertical: 12 },
  lens: { paddingLeft: 14 },
});
