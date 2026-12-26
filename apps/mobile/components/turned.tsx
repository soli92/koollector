import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import type { Place } from "@/src/game/game";

type Size = { width: number; height: number };

/** Contenuto girato verso chi sta seduto da un lato: di fianco, larghezza e altezza si scambiano. */
export function Turned(props: {
  turn: Place["turn"];
  children: (size: Size) => ReactNode;
}) {
  const { turn, children } = props;
  const [box, setBox] = useState<Size>();
  const isSideways = Math.abs(turn) === 90;
  const size =
    box && (isSideways ? { width: box.height, height: box.width } : box);
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setBox({ width: layout.width, height: layout.height })
      }
      style={styles.outer}
    >
      {box && size && (
        <View
          style={[
            styles.inner,
            size,
            {
              left: (box.width - size.width) / 2,
              top: (box.height - size.height) / 2,
              transform: [{ rotate: `${turn}deg` }],
            },
          ]}
        >
          {children(size)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, overflow: "hidden" },
  inner: { position: "absolute" },
});
