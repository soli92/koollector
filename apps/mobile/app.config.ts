import type { ConfigContext, ExpoConfig } from "expo/config";

// Google su iOS torna all'app con lo schema «client ID rovesciato», che va registrato nella build.
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = [...(config.plugins ?? [])];
  if (iosClientId) {
    const iosUrlScheme = iosClientId.split(".").reverse().join(".");
    plugins.push(["@react-native-google-signin/google-signin", { iosUrlScheme }]);
  }
  return { ...config, name: config.name!, slug: config.slug!, plugins };
};
