export function Portrait({ seed = 0 }: { seed?: number }) {
  const dark = ["#583c32", "#463d33", "#544336"][seed % 3];
  return (
    <svg
      className="portrait"
      viewBox="0 0 100 112"
      aria-label="Условный портрет правителя"
      role="img"
    >
      <defs>
        <pattern
          id="engrave"
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 3l3-3" stroke="#523e2b" opacity=".27" strokeWidth=".6" />
        </pattern>
      </defs>
      <rect width="100" height="112" fill="#bfb08c" />
      <rect x="3" y="3" width="94" height="106" fill="none" stroke="#807251" />
      <ellipse cx="50" cy="62" rx="36" ry="48" fill="#ab9a75" />
      <g stroke="#594b37" strokeWidth="1.3">
        <path d="M7 112q4-23 23-29l10-8h21l11 8q18 6 22 29" fill={dark} />
        <path d="M27 85l13-11 12 18 13-17 8 10-16 27H41z" fill="#bdad83" />
        <path d="M29 38q-2 28 6 39l18 11 16-14 4-35z" fill="#cfb58e" />
        <path d="M28 39q0-20 19-24 19-7 26 23l3 8-50 1z" fill={dark} />
        <path d="M25 39q22-9 50-2l2 8q-26-6-51 3z" fill="#8e785c" />
        <path
          d="M32 50q4-4 13-2m9 0q6-4 13 0m-28 4 5 0m12-1 6 0m-11 1-3 12 6 0"
          fill="none"
        />
        <path
          d="M31 54q2 11 9 14l9-4 6 2 7-3 8-9-3 22-15 16-16-11z"
          fill={dark}
        />
        <path d="M40 67q7-5 11-2 6-3 13 0l-8 4-6-2-7 4z" fill="#6f5943" />
        <path d="M42 77l7 7m2-10 3 10m6-13-2 10" stroke="#b19874" fill="none" />
        <path
          d="M12 110q5-14 11-19m-3 19 8-16m47-1 7 17m-6-1-8-16"
          stroke="#ad9473"
          fill="none"
        />
      </g>
      <rect width="100" height="112" fill="url(#engrave)" />
    </svg>
  );
}
