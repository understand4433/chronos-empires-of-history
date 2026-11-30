import { Store } from "../server/store.mjs";
import { basic } from "../src/game/world.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-ui-")),
  shots = path.resolve(".verification", "screens");
fs.mkdirSync(shots, { recursive: true });
const edge =
  process.env.CHRONOS_EDGE ||
  path.join(
    process.env["ProgramFiles(x86)"],
    "Microsoft",
    "Edge",
    "Application",
    "msedge.exe",
  );
let browser, server;
const errors = [];
async function launch() {
  server = spawn(process.execPath, ["server/start.mjs", "--native"], {
    windowsHide: true,
    env: { ...process.env, CHRONOS_DATA: folder },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const lines = createInterface({ input: server.stdout });
  const [url] = await once(lines, "line");
  return url;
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
    executablePath: edge,
    headless: true,
    args: ["--disable-gpu"],
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const click = (s, exact = true) =>
    page.getByRole("button", { name: s, exact }).click();
  const text = (s) => page.getByText(s, { exact: true }).first().waitFor();
  const db = new Store(path.join(folder, "chronos.sqlite"));
  try {
    db.newCampaign({
      ...basic,
      house: "Скалицкие",
      seed: 54321,
      events: "Отключены",
    });
  } finally {
    db.close();
  }
  await page.goto(await launch());
  await text("Новая игра");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(shots, "menu.png") });
  await click("Настройки");
  await text("Окно и звук");
  await click("Сохранить настройки");
  await click("Продолжить игру");
  await click("Меню кампании");
  await click("Модификации");
  await page
    .getByLabel("Название", { exact: true })
    .fill("Большой торговый тракт");
  await click("Добавить шаблон");
  await page
    .locator(".modal .pair")
    .filter({ hasText: "Большой торговый тракт" })
    .waitFor();
  await click("Закрыть");
  await page
    .getByRole("heading", { name: "История державы", exact: true })
    .waitFor();
  assert.deepEqual(
    (await page.locator(".story-nav .navitem").allTextContents()).map((x) =>
      x.trim(),
    ),
    ["История", "Атлас", "Государство", "Летопись", "Настройки"],
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(shots, "story.png") });
  const primary = (s) =>
    page
      .locator(".sidebar")
      .getByRole("button", { name: s, exact: true })
      .click();
  await primary("Атлас");
  await page.locator("path[data-province=nov0]").waitFor();
  const pause = page
    .getByRole("dialog")
    .getByRole("heading", { name: "Меню кампании" });
  await page.keyboard.press("Escape");
  await pause.waitFor();
  await page.keyboard.press("Escape");
  await pause.waitFor({ state: "hidden" });
  await page
    .getByRole("button", { name: "Меню кампании", exact: true })
    .click();
  await pause.waitFor();
  await page.keyboard.press("Escape");
  await pause.waitFor({ state: "hidden" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(shots, "atlas.png") });
  await click("Приблизить");
  await click("Отдалить");
  await click("К столице");
  await page.getByLabel("Режим карты").selectOption("Культурный");
  await page.getByLabel("Режим карты").selectOption("Политический");
  const nav = async (s) => {
    if (["История", "Атлас", "Государство", "Летопись"].includes(s))
      return primary(s);
    await primary("Государство");
    const name = s;
    const group = page.locator(".state-group").filter({
      has: page.getByRole("button", {
        name,
        exact: true,
        includeHidden: true,
      }),
    });
    await group.locator("summary").click();
    await group.getByRole("button", { name, exact: true }).click();
  };
  for (const s of [
    "Паспорт державы",
    "Династия",
    "Государственное устройство",
    "Провинции и города",
    "Экономика",
    "Бюджет",
    "Население",
    "Торговля",
    "Наука",
    "Образование",
    "Социальная политика",
    "Строительство",
    "Национальные проекты",
    "Дипломатия",
    "Оборона",
    "Мировая статистика",
    "Летопись",
  ]) {
    await nav(s);
    await page
      .getByRole("heading", {
        name: s === "Паспорт державы" ? "Государство" : s,
        exact: true,
      })
      .waitFor();
  }
  await nav("Династия");
  await page.locator(".kin-node").first().click();
  assert.equal(await page.getByLabel("Персонаж родословной").inputValue(), "1");
  await nav("Государственное устройство");
  await page.getByText("Герб, знамя и титул", { exact: true }).click();
  await page.getByLabel("Титул правителя").fill("Хранитель веча");
  await page.getByLabel("Геральдическая фигура").selectOption("tree");
  await click("Утвердить символику");
  await page.locator(".ruler-status").getByText("Хранитель веча").waitFor();
  await nav("Государственные указы");
  await page.getByText("Произвольное распоряжение государя").click();
  await page.locator("textarea").fill("Открыть школу");
  await click("Разобрать распоряжение");
  await click("Подписать указы · 1");
  await text("Уже подписан в этом месяце");
  await page.getByLabel("Длительность хода").selectOption("12");
  await click("Завершить ход");
  await page.locator(".date strong").filter({ hasText: "Март 1401" }).waitFor();
  await page
    .getByRole("heading", { name: "Доклад за завершённый период", exact: true })
    .waitFor();
  await nav("Летопись");
  await text("Исполнение указов");
  await text("Риски и возможности");
  await nav("Дипломатия");
  await page
    .getByLabel("Держава для сравнения или переговоров")
    .selectOption("mos");
  await page
    .locator(".management")
    .getByRole("button", { name: "Торговля", exact: true })
    .click();
  await page
    .getByText(/Заключён договор «Торговля»/)
    .first()
    .waitFor();
  await page.getByText("Аудиенция у посла", { exact: true }).click();
  await click("Получить ответ");
  await click("Записать в летопись");
  await page
    .locator(".management")
    .getByText(/Запись советника/)
    .first()
    .waitFor();
  await click("Меню кампании");
  await click("Архив · сохранение и загрузка");
  await click("Сохранить вручную");
  await page
    .getByText(/Ручное ·/)
    .first()
    .waitFor();
  const download = page.waitForEvent("download");
  await click("Экспорт кампании");
  const exported = await download;
  const savePath = path.join(folder, "export.json");
  await exported.saveAs(savePath);
  const full = JSON.parse(fs.readFileSync(savePath));
  assert.equal(full.countries.nov.insignia.symbol, "tree");
  assert.equal(full.at, 1401 * 12 + 2);
  assert.ok(full.countries.nov.projects.some((p) => p.kind === "school"));
  assert.equal(full.countries.nov.people[0].house, "Скалицкие");
  await click("Закрыть");
  await page.keyboard.press("F5");
  await text("Быстрое сохранение записано.");
  await page.keyboard.press("F9");
  await page
    .getByRole("heading", { name: "История державы", exact: true })
    .waitFor();
  await stop();
  await page.goto(await launch());
  await click("Продолжить игру");
  await page
    .getByRole("heading", { name: "История державы", exact: true })
    .waitFor();
  await text("Скалицкие");
  await page.locator(".date strong").filter({ hasText: "Март 1401" }).waitFor();
  await click("Меню кампании");
  await click("Архив · сохранение и загрузка");
  await page.locator("input[type=file]").setInputFiles(savePath);
  await page.locator("dialog").waitFor({ state: "detached" });
  await page
    .getByRole("heading", { name: "История державы", exact: true })
    .waitFor();
  for (const [width, height] of [
    [1280, 800],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [800, 600],
    [480, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const leak = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    );
    assert.equal(leak, false, "Горизонтальный скролл при " + width);
    assert.ok(
      await page
        .getByRole("button", { name: "Завершить ход", exact: true })
        .isVisible(),
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileInput = page.getByLabel("Распоряжение государя", { exact: true });
  assert.ok(await mobileInput.isVisible());
  assert.ok(
    await mobileInput.evaluate(
      (el) => el.getBoundingClientRect().bottom <= innerHeight,
    ),
  );
  if (
    await page.getByRole("button", { name: "Скрыть уведомление" }).isVisible()
  )
    await page.getByRole("button", { name: "Скрыть уведомление" }).click();
  await page.screenshot({ path: path.join(shots, "story-mobile.png") });
  await click("Разделы державы");
  await primary("Атлас");
  await page.locator("path[data-province=nov0]").waitFor();
  await click("Разделы державы");
  await primary("Государство");
  await page
    .getByRole("heading", { name: "Государство", exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS · главное меню, настройки, модификация, создание, 18 разделов, атлас, пакет, расчёт года, доклад, договор, F5/F9, архив, импорт/экспорт, перезапуск службы, 6 размеров окна. Ошибок страницы: 0.",
  );
} finally {
  if (browser) await browser.close();
  await stop();
  fs.rmSync(folder, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 100,
  });
}
