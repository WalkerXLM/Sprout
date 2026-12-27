import type { ReactNode } from "react";
import type { PlantState } from "sprout-growth";

/** `seed` is a freshly filled pot. It is not one of the price states. */
export type DrawingState = PlantState | "seed";

const GREEN = "#4f6f38";
const GREEN_LIGHT = "#6f8a4a";
const WILTED = "#8f8a45";
const WILTED_LIGHT = "#a89a52";
const DEAD = "#8a6d43";

interface LeafProps {
  x: number;
  y: number;
  angle: number;
  length: number;
  width?: number;
  fill?: string;
}

function Leaf({ x, y, angle, length: l, width: w = l * 0.24, fill = GREEN }: LeafProps) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d={`M0 0C${l * 0.2} ${-w * 1.2} ${l * 0.65} ${-w * 1.5} ${l} 0C${l * 0.72} ${w * 1.1} ${l * 0.25} ${w * 1.3} 0 0Z`}
        fill={fill}
      />
      <path d={`M0 0Q${l * 0.5} ${-w * 0.25} ${l * 0.9} 0`} fill="none" stroke="#000" strokeOpacity=".2" strokeWidth="1.2" />
    </g>
  );
}

const stem = (d: string, color: string, width = 5) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
);

function Daisy({ x, y, size, tilt = 0 }: { x: number; y: number; size: number; tilt?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size} ${size * 0.8})`}>
      {Array.from({ length: 13 }, (_, i) => (
        <ellipse
          key={i}
          cx="0"
          cy="-19"
          rx="5.6"
          ry="13"
          fill={i % 2 ? "#fffaf0" : "#f8f0de"}
          stroke="#d9ccab"
          strokeWidth=".8"
          transform={`rotate(${(i * 360) / 13})`}
        />
      ))}
      <circle r="9.5" fill="#e0a534" />
      <path d="M-8 3.5A9 9 0 0 0 8 3.5" fill="none" stroke="#b97d1e" strokeWidth="2" />
    </g>
  );
}

/** A daisy hanging face down. */
function Hanging({ x, y, tilt }: { x: number; y: number; tilt: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      {[-34, -20, -7, 7, 20, 34].map((angle) => (
        <ellipse key={angle} cx="0" cy="17" rx="4.4" ry="14" fill="#efe2c4" stroke="#cdbd96" strokeWidth=".8" transform={`rotate(${angle})`} />
      ))}
      <path d="M-11 8Q-10 -5 0 -5Q10 -5 11 8Q0 13 -11 8Z" fill="#7d7a3a" />
    </g>
  );
}

const petalOnSoil = (x: number, y: number, angle: number) => (
  <ellipse cx={x} cy={y} rx="9" ry="3.4" fill="#f5ecd6" transform={`rotate(${angle} ${x} ${y})`} />
);

const PLANTS: Record<DrawingState, ReactNode> = {
  seed: <ellipse cx="102" cy="149" rx="7" ry="4.6" fill="#d9b98a" transform="rotate(-14 102 149)" />,
  sprout: (
    <>
      {stem("M100 152Q101 138 100 126", "#a3a548")}
      <Leaf x={100} y={128} angle={-150} length={34} width={10} fill="#b8b853" />
      <Leaf x={100} y={128} angle={-34} length={38} width={10} fill="#c2c05a" />
    </>
  ),
  growing: (
    <>
      {stem("M100 152C102 120 92 96 101 60", GREEN_LIGHT)}
      <Leaf x={99} y={128} angle={-158} length={54} />
      <Leaf x={101} y={134} angle={-36} length={56} />
      <Leaf x={97} y={98} angle={-140} length={38} fill={GREEN_LIGHT} />
      <Leaf x={97} y={100} angle={-46} length={46} />
      <path d="M90 47Q88 26 97 25Q101 17 106 26Q114 26 111 47Z" fill="#f3e8cc" stroke="#d9ccab" strokeWidth=".8" />
      <path d="M88 46Q88 38 93 36L97 44L101 34L105 44L109 36Q114 40 112 48Q109 60 101 60Q91 60 88 46Z" fill="#7f9145" />
    </>
  ),
  blooming: (
    <>
      {stem("M99 152C100 112 104 84 102 44", GREEN)}
      {stem("M98 150C92 116 76 100 64 82", GREEN)}
      {stem("M101 150C108 118 124 104 134 92", GREEN)}
      <Leaf x={98} y={146} angle={-160} length={56} />
      <Leaf x={95} y={132} angle={-153} length={64} fill="#577a3f" />
      <Leaf x={102} y={142} angle={-30} length={72} />
      <Leaf x={89} y={112} angle={-80} length={34} fill={GREEN_LIGHT} />
      <Leaf x={103} y={92} angle={-52} length={26} fill={GREEN_LIGHT} />
      <Daisy x={102} y={36} size={1.05} />
      <Daisy x={58} y={74} size={0.88} tilt={-12} />
      <Daisy x={142} y={84} size={0.88} tilt={12} />
    </>
  ),
  wilting: (
    <>
      {stem("M96 152C98 110 92 70 104 46C114 28 136 34 142 50", WILTED)}
      {stem("M97 100C104 80 122 82 126 94", WILTED, 4)}
      {stem("M95 70C88 58 78 62 74 68", WILTED, 3.5)}
      {stem("M97 122C88 108 76 112 72 120", WILTED, 3.5)}
      {stem("M97 132C104 120 112 126 116 130", WILTED, 3.5)}
      <Leaf x={76} y={66} angle={112} length={46} width={12} fill={WILTED_LIGHT} />
      <Leaf x={74} y={117} angle={124} length={46} width={12} fill={WILTED} />
      <Leaf x={114} y={128} angle={36} length={44} width={10} fill={WILTED_LIGHT} />
      <Leaf x={152} y={72} angle={64} length={34} width={8} fill={WILTED} />
      <Hanging x={144} y={54} tilt={-22} />
      <Hanging x={127} y={98} tilt={-4} />
      {petalOnSoil(82, 152, -14)}
      {petalOnSoil(112, 154, 10)}
    </>
  ),
  rotten: (
    <>
      {stem("M99 152C100 122 106 104 116 82", DEAD, 6)}
      {stem("M112 90C120 76 130 78 134 70", DEAD, 4)}
      {stem("M116 80L118 66", DEAD, 4)}
      {stem("M106 118C114 104 120 110 122 116", DEAD, 3)}
      {stem("M100 136C92 122 82 126 80 134", DEAD, 3)}
      <Leaf x={133} y={72} angle={58} length={46} width={9} fill="#9a7b4c" />
      <Leaf x={120} y={110} angle={64} length={44} width={9} fill="#7c603a" />
      <Leaf x={82} y={130} angle={146} length={36} width={9} fill="#9a7b4c" />
      {petalOnSoil(76, 153, -16)}
      {petalOnSoil(102, 156, 4)}
      {petalOnSoil(126, 152, 14)}
    </>
  ),
};

export interface PlantDrawingProps {
  state: DrawingState;
  /** Fades the drawing, for a plant whose price is unknown. */
  dormant?: boolean;
  /** Text for screen readers. Without it the drawing is decorative. */
  label?: string;
  className?: string;
}

export function PlantDrawing({ state, dormant, label, className = "" }: PlantDrawingProps) {
  return (
    <svg
      viewBox="0 0 200 240"
      className={`sprout-drawing ${dormant ? "sprout-drawing--dormant" : ""} ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {/* One group, so fading does not reveal overlaps. */}
      <g>
        <ellipse cx="100" cy="150" rx="53" ry="13" fill="#d07d4c" />
        <ellipse cx="100" cy="151" rx="47" ry="9.5" fill="#4d3423" />
        <path d="M58 150Q66 145 74 149T92 148T110 149T128 147T142 151" fill="none" stroke="#6b4a32" strokeWidth="2.5" />
        {PLANTS[state]}
        <path d="M54 172L64 224Q66 233 100 233Q134 233 136 224L146 172Z" fill="#bf6a3c" />
        <path d="M119 178L113 232Q134 231 136 224L146 172Z" fill="#a85a30" fillOpacity=".4" />
        <path d="M54 172L56 184Q72 190 100 190T144 184L146 172Z" fill="#8f4a26" fillOpacity=".4" />
        <path d="M47 150A53 13 0 0 0 153 150L150 174Q146 183 100 183T50 174Z" fill="#c87343" />
      </g>
    </svg>
  );
}
