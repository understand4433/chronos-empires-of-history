import { date, fmt } from "../game/catalog.ts";
export function Graph({
  series,
  other,
  label,
}: {
  series: { at: number; y: number }[];
  other?: { at: number; y: number }[];
  label: string;
}) {
  const all = series.concat(other || []);
  if (!all.length) return null;
  const min = Math.min(...all.map((a) => a.y)),
    max = Math.max(...all.map((a) => a.y)),
    first = all.reduce((a, b) => Math.min(a, b.at), Infinity),
    last = all.reduce((a, b) => Math.max(a, b.at), -Infinity);
  const line = (s: typeof series) =>
    s
      .map(
        (p, i) =>
          (i ? "L" : "M") +
          (8 + (484 * (p.at - first)) / Math.max(1, last - first)).toFixed(1) +
          " " +
          (98 - (82 * (p.y - min)) / Math.max(1, max - min)).toFixed(1),
      )
      .join(" ");
  return (
    <figure className="graph">
      <figcaption>
        {label}
        <b>{fmt(series.at(-1)?.y || 0, 2)}</b>
      </figcaption>
      <svg viewBox="0 0 500 108" role="img" aria-label={label}>
        <path
          d="M5 16H495M5 56H495M5 98H495"
          fill="none"
          stroke="#40504c"
          strokeDasharray="2 6"
        />
        <path d={line(series)} stroke="#d5b276" strokeWidth="2.4" fill="none" />
        {other && (
          <path d={line(other)} stroke="#88b3b0" strokeWidth="2" fill="none" />
        )}
        <circle
          cx="8"
          cy={98 - (82 * (series[0].y - min)) / Math.max(1, max - min)}
          r="3"
          fill="#d5b276"
        />
      </svg>
      <small>
        {date(first)}
        <span>{date(last)}</span>
      </small>
    </figure>
  );
}
