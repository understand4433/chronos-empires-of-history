import type { Country, Province, World } from "./model.ts";
import { allPlaces, clamp, lands } from "./catalog.ts";

export const goods = ["grain", "timber", "iron", "tools"] as const;
export type Good = (typeof goods)[number];
export const goodNames: Record<Good, string> = {
  grain: "Зерно",
  timber: "Древесина",
  iron: "Железо",
  tools: "Инструменты",
};
const usePerThousand = { grain: 1.0, timber: 0.31, iron: 0.1, tools: 0.09 };
const basePrice = { grain: 1, timber: 1.8, iron: 3.2, tools: 5.8 };
export function foundingMarket(pop: number, revenue: number) {
  const row = (k: Good) => ({
    stock: (pop / 1000) * usePerThousand[k] * 3,
    price: basePrice[k],
    output: 0,
    need: 0,
    consumed: 0,
    imports: 0,
    exports: 0,
    shortage: 0,
  });
  return {
    purse: Math.round(revenue * 0.7),
    goods: {
      grain: row("grain"),
      timber: row("timber"),
      iron: row("iron"),
      tools: row("tools"),
    },
  };
}
export function foundingCensus(pop: number) {
  return {
    young: Math.floor(pop * 0.34),
    old: Math.floor(pop * 0.055),
    births: 0,
    deaths: 0,
    migrants: 0,
    employed: Math.floor(pop * 0.45),
  };
}
export function countPeople(
  p: Province,
  births: number,
  deaths: number,
  migration: number,
  stability: number,
) {
  const a = p.census,
    previous = p.pop,
    working = previous - a.young - a.old;
  const born = Math.max(0, Math.round(births)),
    dead = Math.min(previous, Math.max(0, Math.round(deaths)));
  p.pop = Math.max(0, previous + born - dead + migration);
  const adults = Math.round(a.young / 192),
    elderly = Math.round(working / 576);
  const ageWeights = a.young * 0.9 + working * 0.55 + a.old * 3.2;
  const youngDeaths = Math.min(
    a.young,
    Math.round((dead * a.young * 0.9) / Math.max(1, ageWeights)),
  );
  const oldDeaths = Math.min(
    dead - youngDeaths,
    a.old,
    Math.round((dead * a.old * 3.2) / Math.max(1, ageWeights)),
  );
  a.young = clamp(a.young + born - adults - youngDeaths, 0, p.pop);
  a.old = clamp(a.old + elderly - oldDeaths, 0, p.pop - a.young);
  a.births = born;
  a.deaths = dead;
  a.migrants = p.pop - previous - born + dead;
  a.employed = Math.floor(
    (p.pop - a.young - a.old) *
      clamp(0.66 + stability * 0.0012 + p.infra * 0.0008, 0.3, 0.95),
  );
}
export function supply(
  c: Country,
  ps: Province[],
  food: number,
  conflict: boolean,
) {
  const pop = ps.reduce((n, p) => n + p.pop, 0),
    workers = ps.reduce((n, p) => n + p.census.employed, 0),
    units = pop / 1000;
  const workforce = workers / Math.max(pop, 1) / 0.46,
    productivity =
      clamp(0.7 + c.economy / 320 + c.tech.length * 0.04, 0.4, 2.5) *
      (conflict ? 0.88 : 1);
  // Climate, forests and ore districts are scenario specialisations, fixed across seeds.
  const timber = ["nov", "swe", "nor", "mos", "lit"].includes(c.id)
      ? 1.48
      : 0.94,
    iron = ["swe", "hre", "eng", "mos"].includes(c.id) ? 1.4 : 0.93;
  const capacity = {
    grain: Math.max(0.4, food / Math.max(1, pop)),
    timber,
    iron,
    tools: 0.99,
  };
  for (const k of goods) {
    const item = c.market.goods[k];
    item.imports = 0;
    item.exports = 0;
    item.shortage = 0;
    item.consumed = 0;
    item.need =
      units * usePerThousand[k] * (k === "tools" ? 0.85 + c.economy / 650 : 1);
    const feedstock =
      k === "iron"
        ? 0.45 * usePerThousand.tools
        : k === "timber"
          ? 0.6 * usePerThousand.tools
          : 0;
    item.output =
      units *
      (usePerThousand[k] + feedstock) *
      capacity[k] *
      productivity *
      workforce;
    if (k === "tools") {
      const raw = c.market.goods;
      item.output = Math.min(
        item.output,
        raw.iron.stock / 0.45,
        raw.timber.stock / 0.6,
      );
      raw.iron.stock = Math.max(0, raw.iron.stock - item.output * 0.45);
      raw.timber.stock = Math.max(0, raw.timber.stock - item.output * 0.6);
    }
    item.stock = item.stock * (k === "grain" ? 0.985 : 0.998) + item.output;
  }
}
export function exchange(w: World) {
  const duties: Record<string, number> = {};
  for (const treaty of w.treaties) {
    if (treaty.kind !== "Торговля") continue;
    const a = w.countries[treaty.a],
      b = w.countries[treaty.b];
    for (const k of goods) {
      const x = a.market.goods[k],
        y = b.market.goods[k];
      if (!x.need || !y.need) continue;
      const [seller, buyer] =
        x.stock / x.need > y.stock / y.need ? [a, b] : [b, a];
      const s = seller.market.goods[k],
        d = buyer.market.goods[k],
        price = (s.price + d.price) / 2;
      const amount = Math.max(
        0,
        Math.min(
          s.stock - s.need * 1.7,
          d.need * 2.6 - d.stock,
          d.need * 0.3,
          buyer.market.purse / (price * 1.04),
        ),
      );
      if (amount <= 0) continue;
      const cost = amount * price;
      const duty = Math.floor(cost * 0.04);
      duties[buyer.id] = (duties[buyer.id] ?? 0) + duty;
      s.stock -= amount;
      d.stock += amount;
      s.exports += amount;
      d.imports += amount;
      seller.market.purse += cost;
      buyer.market.purse = Math.max(0, buyer.market.purse - cost - duty);
    }
  }
  for (const c of Object.values(w.countries)) {
    if (!lands(w, c.id).length) continue;
    for (const k of goods) {
      const g = c.market.goods[k];
      const earmarked =
        c.projects.some((t) => !t.paused) && (k === "iron" || k === "timber")
          ? Math.min(g.stock * 0.08, g.need * 0.15)
          : 0;
      g.consumed = Math.min(g.need, g.stock - earmarked);
      g.stock = Math.max(0, g.stock - g.consumed);
      g.shortage = g.need - g.consumed;
      const target =
        basePrice[k] *
        clamp(
          1.33 -
            (g.stock / Math.max(0.001, g.need)) * 0.11 +
            (g.shortage / Math.max(0.001, g.need)) * 1.9,
          0.65,
          3.6,
        );
      g.price += 0.045 * (target - g.price);
    }
    const grain = c.market.goods.grain,
      tools = c.market.goods.tools;
    c.economy = clamp(
      c.economy - (0.14 * tools.shortage) / Math.max(0.001, tools.need),
      20,
      320,
    );
    c.stability = clamp(
      c.stability - (0.2 * grain.shortage) / Math.max(0.001, grain.need),
    );
  }
  return duties;
}
export function materials(
  c: Country,
  p: Province,
  kind: string,
  monthlyCost: number,
) {
  const factor = ["school", "clinic", "survey", "press"].includes(kind)
    ? 0.55
    : 1;
  const timber = monthlyCost * 0.031 * factor,
    iron = monthlyCost * 0.006 * factor;
  return {
    timber,
    iron,
    ready:
      c.market.goods.timber.stock >= timber &&
      c.market.goods.iron.stock >= iron &&
      p.census.employed >= Math.ceil(monthlyCost / 3),
  };
}

const migrationRoutes = Object.fromEntries(
  Object.entries(allPlaces).map(([id, x]) => [
    id,
    Object.entries(allPlaces).flatMap(([target, y]) => {
      const distance = Math.hypot((x.lon - y.lon) * 0.6, x.lat - y.lat);
      return id !== target && distance <= 7 ? [{ target, distance }] : [];
    }),
  ]),
);
export function migrate(w: World) {
  const destinations = Object.values(w.provinces).filter((p) => p.pop > 0);
  for (const c of Object.values(w.countries)) c.migration = 0;
  for (const p of Object.values(w.provinces)) {
    p.census.migrants = 0;
    p.census.arrivals = 0;
    p.census.foreignArrivals = 0;
  }
  const wars = new Set(w.wars.map((t) => t.a + ":" + t.b));
  const belligerents = new Set(w.wars.flatMap((t) => [t.a, t.b]));
  const destinationsByProvince = destinations.map((p) => {
    const c = w.countries[p.owner];
    return {
      p,
      c,
      appeal:
        c.stability * 0.4 +
        p.infra * 0.22 +
        p.health * 0.16 +
        Math.min(80, p.grain) * 0.22 -
        (belligerents.has(c.id) ? 13 : 0),
    };
  });
  const byProvince = Object.fromEntries(
    destinationsByProvince.map((item) => [item.p.id, item]),
  );
  for (const from of destinationsByProvince) {
    let best: typeof from | undefined;
    let gain = 9;
    for (const { target, distance } of migrationRoutes[from.p.id]) {
      const to = byProvince[target];
      if (
        !to ||
        (from.c !== to.c &&
          (wars.has(from.c.id + ":" + to.c.id) ||
            wars.has(to.c.id + ":" + from.c.id)))
      )
        continue;
      const advantage = to.appeal - from.appeal - distance;
      if (advantage > gain) {
        gain = advantage;
        best = to;
      }
    }
    if (!best) continue;
    const a = from.p,
      b = best.p;
    const move = Math.min(
      a.pop - a.census.young - a.census.old,
      a.pop - 1,
      Math.floor(a.pop * gain * 0.000018),
    );
    if (move <= 0) continue;
    const jobs = Math.min(
      move,
      Math.floor(
        (move * a.census.employed) /
          Math.max(1, a.pop - a.census.young - a.census.old),
      ),
    );
    a.pop -= move;
    b.pop += move;
    a.census.employed -= jobs;
    b.census.employed += jobs;
    a.census.migrants -= move;
    b.census.migrants += move;
    b.census.arrivals = (b.census.arrivals ?? 0) + move;
    if (from.c !== best.c)
      b.census.foreignArrivals = (b.census.foreignArrivals ?? 0) + move;
    from.c.migration -= move;
    best.c.migration += move;
  }
}
