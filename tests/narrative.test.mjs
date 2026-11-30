import assert from "node:assert/strict";
import test from "node:test";
import { Store } from "../server/store.mjs";
import { apply, validate } from "../src/game/engine.ts";
import { basic, create } from "../src/game/world.ts";
import { transfer } from "../src/game/politics.ts";
import { audience } from "../src/game/audience.ts";
import {
  contextualScene,
  prepareOrder,
  sceneView,
} from "../src/game/narrative.ts";
import { pair, start } from "../src/game/catalog.ts";

const createWorld = () => create({ ...basic, seed: 515 }, "narrative");
const offer = (w, target = "rya") => {
  w.pending = {
    kind: "offer",
    title: "Торговая грамота",
    body: "Делегация предлагает открыть рынки.",
    target,
  };
};
const total = (w) =>
  Object.values(w.provinces).reduce((sum, p) => sum + p.pop, 0);
test("Совет и встречная грамота переживают SQLite в последний месяц хода", () => {
  const db = new Store(":memory:");
  try {
    let w = db.newCampaign({ ...basic, seed: 515 });
    w = db.change(w.id, w.rev, { type: "turn", months: 1 });
    assert.equal(w.remaining, 0);
    assert.ok(w.pending);
    offer(w);
    w.relations[pair("nov", "rya")] = 25;
    db.put(w, "auto");
    const before = w.countries.nov.cash;
    assert.deepEqual(
      sceneView(w).options.map((o) => o.id),
      [0, 2, 3, 1],
    );
    w = db.change(w.id, w.rev, { type: "event", choice: 3 });
    assert.equal(w.pending.stage, "council");
    assert.equal(w.reports.length, 0);
    assert.equal(w.countries.nov.cash, before);
    assert.equal(w.at, start + 1);
    w = db.load(w.id);
    assert.ok(sceneView(w).lines.length >= 3);
    const text =
      "Начать переговоры с Рязанью, но не соглашаться на их первоначальные условия";
    assert.equal(prepareOrder(w, text).command.choice, 2);
    assert.equal(w.pending.stage, "council");
    w = db.change(w.id, w.rev, { type: "order", text });
    assert.equal(w.pending.stage, "privileges");
    assert.equal(w.scenes.at(-1).input, text);
    assert.equal(w.reports.length, 0);
    w = db.change(w.id, w.rev, { type: "event", choice: 0 });
    assert.equal(w.pending, null);
    assert.equal(w.reports.length, 1);
    assert.equal(w.turn.status, "completed");
    assert.equal(w.at, start + 1);
    assert.equal(w.relations["nov:rya"], 37);
    assert.equal(w.countries.nov.cash, before - 300);
    assert.ok(
      w.treaties.some(
        (t) => t.kind === "Торговля" && [t.a, t.b].includes("rya"),
      ),
    );
    assert.ok(w.scenes.at(-1).changes.includes("Казна, ₽ · -300"));
    assert.equal(audience(w, "envoy").trust, 53);
    assert.throws(
      () => db.change(w.id, w.rev, { type: "event", choice: 0 }),
      /Нет решения/,
    );
    assert.equal(db.load(w.id).scenes.length, 3);
  } finally {
    db.close();
  }
});
test("Недоступные встречные условия и неверный адресат оставляют мир неизменным", () => {
  const w = createWorld();
  offer(w, "rya");
  assert.throws(
    () =>
      prepareOrder(
        w,
        "Начать переговоры с Тверью, но не соглашаться на их первоначальные условия",
      ),
    /другая делегация/,
  );
  w.relations["nov:rya"] = -20;
  apply(w, { type: "event", choice: 2 });
  const before = structuredClone(w);
  assert.ok(sceneView(w).options[0].blocked);
  assert.throws(
    () => apply(w, { type: "event", choice: 0 }),
    /послы не согласились/i,
  );
  assert.deepEqual(w, before);
  apply(w, { type: "event", choice: 1 });
  assert.equal(w.declinedTrade.rya, w.at);
  assert.equal(w.pending, null);
});
test("Малолояльная провинция запускает сход по состоянию мира; независимость переносит население", () => {
  const w = createWorld();
  transfer(w, "pol1", "nov");
  const p = w.provinces.pol1;
  w.at = start + 121;
  w.countries.nov.stability = 50;
  const before = total(w);
  contextualScene(w);
  assert.equal(w.pending.kind, "unrest");
  assert.equal(w.pending.place, p.id);
  assert.ok(sceneView(w).options.some((x) => x.id === 2));
  apply(w, { type: "event", choice: 2 });
  assert.match(p.owner, /^state-pol1-/);
  assert.equal(total(w), before);
  assert.ok(w.scenes.at(-1).changes.some((x) => x.includes(p.name)));
  assert.equal(w.scenes.at(-1).category, "Восстание");
  validate(w);
});
test("Приходское прошение зависит от запасов и эпохи, повтор сдерживает календарь сцен", () => {
  const w = createWorld();
  w.at = start + 121;
  const c = w.countries.nov,
    p = w.provinces[c.capital];
  c.authority = 55;
  p.grain = 45;
  contextualScene(w);
  assert.equal(w.pending.kind, "clerical");
  assert.equal(sceneView(w).lines[0].portrait, undefined);
  const cash = c.cash;
  apply(w, { type: "event", choice: 0 });
  assert.equal(c.cash, cash - 400);
  assert.equal(p.grain, 55);
  w.at += 12;
  contextualScene(w);
  assert.equal(w.pending, null);
});
test("Продовольственная помощь меняет рынки обеих держав и учитывает доставку", () => {
  const w = createWorld(),
    a = w.countries.nov,
    b = w.countries.tve;
  w.pending = {
    kind: "relief",
    title: "Хлеб для соседнего двора",
    body: "Требуются припасы.",
    target: b.id,
  };
  const initial = a.market.goods.grain.stock + b.market.goods.grain.stock,
    cash = a.cash;
  apply(w, { type: "event", choice: 0 });
  assert.equal(
    a.market.goods.grain.stock + b.market.goods.grain.stock,
    initial,
  );
  assert.equal(a.cash, cash - 550);
  assert.equal(w.relations["nov:tve"], 10);
  assert.equal(w.scenes[0].category, "Международное событие");
});
