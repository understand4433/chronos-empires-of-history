import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { basic, create } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { scenario, lands } from "../src/game/catalog.ts";
import { Store } from "../server/store.mjs";
import { advise } from "../server/advisor.mjs";
test("Все 17 стартовых держав доступны, каждый мир восстанавливается и делает ход", () => {
  for (const d of scenario) {
    const w = create({ ...basic, player: d.id, events: "Отключены" }, "world");
    apply(w, { type: "turn", months: 12 });
    const loaded = validate(JSON.parse(JSON.stringify(w)));
    assert.equal(loaded.opts.player, d.id);
    assert.ok(loaded.countries[d.id].people[loaded.countries[d.id].ruler]);
  }
});
test("Мир до 2026 года · контроль длинной симуляции и полная сериализация", () => {
  const w = create({ ...basic, seed: 989, events: "Обычные" }, "world");
  while (w.at < w.opts.endYear * 12) {
    if (w.pending) apply(w, { type: "event", choice: 1 });
    if (!lands(w, w.opts.player).length)
      apply(w, {
        type: "switch",
        target: Object.keys(w.countries).find((id) => lands(w, id).length),
      });
    apply(w, {
      type: "turn",
      months: Math.min(1200, w.opts.endYear * 12 - w.at),
    });
  }
  validate(JSON.parse(JSON.stringify(w)));
  assert.equal(w.at, 2026 * 12);
  assert.ok(w.history.nov.length > 600);
  assert.ok(w.countries.nov.people.length > 15);
});
test("Интеграция и добровольное объединение переносят обязательства и сохраняют жителей", () => {
  const w = create(basic, "union"),
    a = w.countries.nov,
    b = w.countries.psk;
  w.treaties.push({ a: a.id, b: b.id, kind: "Конфедерация", at: w.at - 40 });
  w.relations["nov:psk"] = 82;
  a.power = b.power * 1.2;
  const cash = a.cash + b.cash,
    debt = a.debt + b.debt,
    pop = Object.values(w.provinces).reduce((n, p) => n + p.pop, 0);
  apply(w, {
    type: "diplomacy",
    target: "psk",
    action: "Добровольное объединение",
  });
  assert.equal(a.cash, cash - 2200);
  assert.equal(a.debt, debt);
  assert.equal(b.cash + b.debt, 0);
  assert.equal(lands(w, "psk").length, 0);
  assert.equal(w.provinces.psk0.integration, 25);
  assert.equal(
    Object.values(w.provinces).reduce((n, p) => n + p.pop, 0),
    pop,
  );
  validate(w);
  apply(w, { type: "turn", months: 1 });
  assert.ok(w.provinces.psk0.integration > 25);
});
test("Герб, титул и флаг входят в полное сохранение", () => {
  const w = create(basic, "flag");
  const insignia = {
    color: "#71865f",
    symbol: "tree",
    pattern: "Пояс",
    title: "Хранитель веча",
  };
  apply(w, { type: "heraldry", insignia });
  assert.deepEqual(
    validate(JSON.parse(JSON.stringify(w))).countries.nov.insignia,
    insignia,
  );
});
test("Общий запас знаний проверяется до подписи нескольких исследований", () => {
  const w = create(basic, "parallel");
  w.at = 1975 * 12;
  w.countries.nov.tech = ["computer"];
  w.countries.nov.knowledge = 8;
  w.provinces.nov0.school = 85;
  assert.throws(
    () => apply(w, { type: "decrees", ids: ["space", "net"] }),
    /знаний/,
  );
  assert.equal(w.countries.nov.cash, 18500);
  assert.equal(w.countries.nov.projects.length, 0);
});
test("Совместимый локальный HTTP API · тело, разрешение, схема, счётчик токенов", async () => {
  let payload,
    calls = 0;
  const srv = http.createServer(async (req, res) => {
    calls++;
    assert.equal(req.url, "/v1/chat/completions");
    let body = "";
    for await (const part of req) body += part;
    payload = JSON.parse(body);
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        choices: [{ message: { content: '{"ids":["school"]}' } }],
        usage: { total_tokens: 31 },
      }),
    );
  });
  srv.listen(0, "127.0.0.1");
  await once(srv, "listening");
  const db = new Store(":memory:");
  try {
    const w = create(basic, "ai"),
      req = {
        text: "Открыть школу",
        mode: "local",
        endpoint: "http://127.0.0.1:" + srv.address().port + "/v1",
        model: "contract-test",
        place: "nov0",
        consent: false,
      };
    await assert.rejects(advise(db, w, req), /разрешение/);
    assert.equal(calls, 0);
    assert.deepEqual(await advise(db, w, { ...req, consent: true }), {
      ids: ["school"],
    });
    assert.equal(calls, 1);
    assert.equal(payload.model, "contract-test");
    assert.ok(!JSON.stringify(payload).includes("Скалицкие"));
    assert.equal(db.pref("usage", {}).tokens, 31);
    assert.equal(w.countries.nov.projects.length, 0);
  } finally {
    db.close();
    srv.closeAllConnections();
    await new Promise((resolve) => srv.close(resolve));
  }
});
