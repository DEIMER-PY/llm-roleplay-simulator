import { useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import { radius, studio } from "../ui/theme.ts";
import { useReducedMotion } from "../ui/useReducedMotion.ts";
import type { SeatView } from "./seats.ts";
import { Tile } from "./Tile.tsx";
import { galleryGrid } from "./views.ts";

const GAP = 10;
const PAD = 12;

/** Everyone in equal tiles, like a video call's gallery. */
export function GalleryView({ seats }: { seats: SeatView[] }) {
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) =>
    setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const grid = galleryGrid(seats.length, box.w - PAD * 2, box.h - PAD * 2, GAP);

  return (
    <View style={styles.room} onLayout={onLayout}>
      {box.w > 0 ? (
        <View style={[styles.grid, { width: grid.cols * grid.tileW + (grid.cols - 1) * GAP }]}>
          {seats.map((seat) => (
            <Tile
              key={seat.id}
              seat={seat}
              width={grid.tileW}
              height={grid.tileH}
              reduced={reduced}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    flex: 1,
    backgroundColor: studio.wall,
    borderRadius: radius.lg,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: GAP },
});
