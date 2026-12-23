import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";

import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "../config";
import { exchangeIdToken } from "./exchange";
import type { Session } from "./storage";

// Il client ID «web» e' il destinatario dell'idToken: il server accetta solo token emessi per lui.
GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });

/**
 * Registrazione e accesso con i componenti nativi di Google. Serve una development build:
 * in Expo Go non funziona. Restituisce null se l'utente annulla.
 */
export async function signInWithGoogle(): Promise<Session | null> {
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return null;

    const { idToken } = response.data;
    if (!idToken) throw new Error("No idToken in Google response");
    return await exchangeIdToken("google", idToken);
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return null;
    throw e;
  }
}

/** Dimentica l'account sul dispositivo, cosi' il prossimo accesso fa scegliere di nuovo. */
export async function signOutFromGoogle(): Promise<void> {
  await GoogleSignin.signOut();
}
