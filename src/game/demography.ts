// Annual crude rates and potential output of land relative to the preindustrial baseline.
const phases = [
  { year: 1400, births: 0.035, deaths: 0.032, yield: 1, life: 34 },
  { year: 1700, births: 0.035, deaths: 0.032, yield: 1.32, life: 36 },
  { year: 1780, births: 0.035, deaths: 0.03, yield: 1.55, life: 40 },
  { year: 1860, births: 0.032, deaths: 0.024, yield: 2.15, life: 47 },
  { year: 1920, births: 0.028, deaths: 0.017, yield: 3.1, life: 57 },
  { year: 1960, births: 0.022, deaths: 0.011, yield: 3.6, life: 69 },
  { year: 2026, births: 0.013, deaths: 0.01, yield: 4.8, life: 78 },
];
export function demographicPhase(at: number) {
  const year = at / 12;
  const next = phases.findIndex((p) => p.year > year);
  if (next === -1) return { ...phases[phases.length - 1], year };
  if (next === 0) return phases[0];
  const a = phases[next - 1],
    b = phases[next],
    t = (year - a.year) / (b.year - a.year);
  const mix = (key: "births" | "deaths" | "yield" | "life") =>
    a[key] + (b[key] - a[key]) * t;
  return {
    year,
    births: mix("births"),
    deaths: mix("deaths"),
    yield: mix("yield"),
    life: mix("life"),
  };
}

const fraction = (year: number, from: number, to: number) =>
  Math.max(0, Math.min(1, (year - from) / (to - from)));
export function regionalDemography(year: number, region: string) {
  // Transition applies to the region even after a change of owner.
  if (region === "fra")
    return {
      birthReduction:
        0.0048 * fraction(year, 1785, 1875) * (1 - fraction(year, 1940, 1980)),
      yieldBonus: 1,
    };
  if (region === "eng")
    return {
      birthReduction: 0,
      mortalityReduction:
        0.005 * fraction(year, 1750, 1830) * (1 - fraction(year, 1940, 1980)),
      yieldBonus: 1 + 0.85 * fraction(year, 1740, 1900),
    };
  return { birthReduction: 0, yieldBonus: 1 };
}
