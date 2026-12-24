import { StyleSheet, Text, type TextProps, type TextStyle } from "react-native";

import { useTheme } from "@/src/theme/ThemeContext";

type Props = TextProps & { type?: "default" | "title" | "defaultSemiBold" | "subtitle" };

export function ThemedText({ style, type = "default", ...rest }: Props) {
  const { colors, body, heading } = useTheme();
  const { fontWeight, ...flat } = StyleSheet.flatten<TextStyle>([styles[type], style]);
  const isBold = Number(fontWeight ?? 400) >= 600;
  const font = type === "title" || type === "subtitle" ? heading : body;
  return (
    <Text
      style={[
        { color: colors.text },
        // Il grassetto e' un file a parte: chiederlo anche come peso lo ingrosserebbe due volte.
        font ? { fontFamily: isBold ? font.bold : font.regular } : { fontWeight },
        flat,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  default: { fontSize: 16, lineHeight: 24 },
  defaultSemiBold: { fontSize: 16, lineHeight: 24, fontWeight: "600" },
  title: { fontSize: 32, lineHeight: 42, fontWeight: "700" },
  subtitle: { fontSize: 20, lineHeight: 28, fontWeight: "700" },
});
