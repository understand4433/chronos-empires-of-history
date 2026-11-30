import { apply } from "../src/game/engine.ts";
import { prepareOrder } from "../src/game/narrative.ts";
import { readUsage } from "./usage.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { Store } from "./store.mjs";
import { advise } from "./advisor.mjs";
import { catalog } from "../src/game/catalog.ts";
import { z } from "zod";
const here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(here, "../dist");
const data =
  process.env.CHRONOS_DATA ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), "Chronos Empires");
fs.mkdirSync(data, { recursive: true });
const db = new Store(path.join(data, "chronos.sqlite"));
const prefs = z.object({
  scale: z.number().min(0.8).max(1.5),
  volume: z.number().min(0).max(1),
  fullscreen: z.boolean(),
  resolution: z.enum([
    "1280×800",
    "1600×900",
    "1920×1080",
    "2560×1440",
    "3840×2160",
  ]),
  difficulty: z.string().max(32),
  modelMode: z.enum(["offline", "local", "cloud"]),
  endpoint: z.string().max(400),
  model: z.string().max(150),
  cap: z.number().min(0).max(1000),
  rate: z.number().min(0).max(10000),
});
const defaults = {
  scale: 1,
  volume: 0,
  fullscreen: false,
  resolution: "1600×900",
  difficulty: "Нормальная",
  modelMode: "offline",
  endpoint: "http://127.0.0.1:11434/v1",
  model: "",
  cap: 0,
  rate: 0,
};
const ticket = randomBytes(32).toString("hex"),
  session = randomBytes(32).toString("hex");
const cookieName = "chronos_" + randomBytes(8).toString("hex");
let used = false,
  origin = "";
const mime = {
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
};
const app = http.createServer(async (req, res) => {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  const json = (v, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(v));
  };
  try {
    if ("http://" + req.headers.host !== origin)
      return json({ error: "Неверный адрес" }, 403);
    const u = new URL(req.url, origin);
    if (
      !used &&
      u.pathname === "/open" &&
      u.searchParams.get("ticket") === ticket
    ) {
      used = true;
      res.writeHead(303, {
        Location: "/",
        "Set-Cookie":
          cookieName + "=" + session + "; HttpOnly; SameSite=Strict; Path=/",
      });
      res.end();
      return;
    }
    if (!req.headers.cookie?.split("; ").includes(cookieName + "=" + session))
      return json({ error: "Запустите игру через Chronos.exe" }, 403);
    if (u.pathname.startsWith("/api/")) {
      if (
        req.method !== "POST" ||
        req.headers.origin !== origin ||
        !req.headers["content-type"]?.startsWith("application/json")
      )
        return json({ error: "Недопустимый запрос" }, 403);
      let size = 0;
      const parts = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 64 * 1024 * 1024) throw Error("Файл больше 64 МБ");
        parts.push(chunk);
      }
      const b = JSON.parse(Buffer.concat(parts).toString("utf8") || "{}");
      switch (u.pathname.slice(5)) {
        case "init":
          return json({
            slots: db.list(),
            prefs: db.pref("settings", defaults),
            mods: db.pref("mods", []),
            usage: readUsage(db),
          });
        case "mods": {
          const mods = z
            .array(
              z.object({
                name: z.string().trim().min(1).max(70),
                kind: z.enum(catalog.filter((d) => d.months).map((d) => d.id)),
              }),
            )
            .max(30)
            .parse(b);
          db.setPref("mods", mods);
          return json(mods);
        }
        case "new-peter":
          return json(db.newPeter(db.pref("settings", defaults).difficulty));
        case "new":
          return json(db.newCampaign(b));
        case "order-preview": {
          const { id, rev, text } = z
            .object({
              id: z.string(),
              rev: z.number().int(),
              text: z.string().trim().min(2).max(800),
            })
            .parse(b);
          const w = db.load(id);
          if (w.rev !== rev)
            throw Error("Кампания обновилась. Повторите разбор.");
          if (w.turn?.status === "running")
            throw Error(
              "Сначала разрешите событие или завершите текущий период.",
            );
          const draft = prepareOrder(w, text);
          if (draft.command.type === "event")
            return json({
              ...draft,
              forecast: "Ответ послов прозвучит после подтверждения.",
            });
          const after = w.journal.length;
          apply(w, draft.command); // In-memory trial of the same command. SQLite is not written.
          return json({
            ...draft,
            forecast: w.journal
              .slice(after)
              .map((e) => e.text)
              .join(" "),
          });
        }
        case "command":
          return json(db.change(b.id, b.rev, b.cmd));
        case "save":
          return json(db.save(b.id, b.slot));
        case "load":
          return json(db.restore(b.id, b.slot));
        case "import":
          return json(db.import(b));
        case "prefs": {
          const p = prefs.parse(b);
          if (p.modelMode !== "offline") {
            const u = new URL(p.endpoint);
            if (u.username || u.password || u.search || u.hash)
              throw Error(
                "Адрес API должен быть без ключей, параметров и учётных данных",
              );
            if (
              (p.modelMode === "cloud" && u.protocol !== "https:") ||
              (p.modelMode === "local" &&
                (!["127.0.0.1", "[::1]", "localhost"].includes(u.hostname) ||
                  !["http:", "https:"].includes(u.protocol)))
            )
              throw Error("Проверьте адрес выбранного режима");
          }
          db.setPref("settings", p);
          return json(p);
        }
        case "advice":
          return json(await advise(db, db.load(b.id), b));
        default:
          return json({ error: "Неизвестное действие" }, 404);
      }
    }
    if (req.method !== "GET") return json({ error: "Неверный метод" }, 405);
    const rel =
      u.pathname === "/"
        ? "index.html"
        : decodeURIComponent(u.pathname.slice(1));
    const target = path.resolve(root, rel);
    if (
      !target.startsWith(root + path.sep) ||
      !fs.existsSync(target) ||
      !fs.statSync(target).isFile()
    )
      return json({ error: "Файл не найден" }, 404);
    res.writeHead(200, {
      "Content-Type": mime[path.extname(target)] || "application/octet-stream",
    });
    fs.createReadStream(target).pipe(res);
  } catch (e) {
    json(
      {
        error:
          e instanceof z.ZodError
            ? "Некорректные данные или несовместимый формат."
            : e.message || "Ошибка операции",
      },
      400,
    );
  }
});
app.listen(0, "127.0.0.1", () => {
  origin = "http://127.0.0.1:" + app.address().port;
  console.log(origin + "/open?ticket=" + ticket);
});
function stop() {
  app.closeAllConnections();
  app.close();
  db.close();
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
if (process.argv.includes("--native")) {
  process.stdin.resume();
  process.stdin.on("end", stop);
}
