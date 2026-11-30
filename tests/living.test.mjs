import assert from "node:assert/strict";
import test from "node:test";
import { basic, create, characters, plan } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { agent, transfer } from "../src/game/politics.ts";
import { defs, lands, pair, start } from "../src/game/catalog.ts";
import { migrate } from "../src/game/market.ts";
import { ageAt } from "../src/game/turn.ts";

const world = (over = {}) =>
  create({ ...basic, events: "Отключены", ...over }, "living");
const people = (w) =>
  Object.values(w.provinces).reduce((sum, p) => sum + p.pop, 0);

test("60 месяцев меняют население, казну и возраст на пять лет", () => {
  const w = world({ seed: 14000301 }),
    c = w.countries.nov,
    first = c.people[c.ruler],
    pop = people(w);
  apply(w, { type: "turn", months: 60 });
  assert.equal(w.at, start + 60);
  assert.equal(c.people[c.ruler], first);
  assert.equal(ageAt(w, first), 49);
  assert.equal(w.reports[0].rulers[1], 44);
  assert.equal(w.reports[0].rulers[3], 49);
  assert.notEqual(c.cash, 18500);
  assert.notEqual(people(w), pop);
});

test("После смерти основателя монархии наследник получает престол, младший ребёнок сохраняет права", () => {
  const w = world({ player: "mos" }),
    c = w.countries.mos;
  c.people[c.ruler].born = start - 91 * 12;
  const incumbent = c.people[c.ruler],
    heir = c.heir;
  c.people.push({ ...c.people[heir], name: "Младший", born: start - 19 * 12 });
  characters(w, c);
  assert.equal(incumbent.died, start);
  assert.equal(c.ruler, heir);
  assert.equal(c.reignStarted, start);
  assert.ok(
    w.journal.some(
      (e) => e.category === "dynasty" && e.text.includes(c.people[heir].name),
    ),
  );
});

test("Уния поглощает территории, а восстание восстанавливает прежнюю державу", () => {
  const w = world(),
    c = w.countries.hre,
    other = w.countries.pol,
    initial = people(w);
  w.relations[pair(c.id, other.id)] = 85;
  w.treaties.push({
    a: c.id,
    b: other.id,
    kind: "Конфедерация",
    at: start - 145,
  });
  c.power = other.power * 1.65;
  other.stability = 37;
  const capital = other.capital;
  apply(w, { type: "turn", months: 12 });
  assert.equal(w.provinces[capital].owner, c.id);
  assert.equal(lands(w, other.id).length, 0);
  c.stability = 38;
  agent(w, c);
  assert.equal(w.provinces[capital].owner, other.id);
  assert.equal(other.capital, capital);
  assert.ok(lands(w, other.id).length > 0);
  assert.ok(
    w.journal.some(
      (e) =>
        e.category === "territory" &&
        e.participants?.includes(other.id) &&
        e.text.includes("Восстановлена независимость"),
    ),
  );
  assert.ok(Math.abs(people(w) - initial) < initial * 0.1);
  validate(JSON.parse(JSON.stringify(w)));
});

test("Передача провинции переносит население и незавершённый проект", () => {
  const w = world(),
    id = "nov0",
    before = people(w);
  apply(w, { type: "decrees", ids: ["school"], place: id });
  transfer(w, id, "mos");
  assert.equal(people(w), before);
  assert.equal(
    w.countries.mos.projects.find((t) => t.place === id).paused,
    true,
  );
  assert.equal(w.countries.nov.capital, defs.nov.provinces[1].id);
  validate(w);
});

test("Миграция переносит людей между державами и сохраняет мировое население", () => {
  const w = world(),
    initial = people(w);
  w.countries.nov.stability = 20;
  w.countries.mos.stability = 90;
  migrate(w);
  assert.equal(people(w), initial);
  assert.ok(w.countries.nov.migration < 0);
  assert.equal(
    Object.values(w.countries).reduce((s, c) => s + c.migration, 0),
    0,
  );
  for (const p of Object.values(w.provinces))
    assert.ok(p.census.young + p.census.old + p.census.employed <= p.pop);
});

test("Таможня считает реальный оборот и расходы обслуживания долга растут", () => {
  const w = world(),
    c = w.countries.nov;
  const base = plan(w, c);
  w.treaties.push({ a: "nov", b: "mos", kind: "Торговля", at: w.at });
  assert.equal(plan(w, c).customs, base.customs);
  c.market.goods.grain.exports = 100;
  assert.equal(plan(w, c).customs, base.customs);
  c.debt = 20000;
  assert.ok(plan(w, c).interest > c.debt * 0.05);
});
