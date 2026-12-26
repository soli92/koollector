import { Platform } from "react-native";

/** Un computer: si sta tutti dallo stesso lato dello schermo, che non si appoggia in mezzo al tavolo. */
export const HAS_MOUSE = Platform.OS === "web" && window.matchMedia("(pointer: fine)").matches;
