import * as AppleAuthentication from "expo-apple-authentication";

import { exchangeIdToken } from "./exchange";
import type { Session } from "./storage";

export async function isAppleAuthAvailable(): Promise<boolean> {
  return AppleAuthentication.isAvailableAsync();
}

export async function signInWithApple(): Promise<Session> {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });

  const idToken = credential.identityToken;
  if (!idToken) throw new Error("No identityToken in Apple credential");

  return exchangeIdToken("apple", idToken);
}
