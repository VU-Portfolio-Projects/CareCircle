import type { PillLook } from "@/lib/types";

/**
 * Draws the medicine as it looks in the hand: shape and colour. People who
 * take several tablets recognise them by sight long before they read a label,
 * so every dose shows its pill.
 */
export function Pill({ look, size = 44, label }: { look: PillLook; size?: number; label?: string }) {
  const [a = "#FFFFFF", b = a] = look.colors;
  const s = 48;
  const stroke = "rgb(0 0 0 / 0.28)";
  const shine = "rgb(255 255 255 / 0.55)";
  const rot = "rotate(-30 24 24)";
  let art;
  switch (look.shape) {
    case "round":
      art = (
        <>
          <circle cx={24} cy={24} r={18} fill={a} stroke={stroke} strokeWidth={1.5} />
          <path d="M9.6 24H38.4" stroke={stroke} strokeWidth={1.5} />
          <ellipse cx={18} cy={16} rx={5} ry={2.4} fill={shine} />
        </>
      );
      break;
    case "oval":
      art = (
        <>
          <ellipse cx={24} cy={24} rx={20} ry={13.5} fill={a} stroke={stroke} strokeWidth={1.5} />
          <ellipse cx={17} cy={18} rx={6} ry={2.4} fill={shine} />
        </>
      );
      break;
    case "oblong":
      art = (
        <>
          <rect x={4} y={14.5} width={40} height={19} rx={7} fill={a} stroke={stroke} strokeWidth={1.5} />
          <path d="M24 14.5V33.5" stroke={stroke} strokeWidth={1.5} />
        </>
      );
      break;
    case "capsule":
      art = (
        <g transform={rot}>
          <path d="M24 15.5H13.5a8.5 8.5 0 0 0 0 17H24Z" fill={a} stroke={stroke} strokeWidth={1.5} />
          <path d="M24 15.5H34.5a8.5 8.5 0 0 1 0 17H24Z" fill={b} stroke={stroke} strokeWidth={1.5} />
          <rect x={10.5} y={18} width={9.5} height={2.4} rx={1.2} fill={shine} />
        </g>
      );
      break;
    case "liquid":
    case "drops":
      art = <path d="M24 6C34.5 20 37.5 26 37.5 30a13.5 13.5 0 0 1-27 0C10.5 26 13.5 20 24 6Z" fill={a} stroke={stroke} strokeWidth={1.5} />;
      break;
    default:
      art = <rect x={10} y={10} width={28} height={28} rx={6} fill={a} stroke={stroke} strokeWidth={1.5} />;
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${s} ${s}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="shrink-0">
      {art}
    </svg>
  );
}
