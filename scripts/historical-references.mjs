// Rounded comparison bands, wider than the source point estimates to expose
// model uncertainty and differences in province coverage. Millions of people.
const liviBacci =
  "https://assets.cambridge.org/97805213/68711/excerpt/9780521368711_excerpt.pdf";
const insee = "https://www.insee.fr/fr/statistiques/8721456";
export const historicalReferences = [
  { region: "france", year: 1600, min: 17, max: 21, source: liviBacci },
  { region: "france", year: 1750, min: 22, max: 28, source: liviBacci },
  { region: "france", year: 1850, min: 33, max: 39, source: liviBacci },
  { region: "france", year: 2026, min: 63, max: 70, source: insee },
  { region: "england", year: 1600, min: 3.5, max: 4.8, source: liviBacci },
  { region: "england", year: 1750, min: 5, max: 7, source: liviBacci },
  { region: "england", year: 1850, min: 15, max: 19, source: liviBacci },
];
export function comparePopulation(series) {
  return historicalReferences.flatMap((ref) => {
    const point = series.find((row) => row.at === ref.year * 12);
    if (!point) return [];
    const observed = point.regions[ref.region].pop / 1e6;
    return [
      {
        ...ref,
        observed,
        status:
          observed < ref.min
            ? "below"
            : observed > ref.max
              ? "above"
              : "within",
      },
    ];
  });
}
