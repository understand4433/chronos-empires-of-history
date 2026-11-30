import fs from "node:fs";
import pc from "polygon-clipping";
const read = (name) => JSON.parse(fs.readFileSync("data/" + name));
const defs = read("scenario.json");
const peter = read("scenario-1705.json");
const countries = Object.fromEntries([...defs, ...peter].map((c) => [c.id, c]));
const extent = [
  [-15, 34],
  [66, 34],
  [66, 72],
  [-15, 72],
];
const box = (a, b, c, d) => [
  [a, b],
  [c, b],
  [c, d],
  [a, d],
];
const cut = (shape, ring) => pc.intersection(shape, [ring]);
const diff = (shape, ring) => pc.difference(shape, [ring]);
const groups = {
  Novgorod: ["nov"],
  "Blue Horde": ["hor"],
  "Poland-Lithuania": ["pol", "lit"],
  "Teutonic Knights": ["liv"],
  "Kalmar Union": ["den", "nor", "swe"],
  "English territory": ["eng"],
  France: ["fra"],
  "Holy Roman Empire": ["hre"],
  "Byzantine Empire": ["byz"],
  "Ottoman Empire": ["ott"],
};
const enclaves = [
  [
    "psk",
    [
      [27.7, 59.1],
      [28.8, 59],
      [29.8, 57.9],
      [29.3, 57.1],
      [28.1, 56.8],
      [27.35, 57.6],
    ],
  ],
  [
    "tve",
    [
      [33.6, 56.8],
      [34.9, 57.8],
      [36.7, 57.8],
      [37.35, 57.05],
      [36.85, 56.35],
      [34.95, 56.12],
    ],
  ],
  [
    "rya",
    [
      [38.8, 54.85],
      [39.4, 55.25],
      [41.6, 54.96],
      [41.8, 54.0],
      [40.0, 53.2],
      [38.2, 53.7],
    ],
  ],
  [
    "mos",
    [
      [35.4, 55.95],
      [36.4, 56.65],
      [37.5, 57.4],
      [39.6, 58.4],
      [41.4, 57.6],
      [44.3, 56.5],
      [44, 55.75],
      [41.5, 55.25],
      [39.4, 54.95],
      [37.8, 54.25],
      [36.55, 54.6],
    ],
  ],
];
const path = (coords) =>
  coords
    .map(
      (r) =>
        r
          .map(
            ([x, y], i) =>
              (i ? "L" : "M") +
              ((x + 15) * 12).toFixed(1) +
              " " +
              ((72 - y) * 20).toFixed(1),
          )
          .join("") + "Z",
    )
    .join("");
function cell(poly, a, b) {
  const dx = (b.lon - a.lon) * 0.36,
    dy = b.lat - a.lat;
  const side = ([x, y]) =>
    (x - (a.lon + b.lon) / 2) * dx + (y - (a.lat + b.lat) / 2) * dy;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      s = side(p),
      t = side(q);
    if (s <= 0) out.push(p);
    if (s < 0 !== t < 0)
      out.push([
        p[0] + ((q[0] - p[0]) * s) / (s - t),
        p[1] + ((q[1] - p[1]) * s) / (s - t),
      ]);
  }
  return out;
}
const regions = {},
  back = [];
function split(shape, ids) {
  const seeds = ids.flatMap((id) => countries[id].provinces);
  for (const s of seeds) {
    let ring = extent;
    for (const other of seeds)
      if (other !== s && ring.length) ring = cell(ring, s, other);
    if (ring.length) {
      const polys = cut(shape, ring);
      if (polys.length) (regions[s.id] ??= []).push(...polys);
    }
  }
}
for (const f of read("world_1400.geojson").features) {
  const raw =
    f.geometry.type === "Polygon"
      ? [f.geometry.coordinates]
      : f.geometry.coordinates;
  for (const poly of raw) {
    if (!poly[0].some(([x, y]) => x >= -25 && x <= 80 && y > 30 && y < 78))
      continue;
    let shape = cut([poly], extent);
    if (!shape.length) continue;
    const n = f.properties.NAME;
    if (["Novgorod", "Blue Horde", "Poland-Lithuania"].includes(n)) {
      for (const [id, ring] of enclaves) {
        const part = cut(shape, ring);
        if (part.length) {
          split(part, [id]);
          shape = diff(shape, ring);
        }
      }
    }
    if (n === "Teutonic Knights") {
      const southern = box(-15, 34, 66, 55.48);
      back.push(...cut(shape, southern).map(path));
      shape = diff(shape, southern);
    }
    if (groups[n]) split(shape, groups[n]);
    else back.push(...shape.map(path));
  }
}
const paths = Object.fromEntries(
  Object.entries(regions).map(([id, polys]) => [id, polys.map(path).join("")]),
);
for (const c of defs)
  for (const p of c.provinces)
    if (!paths[p.id]) throw Error("Пропала провинция " + p.id);
const rivers = read("rivers.geojson")
  .features.flatMap((f) =>
    f.geometry.type === "LineString"
      ? [f.geometry.coordinates]
      : f.geometry.coordinates,
  )
  .filter((l) => l.every(([x, y]) => x >= -16 && x <= 68 && y >= 33 && y <= 73))
  .map((l) => path([l]).slice(0, -1));
fs.mkdirSync("public", { recursive: true });
fs.writeFileSync("public/atlas.json", JSON.stringify({ paths, back, rivers }));
console.log(
  "Атлас:",
  Object.keys(paths).length,
  "провинций,",
  rivers.length,
  "рек",
);

const peterShapes = {
  "Tsardom of Muscovy": ["p-rus"],
  Sweden: ["p-swe"],
  Finnmark: ["p-den"],
  "Denmark-Norway": ["p-den"],
  "Polish–Lithuanian Commonwealth": ["p-pol"],
  "England and Ireland": ["p-eng"],
  France: ["p-fra"],
  "Austrian Empire": ["p-hab"],
  Prussia: ["p-pru"],
  "Ottoman Empire": ["p-ott"],
  "Dutch Republic": ["p-net"],
  Spain: ["p-spa"],
  Portugal: ["p-por"],
};
const neva = [
  [27.75, 59.25],
  [28.6, 58.92],
  [31.9, 59.05],
  [32.15, 60.22],
  [30.35, 60.52],
  [28.05, 60.05],
];
for (const id of Object.keys(regions)) delete regions[id];
back.length = 0;
for (const f of read("world_1700.geojson").features) {
  const raw =
    f.geometry.type === "Polygon"
      ? [f.geometry.coordinates]
      : f.geometry.coordinates;
  for (const poly of raw) {
    if (!poly[0]?.some(([x, y]) => x >= -25 && x <= 80 && y > 30 && y < 78))
      continue;
    let shape = cut([poly], extent);
    if (!shape.length) continue;
    const name = f.properties.NAME;
    if (name === "Sweden") {
      const ingria = cut(shape, neva);
      if (ingria.length) (regions["p-neva"] ??= []).push(...ingria);
      shape = diff(shape, neva);
    }
    if (name === "Tsardom of Muscovy") {
      const seeds = countries["p-rus"].provinces;
      countries["p-rus"].provinces = seeds.filter((p) => p.id !== "p-neva");
      split(shape, ["p-rus"]);
      countries["p-rus"].provinces = seeds;
    } else if (peterShapes[name]) split(shape, peterShapes[name]);
    else back.push(...shape.map(path));
  }
}
const peterPaths = Object.fromEntries(
  Object.entries(regions).map(([id, polys]) => [id, polys.map(path).join("")]),
);
for (const realm of peter)
  for (const p of realm.provinces)
    if (!peterPaths[p.id])
      throw Error("В атласе 1705 года нет провинции " + p.id);
fs.writeFileSync(
  "public/atlas-1705.json",
  JSON.stringify({ paths: peterPaths, back, rivers }),
);
console.log("Атлас 1705:", Object.keys(peterPaths).length, "провинций");
