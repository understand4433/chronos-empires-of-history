import test from "node:test";
import assert from "node:assert/strict";
import { basic, create } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { ageAt, turnView } from "../src/game/turn.ts";
import { play } from "../scripts/diagnostics.mjs";
import { Store } from "../server/store.mjs";
import { readUsage, updateUsage } from "../server/usage.mjs";
test("Событие в последний месяц закрывает период после ответа", () => {
  const w = create({ ...basic, seed: 515 }, "edge");
  apply(w, { type: "turn", months: 1 });
  assert.ok(w.pending);
  apply(w, { type: "event", choice: 1 });
  assert.equal(w.turn.status, "completed");
  assert.equal(w.turn.reason, "completed");
});
test("Досрочно завершённый период не показывает долг времени; возраст умершего фиксирован", () => {
  const w = create({ ...basic, seed: 515 }, "finish");
  apply(w, { type: "turn", months: 1200 });
  apply(w, { type: "event", choice: 1 });
  apply(w, { type: "turn", action: "finish" });
  assert.equal(turnView(validate(w)).remaining, 0);
  assert.equal(ageAt(w, { born: w.at - 1200, died: w.at - 240 }), 80);
});
test("C5: миграция старой оценки и раздельный учёт двух одновременных резервов", () => {
  const s = new Store(":memory:");
  try {
    s.setPref("usage", { calls: 4, cloud: 2, tokens: 0, reservedUSD: 2 });
    assert.equal(readUsage(s).spentUSD, 2);
    updateUsage(s, (u) => {
      u.holds.a = { pid: process.pid, amount: 1 };
    });
    updateUsage(s, (u) => {
      u.holds.b = { pid: process.pid, amount: 0.5 };
    });
    updateUsage(s, (u) => {
      delete u.holds.a;
      u.spentUSD += 0.2;
    });
    assert.equal(readUsage(s).reservedUSD, 0.5);
    assert.equal(readUsage(s).spentUSD, 2.2);
  } finally {
    s.close();
  }
});
for (const [seed, years] of [
  [515, 100],
  [14000301, 300],
])
  test("Диагностика мира " + years + " лет, seed " + seed, (t) => {
    const { w, resolved } = play(seed, years);
    const c = w.countries.nov,
      fr = w.countries.fra,
      initial = Object.values(w.provinces).filter((p) =>
        p.id.startsWith("fra"),
      ).length;
    assert.ok(resolved > 1);
    assert.ok(c.people.length > 3);
    assert.ok(Object.values(w.countries).some((c) => c.tech.length > 0));
    assert.ok(
      w.journal.some(
        (e) =>
          e.category === "diplomacy" && e.text.startsWith("Заключён договор"),
      ),
    );
    assert.ok(initial > 0);
    validate(w);
    const changes = w.journal.filter(
      (e) => e.text.startsWith("Провинция ") && e.text.includes("переходит"),
    ).length;
    t.diagnostic(
      JSON.stringify({
        years,
        seed,
        france: w.history.fra.at(-1).pop,
        franceStart: fr.basePop,
        novgorodCash: c.cash,
        people: c.people.length,
        treaties: w.treaties.length,
        changes,
        decisions: resolved,
      }),
    );
  });
test("A2/B3: величина долгосрочного роста публикуется без потолка", (t) => {
  const w = create({ ...basic, seed: 989 }, "diagnostic");
  while (w.at < w.opts.endYear * 12) {
    if (w.pending) apply(w, { type: "event", choice: 1 });
    apply(w, {
      type: "turn",
      months: Math.min(1200, w.opts.endYear * 12 - w.at),
    });
  }
  const pop = w.history.fra.at(-1).pop,
    treasury = Object.values(w.countries).reduce((s, c) => s + c.cash, 0);
  assert.ok(Number.isSafeInteger(pop) && pop > 0);
  assert.ok(Number.isSafeInteger(treasury));
  t.diagnostic(
    JSON.stringify({
      year: 2026,
      france: pop,
      worldTreasury: treasury,
      demographicWarning: pop > 100000000,
      budgetWarning: treasury > 1e9,
    }),
  );
});
