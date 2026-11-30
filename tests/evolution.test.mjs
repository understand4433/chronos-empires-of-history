import assert from "node:assert/strict";
import test from "node:test";
import { Store } from "../server/store.mjs";
import { apply, validate } from "../src/game/engine.ts";
import { basic, create, selectHeir, succession } from "../src/game/world.ts";
import { stories } from "../src/game/sceneStories.ts";
import {
  contextualScene,
  sceneReady,
  sceneView,
} from "../src/game/narrative.ts";
import { pair, start } from "../src/game/catalog.ts";
import { audience } from "../src/game/audience.ts";

const make = () => create({ ...basic, seed: 515 }, "evolution");
function putStory(w, scenario) {
  const s = stories[scenario];
  w.pending = {
    kind: "story",
    scenario,
    title: s.title,
    body: s.body,
    episode: "test-" + scenario,
    ...(s.target ? { target: "rya" } : {}),
  };
}
const choose = (w, choice) => apply(w, { type: "event", choice });

test("Шесть форматов и минимум четыре самостоятельных сценария на каждую из шести тем", () => {
  const primary = Object.entries(stories).filter(
    ([id]) =>
      !["land-objections", "land-compromise", "land-settlement"].includes(id),
  );
  const counts = new Map();
  const titles = new Set();
  const decisions = new Set();
  const formats = new Set();
  for (const [id, story] of primary) {
    const category =
      story.category === "Социальный конфликт" ? "Религия" : story.category;
    counts.set(category, (counts.get(category) ?? 0) + 1);
    const w = make();
    const c = w.countries.nov;
    c.form = "Княжество";
    c.law = "Первородство";
    c.people.push({
      ...c.people[0],
      name: "Ярослав",
      born: start - 22 * 12,
      parent: null,
      died: null,
    });
    c.people.push({
      ...c.people[0],
      name: "Василий",
      born: start - 19 * 12,
      parent: 0,
      died: null,
    });
    c.heir = c.people.length - 1;
    putStory(w, id);
    const view = sceneView(w);
    formats.add(view.format);
    assert.ok(!titles.has(view.title), id);
    titles.add(view.title);
    assert.ok(view.options.length >= 2 && view.options.length <= 5, id);
    const labels = view.options.map((o) => o.title).join("|");
    assert.ok(!decisions.has(labels), id);
    decisions.add(labels);
    if (view.format === "report") {
      assert.equal(view.lines.length, 0, id);
      assert.ok(view.facts.length > 1, id);
    }
    if (view.format === "council") assert.ok(view.lines.length > 1, id);
    const emptyTreasury = structuredClone(w);
    emptyTreasury.countries.nov.cash = 0;
    assert.ok(
      sceneView(emptyTreasury).options.some((option) => !option.blocked),
      id,
    );
    for (const option of view.options.filter((o) => !o.blocked)) {
      const copy = structuredClone(w);
      choose(copy, option.id);
      validate(copy);
      assert.ok(
        copy.scenes.at(-1).changes.length || copy.pending?.stage,
        id + " · " + option.title,
      );
    }
  }
  assert.equal(counts.size, 6);
  assert.ok([...counts.values()].every((n) => n >= 4));
  assert.equal(formats.size, 6);
});

test("Межевая реформа сохраняется на заседании и даёт разные отложенные исходы", () => {
  for (const [choice, expected, registry] of [
    [0, "land-objections", "Единая писцовая книга"],
    [1, "land-compromise", "Волостные книги"],
  ]) {
    const db = new Store(":memory:");
    try {
      let w = db.newCampaign(basic);
      w.at = start + 121;
      putStory(w, "land-register");
      db.put(w, "auto");
      w = db.change(w.id, w.rev, { type: "event", choice: 3 });
      w = db.load(w.id);
      assert.equal(w.pending.stage, "testimony");
      assert.equal(sceneView(w).history.length, 1);
      const startTax = w.countries.nov.tax;
      w = db.change(w.id, w.rev, { type: "event", choice });
      w = db.load(w.id);
      assert.equal(w.countries.nov.landRegistry, registry);
      assert.equal(audience(w, "commons").trust, choice === 0 ? 47 : 54);
      assert.equal(audience(w, "treasury").trust, choice === 0 ? 54 : 48);
      assert.equal(w.countries.nov.tax, startTax + (choice === 0 ? 0.06 : 0));
      const due = w.sceneQueue[0].due;
      w.at = due - 1;
      contextualScene(w);
      assert.equal(w.pending, null);
      w.at = due;
      contextualScene(w);
      assert.equal(w.pending.scenario, expected);
      assert.equal(sceneView(w).history.length, 2);
      choose(w, 0);
      const second = w.sceneQueue[0].due;
      assert.equal(second, due + 6);
      w.at = second;
      contextualScene(w);
      assert.equal(w.pending.scenario, "land-settlement");
      choose(w, 1);
      assert.equal(w.sceneQueue.length, 0);
      validate(w);
    } finally {
      db.close();
    }
  }
});

test("Согласие посла зависит от отношений, а при дворе сохраняется память о споре", () => {
  for (const score of [5, 20]) {
    const w = make();
    putStory(w, "ford-passage");
    w.relations[pair("nov", "rya")] = score;
    choose(w, 3);
    assert.equal(w.pending.stage, "consultation");
    choose(w, 2);
    const option = sceneView(w).options[0];
    assert.equal(Boolean(option.blocked), score < 12);
    choose(w, option.blocked ? 1 : option.id);
    assert.equal(
      w.relations[pair("nov", "rya")],
      score + (score < 12 ? -6 : 4),
    );
    assert.equal(w.pending, null);
  }
  const w = make();
  putStory(w, "bridge-levy");
  choose(w, 0);
  assert.equal(audience(w, "treasury").opponent, audience(w, "commons").name);
  w.at += 500;
  putStory(w, "bridge-levy");
  w.pending.episode = "next-bridge";
  assert.ok(
    sceneView(w).lines.some((line) =>
      line.text.includes("Заплатить плотникам из казны"),
    ),
  );
});

test("Назначенный наследник остаётся первым в очереди и действительно принимает престол", () => {
  const w = make();
  const c = w.countries.nov;
  c.form = "Княжество";
  c.law = "Первородство";
  c.people.push({
    ...c.people[0],
    name: "Ярослав",
    born: start - 22 * 12,
    parent: null,
    died: null,
  });
  c.people.push({
    ...c.people[0],
    name: "Василий",
    born: start - 19 * 12,
    parent: 0,
    died: null,
  });
  c.heir = c.people.length - 1;
  putStory(w, "choice-of-heirs");
  choose(w, 0);
  const heir = c.heir;
  assert.notEqual(heir, c.people.length - 1);
  assert.equal(selectHeir(c), heir);
  succession(w, c);
  assert.equal(c.ruler, heir);
  assert.equal(c.designatedHeir, undefined);
});

test("Приоритет и cooldown дают воспроизводимое разнообразие и не открывают сцены без условий", () => {
  function simulate() {
    const w = make();
    const opened = [];
    const last = new Map();
    for (let i = 120; i < 1000; i++) {
      w.at = start + i;
      contextualScene(w);
      if (!w.pending) continue;
      const { scenario } = w.pending;
      if (scenario) {
        const view = sceneView(w);
        const previous = last.get(scenario);
        if (previous)
          assert.ok(
            w.at - previous >= (stories[scenario].cooldown ?? 216),
            scenario + " · " + (w.at - previous),
          );
        assert.equal(sceneReady(w, scenario, 1), false);
        last.set(scenario, w.at);
        assert.ok(
          !["retinue-arrears", "detour-levy", "neutral-road"].includes(
            scenario,
          ),
        );
        opened.push([w.at, scenario, view.category]);
      }
      choose(
        w,
        sceneView(w)
          .options.filter((o) => !o.blocked)
          .at(-1).id,
      );
    }
    assert.ok(
      new Set(opened.map((e) => e[1])).size >= 6,
      JSON.stringify(opened),
    );
    assert.ok(new Set(opened.map((e) => e[2])).size >= 4);
    return opened;
  }
  assert.deepEqual(simulate(), simulate());
  const w = make();
  w.opts.events = "Отключены";
  w.at = start + 127;
  contextualScene(w);
  assert.equal(w.pending, null);
});
