import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { studio } from "./theme.ts";

/**
 * The app mark: a studio microphone on a light tile, with the green "on air" waves of
 * whoever is speaking. Plain shapes, so it reads at 16 px and on any theme's rail.
 */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Rect x={0} y={0} width={48} height={48} rx={13} fill="#FAFAFA" />
        {/* capsule */}
        <Rect x={18} y={9} width={12} height={20} rx={6} fill="#09090B" />
        <Path
          d="M20.5 15 H27.5 M20.5 19 H27.5 M20.5 23 H27.5"
          stroke="#FAFAFA"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        {/* yoke and stand */}
        <Path
          d="M13.5 22 a10.5 10.5 0 0 0 21 0 M24 32.5 V38 M18 38.5 H30"
          stroke="#09090B"
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
        {/* on-air waves */}
        <Path
          d="M37.5 14 a7 7 0 0 1 0 10 M40.8 11 a11.5 11.5 0 0 1 0 16"
          stroke={studio.onAir}
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
