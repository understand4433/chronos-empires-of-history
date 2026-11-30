import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Store } from "../server/store.mjs";
import { apply, validate } from "../src/game/engine.ts";
import { contextualScene, sceneView } from "../src/game/narrative.ts";
import { basic, create, createPeter, plan } from "../src/game/world.ts";
import {
  canSpeak,
  eras,
  eraAt,
  month,
  peterStart,
} from "../src/game/history1705.ts";
import { diplomaticRestriction } from "../src/game/politics.ts";
import { pair, realmTitle, restriction, start } from "../src/game/catalog.ts";

const choose = (w, choice) => apply(w, { type: "event", choice });
function fillTurn(
  w,
  date,
  select = (_, view) => view.options.filter((o) => !o.blocked).at(-1).id,
) {
  const seen = [];
  for (let n = 0; n < 1200; n++) {
    if (w.pending) {
      const view = sceneView(w);
      seen.push([w.at, w.pending.scenario ?? w.pending.kind]);
      choose(w, select(w, view));
    } else if (w.at < date) {
      const unfinished =
        w.remaining > 0 && ["running", "paused"].includes(w.turn?.status);
      apply(
        w,
        unfinished
          ? { type: "turn", action: "continue", step: 1200 }
          : { type: "turn", months: Math.min(1200, date - w.at), step: 1200 },
      );
    } else return seen;
  }
  assert.fail(
    "Не достигнута дата " +
      date +
      " · " +
      w.at +
      " · " +
      seen.length +
      " решений · " +
      JSON.stringify(seen.slice(-10)),
  );
}
test("Кампания Петра создаёт самостоятельный атлас и действующие державы без замены старого мира", () => {
  const w = createPeter("peter");
  assert.equal(w.at, peterStart);
  assert.equal(w.opts.player, "p-rus");
  const c = w.countries["p-rus"];
  assert.equal(c.name, "Русское царство");
  assert.equal(c.form, "Самодержавная монархия");
  assert.equal(c.people[c.ruler].name, "Пётр I");
  assert.equal(w.provinces[c.capital].city, "Москва");
  assert.equal(w.provinces["p-neva"].owner, c.id);
  assert.equal(w.wars[0].history, "northern-war");
  assert.equal(w.provinces["p-riga"].owner, "p-swe");
  assert.equal(w.pending.scenario, "peter-winter");
  assert.ok(sceneView(w).lines.some((l) => l.figure === "sheremetev"));
  const atlas = JSON.parse(
    fs.readFileSync(
      new URL("../public/atlas-1705.json", import.meta.url),
      "utf8",
    ),
  );
  assert.deepEqual(
    Object.keys(atlas.paths).sort(),
    Object.keys(w.provinces).sort(),
  );
  assert.equal(validate(w).campaign, "peter");
  const old = create(basic, "legacy");
  assert.equal(validate(old).at, start);
  assert.equal(old.countries.mos.people[0].name, "Василий I");
  assert.ok(!old.countries["p-rus"]);
  assert.equal(old.countries.nov.people[0].name, "Григорий");
});
test("Открытая беседа поднимается из SQLite, положение при дворе меняется и запускается развилка", () => {
  const db = new Store(":memory:");
  try {
    let w = db.newPeter();
    const cash = w.countries["p-rus"].cash;
    w = db.change(w.id, w.rev, { type: "event", choice: 3 });
    w = db.load(w.id);
    assert.equal(w.pending.stage, "testimony");
    assert.ok(sceneView(w).lines.some((l) => l.text.includes("ведомости")));
    w = db.change(w.id, w.rev, { type: "event", choice: 1 });
    assert.equal(w.countries["p-rus"].cash, cash - 1750);
    assert.equal(w.acts.at(-1).id, "army-contracts");
    assert.equal(w.courtMemory.menshikov, -6);
    const [{ due }] = w.sceneQueue;
    assert.equal(due, month(1705, 8));
    w = db.load(w.id);
    let heardMemory = false;
    const seen = fillTurn(w, due, (state, view) => {
      if (view.lines.some((l) => l.cue === "Возвращается к прежнему решению"))
        heardMemory = true;
      return view.options.filter((o) => !o.blocked).at(0).id;
    });
    assert.ok(seen.some(([at, id]) => at === due && id === "peter-contract"));
    assert.ok(heardMemory);
    assert.ok(w.sceneQueue.some((item) => item.scenario === "peter-account"));
    assert.ok(w.journal.some((item) => item.text.startsWith("Подписан указ.")));
    assert.ok(w.history["p-swe"].length > 1);
    assert.notEqual(
      w.countries["p-swe"].cash,
      createPeter("initial").countries["p-swe"].cash,
    );
    validate(w);
  } finally {
    db.close();
  }
});
test("1721 меняет статус только через решение и позволяет сохранить царский титул", () => {
  for (const empire of [true, false]) {
    const w = createPeter("test-empire");
    let oldName;
    const result = fillTurn(w, month(1722, 2), (state, view) => {
      const id = state.pending.scenario;
      if (
        id === "peter-winter" ||
        id === "peter-senate" ||
        id === "peter-senate-audit"
      )
        return 0;
      if (id === "peter-peace") return 1;
      if (id === "peter-title") {
        oldName = state.countries["p-rus"].name;
        return empire ? 0 : 1;
      }
      return view.options.filter((o) => !o.blocked).at(-1).id;
    });
    assert.equal(oldName, "Русское царство");
    assert.ok(
      result.some(([at, id]) => at === month(1721, 10) && id === "peter-title"),
    );
    assert.ok(
      result.some(([at, id]) => at >= month(1721, 10) && id === "era-court"),
    );
    assert.ok(w.acts.some((a) => a.id === "senate"));
    assert.equal(
      w.countries["p-rus"].name,
      empire ? "Российская империя" : "Русское царство",
    );
    assert.equal(
      realmTitle(w.countries["p-rus"]),
      empire ? "Император" : "Царь",
    );
    assert.ok(!w.wars.some((t) => t.history === "northern-war"));
    assert.equal(w.provinces["p-riga"].owner, "p-swe");
    assert.equal(w.countries["p-rus"].people[0].historical, "peter");
    assert.ok(
      w.countries["p-rus"].people.some(
        (p) => p.historical === "alexei" && p.died !== null,
      ),
    );
    assert.ok(w.journal.some((j) => j.text.includes("Сенат")));
    validate(w);
  }
});
test("Прибалтийский договор зависит от перевеса, платит из казны и переносит регионы", () => {
  const w = createPeter("treaty");
  w.pending = null;
  w.at = month(1721, 8);
  w.wars[0].score = -18;
  contextualScene(w);
  assert.equal(w.pending.scenario, "peter-peace");
  assert.ok(sceneView(w).options[0].blocked);
  assert.throws(() => choose(w, 0), /полномочий/);
  w.wars[0].score = 75;
  const cash = w.countries["p-rus"].cash;
  const population = w.provinces["p-riga"].pop;
  choose(w, 0);
  assert.equal(w.provinces["p-riga"].owner, "p-rus");
  assert.equal(w.provinces["p-riga"].pop, population);
  assert.equal(w.countries["p-rus"].cash, cash - 12000);
  assert.equal(w.truces[pair("p-rus", "p-swe")], w.at + 120);
  validate(w);
});
test("Восемь эпох изменяют доходы и открывают разные доклады, персонажи появляются по календарю", () => {
  const w = createPeter("calendar");
  assert.equal(canSpeak(w, "alexei", 16), false);
  assert.equal(canSpeak(w, "lomonosov"), false);
  assert.equal(canSpeak(w, "golovin"), true);
  w.at = month(1706, 7);
  assert.equal(canSpeak(w, "golovin"), false);
  assert.equal(canSpeak(w, "alexei", 16), true);
  const titles = new Set();
  for (const era of eras) {
    w.at = era.from;
    assert.equal(eraAt(w.at).id, era.id);
    assert.equal(eraAt(w.at - 1)?.id, eras[eras.indexOf(era) - 1]?.id);
    if (era === eras[0]) continue;
    const copy = createPeter("epoch-" + era.id);
    copy.at = era.from;
    copy.pending = null;
    copy.wars = [];
    copy.sceneCooldown = { "p-rus-peter-title": era.from };
    contextualScene(copy);
    assert.equal(copy.pending.scenario, "era-" + era.id);
    const view = sceneView(copy);
    assert.ok(!titles.has(view.title));
    titles.add(view.title);
    choose(copy, 0);
    assert.equal(copy.acts.at(-1).id, "era-" + era.id + "-act");
  }
  w.at = month(1745, 8);
  assert.equal(canSpeak(w, "lomonosov"), true);
  w.at = month(1765, 4);
  assert.equal(canSpeak(w, "lomonosov"), false);
  w.at = month(1995, 1);
  const withEra = plan(w, w.countries["p-rus"]).customs;
  delete w.campaign;
  assert.ok(withEra > plan(w, w.countries["p-rus"]).customs);
});

test("Доступ к военным программам и дипломатическим соглашениям меняется с эпохой", () => {
  const w = createPeter("programs");
  const c = w.countries["p-rus"],
    other = w.countries["p-swe"];
  assert.equal(restriction(w, c, "naval-charts", c.capital), "");
  assert.match(restriction(w, c, "engineering-corps", c.capital), /Требуется/);
  c.tech.push("naval-charts");
  assert.notEqual(restriction(w, c, "engineering-corps", c.capital), "");
  w.at = month(1721, 10);
  w.provinces[c.capital].school = 38;
  assert.equal(restriction(w, c, "engineering-corps", c.capital), "");
  assert.match(diplomaticRestriction(w, c, other, "Гарантия"), /союз/);
  w.at = month(1762, 1);
  assert.equal(diplomaticRestriction(w, c, other, "Гарантия"), "");
  assert.match(
    diplomaticRestriction(w, c, w.countries["p-net"], "Династическая уния"),
    /наследственных/,
  );
  const legacy = create(basic, "legacy-program");
  assert.match(
    restriction(legacy, legacy.countries.nov, "naval-charts", "nov0"),
    /1705/,
  );
});

test("Кампания 1705 проходит до 2026, другие державы живут, эпохи открываются без принудительных смен строя", (t) => {
  const w = createPeter("full");
  const c = w.countries["p-rus"];
  const openings = fillTurn(w, month(2026, 1), (world, view) => {
    const id = world.pending.scenario ?? world.pending.kind;
    return ["peace", "peter-peace", "offer", "border"].includes(id)
      ? view.options.find((x) => x.id === 1 && !x.blocked).id
      : view.options.filter((x) => !x.blocked).at(-1).id;
  });
  const authored = (w.scenes ?? []).filter(
    (e) =>
      !e.continued &&
      e.sceneId &&
      (e.sceneId.startsWith("peter-") || e.sceneId.startsWith("era-")),
  );
  assert.equal(new Set(authored.map((e) => e.sceneId)).size, authored.length);
  t.diagnostic(
    JSON.stringify({
      months: w.at - peterStart,
      decisions: openings.length,
      authored: authored.length,
    }),
  );
  const epochReports = openings.filter(([, id]) => id.startsWith("era-"));
  assert.deepEqual(
    epochReports.map(([, id]) => id),
    eras.slice(1).map((e) => "era-" + e.id),
  );
  assert.equal(w.at, month(2026, 1));
  assert.equal(c.name, "Русское царство");
  assert.ok(w.history["p-swe"].length > 300);
  assert.ok(w.countries["p-swe"].people.length > 2);
  assert.ok(w.journal.some((j) => j.actor === "p-fra"));
  validate(w);
});
