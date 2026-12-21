type ProgressRingProps = {
  percent: number;
  size?: number;
  stroke?: number;
  pathClass: string;
  trailClass: string;
};

// Circular progress, replaces react-circular-progressbar
export default function ProgressRing({
  percent,
  size = 116,
  stroke = 13,
  pathClass,
  trailClass,
}: ProgressRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        className={trailClass}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped / 100)}
        className={`transition-[stroke-dashoffset] duration-500 ${pathClass}`}
      />
    </svg>
  );
}
