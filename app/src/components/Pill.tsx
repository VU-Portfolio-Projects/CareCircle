import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";
import { View, Platform } from "react-native";
import type { PillLook } from "@/lib/api";

/**
 * Draws the medicine as it looks in the hand: shape and colour. People who
 * take several tablets recognise them by sight long before they read a label,
 * so every dose shows its pill.
 */
export function Pill({ look, size = 44, label }: { look: PillLook; size?: number; label?: string }) {
  const [a = "#FFFFFF", b = a] = look.colors;
  const stroke = "#00000033";
  const shine = "#FFFFFF66";
  const s = size;
  const rot = `rotate(-30 ${s / 2} ${s / 2})`;
  let art;
  switch (look.shape) {
    case "round":
      art = (
        <>
          <Circle cx={s / 2} cy={s / 2} r={s * 0.38} fill={a} stroke={stroke} strokeWidth={1.5} />
          <Path d={`M${s * 0.2} ${s / 2} H${s * 0.8}`} stroke={stroke} strokeWidth={1.5} />
          <Ellipse cx={s * 0.38} cy={s * 0.33} rx={s * 0.1} ry={s * 0.05} fill={shine} />
        </>
      );
      break;
    case "oval":
      art = (
        <>
          <Ellipse cx={s / 2} cy={s / 2} rx={s * 0.42} ry={s * 0.28} fill={a} stroke={stroke} strokeWidth={1.5} />
          <Ellipse cx={s * 0.36} cy={s * 0.38} rx={s * 0.12} ry={s * 0.05} fill={shine} />
        </>
      );
      break;
    case "oblong":
      art = (
        <>
          <Rect x={s * 0.08} y={s * 0.3} width={s * 0.84} height={s * 0.4} rx={s * 0.14} fill={a} stroke={stroke} strokeWidth={1.5} />
          <Path d={`M${s / 2} ${s * 0.3} V${s * 0.7}`} stroke={stroke} strokeWidth={1.5} />
        </>
      );
      break;
    case "capsule":
      art = (
        <>
          <Path transform={rot} d={`M${s / 2} ${s * 0.32} H${s * 0.28} a${s * 0.18} ${s * 0.18} 0 0 0 0 ${s * 0.36} H${s / 2} Z`} fill={a} stroke={stroke} strokeWidth={1.5} />
          <Path transform={rot} d={`M${s / 2} ${s * 0.32} H${s * 0.72} a${s * 0.18} ${s * 0.18} 0 0 1 0 ${s * 0.36} H${s / 2} Z`} fill={b} stroke={stroke} strokeWidth={1.5} />
          <Rect transform={rot} x={s * 0.22} y={s * 0.37} width={s * 0.2} height={s * 0.05} rx={s * 0.02} fill={shine} />
        </>
      );
      break;
    case "liquid":
    case "drops":
      art = (
        <>
          <Path d={`M${s / 2} ${s * 0.12} C${s * 0.72} ${s * 0.42} ${s * 0.78} ${s * 0.55} ${s * 0.78} ${s * 0.62} a${s * 0.28} ${s * 0.28} 0 0 1 -${s * 0.56} 0 C${s * 0.22} ${s * 0.55} ${s * 0.28} ${s * 0.42} ${s / 2} ${s * 0.12} Z`} fill={a} stroke={stroke} strokeWidth={1.5} />
        </>
      );
      break;
    default:
      art = <Rect x={s * 0.2} y={s * 0.2} width={s * 0.6} height={s * 0.6} rx={s * 0.12} fill={a} stroke={stroke} strokeWidth={1.5} />;
  }
  return (
    <View accessible={!!label && Platform.OS !== "web"} aria-label={label} role={label ? "img" : undefined} style={{ width: s, height: s }}>
      <Svg width={s} height={s} pointerEvents="none">
        {art}
      </Svg>
    </View>
  );
}
