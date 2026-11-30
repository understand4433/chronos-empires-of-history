import assert from "node:assert/strict";
import test from "node:test";
import { basic, create } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { resolveOrder } from "../src/game/orders.ts";
import { audience } from "../src/game/audience.ts";
import { Store } from "../server/store.mjs";
const world = () => create(basic, "audience");
test("Свободный текст разрешается в реальные команды без изменения мира до подписи", () => {
  const w = world(),
    before = structuredClone(w);
  const orders = [
    ["Начать переговоры с Тверью", "diplomacy", 300],
    ["Развивать торговлю с Литвой", "diplomacy", 0],
    ["Увеличить финансирование армии", "decrees", 330],
    ["Основать город Белый Холм", "city", 1800],
    ["Подготовить реформу и принять федерацию", "government", 1800],
  ];
  for (const [text, type, cost] of orders) {
    const order = resolveOrder(w, text);
    assert.equal(order.command.type, type);
    assert.equal(order.upfront, cost);
  }
  assert.deepEqual(w, before);
  apply(w, { type: "order", text: "Начать переговоры с Тверью" });
  assert.equal(w.countries.nov.cash, before.countries.nov.cash - 300);
  assert.equal(w.relations["nov:tve"], 16);
  assert.match(w.audiences[0].result, /Посольство/);
  assert.equal(w.rev, 1);
  apply(w, { type: "order", text: "Основать город Белый Холм" });
  assert.deepEqual(w.provinces.nov0.towns, ["Белый Холм"]);
  assert.deepEqual(
    validate(JSON.parse(JSON.stringify(w))).audiences,
    w.audiences,
  );
});
test("Запрещённые и неоднозначные распоряжения дают объяснение", () => {
  const w = world(),
    before = structuredClone(w);
  for (const [text, message] of [
    ["Построить пять новых городов", /назовите каждый/i],
    ["Освободить крестьян", /статус крепостных/i],
    ["Не строить школу", /однозначного/i],
    ["Подготовить реформу государственного управления", /уточните желаемый/i],
  ])
    assert.throws(() => apply(w, { type: "order", text }), message);
  assert.deepEqual(w, before);
});
test("Выбор в аудиенции меняет проект, казну и доверие и сохраняется в SQLite", () => {
  const db = new Store(":memory:");
  try {
    let w = db.newCampaign(basic);
    const c = w.countries.nov;
    const initial = audience(w, "scholar");
    assert.equal(initial.trust, 50);
    w = db.change(w.id, w.rev, {
      type: "audience",
      role: "scholar",
      accept: true,
    });
    assert.equal(audience(w, "scholar").trust, 57);
    assert.equal(w.countries.nov.cash, c.cash - initial.order.upfront);
    assert.ok(w.countries.nov.projects.some((p) => p.kind === "school"));
    w = db.change(w.id, w.rev, {
      type: "audience",
      role: "scholar",
      accept: false,
    });
    const loaded = db.load(w.id);
    assert.equal(audience(loaded, "scholar").trust, 53);
    assert.match(audience(loaded, "scholar").speech, /прошлый ответ/i);
    assert.equal(loaded.audiences.length, 2);
  } finally {
    db.close();
  }
});
