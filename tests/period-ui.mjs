import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
import { Store } from "../server/store.mjs";
import { stories } from "../src/game/sceneStories.ts";
import { basic } from "../src/game/world.ts";
import { apply } from "../src/game/engine.ts";
import { agent, transfer } from "../src/game/politics.ts";
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-period-")),
  shots = path.resolve(".verification", "period");
fs.mkdirSync(shots, { recursive: true });
let server, browser;
function seedLegacy() {
  const db = new Store(path.join(folder, "chronos.sqlite"));
  try {
    db.newCampaign({ ...basic, seed: 515 });
  } finally {
    db.close();
  }
}
async function start() {
  server = spawn(process.execPath, ["server/start.mjs", "--native"], {
    env: { ...process.env, CHRONOS_DATA: folder },
    windowsHide: true,
    stdio: ["pipe", "pipe", "inherit"],
  });
  return (await once(createInterface({ input: server.stdout }), "line"))[0];
}
async function stop() {
  if (server && server.exitCode === null) {
    const done = once(server, "exit");
    server.stdin.end();
    await done;
  }
}
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHRONOS_EDGE ||
      path.join(
        process.env["ProgramFiles(x86)"],
        "Microsoft/Edge/Application/msedge.exe",
      ),
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const main = (s) =>
    page
      .locator(".sidebar")
      .getByRole("button", { name: s, exact: true })
      .click();
  const eventChoices = page.locator(".event-scene .scene-choices button");
  async function narrowDialog() {
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page
        .locator("dialog[open]")
        .evaluate(
          (d) =>
            d.scrollWidth <= d.clientWidth + 1 &&
            d.getBoundingClientRect().width <= innerWidth,
        ),
    );
    await page.setViewportSize({ width: 1600, height: 900 });
  }
  seedLegacy();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await page
    .getByRole("heading", { name: "Государственный совет", exact: true })
    .waitFor();
  await button("Государственный совет").click();
  await page.locator(".counsel-tabs").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(shots, "council.png") });
  await page.getByLabel("Длительность хода").selectOption("1200");
  await button("Завершить ход").click();
  await page.locator(".event-scene .turn-summary").waitFor();
  assert.match(
    await page.locator(".event-scene .turn-summary").innerText(),
    /1 мес/,
  );
  await page.locator(".event-scene").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(shots, "event.png") });
  await stop();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await button("К срочному решению").click();
  await eventChoices.last().click();
  await page.locator(".next").filter({ hasText: "Продолжить ход" }).waitFor();
  await page.screenshot({ path: path.join(shots, "period.png") });
  await page.locator(".next").click();
  await page.locator("dialog .folio progress").waitFor();
  await page.keyboard.press("Escape");
  const pause = page
    .getByRole("dialog")
    .getByRole("heading", { name: "Меню кампании" });
  await pause.waitFor();
  const pausedDate = await page.locator(".date strong").innerText();
  await page.waitForTimeout(600);
  assert.equal(await page.locator(".date strong").innerText(), pausedDate);
  await page.keyboard.press("Escape");
  await pause.waitFor({ state: "hidden" });
  await page.locator(".next").click();
  await page.locator("dialog .folio progress").waitFor();
  await button("Мир").click();
  await page.locator(".annals").waitFor();
  await page.screenshot({ path: path.join(shots, "simulation.png") });
  await button("Приостановить").click();
  await page.locator(".next").click();
  await button("Пропустить анимацию").click();
  await page.locator(".event-scene .turn-summary").waitFor();
  await eventChoices.last().click();
  await button("Завершить досрочно").click();
  await page
    .locator(".turn-progress-meta")
    .filter({ hasText: "Осталось: 0 мес." })
    .waitFor();
  await page
    .getByRole("button", { name: "Читать доклад", exact: true })
    .last()
    .click();
  await page
    .getByRole("heading", { name: "Государственный доклад", exact: true })
    .waitFor();
  await narrowDialog();
  await page.screenshot({ path: path.join(shots, "report.png") });
  await button("Показатели").click();
  await page.screenshot({ path: path.join(shots, "indicators.png") });
  await button("Следующий совет →").click();
  const input = page.getByLabel("Распоряжение государя");
  await input.fill("Освободить крестьян");
  await button("Разобрать распоряжение").click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Статус крепостных" })
    .waitFor();
  await input.fill("Открыть школу");
  await button("Разобрать распоряжение").click();
  await page
    .locator(".order-scene")
    .getByText("250 ₽ сейчас", { exact: true })
    .waitFor();
  assert.equal(await page.locator(".proj-mini").count(), 0);
  await page.locator(".order-scene .scene-choices").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(shots, "order.png") });
  await button("Подписать распоряжение").click();
  await page.locator(".spoken-entry").getByText("Открыть школу").waitFor();
  await page
    .locator(".reign-panel")
    .getByRole("button", { name: "Казначей", exact: true })
    .click();
  await button("Оставить политику").click();
  await page
    .locator("#court-council")
    .getByText(/Доверие 46/)
    .waitFor();
  await input.fill("Начать переговоры с Тверью");
  await button("Разобрать распоряжение").click();
  await page
    .locator(".order-scene")
    .getByText("300 ₽ сейчас", { exact: true })
    .waitFor();
  await button("Подписать распоряжение").click();
  await page
    .locator(".spoken-entry")
    .getByText("Начать переговоры с Тверью", { exact: true })
    .waitFor();
  await stop();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await page
    .locator(".spoken-entry")
    .getByText("Начать переговоры с Тверью", { exact: true })
    .waitFor();
  await page
    .locator(".proj-mini")
    .filter({ hasText: "Учредить городскую школу" })
    .waitFor();
  await stop();
  const branch = new Store(path.join(folder, "chronos.sqlite"));
  try {
    const limited = branch.newCampaign({ ...basic, events: "Отключены" });
    apply(limited, { type: "turn", months: 120, step: 1 });
    limited.pending = {
      kind: "offer",
      target: "rya",
      title: "Торговая грамота",
      body: "Рязанская делегация просит открыть рынки.",
    };
    limited.relations["nov:rya"] = 25;
    limited.turn.status = "paused";
    limited.turn.reason = "event";
    branch.put(limited, "auto");
  } finally {
    branch.close();
  }
  await page.goto(await start());
  await button("Продолжить игру").click();
  const diplomatic = page.locator(".narrative-event");
  await diplomatic.getByRole("heading", { name: "Торговая грамота" }).waitFor();
  assert.equal(await eventChoices.count(), 4);
  await page.keyboard.press("Escape");
  await pause.waitFor();
  await page.keyboard.press("Escape");
  await pause.waitFor({ state: "hidden" });
  assert.equal(await eventChoices.count(), 4);
  assert.ok(
    await diplomatic.locator(".narrative-lines .court-portrait").isVisible(),
  );
  assert.ok(
    await page.evaluate(async () => {
      const image = new Image();
      image.src = "/court-portraits.png";
      await image.decode();
      return image.naturalWidth > 0;
    }),
  );
  await button("Свернуть двор").click();
  assert.equal(await page.locator(".reign-panel").count(), 0);
  await button("Развернуть двор").click();
  await diplomatic
    .getByRole("button", { name: /Передать вопрос совету/ })
    .click();
  await diplomatic
    .getByRole("heading", { name: "Ответ после совета" })
    .waitFor();
  await diplomatic.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(shots, "narrative-council.png") });
  await stop();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await diplomatic
    .getByRole("heading", { name: "Ответ после совета" })
    .waitFor();
  await input.fill(
    "Начать переговоры с Рязанью, но не соглашаться на их первоначальные условия",
  );
  await button("Разобрать распоряжение").click();
  await page
    .locator(".order-scene")
    .getByRole("heading", {
      name: "Потребовать взаимных привилегий",
      exact: true,
    })
    .waitFor();
  await button("Подписать распоряжение").click();
  await diplomatic
    .getByRole("heading", { name: "Окончательное решение" })
    .waitFor();
  await diplomatic
    .getByRole("button", { name: /Подписать встречную грамоту/ })
    .click();
  await page
    .locator(".scene-receipt")
    .getByText("Отношения · +12", { exact: true })
    .waitFor();
  await page.locator(".next").filter({ hasText: "Продолжить ход" }).waitFor();
  await main("Летопись");
  await page.getByText(/Решения и переговоры/).click();
  assert.equal(
    await page.locator(".archived-dialogues .scene-receipt").count(),
    3,
  );
  await stop();
  const db = new Store(path.join(folder, "chronos.sqlite"));
  let campaign;
  try {
    campaign = db.newCampaign({ ...basic, events: "Отключены" });
    apply(campaign, {
      type: "diplomacy",
      target: "mos",
      action: "Спор о границе",
    });
    const war = campaign.wars[0];
    war.score = 100;
    campaign.pending = {
      kind: "peace",
      title: "Условия мира",
      body: "Согласуйте территориальные условия.",
      target: "mos",
    };
    db.put(campaign, "auto");
  } finally {
    db.close();
  }
  await page.goto(await start());
  await button("Продолжить игру").click();
  await main("Атлас");
  const region = page.locator(
    "path[data-province=" + campaign.wars[0].claim + "]",
  );
  await region.waitFor({ state: "attached" });
  const before = await region.getAttribute("fill");
  assert.equal(await region.getAttribute("data-owner"), "mos");
  await button("К срочному решению").click();
  await eventChoices.first().click();
  await main("Атлас");
  const conquered = page.locator(
    "path[data-province=" + campaign.wars[0].claim + "][data-owner=nov]",
  );
  await conquered.waitFor({ state: "attached" });
  const after = await region.getAttribute("fill");
  assert.notEqual(before, after);
  await page.screenshot({ path: path.join(shots, "political-change.png") });
  await stop();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await main("Атлас");
  await conquered.waitFor({ state: "attached" });
  assert.equal(await region.getAttribute("fill"), after);
  await stop();
  const foundedDb = new Store(path.join(folder, "chronos.sqlite"));
  let newId;
  try {
    const w = foundedDb.newCampaign({
      ...basic,
      player: "hre",
      mode: "Режим режиссёра",
      events: "Отключены",
    });
    transfer(w, "pol1", "hre");
    w.countries.hre.stability = 37;
    agent(w, w.countries.hre);
    newId = w.provinces.pol1.owner;
    assert.match(newId, /^state-pol1-/);
    apply(w, { type: "switch", target: newId });
    foundedDb.put(w, "auto");
  } finally {
    foundedDb.close();
  }
  await page.goto(await start());
  await button("Продолжить игру").click();
  await main("Атлас");
  await page
    .locator("path[data-province=pol1][data-owner=" + newId + "]")
    .waitFor({ state: "attached" });
  assert.ok(await page.locator("text[data-country=" + newId + "]").count());
  await main("Государство");
  await page.locator(".state-group").first().locator("summary").click();
  await button("Государственное устройство").click();
  await page.getByText("Герб, знамя и титул", { exact: true }).click();
  await page.getByLabel("Титул правителя").waitFor();
  await page.screenshot({ path: path.join(shots, "founded-state.png") });
  await button("Меню кампании").click();
  await button("В главное меню").click();
  await stop();
  const reform = new Store(path.join(folder, "chronos.sqlite"));
  try {
    const world = reform.newCampaign(basic);
    const { title, body } = stories["land-register"];
    world.pending = {
      kind: "story",
      scenario: "land-register",
      title,
      body,
      episode: "ui-reform",
    };
    reform.put(world, "auto");
  } finally {
    reform.close();
  }
  await page.goto(await start());
  await button("Продолжить игру").click();
  const council = page.locator(".scene-council");
  await council
    .getByRole("heading", { name: "Межа под новой печатью" })
    .waitFor();
  assert.equal(await council.locator(".dialogue-line").count(), 3);
  assert.equal(await eventChoices.count(), 5);
  for (const width of [390, 768, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    await council.scrollIntoViewIfNeeded();
    assert.ok(
      await council.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.screenshot({
      path: path.join(shots, "evolution-" + width + ".png"),
    });
  }
  await council
    .getByRole("button", { name: /Потребовать показания свидетелей/ })
    .click();
  await council.getByText(/водопой/).waitFor();
  await stop();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await council.getByText(/водопой/).waitFor();
  await council.getByText("Предыдущие решения в этой истории").click();
  await council
    .locator(".scene-answer")
    .getByText("Потребовать показания свидетелей")
    .waitFor();
  await council
    .getByRole("button", { name: /Отдать межевание местным свидетелям/ })
    .click();
  await council.waitFor({ state: "hidden" });
  await button("Меню кампании").click();
  await button("В главное меню").click();
  await stop();
  seedLegacy();
  await page.goto(await start());
  await button("Продолжить игру").click();
  await page.getByLabel("Длительность хода").selectOption("1200");
  await button("Завершить ход").click();
  const target = page.locator(".date strong").filter({ hasText: "Март 1500" });
  const urgent = page.locator(".event-scene");
  const resume = page.locator(".next").filter({ hasText: "Продолжить ход" });
  let decisions = 0;
  while (decisions < 100) {
    await Promise.race([target.waitFor(), urgent.waitFor()]);
    if (await urgent.isVisible()) {
      await eventChoices.last().click();
      decisions++;
      await urgent.waitFor({ state: "hidden" });
      if (await target.isVisible()) break;
      await resume.click();
    } else break;
    // Fast-forward recalculates through precisely the same engine as the animation.
    await Promise.race([
      button("Пропустить анимацию").waitFor(),
      urgent.waitFor(),
      target.waitFor(),
    ]);
    if (await button("Пропустить анимацию").isVisible())
      await button("Пропустить анимацию").click();
  }
  await target.waitFor();
  await page
    .getByRole("heading", { name: "Доклад за завершённый период", exact: true })
    .waitFor();
  assert.ok(decisions > 1);
  console.log(
    "PASS · 1200 месяцев основной лентой, принятых решений " +
      decisions +
      ", исходная цель март 1500.",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS · seed 515, целевая дата, перезапуск на событии, явное решение, продолжение, повторная остановка, досрочное завершение, новый цвет и владелец после мира и перезапуска, управление новой державой после загрузки.",
  );
} finally {
  if (browser) await browser.close();
  await stop();
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
