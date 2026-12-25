import assert from "node:assert/strict";
import { test } from "node:test";

import { Alert } from "../components/alert.web";

test("nel browser: conferma, annullamento e avviso semplice", () => {
  const shown: string[] = [];
  const done: string[] = [];
  let answer = true;
  Object.assign(globalThis, {
    window: {
      alert: (text: string) => void shown.push(text),
      confirm: (text: string) => (shown.push(text), answer),
    },
  });
  const buttons = [
    { text: "Annulla", style: "cancel" as const, onPress: () => void done.push("no") },
    { text: "Togli", style: "destructive" as const, onPress: () => void done.push("si") },
  ];
  Alert.alert("Togliere?", "Isola", buttons);
  answer = false;
  Alert.alert("Togliere?", "Isola", buttons);
  Alert.alert("Non salvata");
  assert.deepEqual(done, ["si", "no"]);
  assert.deepEqual(shown, ["Togliere?\n\nIsola", "Togliere?\n\nIsola", "Non salvata"]);
});
