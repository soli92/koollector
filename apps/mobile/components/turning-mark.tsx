import { Image } from "expo-image";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useColors } from "@/src/theme/ThemeContext";

const TURN = { duration: 700, easing: Easing.inOut(Easing.cubic) };
const PAUSE_MS = 450;
/** Misure della carta su un marchio di lato 24: `design/logo/master/svg/mark.svg`. */
const CARD = { left: 7.68, top: 14.664, width: 4.56, height: 5.04, radius: 0.84 };

/** Gradi della carta: mezzo giro, pausa, mezzo giro, pausa. Fermo se il telefono riduce i movimenti. */
function useTurn() {
  const turn = useSharedValue(0);
  const isStill = useReducedMotion();
  useEffect(() => {
    if (isStill) return;
    turn.value = withRepeat(
      withSequence(
        withDelay(PAUSE_MS, withTiming(180, TURN)),
        withDelay(PAUSE_MS, withTiming(360, TURN))
      ),
      -1
    );
    return () => {
      turn.value = 0;
    };
  }, [isStill, turn]);
  return turn;
}

type Turn = ReturnType<typeof useTurn>;

/** `unit`: quanto vale un ventiquattresimo del marchio. */
function Card({ turn, unit }: { turn: Turn; unit: number }) {
  const { primary } = useColors();
  const turning = useAnimatedStyle(() => ({
    transform: [
      { perspective: unit * 24 },
      // A meta' giro la carta e' di taglio e un poco piu' vicina.
      { scale: 1 + 0.12 * Math.abs(Math.sin((turn.value * Math.PI) / 180)) },
      { rotateY: `${turn.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          width: CARD.width * unit,
          height: CARD.height * unit,
          borderRadius: CARD.radius * unit,
          backgroundColor: primary,
        },
        turning,
      ]}
    />
  );
}

/** Attesa a tutta pagina: il drago fa un cenno mentre la sua carta si gira. */
export function TurningMark({ size }: { size: number }) {
  const { text } = useColors();
  const turn = useTurn();
  const unit = size / 24;
  const nodding = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-4 * Math.abs(Math.sin((turn.value * Math.PI) / 180))}deg` }],
  }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, nodding]}>
        <Image
          source={require("@/assets/images/mark.png")}
          style={StyleSheet.absoluteFill}
          tintColor={text}
        />
      </Animated.View>
      <View style={{ position: "absolute", left: CARD.left * unit, top: CARD.top * unit }}>
        <Card turn={turn} unit={unit} />
      </View>
    </View>
  );
}

/** Attesa accanto a un testo: solo la carta, perche' sotto i 40 punti il drago non si legge. */
export function TurningCard({ height }: { height: number }) {
  const turn = useTurn();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Card turn={turn} unit={height / CARD.height} />
    </View>
  );
}
