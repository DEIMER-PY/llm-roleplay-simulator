import { View } from "react-native";
import Svg, { Circle, Defs, Ellipse, LinearGradient, Rect, Stop } from "react-native-svg";
import { studio } from "./theme.ts";
import { useSvgId } from "./useSvgId.ts";

/**
 * The app mark: a round table seen from above with four seats, one of them speaking.
 * Same idea as the call itself, so the icon says what the app does.
 */
export function Logo({ size = 40 }: { size?: number }) {
  const bg = useSvgId("logo-bg");
  const wood = useSvgId("logo-table");
  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#9A8CFF" />
            <Stop offset="1" stopColor="#5B47F0" />
          </LinearGradient>
          <LinearGradient id={wood} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={studio.tableTop} />
            <Stop offset="1" stopColor={studio.table} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={48} height={48} rx={14} fill={`url(#${bg})`} />
        <Ellipse cx={24} cy={25} rx={10.5} ry={8} fill={`url(#${wood})`} />
        <Ellipse cx={24} cy={23.6} rx={8.4} ry={5.6} fill="#FFFFFF" opacity={0.12} />
        <Circle cx={24} cy={9.5} r={4} fill="#FFFFFF" />
        <Circle cx={9} cy={25} r={4} fill="#FFFFFF" opacity={0.9} />
        <Circle cx={39} cy={25} r={4} fill="#FFFFFF" opacity={0.9} />
        <Circle cx={24} cy={39.5} r={5.4} fill={studio.onAir} opacity={0.35} />
        <Circle cx={24} cy={39.5} r={4} fill={studio.onAir} />
      </Svg>
    </View>
  );
}
