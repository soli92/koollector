import { Platform } from "react-native";

// L'emulatore Android raggiunge il computer che lo ospita su 10.0.2.2.
const DEV_HOST = Platform.OS === "android" ? "10.0.2.2" : "localhost";

// Su un telefono fisico imposta EXPO_PUBLIC_API_HOST con l'IP del computer nella rete locale.
const API_HOST = process.env.EXPO_PUBLIC_API_HOST || DEV_HOST;

export const API_URL = process.env.EXPO_PUBLIC_API_URL || `http://${API_HOST}:4000`;
export const WS_URL = API_URL.replace(/^http/, "ws");

export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "";

export const IS_GOOGLE_CONFIGURED =
  GOOGLE_WEB_CLIENT_ID !== "" && (Platform.OS !== "ios" || GOOGLE_IOS_CLIENT_ID !== "");

export const PRIVACY_URL = `${API_URL}/privacy`;
