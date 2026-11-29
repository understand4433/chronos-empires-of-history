import test from "node:test";
import assert from "node:assert/strict";
import { create, basic } from "../src/game/world.ts";
import { catalog, restriction } from "../src/game/catalog.ts";
import { advise } from "../server/advisor.mjs";

// Minimal in-memory stand-in for the SQLite preference store. Values are
// cloned on read/write so the advisor cannot accidentally mutate shared state.
function memoryStore(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    pref(key, fallback) {
      if (!data.has(key)) data.set(key, fallback);
      return JSON.parse(JSON.stringify(data.get(key)));
    },
    setPref(key, value) {
      data.set(key, JSON.parse(JSON.stringify(value)));
    },
  };
}

const world = () =>
  create({ ...basic, seed: 515, events: "Обычные" }, "advisor-test");
const allowed = (w) => {
  const c = w.countries[w.opts.player];
  return catalog
    .filter((d) => !restriction(w, c, d.id, c.capital))
    .map((d) => d.id);
};
const request = (result) => async () => {
  if (result instanceof Error) throw result;
  if (typeof result === "number")
    return { ok: false, status: result, json: async () => ({}) };
  return {
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{ message: { content: JSON.stringify(result.body) } }],
      usage: { total_tokens: result.tokens },
    }),
  };
};
const call = (store, w, over = {}) =>
  advise(
    store,
    w,
    {
      task: "decree",
      text: "снизить налоги",
      mode: "cloud",
      consent: true,
      endpoint: "https://api.example.test/v1",
      model: "test-model",
      cap: 10,
      rate: 1000,
      ...over,
    },
    over.request || request({ body: { ids: [allowed(w)[0]] }, tokens: 1000 }),
  );

test("Успешный запрос снимает резерв и списывает фактическую стоимость", async () => {
  const w = world(),
    store = memoryStore();
  const result = await call(store, w);
  assert.deepEqual(result.ids, [allowed(w)[0]]);
  const usage = store.data.get("usage");
  assert.equal(usage.calls, 1);
  assert.equal(usage.cloud, 1);
  assert.equal(usage.tokens, 1000);
  assert.equal(usage.reservedUSD, 0);
  assert.ok(Math.abs(usage.spentUSD - 1) < 1e-9);
});

test("Ошибка HTTP освобождает резерв и ничего не списывает", async () => {
  const w = world(),
    store = memoryStore();
  await assert.rejects(call(store, w, { request: request(503) }), /HTTP 503/);
  const usage = store.data.get("usage");
  assert.equal(usage.calls, 1);
  assert.equal(usage.reservedUSD, 0);
  assert.equal(usage.spentUSD, 0);
  assert.equal(usage.tokens, 0);
});

test("Сетевой таймаут освобождает резерв", async () => {
  const w = world(),
    store = memoryStore();
  const timeout = new Error("The operation was aborted due to timeout");
  timeout.name = "TimeoutError";
  await assert.rejects(
    call(store, w, { request: request(timeout) }),
    /Советник недоступен/,
  );
  const usage = store.data.get("usage");
  assert.equal(usage.reservedUSD, 0);
  assert.equal(usage.spentUSD, 0);
});

test("Отмена через AbortSignal освобождает резерв", async () => {
  const w = world(),
    store = memoryStore();
  const abort = new Error("The operation was aborted");
  abort.name = "AbortError";
  await assert.rejects(
    call(store, w, { request: request(abort) }),
    /Советник недоступен/,
  );
  assert.equal(store.data.get("usage").reservedUSD, 0);
});

test("Лимит не превышается: второй запрос отклоняется до резервирования", async () => {
  const w = world(),
    store = memoryStore({
      usage: {
        calls: 1,
        cloud: 1,
        tokens: 1000,
        reservedUSD: 0,
        spentUSD: 9.999,
      },
    });
  await assert.rejects(call(store, w), /Достигнут заданный лимит расходов/);
  const usage = store.data.get("usage");
  assert.equal(usage.calls, 1);
  assert.equal(usage.reservedUSD, 0);
  assert.equal(usage.spentUSD, 9.999);
});

test("Два успешных запроса не списывают резерв дважды", async () => {
  const w = world(),
    store = memoryStore();
  await call(store, w);
  await call(store, w);
  const usage = store.data.get("usage");
  assert.equal(usage.calls, 2);
  assert.equal(usage.reservedUSD, 0);
  assert.equal(usage.tokens, 2000);
  assert.ok(Math.abs(usage.spentUSD - 2) < 1e-9);
});

test("Неверный формат ответа освобождает резерв, но учитывает токены", async () => {
  const w = world(),
    store = memoryStore();
  await assert.rejects(
    call(store, w, {
      request: request({ body: { ids: ["нет-такого-указа"] }, tokens: 500 }),
    }),
    /неправильного формата|недопустимые|указ/i,
  );
  const usage = store.data.get("usage");
  assert.equal(usage.reservedUSD, 0);
  assert.equal(usage.tokens, 500);
  assert.ok(usage.spentUSD > 0);
});

test("Ответ без usage списывает консервативный резерв", async () => {
  const w = world(),
    store = memoryStore();
  await call(store, w, {
    request: request({ body: { ids: [allowed(w)[0]] }, tokens: 0 }),
  });
  const usage = store.data.get("usage");
  assert.equal(usage.reservedUSD, 0);
  assert.ok(usage.spentUSD > 0);
});

test("Локальный режим не резервирует и не списывает деньги", async () => {
  const w = world(),
    store = memoryStore();
  await call(store, w, {
    mode: "local",
    endpoint: "http://127.0.0.1:11434/v1",
  });
  const usage = store.data.get("usage");
  assert.equal(usage.cloud, 0);
  assert.equal(usage.reservedUSD, 0);
  assert.equal(usage.spentUSD, 0);
  assert.equal(usage.tokens, 1000);
});
