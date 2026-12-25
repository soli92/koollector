import type { AlertButton } from "react-native";

/** Nel browser l'`Alert` di React Native non fa nulla: qui si usano le finestre del browser. */
export const Alert = {
  alert(title: string, message?: string, buttons: AlertButton[] = []) {
    const text = message ? `${title}\n\n${message}` : title;
    const action = buttons.find((b) => b.style !== "cancel");
    const cancel = buttons.find((b) => b.style === "cancel");
    if (!cancel) {
      window.alert(text);
      action?.onPress?.();
    } else if (window.confirm(text)) action?.onPress?.();
    else cancel.onPress?.();
  },
};
