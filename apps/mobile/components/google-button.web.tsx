import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Loading } from "@/components/loading";
import { exchangeIdToken } from "@/src/auth/exchange";
import { loadGoogle, onIdToken } from "@/src/auth/googleIdentity";
import { IS_GOOGLE_CONFIGURED } from "@/src/config";
import { LANG, t } from "@/src/i18n/t";

import type { GoogleButtonProps } from "./google-button";

/** Il pulsante lo disegna Google: nel browser non accetta che se ne usi uno proprio. */
export function GoogleButton({ onStart, onSession, onError }: GoogleButtonProps) {
  const holder = useRef<View>(null);
  const [isReady, setIsReady] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  // A ogni disegno: la risposta di Google arriva fuori da React e deve trovare le funzioni attuali.
  useEffect(() =>
    onIdToken(async (idToken) => {
      onStart();
      setIsBusy(true);
      try {
        await onSession(await exchangeIdToken("google", idToken));
      } catch (e) {
        onError(e);
      } finally {
        setIsBusy(false);
      }
    })
  );

  const failed = useRef(onError);
  useEffect(() => {
    failed.current = onError;
  });
  useEffect(() => {
    if (!IS_GOOGLE_CONFIGURED) return;
    let isGone = false;
    loadGoogle()
      .then((google) => {
        if (isGone || !holder.current) return;
        google.renderButton(holder.current as unknown as HTMLElement, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: 260,
          locale: LANG,
        });
        setIsReady(true);
      })
      .catch((e) => {
        if (!isGone) failed.current(e);
      });
    return () => {
      isGone = true;
    };
  }, []);

  return (
    <View style={styles.box}>
      {/* Resta nella pagina anche durante l'accesso: togliendolo, Google non lo ridisegna. */}
      <View ref={holder} style={isBusy && styles.hidden} />
      {(isBusy || !isReady) && IS_GOOGLE_CONFIGURED && <Loading inline label={t`Accesso con Google…`} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 48, minWidth: 260, alignItems: "center", justifyContent: "center" },
  hidden: { display: "none" },
});
