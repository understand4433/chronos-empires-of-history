import test from "node:test";
import assert from "node:assert/strict";
import { create, basic } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { exchange, goods } from "../src/game/market.ts";
import { advise } from "../server/advisor.mjs";
import { Store } from "../server/store.mjs";
const world = (o = {}) =>
  create({ ...basic, events: "Отключены", ...o }, "world");
test("Миграция полного сохранения v1 → v2 с сохранением старого мира", () => {
  const w = world();
  apply(w, { type: "turn", months: 12 });
  const old = structuredClone(w);
  old.version = 1;
  for (const c of Object.values(old.countries)) {
    delete c.market;
    delete c.law;
    for (const p of c.people) delete p.spouse;
  }
  for (const p of Object.values(old.provinces)) {
    delete p.census;
    delete p.towns;
  }
  const migrated = validate(old);
  assert.equal(migrated.version, 2);
  assert.deepEqual(migrated.reports, w.reports);
  assert.deepEqual(migrated.journal, w.journal);
  assert.equal(migrated.countries.nov.cash, w.countries.nov.cash);
  apply(migrated, { type: "turn", months: 1 });
  validate(migrated);
});
test("Товарные потоки, цены, частный капитал и обмен по договору", () => {
  const w = world();
  apply(w, { type: "turn", months: 1 });
  const a = w.countries.nov,
    b = w.countries.mos;
  a.market.goods.iron.stock = 800;
  b.market.goods.iron.stock = 0;
  w.treaties.push({ a: a.id, b: b.id, kind: "Торговля", at: w.at });
  const capital = a.market.purse + b.market.purse,
    book = a.cash + b.cash;
  const duties = Object.values(exchange(w)).reduce((sum, x) => sum + x, 0);
  assert.ok(b.market.goods.iron.imports > 0);
  assert.equal(a.market.goods.iron.exports, b.market.goods.iron.imports);
  assert.ok(duties > 0);
  assert.ok(
    Math.abs(capital - a.market.purse - b.market.purse - duties) < 1e-7,
  );
  assert.equal(a.cash + b.cash, book);
  for (const k of goods) {
    assert.ok(a.market.goods[k].price > 0);
    assert.ok(b.market.goods[k].stock >= 0);
  }
});
test("Демографические потоки и возрастные группы согласованы", () => {
  const w = world(),
    before = structuredClone(w.provinces);
  apply(w, { type: "turn", months: 1 });
  for (const [id, p] of Object.entries(w.provinces)) {
    const a = p.census;
    assert.equal(p.pop, before[id].pop + a.births - a.deaths + a.migrants);
    assert.ok(a.young + a.old + a.employed <= p.pop);
  }
});
test("Экономический эффект завершённого расширения проекта", () => {
  const w = world();
  apply(w, { type: "decrees", ids: ["road"] });
  apply(w, { type: "project", action: "expand", index: 0 });
  apply(w, { type: "turn", months: 24 });
  assert.ok(w.provinces.nov0.infra >= 46);
  assert.equal(w.countries.nov.projects.length, 0);
});
test("Срыв снабжения задерживает стройку", () => {
  const w = world();
  apply(w, { type: "decrees", ids: ["school"] });
  w.countries.nov.market.goods.iron.stock = 0;
  apply(w, { type: "turn", months: 1 });
  assert.equal(w.countries.nov.projects[0].done, 0);
  assert.equal(w.countries.nov.projects[0].paid, 250);
});
test("Брачный союз, возрастной порог и взаимные ссылки", () => {
  const w = world();
  const c = w.countries.nov,
    o = w.countries.mos;
  w.relations["mos:nov"] = 30;
  o.people[o.heir].born = w.at - 15 * 12;
  const cmd = {
    type: "diplomacy",
    target: "mos",
    action: "Династический брак",
  };
  assert.throws(() => apply(w, cmd), /совершеннолетия/);
  o.people[o.heir].born = w.at - 20 * 12;
  apply(w, cmd);
  assert.deepEqual(c.people[c.heir].spouse, { country: "mos", index: o.heir });
  assert.deepEqual(o.people[o.heir].spouse, { country: "nov", index: c.heir });
  validate(w);
  assert.throws(() => apply(w, cmd), /в браке/);
});
test("Режиссёрский распад, потеря земель и продолжение за другую державу", () => {
  const w = world({ mode: "Режим режиссёра" });
  const population = Object.values(w.provinces).reduce((n, p) => n + p.pop, 0);
  apply(w, { type: "director", event: "Распад державы" });
  assert.ok(Object.values(w.provinces).every((p) => p.owner !== "nov"));
  assert.equal(
    population,
    Object.values(w.provinces).reduce((n, p) => n + p.pop, 0),
  );
  assert.throws(() => apply(w, { type: "turn", months: 1 }));
  apply(w, { type: "switch", target: "mos" });
  apply(w, { type: "turn", months: 12 });
  validate(w);
  assert.ok(w.journal.some((e) => e.text.includes("Режиссёрское событие")));
});
test("Заявка от другой державы требует решения, после отказа договор отсутствует", () => {
  const w = world();
  w.pending = {
    kind: "offer",
    target: "mos",
    title: "Торговая грамота",
    body: "Послы прибыли на вече.",
  };
  const before = structuredClone(w);
  apply(w, { type: "event", choice: 1 });
  assert.equal(w.treaties.length, before.treaties.length);
  apply(before, { type: "event", choice: 0 });
  assert.equal(before.treaties.length, w.treaties.length + 1);
});
test("Советник принимает только текстовую заметку; кампания меняется после подписи", async () => {
  const db = new Store(":memory:"),
    w = world();
  try {
    const req = {
      task: "diplomacy",
      target: "mos",
      mode: "local",
      endpoint: "http://localhost:11434/v1",
      model: "test",
      consent: true,
    };
    const response = (content) => async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify(content) } }],
        usage: { total_tokens: 11 },
      }),
    });
    const snapshot = structuredClone(w);
    const reply = await advise(
      db,
      w,
      req,
      response({ narrative: "Послы готовы к переговорам." }),
    );
    assert.deepEqual(w, snapshot);
    assert.deepEqual(reply, { narrative: "Послы готовы к переговорам." });
    await assert.rejects(
      advise(db, w, req, response({ narrative: "Ответ", cash: 9900 })),
      /формат/,
    );
    apply(w, { type: "note", text: reply.narrative });
    assert.ok(w.journal.at(-1).text.includes(reply.narrative));
  } finally {
    db.close();
  }
});
test("Доход до границы кампании, продление и альтернативное будущее", () => {
  const w = world({ endYear: 1401 });
  apply(w, { type: "turn", months: 120 });
  assert.equal(w.at, 1401 * 12);
  assert.throws(() => apply(w, { type: "turn", months: 1 }), /завершена/);
  apply(w, { type: "extend", year: 2100 });
  apply(w, { type: "turn", months: 12 });
  assert.equal(w.at, 1402 * 12);
});
