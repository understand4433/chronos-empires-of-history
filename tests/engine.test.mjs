import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create, basic, metric, plan } from "../src/game/world.ts";
import { apply, advance, validate } from "../src/game/engine.ts";
import { transfer, finishWar } from "../src/game/politics.ts";
import { pop, lands, start } from "../src/game/catalog.ts";
import { Store } from "../server/store.mjs";
import { advise, parseAdvice } from "../server/advisor.mjs";
const fresh = (over = {}) =>
  create({ ...basic, events: "Отключены", ...over }, "test");
function play(w, months) {
  const end = w.at + months;
  while (w.at < end) {
    if (w.pending) apply(w, { type: "event", choice: 1 });
    apply(w, { type: "turn", months: Math.min(1200, end - w.at) });
  }
  if (w.pending) apply(w, { type: "event", choice: 1 });
  return w;
}
const balance = (l) =>
  assert.equal(
    l.close,
    l.open + l.income - l.expense + l.loans - l.repaid + l.other,
  );
test("Новгород 1 марта 1400 · исходные параметры и 17 держав", () => {
  const w = fresh(),
    c = w.countries.nov,
    m = metric(w, c),
    l = plan(w, c);
  assert.equal(w.at, start);
  assert.equal(Object.keys(w.countries).length, 17);
  assert.deepEqual(
    [
      m.pop,
      m.area,
      c.cash,
      c.debt,
      l.income,
      l.expense,
      m.literacy,
      m.life,
      c.power,
    ],
    [320000, 1000000, 18500, 2100, 12400, 10800, 11.5, 32.5, 92],
  );
  validate(w);
});
for (const [years, seed] of [
  [1, 17],
  [10, 28],
  [50, 42],
  [100, 13],
  [100, 71],
  [100, 2026],
])
  test("Кампания " + years + " лет · seed " + seed, () => {
    const w = play(fresh({ seed, events: "Обычные" }), years * 12);
    assert.equal(w.at, start + years * 12);
    for (const p of Object.values(w.provinces))
      assert.ok(p.pop >= 0 && Number.isSafeInteger(p.pop));
    for (const h of Object.values(w.annual)) Object.values(h).forEach(balance);
    w.reports.forEach((r) => balance(r.balance));
    assert.ok(w.history.nov.length >= years + 1);
    assert.equal(w.reports.at(-1).lines.length, 16);
    validate(w);
  });
test("Воспроизводимость мира и автономная политика", () => {
  const a = play(fresh(), 120),
    b = play(fresh(), 120);
  assert.deepEqual(a, b);
  assert.ok(a.journal.some((e) => e.actor === "mos"));
  assert.notDeepEqual(a, play(fresh({ seed: 712 }), 120));
});
test("Передача границ сохраняет население мира, объекты и нового владельца", () => {
  const w = fresh(),
    p = w.provinces.nov1,
    prev = pop(w, "nov"),
    other = pop(w, "mos");
  transfer(w, p.id, "mos");
  assert.equal(pop(w, "nov"), prev - p.pop);
  assert.equal(pop(w, "mos"), other + p.pop);
  assert.equal(w.provinces[p.id], p);
  validate(w);
});
test("Старение, смерть, выборы и наследование", () => {
  const w = fresh({ player: "mos" }),
    c = w.countries.mos,
    heir = c.heir;
  c.people[0].born = w.at - 92 * 12;
  advance(w, 1);
  assert.equal(c.ruler, heir);
  assert.notEqual(c.people[0].died, null);
  const age = w.at - c.people[heir].born;
  play(w, 12);
  assert.equal(w.at - c.people[heir].born, age + 12);
  const n = w.countries.nov;
  w.opts.player = "nov";
  apply(w, { type: "heir", action: "Отречение" });
  assert.ok(n.ruler > 1);
});
test("Дипломатия, отказ, союз и ограничения конфликта", () => {
  const w = fresh();
  const send = (action) =>
    apply(w, { type: "diplomacy", target: "mos", action });
  send("Союз");
  assert.ok(w.journal.at(-1).text.includes("отклоняет"));
  send("Посольство");
  send("Посольство");
  send("Союз");
  assert.ok(w.treaties.some((t) => t.a === "nov" && t.b === "mos"));
  assert.throws(() => send("Спор о границе"));
});
test("Мир изменяет политическую карту по результату абстрактного спора", () => {
  const w = fresh();
  apply(w, { type: "diplomacy", target: "tve", action: "Спор о границе" });
  w.wars[0].score = 100;
  finishWar(w, w.wars[0], true);
  assert.equal(lands(w, "tve").length, 0);
  assert.equal(w.provinces.tve0.owner, "nov");
  validate(w);
});
test("Стройка, пауза, платежи и итог", () => {
  const w = fresh(),
    c = w.countries.nov;
  apply(w, { type: "decrees", ids: ["school", "road"] });
  assert.equal(c.cash, 18500 - 250 - 360);
  apply(w, { type: "project", index: 0, action: "pause" });
  play(w, 2);
  assert.equal(c.projects[0].done, 0);
  apply(w, { type: "project", index: 0, action: "pause" });
  play(w, 20);
  assert.ok(w.provinces.nov0.buildings.includes("school"));
  assert.ok(w.provinces.nov0.infra > 35);
  assert.equal(c.projects.length, 0);
  const ledger = Object.values(w.annual.nov);
  assert.equal(
    ledger.reduce((s, l) => s + l.investment, 0),
    3050,
  );
});
test("Открытия требуют предшественника, даты и знаний", () => {
  const w = fresh(),
    d = (id) => apply(w, { type: "decrees", ids: [id] });
  assert.throws(() => d("press"));
  d("survey");
  play(w, 20);
  assert.deepEqual(w.countries.nov.tech, ["survey"]);
  assert.throws(() => d("press"));
  if (w.pending) apply(w, { type: "event", choice: 1 });
  w.at = 1441 * 12;
  w.countries.nov.knowledge = 10;
  d("press");
  assert.ok(w.countries.nov.projects.some((t) => t.kind === "press"));
});
test("Долг, резерв и списание при банкротстве", () => {
  const w = fresh(),
    c = w.countries.nov;
  apply(w, { type: "decrees", ids: ["repay", "reserve"] });
  assert.deepEqual([c.cash, c.reserve, c.debt], [16500, 1000, 1100]);
  balance(w.annual.nov["1400"]);
  c.debt = 100000;
  advance(w, 12);
  assert.equal(w.pending.kind, "default");
  assert.ok(w.remaining > 0);
  assert.ok(c.debt < 100000);
  validate(w);
});
test("Закрытие SQLite, восстановление мира, резерв и импорт", () => {
  const folder = mkdtempSync(join(tmpdir(), "chronostest-")),
    p = join(folder, "save.sqlite");
  let db = new Store(p);
  try {
    let w = db.newCampaign(basic);
    w = db.change(w.id, w.rev, { type: "decrees", ids: ["school"] });
    db.save(w.id, "manual");
    const old = structuredClone(w);
    w = db.change(w.id, w.rev, { type: "turn", months: 12 });
    db.save(w.id, "manual");
    db.close();
    db = new Store(p);
    assert.deepEqual(db.load(w.id), w);
    assert.deepEqual(db.load(w.id, "backup-manual"), old);
    const imported = db.import(old);
    assert.notEqual(imported.id, w.id);
    assert.deepEqual(imported.provinces, old.provinces);
    assert.throws(() => db.change(w.id, 0, { type: "turn", months: 1 }));
    const bad = structuredClone(w);
    bad.provinces.nov0.owner = "ghost";
    assert.throws(() => db.import(bad));
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
test("Отклонённый пакет не оставляет частичных изменений", () => {
  const db = new Store(":memory:");
  try {
    const w = db.newCampaign(basic);
    assert.throws(() =>
      db.change(w.id, w.rev, { type: "decrees", ids: ["school", "academy"] }),
    );
    assert.deepEqual(db.load(w.id), w);
  } finally {
    db.close();
  }
});
test("Автономный советник, неверная схема и недоступный API", async () => {
  const db = new Store(":memory:"),
    w = fresh(),
    opts = { text: "Открыть школу", place: "nov0", mode: "offline" };
  try {
    let calls = 0;
    assert.deepEqual(
      (
        await advise(db, w, opts, () => {
          calls++;
          throw Error();
        })
      ).ids,
      ["school"],
    );
    assert.equal(calls, 0);
    assert.throws(() => parseAdvice('{"ids":["alien"]}', ["school"]));
    assert.throws(() =>
      parseAdvice('{"ids":["school"],"cash":999}', ["school"]),
    );
    const local = {
      ...opts,
      mode: "local",
      consent: true,
      model: "test",
      endpoint: "http://localhost:11434/v1",
    };
    await assert.rejects(
      advise(db, w, local, () => Promise.reject(Error("offline"))),
      /недоступен/,
    );
    await assert.rejects(
      advise(db, w, local, async () => ({
        ok: true,
        json: async () => ({ choices: [{ message: { content: "текст" } }] }),
      })),
      /формата/,
    );
    await assert.rejects(
      advise(db, w, {
        ...local,
        mode: "cloud",
        endpoint: "https://example.invalid/v1",
        cap: 0.001,
        rate: 500,
      }),
      /лимит/,
    );
    assert.deepEqual(w, fresh());
  } finally {
    db.close();
  }
});
