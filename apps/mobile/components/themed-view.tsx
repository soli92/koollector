import { View, type ViewProps } from "react-native";

import { useColors } from "@/src/theme/ThemeContext";

export function ThemedView({ style, ...rest }: ViewProps) {
  return <View style={[{ backgroundColor: useColors().background }, style]} {...rest} />;
}
