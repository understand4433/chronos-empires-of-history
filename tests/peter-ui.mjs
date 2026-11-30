import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
import { Store } from "../server/store.mjs";
import { createPeter } from "../src/game/world.ts";
import { month } from "../src/game/history1705.ts";
import { contextualScene } from "../src/game/narrative.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-peter-"));
const shots = path.resolve(".verification", "peter");
fs.mkdirSync(shots, { recursive: true });
let server, browser;
async function launch() {
  server = spawn(process.execPath, ["server/start.mjs", "--native"], {
    windowsHide: true,
    env: { ...process.env, CHRONOS_DATA: dir },
    stdio: ["pipe", "pipe", "inherit"],
  });
  return (await once(createInterface({ input: server.stdout }), "line"))[0];
}
async function stop() {
  if (server?.exitCode === null) {
    const exited = once(server, "exit");
    server.stdin.end();
    await exited;
  }
}
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHRONOS_EDGE ||
      path.join(
        process.env["ProgramFiles(x86)"],
        "Microsoft",
        "Edge",
        "Application",
        "msedge.exe",
      ),
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  await page.goto(await launch());
  await heading("Эпоха Петра").waitFor();
  assert.equal(await button("Продолжить игру").isDisabled(), true);
  await page.screenshot({ path: path.join(shots, "menu-1920.png") });
  await button("Новая игра").click();
  await heading("Книги, люди и Балтика").waitFor();
  await heading("Русское царство").waitFor();
  await page
    .locator(".date strong")
    .filter({ hasText: "1 января 1705" })
    .waitFor();
  await page
    .locator(".peter-prologue")
    .getByText(/Пётр I/)
    .waitFor();
  assert.equal(await page.getByLabel("Seed мира").count(), 0);
  assert.equal(await page.locator(".sidebar").count(), 0);
  const nav = page.getByRole("navigation", { name: "Основные разделы" });
  assert.deepEqual(await nav.getByRole("button").allTextContents(), [
    "История",
    "Атлас",
    "Летопись",
    "Кодекс",
    "Настройки",
  ]);
  const scene = page.locator(".narrative-event");
  assert.equal(await scene.locator(".scene-choices button").count(), 4);
  const portrait = scene.getByRole("img", { name: "Борис Шереметев" });
  assert.ok(
    await portrait.evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth > 0;
    }),
  );
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(await scene.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    assert.ok(await nav.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    await page.screenshot({
      path: path.join(shots, "opening-" + width + ".png"),
    });
    await scene.locator(".scene-choices").scrollIntoViewIfNeeded();
    assert.ok(await scene.locator(".scene-choices button").last().isVisible());
    assert.ok(
      await scene
        .locator(".scene-choices")
        .evaluate((el) => el.getBoundingClientRect().height < 330),
    );
    await page.screenshot({
      path: path.join(shots, "choices-" + width + ".png"),
    });
    await page.locator(".story-center").evaluate((e) => (e.scrollTop = 0));
  }
  await button(/Потребовать ведомость/).click();
  await scene
    .getByText(/существует только на бумаге|которые всё ещё идут/)
    .waitFor();
  await stop();
  await page.goto(await launch());
  await button("Продолжить игру").click();
  await scene.getByText(/которые всё ещё идут/).waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("dialog")
    .getByRole("heading", { name: "Меню кампании" })
    .waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button(/Подписать подряд на снабжение/).click();
  await page.locator(".peter-interlude").waitFor();
  await nav.getByRole("button", { name: "Кодекс" }).click();
  await heading("Кодекс").waitFor();
  await button("Указы").click();
  await page.getByText("Подписано", { exact: true }).waitFor();
  await button("Персонажи").click();
  assert.equal(
    await page
      .getByLabel("Историческая фигура")
      .locator("option[value=lomonosov]")
      .count(),
    0,
  );
  await page.getByLabel("Историческая фигура").selectOption("peter");
  await heading("Пётр I").waitFor();
  await nav.getByRole("button", { name: "Атлас" }).click();
  await page
    .locator("path[data-province=p-moscow][data-owner=p-rus]")
    .waitFor({ state: "attached" });
  await page
    .locator("path[data-province=p-neva][data-owner=p-rus]")
    .waitFor({ state: "attached" });
  await page
    .locator("path[data-province=p-riga][data-owner=p-swe]")
    .waitFor({ state: "attached" });
  await page.screenshot({ path: path.join(shots, "atlas-1366.png") });
  await button(/Казна/).click();
  await page
    .getByRole("dialog")
    .getByRole("heading", { name: "Бюджет" })
    .first()
    .waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("dialog")
    .getByRole("heading", { name: "Меню кампании" })
    .waitFor();
  await button("В главное меню").click();
  await heading("Эпоха Петра").waitFor();
  await button("Архив кампаний").click();
  await page
    .getByRole("dialog")
    .getByText(/Русское царство/)
    .first()
    .waitFor();
  await stop();

  const checkpoint = new Store(path.join(dir, "chronos.sqlite"));
  try {
    const w = createPeter("era-ui");
    w.at = month(1721, 10);
    w.pending = null;
    w.wars = [];
    w.acts = [
      {
        id: "senate",
        at: month(1711, 2),
        actor: "p-rus",
        title: "Учредить Правительствующий Сенат",
      },
    ];
    contextualScene(w);
    checkpoint.put(w, "auto");
  } finally {
    checkpoint.close();
  }
  await page.goto(await launch());
  await button("Продолжить игру").click();
  await heading("Как именовать державу").waitFor();
  await button(/Принять титул императора/).click();
  await page
    .locator(".story-mast")
    .getByText("Российская империя", { exact: true })
    .waitFor();
  assert.ok(await page.locator(".era-court").isVisible());
  await nav.getByRole("button", { name: "Летопись" }).click();
  await page.getByText(/Решения и переговоры/).waitFor();
  await button(/Казна/).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("dialog")
    .getByRole("heading", { name: "Меню кампании" })
    .waitFor();
  await button(/Быстрое сохранение/).click();
  await page
    .getByRole("dialog")
    .getByRole("status")
    .getByText(/Быстрое сохранение/)
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS · старт 1705 без форм, портреты, варианты, 1920×1080 / 1600×900 / 1366×768, продолжение диалога, кодекс, указы, атлас, Esc, архив, титул 1721 и сохранение.",
  );
} finally {
  if (browser) await browser.close();
  await stop();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
