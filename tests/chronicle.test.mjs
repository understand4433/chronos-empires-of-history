import assert from "node:assert/strict";
import test from "node:test";
import { create, basic, metric } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { quoteDecrees } from "../src/game/politics.ts";
import { eventBrief } from "../src/game/eventBrief.ts";
function campaign(step) {
  let w = create({ ...basic, seed: 515 }, "chronicle");
  const opening = metric(w, w.countries.nov);
  apply(w, { type: "turn", months: 1200, step });
  assert.equal(w.reports.length, 0);
  let decisions = 0;
  while (w.turn.status !== "completed") {
    if (w.pending) {
      assert.equal(w.reports.length, 0);
      apply(w, { type: "event", choice: decisions++ === 0 ? 0 : 1 });
    } else apply(w, { type: "turn", action: "continue", step });
    if (decisions === 1) w = validate(JSON.parse(JSON.stringify(w)));
  }
  assert.ok(decisions > 1);
  assert.equal(w.reports.length, 1);
  const r = w.reports[0],
    l = r.balance;
  assert.deepEqual(r.opening, opening);
  assert.deepEqual(r.closing, metric(w, w.countries.nov));
  assert.equal(r.to - r.from, 1200);
  assert.equal(
    l.close,
    l.open + l.income - l.expense + l.loans - l.repaid + l.other,
  );
  assert.equal(l.close, w.countries.nov.cash);
  assert.ok(
    w.journal
      .slice(r.firstEntry, r.lastEntry)
      .some((e) => e.text.includes("Выдать зерно")),
  );
  return w;
}
test("Целый век, быстрый и пошаговый расчёт дают одинаковый мир и единый доклад с оплаченным решением", () => {
  const a = campaign(1200),
    b = campaign(17);
  a.rev = b.rev;
  assert.deepEqual(a, b);
});
test("Событие на конечной дате закрывает ровно один доклад после оплаты", () => {
  const w = create({ ...basic, seed: 515 }, "last"),
    cash = w.countries.nov.cash;
  apply(w, { type: "turn", months: 1 });
  assert.equal(w.reports.length, 0);
  const brief = eventBrief(w),
    before = w.countries.nov.cash;
  apply(w, { type: "event", choice: 0 });
  assert.equal(before - w.countries.nov.cash, brief.cost);
  assert.equal(w.reports[0].balance.close, before - 450);
  assert.equal(w.reports[0].balance.open, cash);
});
test("Активный ход из старого сохранения показывает фактическое начало доступных показателей", () => {
  let w = create({ ...basic, seed: 515 }, "legacy");
  apply(w, { type: "turn", months: 12 });
  delete w.turn.baseline;
  w = validate(w);
  apply(w, { type: "event", choice: 1 });
  apply(w, { type: "turn", action: "finish" });
  assert.equal(w.reports.length, 1);
  assert.equal(w.reports[0].originalStart, w.at - 1);
  assert.equal(w.reports[0].from, w.at);
});
test("Смета совета соблюдает реальные авансы, погашение и высвобождение резерва", () => {
  const w = create(basic, "council"),
    c = w.countries.nov;
  apply(w, { type: "decrees", ids: ["reserve"] });
  const ids = ["repay", "school", "release"],
    quote = quoteDecrees(w, c, ids, c.capital),
    cash = c.cash;
  apply(w, { type: "decrees", ids });
  assert.equal(quote.committed, 2250);
  assert.equal(quote.upfront, 1250);
  assert.equal(c.cash, cash - quote.upfront + quote.released);
});
