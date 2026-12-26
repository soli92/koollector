import AntDesign from "@expo/vector-icons/AntDesign";
import { Pressable, StyleSheet, View } from "react-native";

import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Lista o griglia. */
export function ViewChoice(props: { isGrid: boolean; onChange: (isGrid: boolean) => void }) {
  const colors = useColors();
  return (
    <View
      accessibilityLabel={t`Visualizzazione`}
      accessibilityRole="radiogroup"
      style={[styles.group, { borderColor: colors.outline }]}>
      {[false, true].map((isGrid) => {
        const selected = isGrid === props.isGrid;
        return (
          <Pressable
            key={String(isGrid)}
            accessibilityLabel={isGrid ? t`Griglia` : t`Lista`}
            accessibilityRole="radio"
            aria-checked={selected}
            onPress={() => props.onChange(isGrid)}
            style={[styles.option, selected && { backgroundColor: colors.selected }]}>
            <AntDesign
              name={isGrid ? "appstore" : "unordered-list"}
              size={18}
              color={selected ? colors.onSelected : colors.muted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: "row", borderWidth: 1, borderRadius: 24, overflow: "hidden" },
  option: { width: 52, height: 46, alignItems: "center", justifyContent: "center" },
});
