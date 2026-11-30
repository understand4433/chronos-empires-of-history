import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";
const setup = path.resolve(process.argv[2] || "release/Chronos-Setup.exe");
const portable = path.join(path.dirname(setup), "Chronos-Windows");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-native-")),
  install = path.join(temp, "installed"),
  profile = path.join(temp, "profile");
let child, browser;
async function availablePort() {
  const sock = net.createServer();
  sock.listen(0, "127.0.0.1");
  await once(sock, "listening");
  const port = sock.address().port;
  await new Promise((r) => sock.close(r));
  return port;
}
async function start() {
  const port = await availablePort();
  child = spawn(path.join(install, "Chronos.exe"), [], {
    windowsHide: true,
    env: {
      ...process.env,
      CHRONOS_DATA: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        "--remote-debugging-port=" +
        port +
        " --remote-debugging-address=127.0.0.1",
    },
    stdio: "ignore",
  });
  const origin = "http://127.0.0.1:" + port;
  for (let i = 0; i < 100; i++) {
    try {
      await (await fetch(origin + "/json/version")).json();
      break;
    } catch {
      if (child.exitCode !== null) throw Error("Окно завершилось до загрузки");
      await delay(150);
    }
  }
  browser = await chromium.connectOverCDP(origin);
  const ctx = browser.contexts()[0],
    page = ctx.pages()[0] || (await ctx.waitForEvent("page"));
  await page
    .getByRole("button", { name: "Новая игра", exact: true })
    .waitFor({ timeout: 20000 });
  return page;
}
async function exit(page, inGame) {
  const localServer = new URL(page.url()).origin;
  if (inGame) {
    await page.keyboard.press("Escape");
    await page
      .getByRole("dialog")
      .getByRole("heading", { name: "Меню кампании" })
      .waitFor();
  }
  await page.getByRole("button", { name: "Выход", exact: true }).click();
  const done = once(child, "exit");
  await page
    .getByRole("button", { name: "Закрыть игру", exact: true })
    .click({ noWaitAfter: true })
    .catch(() => {});
  assert.deepEqual(await done, [0, null]);
  await assert.rejects(
    fetch(localServer, { signal: AbortSignal.timeout(1200) }),
  );
  browser = null;
  child = null;
}
try {
  const installer = spawn(setup, ["--test-install", install], {
    windowsHide: true,
  });
  const [code] = await once(installer, "exit");
  assert.equal(code, 0);
  assert.ok(
    fs.existsSync(
      path.join(install, "test-start-menu", "Chronos - Empires of History.lnk"),
    ),
  );
  for (const file of fs.readdirSync(portable, { recursive: true })) {
    const a = path.join(portable, file);
    if (!fs.statSync(a).isFile()) continue;
    const hash = (p) =>
      createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    assert.equal(hash(path.join(install, file)), hash(a), file);
  }
  let page = await start();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("heading", { name: "Книги, люди и Балтика" }).waitFor();
  await page.getByText("Пётр I", { exact: true }).first().waitFor();
  await page
    .getByRole("button", {
      name: /Оставить на зиму только сторожевое пополнение/,
    })
    .click();
  await page.getByLabel("Длительность хода").selectOption("1");
  await page
    .getByRole("button", { name: "Продвинуть время", exact: true })
    .click();
  await page
    .locator(".date strong")
    .filter({ hasText: "Февраль 1705" })
    .waitFor();
  await exit(page, true);
  page = await start();
  await page.getByRole("button", { name: "Продолжить игру" }).click();
  await page
    .locator(".date strong")
    .filter({ hasText: "Февраль 1705" })
    .waitFor();
  await page.getByText("Пётр I", { exact: true }).first().waitFor();
  await exit(page, true);
  console.log(
    "PASS · Windows x64 и WebView2, SHA-256 установленных файлов, старт за Петра I, решение, ход до февраля 1705, Esc, перезапуск и загрузка кампании.",
  );
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child && child.exitCode === null) child.kill();
  await delay(800);
  fs.rmSync(temp, {
    recursive: true,
    force: true,
    maxRetries: 12,
    retryDelay: 200,
  });
}
