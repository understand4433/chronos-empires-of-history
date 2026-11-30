import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { comparePopulation } from "./historical-references.mjs";
const repo = resolve(process.argv[2] || ".");
const game = (module) =>
  import(pathToFileURL(resolve(repo, "src/game", module)).href);
const [{ create, basic, plan, metric }, { apply, validate }, { start }] =
  await Promise.all([game("world.ts"), game("engine.ts"), game("catalog.ts")]);
const version = (
  await import(pathToFileURL(resolve(repo, "package.json")).href, {
    with: { type: "json" },
  })
).default.version;
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
const population = (ps) => sum(ps, (p) => p.pop);
const cases = [
  [100, 515],
  [300, 14000301],
  [626, 989],
];
const results = [];
for (const [years, seed] of cases) {
  const target = start + years * 12;
  const w = create(
    { ...basic, seed, endYear: Math.floor(target / 12) + 1 },
    "calibration",
  );
  const provinces = () => Object.values(w.provinces);
  const balance = () =>
    Object.values(w.countries).reduce(
      (a, c) => ({
        cash: a.cash + c.cash,
        debt: a.debt + c.debt,
        reserve: a.reserve + c.reserve,
        privateCash: a.privateCash + c.market.purse,
      }),
      { cash: 0, debt: 0, reserve: 0, privateCash: 0 },
    );
  const opening = balance();
  const french = (ps) => ps.filter((p) => p.id.startsWith("fra"));
  const english = (ps) => ps.filter((p) => p.id.startsWith("eng"));
  const regions = {
    france: french,
    england: english,
    scandinavia: (ps) => ps.filter((p) => /^(den|nor|swe)/.test(p.id)),
    all: (ps) => ps,
  };
  const flow = Object.fromEntries(
    Object.keys(regions).map((k) => [
      k,
      { births: 0, deaths: 0, netMigration: 0, moved: 0, personYears: 0 },
    ]),
  );
  const series = [];
  const snapshot = () =>
    Object.fromEntries(
      Object.entries(regions).map(([k, select]) => [
        k,
        { pop: population(select(provinces())), ...flow[k] },
      ]),
    );
  const sample = () => {
    series.push({ at: w.at, regions: snapshot() });
    for (const f of Object.values(flow))
      for (const key of Object.keys(f)) f[key] = 0;
  };
  sample();
  let choices = 0,
    cashMismatch = 0,
    censusMismatch = 0,
    foreignMigration = 0;
  const timestamp = performance.now();
  while (w.at < target || w.pending) {
    if (w.pending) {
      apply(w, { type: "event", choice: 1 });
      choices++;
      continue;
    }
    const before = population(provinces());
    apply(w, { type: "turn", months: Math.min(1200, target - w.at), step: 1 });
    for (const [k, select] of Object.entries(regions)) {
      const ps = select(provinces()),
        f = flow[k];
      f.births += sum(ps, (p) => p.census.births);
      f.deaths += sum(ps, (p) => p.census.deaths);
      f.netMigration += sum(ps, (p) => p.census.migrants);
      f.moved += sum(
        ps,
        (p) => p.census.arrivals ?? Math.max(0, p.census.migrants),
      );
      f.personYears += population(ps) / 12;
    }
    foreignMigration +=
      version === "0.2.0"
        ? sum(Object.values(w.countries), (c) => Math.max(0, c.migration))
        : sum(provinces(), (p) => p.census.foreignArrivals ?? 0);
    if (
      population(provinces()) !==
      before +
        sum(
          provinces(),
          (p) => p.census.births - p.census.deaths + p.census.migrants,
        )
    )
      censusMismatch++;
    if (
      w.at % 12 === 0 &&
      [1500, 1600, 1700, 1750, 1800, 1850, 1900, 1950, 2000, 2026].includes(
        w.at / 12,
      )
    )
      sample();
  }
  if (series.at(-1).at !== w.at) sample();
  const simulationMs = Math.round(performance.now() - timestamp);
  const serialized = JSON.stringify(w),
    loadStart = performance.now();
  validate(JSON.parse(serialized));
  const loadMs = Math.round(performance.now() - loadStart);
  const realms = Object.values(w.countries);
  const tally = {};
  for (const book of Object.values(w.annual))
    for (const l of Object.values(book)) {
      for (const [key, value] of Object.entries(l))
        if (key !== "open" && key !== "close")
          tally[key] = (tally[key] || 0) + value;
      if (
        l.close !==
        l.open + l.income - l.expense + l.loans - l.repaid + l.other
      )
        cashMismatch++;
    }
  const ending = balance();
  const delta = (k) => ending[k] - opening[k];
  const financeResiduals = {
    cash:
      delta("cash") -
      (tally.income - tally.expense + tally.loans - tally.repaid + tally.other),
  };
  if (version !== "0.2.0") {
    financeResiduals.debt =
      delta("debt") -
      (tally.loans - tally.repaid + (tally.debtAdjustment ?? 0));
    financeResiduals.reserve = delta("reserve") - (tally.reserveChange ?? 0);
    financeResiduals.privateCash =
      delta("privateCash") -
      (tally.merchantOutlay ?? 0) +
      (tally.tradeDuty ?? 0);
    assert.ok(
      Object.values(financeResiduals).every((value) => Math.abs(value) < 1e-5),
      JSON.stringify(financeResiduals),
    );
  }
  assert.equal(censusMismatch, 0);
  const popByRealm = realms
    .map((c) => ({
      id: c.id,
      pop: population(provinces().filter((p) => p.owner === c.id)),
    }))
    .filter((c) => c.pop)
    .sort((a, b) => b.pop - a.pop);
  const count = (pattern) =>
    w.journal.filter((e) => pattern.test(e.text)).length;
  const aiCount = (pattern) =>
    w.journal.filter((e) => e.actor !== w.opts.player && pattern.test(e.text))
      .length;
  const realPerCapita = popByRealm.map((row) => {
    const c = w.countries[row.id];
    return {
      id: c.id,
      price: c.prices,
      balance: plan(w, c).income - plan(w, c).expense,
      realIncomePerPerson: metric(w, c).perCapita,
      realCash: c.cash / c.prices,
    };
  });
  results.push({
    years,
    seed,
    at: w.at,
    choices,
    simulationMs,
    loadMs,
    bytes: Buffer.byteLength(serialized),
    cashMismatch,
    censusMismatch,
    financeResiduals,
    worldPop: population(provinces()),
    france: population(french(provinces())),
    countries: popByRealm.length,
    provinces: provinces().length,
    largest: popByRealm.slice(0, 5),
    series,
    historicalComparison: comparePopulation(series),
    tally,
    cash: sum(realms, (c) => c.cash),
    debt: sum(realms, (c) => c.debt),
    reserve: sum(realms, (c) => c.reserve),
    privateCash: sum(realms, (c) => c.market.purse),
    positiveBudgets: realPerCapita.filter((row) => row.balance >= 0).length,
    foreignMigration,
    realPerCapita,
    wars: count(/^Начался пограничный спор/),
    peace: count(/^(Подписан мир|Завершён конфликт)/),
    revolts: count(/^Восстание/),
    changes: count(/^Провинция .* переходит/),
    rulers: count(/^(Скончался правитель|Отречение)/),
    dynasties: new Set(
      realms.flatMap((c) => c.people.map((p) => c.id + ":" + p.house)),
    ).size,
    projects: aiCount(/^Завершено:/),
    aiWars: aiCount(/^Начался пограничный спор/),
    aiConversions: aiCount(/^Политический кризис/),
    construction: aiCount(/^Подписан указ/),
    trade: aiCount(/Заключён договор «Торговля»/),
    alliances: aiCount(/Заключён договор «Союз»/),
    defaults: count(/^Банкротство/),
    epidemics: count(/^Эпидемия/),
  });
  assert.equal(cashMismatch, 0);
}
console.log(JSON.stringify({ version, results }, null, 2));
