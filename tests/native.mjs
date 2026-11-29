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
    .getByRole("button", { name: "Новая кампания", exact: true })
    .waitFor({ timeout: 20000 });
  return page;
}
async function exit(page, inGame) {
  const localServer = new URL(page.url()).origin;
  if (inGame) await page.getByRole("button", { name: "Меню кампании" }).click();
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
  await page
    .getByRole("button", { name: "Новая кампания", exact: true })
    .click();
  await page.getByLabel("Случайные события").selectOption("Отключены");
  await page.getByLabel("Династия", { exact: true }).fill("Скалицкие");
  await page.getByRole("button", { name: "Начать кампанию" }).click();
  await page
    .getByRole("button", { name: "Сохранить политику", exact: true })
    .click();
  await page.locator("path[data-province=nov0]").waitFor();
  await page.getByRole("button", { name: "Завершить ход" }).click();
  await page.locator(".date strong").filter({ hasText: "Март 1401" }).waitFor();
  await page
    .getByRole("heading", { name: "Государственный доклад", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await exit(page, true);
  page = await start();
  await page.getByRole("button", { name: "Продолжить игру" }).click();
  await page.locator(".date strong").filter({ hasText: "Март 1401" }).waitFor();
  await page.getByText("Скалицкие", { exact: true }).waitFor();
  await exit(page, true);
  console.log(
    "PASS · установщик распакован; SHA-256 всех поставляемых файлов совпал; нативное окно WebView2 создало кампанию; 12 месяцев; закрытие обоих процессов; повторный запуск Chronos.exe и продолжение с марта 1401.",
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
