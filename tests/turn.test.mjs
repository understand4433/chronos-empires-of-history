import test from "node:test";
import assert from "node:assert/strict";
import { create, basic } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { start } from "../src/game/catalog.ts";
import { ageAt, turnView } from "../src/game/turn.ts";
import { Store } from "../server/store.mjs";

const world = (over = {}) =>
  create({ ...basic, events: "Обычные", ...over }, "turn-test");
const resolve = (w) => {
  if (w.pending) apply(w, { type: "event", choice: 1 });
};
function toTarget(w, target) {
  let events = 0;
  while (w.at < target) {
    resolve(w);
    if (w.turn.status === "paused" && w.remaining > 0) {
      events++;
      apply(w, { type: "turn", action: "continue" });
    } else if (w.turn.status === "completed") break;
    else apply(w, { type: "turn", months: target - w.at });
  }
  resolve(w);
  if (w.turn.status === "paused" && w.remaining === 0)
    apply(w, { type: "turn", action: "finish" });
  return events;
}

test("100 лет, seed 515: период приостановлен событием, а не завершён", () => {
  const w = world({ seed: 515 });
  apply(w, { type: "turn", months: 1200 });
  assert.equal(w.turn.start, start);
  assert.equal(w.turn.target, start + 1200);
  assert.equal(w.turn.status, "paused");
  assert.equal(w.turn.reason, "event");
  assert.equal(w.at, start + 1);
  assert.equal(w.remaining, 1199);
  assert.ok(w.pending);
  assert.equal(ageAt(w, w.countries.nov.people[w.countries.nov.ruler]), 44);
  const view = turnView(w);
  assert.equal(view.elapsed, 1);
  assert.equal(view.total, 1200);
  assert.equal(view.remaining, 1199);
  assert.equal(view.percent, 0);
  assert.equal(view.statusText, "Приостановлен событием");
});

test("100 лет, seed 14000301: автономное предложение через год сохраняет остаток", () => {
  const w = world({ seed: 14000301 });
  apply(w, { type: "turn", months: 1200 });
  assert.equal(w.at, start + 12);
  assert.equal(w.remaining, 1188);
  assert.equal(w.turn.status, "paused");
  assert.equal(w.turn.reason, "event");
  assert.equal(ageAt(w, w.countries.nov.people[w.countries.nov.ruler]), 45);
  assert.ok(w.pending);
});

test("Несколько последовательных событий, затем достижение исходной цели", () => {
  const w = world({ seed: 14000301, events: "Частые" });
  const target = start + 1200;
  apply(w, { type: "turn", months: 1200 });
  const events = toTarget(w, target);
  assert.ok(events >= 2, "ожидалось несколько событий, получено " + events);
  assert.equal(w.at, target);
  assert.equal(w.turn.status, "completed");
  assert.equal(w.remaining, 0);
  assert.ok(
    w.journal.filter((e) =>
      /Скудный урожай|Прошение|ярмарк|грамот|открыт/.test(e.text),
    ).length >= 2,
  );
});

test("Продолжение остатка не требует повторного выбора срока", () => {
  const w = world({ seed: 515 });
  apply(w, { type: "turn", months: 1200 });
  resolve(w);
  const at = w.at;
  apply(w, { type: "turn", action: "continue" });
  assert.ok(w.at > at);
  assert.equal(w.turn.start, start);
  assert.equal(w.turn.target, start + 1200);
  assert.equal(w.turn.status, "paused");
  assert.ok(w.remaining < 1199);
});

test("Досрочное завершение периода сохраняет прошедшие месяцы", () => {
  const w = world({ seed: 515 });
  apply(w, { type: "turn", months: 1200 });
  resolve(w);
  const at = w.at;
  apply(w, { type: "turn", action: "finish" });
  assert.equal(w.at, at);
  assert.equal(w.turn.status, "completed");
  assert.equal(w.turn.reason, "player");
  assert.equal(w.remaining, 0);
  assert.throws(
    () => apply(w, { type: "turn", action: "continue" }),
    /Нет приостановленного хода/,
  );
});

test("Приостановленный ход переживает сериализацию и SQLite", () => {
  const w = world({ seed: 515 });
  apply(w, { type: "turn", months: 1200 });
  const restored = validate(JSON.parse(JSON.stringify(w)));
  assert.equal(restored.turn.status, "paused");
  assert.equal(restored.remaining, 1199);
  assert.equal(restored.turn.target, start + 1200);
  const db = new Store(":memory:");
  try {
    db.put(w, "auto");
    const loaded = db.load(w.id);
    assert.equal(loaded.turn.status, "paused");
    assert.equal(loaded.remaining, 1199);
    resolve(loaded);
    apply(loaded, { type: "turn", action: "continue" });
    assert.ok(loaded.at > w.at);
  } finally {
    db.close();
  }
});

test("Старый остаток без метаданных мигрирует в приостановленный период", () => {
  const w = world({ seed: 515 });
  apply(w, { type: "turn", months: 1200 });
  const legacy = JSON.parse(JSON.stringify(w));
  // Version 0.1.0 wrote one segment report before each interruption.
  legacy.reports.push({
    from: start,
    to: legacy.at,
    actor: "nov",
    balance: legacy.turn.baseline.book,
    lines: [],
  });
  delete legacy.turn;
  const migrated = validate(legacy);
  assert.equal(migrated.turn.status, "paused");
  assert.equal(migrated.turn.start, start);
  assert.equal(migrated.turn.target, migrated.at + 1199);
  assert.equal(migrated.remaining, 1199);
});

test("Старение правителя и смена поколений за 100 лет", () => {
  const w = world({ seed: 989, events: "Отключены" });
  const c = w.countries.nov,
    first = c.ruler,
    born = c.people[first].born;
  assert.equal(ageAt(w, c.people[first]), 44);
  apply(w, { type: "turn", months: 1200 });
  assert.equal(w.at, start + 1200);
  assert.equal(w.turn.status, "completed");
  assert.equal(w.remaining, 0);
  assert.notEqual(c.ruler, first);
  assert.notEqual(c.people[c.ruler].born, born);
  assert.ok(ageAt(w, c.people[c.ruler]) > 0);
  assert.ok(
    w.journal.filter(
      (e) => e.actor === "nov" && /Скончался правитель/.test(e.text),
    ).length >= 1,
  );
  const view = turnView(w);
  assert.equal(view.percent, 100);
  assert.equal(view.elapsed, 1200);
});

test("Имя, возраст, здоровье и наследник согласованы с миром", () => {
  const w = world({ seed: 989 });
  const c = w.countries.nov,
    ruler = c.people[c.ruler];
  assert.equal(ruler.name, "Григорий");
  assert.equal(ageAt(w, ruler), 44);
  assert.equal(Number.isFinite(ruler.health), true);
  assert.ok(ruler.health >= 0 && ruler.health <= 100);
  assert.ok(c.heir !== null && c.people[c.heir]);
  assert.notEqual(c.heir, c.ruler);
  const view = turnView(w);
  assert.equal(view, null);
});
