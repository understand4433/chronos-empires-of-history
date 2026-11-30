import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { create, createPeter } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
export class Store {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000",
    );
    const version = this.db.prepare("PRAGMA user_version").get().user_version;
    if (version > 1) throw Error("Для этой базы нужна более новая версия игры");
    if (!version)
      this.db.exec(
        `BEGIN; CREATE TABLE slots(campaign TEXT NOT NULL, slot TEXT NOT NULL, stamp INTEGER NOT NULL, payload TEXT NOT NULL, title TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(campaign,slot)); CREATE TABLE prefs(key TEXT PRIMARY KEY,value TEXT NOT NULL); PRAGMA user_version=1; COMMIT;`,
      );
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  put(w, slot) {
    const row = this.db
      .prepare("SELECT * FROM slots WHERE campaign=? AND slot=?")
      .get(w.id, slot);
    const write = this.db.prepare(
      "INSERT OR REPLACE INTO slots(campaign,slot,stamp,payload,title,at) VALUES(?,?,?,?,?,?)",
    );
    if (row && !slot.startsWith("backup-"))
      write.run(
        row.campaign,
        "backup-" + slot,
        row.stamp,
        row.payload,
        row.title,
        row.at,
      );
    write.run(
      w.id,
      slot,
      Date.now(),
      JSON.stringify(w),
      w.countries[w.opts.player].name,
      w.at,
    );
  }
  load(id, slot = "auto") {
    const row = this.db
      .prepare("SELECT payload FROM slots WHERE campaign=? AND slot=?")
      .get(id, slot);
    if (!row) throw Error("Сохранение не найдено");
    return validate(JSON.parse(row.payload));
  }
  list() {
    return this.db
      .prepare(
        "SELECT campaign,slot,stamp,title,at FROM slots ORDER BY stamp DESC,campaign,slot",
      )
      .all();
  }
  newPeter(difficulty) {
    return this.transaction(() => {
      const w = createPeter(randomUUID(), undefined, difficulty);
      this.put(w, "auto");
      return w;
    });
  }
  newCampaign(options) {
    return this.transaction(() => {
      const w = create(options, randomUUID());
      this.put(w, "auto");
      return w;
    });
  }
  change(id, rev, cmd) {
    return this.transaction(() => {
      const w = this.load(id);
      if (w.rev !== rev)
        throw Error("Кампания обновилась. Откройте последнее сохранение.");
      apply(w, cmd);
      validate(w);
      this.put(w, "auto");
      return w;
    });
  }
  save(id, slot) {
    if (!["manual", "quick"].includes(slot)) throw Error("Неверная ячейка");
    return this.transaction(() => {
      const w = this.load(id);
      this.put(w, slot);
      return w;
    });
  }
  restore(id, slot) {
    return this.transaction(() => {
      const w = this.load(id, slot);
      if (slot !== "auto") {
        w.rev = Math.max(w.rev, this.load(id).rev) + 1;
        this.put(w, "auto");
      }
      return w;
    });
  }
  import(raw) {
    return this.transaction(() => {
      const w = validate(raw);
      w.id = randomUUID();
      w.rev = 0;
      this.put(w, "auto");
      return w;
    });
  }
  pref(key, fallback) {
    const row = this.db.prepare("SELECT value FROM prefs WHERE key=?").get(key);
    return row ? JSON.parse(row.value) : fallback;
  }
  setPref(key, value) {
    this.db
      .prepare("INSERT OR REPLACE INTO prefs(key,value) VALUES(?,?)")
      .run(key, JSON.stringify(value));
  }
  close() {
    this.db.close();
  }
}
