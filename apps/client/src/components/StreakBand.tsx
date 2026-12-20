import type { WeekProgress } from "../lib/progress";

type PipProps = {
  leaves: number;
  resting?: boolean;
  animateNew?: boolean;
  size?: "md" | "sm" | "xs";
};

// Pip the sprout: one leaf per real streak day (capped at 7), resting face on a rest day
export default function Pip({
  leaves,
  resting = false,
  animateNew = false,
  size = "md",
}: PipProps) {
  const count = Math.max(0, Math.min(7, Math.floor(leaves)));
  const topY = count > 0 ? 102 - (count - 1) * 11 : 92;

  return (
    <svg
      className={`pip${size === "md" ? "" : ` pip--${size}`}`}
      viewBox="0 0 120 174"
      role="img"
      aria-label={`Pip the sprout in a pot with ${leaves} ${leaves === 1 ? "leaf" : "leaves"}${
        resting ? ", resting" : ""
      }`}
    >
      {count > 0 ? (
        <>
          <path className="pip-stem" d={`M60 118 C57 90 63 62 60 ${topY - 4}`} />
          {Array.from({ length: count }, (_, index) => {
            const y = 102 - index * 11;
            const transform = `translate(60 ${y})${index % 2 === 0 ? "" : " scale(-1 1)"} rotate(-30)`;
            const isNew = animateNew && index === count - 1;
            return (
              <g key={index} className={`pip-leaf${isNew ? " pip-leaf--new" : ""}`} transform={transform}>
                <path d="M0 0C9-15 27-19 40-9C29 9 13 13 0 0Z" />
                <path className="pip-vein" d="M6-1C16-5 27-7 36-9" />
              </g>
            );
          })}
        </>
      ) : (
        <>
          <path className="pip-stem" d="M60 118 C60 108 60 100 60 92" />
          <path className="pip-leaf-leaflet" d="M60 96 C50 86 42 84 34 88 C42 98 52 102 60 96Z" />
        </>
      )}
      <rect className="pip-rim" x="24" y="116" width="72" height="10" rx="5" />
      <path className="pip-pot" d="M30 126 H90 L82 162 Q60 168 38 162 Z" />
      {resting ? (
        <>
          <path className="pip-smile" d="M45 142 q5 5 10 0 M65 142 q5 5 10 0" />
          <path className="pip-smile" d="M56 152 q4 2 8 0" />
        </>
      ) : (
        <>
          <circle className="pip-face" cx="46" cy="142" r="3" />
          <circle className="pip-face" cx="74" cy="142" r="3" />
          <path className="pip-smile" d="M52 150 q8 8 16 0" />
        </>
      )}
    </svg>
  );
}

const STATUS_WORD: Record<WeekProgress["days"][number]["status"], string> = {
  done: "logged",
  draft: "today, not saved",
  rest: "rest day",
  future: "not logged yet",
  missed: "not logged",
};

const DAY_CLASS: Record<WeekProgress["days"][number]["status"], string> = {
  done: "day--done",
  draft: "day--today",
  rest: "day--rest",
  future: "day--future",
  missed: "day--missed",
};

type StreakBandProps = {
  streak: number;
  progress: WeekProgress;
  resting: boolean;
  animateLeaf?: boolean;
  onToggleRest: () => void;
};

export function StreakBand({
  streak,
  progress,
  resting,
  animateLeaf = false,
  onToggleRest,
}: StreakBandProps) {
  const remaining = Math.max(0, progress.goal - progress.logged);
  let note: string;
  if (resting) {
    note = "Rest day. The streak holds and Pip naps. Logging still counts.";
  } else if (progress.met) {
    note = `Weekly goal reached: ${progress.logged} days logged.`;
  } else if (streak === 0 && progress.logged === 0) {
    note = "Pip starts from a seed. Save a logged day to grow the first leaf.";
  } else {
    note = `Pip grows a leaf each day you save. ${remaining} more ${
      remaining === 1 ? "day" : "days"
    } to reach this week's goal.`;
  }

  const stripLabel = `This week: ${progress.logged} of ${progress.goal} days logged. ${progress.days
    .map((day) => `${day.key} ${STATUS_WORD[day.status]}`)
    .join(", ")}`;

  return (
    <section className="pip-band" aria-labelledby="streak-title">
      <div className="pip-copy">
        <p className="pip-kicker">Streak</p>
        <h2 id="streak-title">{streak === 0 ? "Start a streak" : `${streak}-day streak`}</h2>
        <p className="pip-note">{note}</p>
        <ol className="week-strip" role="img" aria-label={stripLabel}>
          {progress.days.map((day) => (
            <li key={day.key} className={`day ${DAY_CLASS[day.status]}`} aria-hidden="true">
              {day.letter}
            </li>
          ))}
        </ol>
        <p className="week-meta">
          {progress.logged} of {progress.goal} days logged this week
        </p>
        {streak > 0 && (
          <button
            type="button"
            className="rest-btn"
            aria-pressed={resting}
            onClick={onToggleRest}
          >
            {resting ? "End rest day" : "Rest today"}
          </button>
        )}
      </div>
      <div className="pip-stage">
        <Pip leaves={streak} resting={resting} animateNew={animateLeaf} />
      </div>
    </section>
  );
}
