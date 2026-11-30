import assert from "node:assert/strict";
import test from "node:test";
import { Store } from "../server/store.mjs";
import { apply, validate } from "../src/game/engine.ts";
import { agent, transfer } from "../src/game/politics.ts";
import { ageAt } from "../src/game/turn.ts";
import { originalOwner, realmColor, start } from "../src/game/catalog.ts";
import {
  demographicPhase,
  regionalDemography,
} from "../src/game/demography.ts";
import { basic, create, plan } from "../src/game/world.ts";
const sums = (w) =>
  Object.values(w.countries).reduce(
    (s, c) => [
      s[0] + c.cash,
      s[1] + c.debt,
      s[2] + c.reserve,
      s[3] + c.market.purse,
    ],
    [0, 0, 0, 0],
  );

test("Новый суверен получает местное население и долю баланса, проходит загрузку и управляется игроком", () => {
  const db = new Store(":memory:");
  try {
    let w = db.newCampaign({
      ...basic,
      player: "hre",
      mode: "Режим режиссёра",
      events: "Отключены",
    });
    const place = "pol1",
      parent = w.countries.hre;
    assert.equal(w.provinces[place].owner, "pol");
    transfer(w, place, parent.id);
    parent.stability = 38;
    parent.reserve = 1500;
    const before = sums(w),
      pop = w.provinces[place].pop;
    agent(w, parent);
    const id = w.provinces[place].owner,
      state = w.countries[id];
    assert.match(id, /^state-pol1-/);
    assert.equal(state.capital, place);
    assert.equal(originalOwner[place], "pol");
    assert.equal(w.provinces[place].pop, pop);
    assert.ok(state.cash > 0 && state.debt > 0 && state.reserve > 0);
    assert.ok(ageAt(w, state.people[state.ruler]) >= 18);
    assert.notEqual(realmColor(state), realmColor(parent));
    assert.equal(w.relations[[id, parent.id].sort().join(":")], -45);
    const after = sums(w);
    assert.deepEqual(after.slice(0, 3), before.slice(0, 3));
    assert.ok(Math.abs(after[3] - before[3]) < 1e-8);
    db.put(validate(w), "auto");
    w = db.load(w.id);
    assert.equal(w.countries[id].founding.parent, parent.id);
    w = db.change(w.id, w.rev, { type: "switch", target: id });
    w = db.change(w.id, w.rev, { type: "turn", months: 12 });
    while (w.turn.status === "paused") {
      if (w.pending) w = db.change(w.id, w.rev, { type: "event", choice: 1 });
      if (w.remaining)
        w = db.change(w.id, w.rev, { type: "turn", action: "continue" });
    }
    assert.equal(w.at, start + 12);
    assert.ok(w.countries[id].market.goods.grain.output > 0);
    assert.equal(w.reports.at(-1).actor, id);
  } finally {
    db.close();
  }
});

test("Детальные книги сверяют казну, частный капитал, долг и резерв за год", () => {
  const w = create({ ...basic, events: "Отключены" }, "book");
  const c = w.countries.nov,
    m = w.countries.mos;
  c.debt = 50000;
  const before = sums(w);
  apply(w, { type: "decrees", ids: ["reserve", "school"] });
  w.treaties.push({ a: c.id, b: m.id, kind: "Торговля", at: w.at });
  for (const k of ["grain", "iron", "timber", "tools"]) {
    c.market.goods[k].stock *= 50;
    m.market.goods[k].stock = 0;
  }
  apply(w, { type: "turn", months: 12 });
  if (w.pending) {
    apply(w, { type: "event", choice: 1 });
    apply(w, { type: "turn", action: "continue" });
  }
  const after = sums(w);
  const total = Object.values(w.annual).flatMap(Object.values);
  const sum = (key) => total.reduce((n, l) => n + (l[key] ?? 0), 0);
  assert.equal(
    after[0] - before[0],
    sum("income") -
      sum("expense") +
      sum("loans") -
      sum("repaid") +
      sum("other"),
  );
  assert.equal(
    after[1] - before[1],
    sum("loans") - sum("repaid") + sum("debtAdjustment"),
  );
  assert.equal(after[2] - before[2], sum("reserveChange"));
  assert.ok(sum("tradeDuty") > 0);
  const netPrivate = after[3] - before[3];
  assert.ok(
    Math.abs(netPrivate - sum("merchantOutlay") + sum("tradeDuty")) < 1e-6,
    JSON.stringify({
      netPrivate,
      outlay: sum("merchantOutlay"),
      duty: sum("tradeDuty"),
    }),
  );
  assert.ok(sum("debtAdjustment") < 0);
  validate(w);
});

test("Мир освобождает военные расходы, а региональный переход меняет параметры постепенно", () => {
  const w = create(basic, "recovery"),
    c = w.countries.nov;
  const base = plan(w, c);
  apply(w, { type: "diplomacy", target: "mos", action: "Спор о границе" });
  const war = plan(w, c);
  assert.ok(war.warCost > 0 && war.expense > base.expense);
  apply(w, { type: "diplomacy", target: "mos", action: "Мир" });
  assert.equal(plan(w, c).warCost, 0);
  assert.equal(plan(w, c).expense, base.expense);
  assert.ok(
    demographicPhase(1850 * 12).yield > demographicPhase(1600 * 12).yield,
  );
  assert.ok(
    regionalDemography(1850, "fra").birthReduction >
      regionalDemography(1850, "eng").birthReduction,
  );
});

test("Эпидемия поднимает смертность в той же провинции и точно отражается в переписи", () => {
  const sick = create({ ...basic, events: "Отключены" }, "sick"),
    healthy = structuredClone(sick);
  const p = sick.provinces.nov0;
  p.epidemicUntil = start + 8;
  const opening = p.pop;
  apply(sick, { type: "turn", months: 1 });
  apply(healthy, { type: "turn", months: 1 });
  assert.ok(p.census.deaths > healthy.provinces.nov0.census.deaths);
  assert.equal(
    p.pop,
    opening + p.census.births - p.census.deaths + p.census.migrants,
  );
});
