import { StateCouncil } from "./ui/StateCouncil.tsx";
import { Report, TimeScreen } from "./ui/Chronicle.tsx";
import { eventBrief } from "./game/eventBrief.ts";
import "./chronicle.css";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { date, defs, fmt, lands, terms } from "./game/catalog.ts";
import { metric, plan } from "./game/world.ts";
import { eventChoices } from "./game/politics.ts";
import { ageAt, turnView } from "./game/turn.ts";
import type { World, Command } from "./game/model.ts";
import {
  Menu,
  Setup,
  Settings,
  Archive,
  Mods,
  Encyclopedia,
  Scenario,
} from "./ui/Menu.tsx";
import { Counsel } from "./ui/Counsel.tsx";
import { Atlas } from "./ui/Atlas.tsx";
import { Management } from "./ui/Management.tsx";
import type { Template } from "./ui/Management.tsx";
import { Portrait } from "./ui/Portrait.tsx";
import {
  api,
  Icon,
  Modal,
  Rose,
  Seal,
  native,
  sectionGroups,
  navIcons,
  Pair,
} from "./ui/shared.tsx";
import type { Slot, Init, Prefs } from "./ui/shared.tsx";
import "./style.css";
const duration = (n: number): string =>
  n > 12 && n % 12 !== 0
    ? duration(n - (n % 12)) + " " + duration(n % 12)
    : n === 1
      ? "1 месяц"
      : n < 12
        ? n + " мес."
        : n === 12
          ? "1 год"
          : n <= 48
            ? n / 12 + " года"
            : n / 12 + " лет";
function useMusic(volume: number) {
  useEffect(() => {
    if (!volume) return;
    const ctx = new AudioContext();
    let i = 0;
    const notes = [
      196, 293.66, 349.23, 293.66, 220, 329.63, 392, 329.63, 174.61, 261.63,
      349.23, 261.63, 196, 293.66, 392, 293.66,
    ];
    const play = () => {
      if (ctx.state !== "running") return;
      const t = ctx.currentTime,
        o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = notes[i++ % notes.length];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume * 0.042, t + 0.024);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(t + 1.6);
    };
    const resume = () => void ctx.resume();
    window.addEventListener("pointerdown", resume);
    void ctx.resume();
    const id = setInterval(play, 590);
    return () => {
      window.removeEventListener("pointerdown", resume);
      clearInterval(id);
      void ctx.close();
    };
  }, [volume]);
}
function App() {
  const [init, setInit] = useState<Init | null>(null),
    [fatal, setFatal] = useState(""),
    [w, setW] = useState<World | null>(null),
    [modal, setModal] = useState(""),
    [section, setSection] = useState("Атлас"),
    [selected, pick] = useState("nov0"),
    [secret, setSecret] = useState(""),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [auto, setAuto] = useState(false),
    [term, setTerm] = useState("12"),
    [custom, setCustom] = useState(18),
    [mods, setMods] = useState<Template[]>([]),
    [nav, setNav] = useState(false);
  const inFlight = useRef(false),
    autoBeforeEvent = useRef(false),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((s: string) => {
    setMsg(s);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMsg(""), 6800);
  }, []);
  const refresh = async () => {
    const d = await api<Init & { mods?: Template[] }>("init");
    setInit(d);
    setMods(d.mods || []);
    return d;
  };
  useEffect(() => {
    refresh()
      .then((d) => native("settings", d.prefs))
      .catch((e) => setFatal(e.message));
  }, []);
  useEffect(() => {
    if (init)
      document.documentElement.style.setProperty(
        "--scale",
        String(init.prefs.scale),
      );
  }, [init?.prefs.scale]);
  useMusic(init?.prefs.volume || 0);
  const job = async (fn: () => Promise<void>) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      await fn();
      return true;
    } catch (e) {
      notify((e as Error).message);
      setAuto(false);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  function enter(world: World) {
    setMsg("");
    setW(world);
    setModal("");
    setSection("Атлас");
    pick(world.countries[world.opts.player].capital);
    autoBeforeEvent.current = false;
    setAuto(false);
    setNav(false);
  }
  async function openModal(s: string) {
    setAuto(false);
    setModal(s);
    if (["Загрузить сохранение", "Настройки"].includes(s))
      try {
        await refresh();
      } catch (e) {
        notify((e as Error).message);
      }
  }
  function open(s: string) {
    setSection(s);
    setNav(false);
  }
  async function loadSlot(s: Pick<Slot, "campaign" | "slot">) {
    await job(async () =>
      enter(await api<World>("load", { id: s.campaign, slot: s.slot })),
    );
  }
  async function save(slot: string) {
    if (!w) return;
    await job(async () => {
      await api("save", { id: w.id, slot });
      await refresh();
      notify(
        slot === "quick"
          ? "Быстрое сохранение записано."
          : "Ручное сохранение записано.",
      );
    });
  }
  const run = async (cmd: Command) => {
    if (!w) return false;
    return job(async () => {
      const next = await api<World>("command", { id: w.id, rev: w.rev, cmd });
      setW(next);
      if (cmd.type === "switch") {
        pick(next.countries[next.opts.player].capital);
        open("Атлас");
      }
      if (next.pending) {
        if (cmd.type === "turn") autoBeforeEvent.current = auto;
        setAuto(false);
        setModal("Совет");
      } else if (cmd.type === "event") {
        setModal("");
        if (autoBeforeEvent.current && next.remaining > 0) {
          autoBeforeEvent.current = true;
          setAuto(true);
        }
      }
      if (next.reports.length > w.reports.length) {
        setAuto(false);
        autoBeforeEvent.current = false;
        setModal("Доклад");
        setMsg("");
        return;
      }
      if (cmd.type === "turn") {
        const view = turnView(next);
        if (view?.status === "running") {
          setMsg("");
          return;
        }
        if (next.pending && view) {
          setMsg("");
        } else if (next.at >= next.opts.endYear * 12) {
          setAuto(false);
          notify("Достигнут конечный год кампании. Доступно продление.");
        } else if (view?.status === "cancelled") {
          notify("Период отменён · " + date(next.at) + ".");
        } else if (view?.status === "paused") {
          notify(
            "Ход приостановлен · " +
              date(next.at) +
              ". Осталось " +
              duration(view.remaining) +
              ".",
          );
        } else if (view?.reason === "player") {
          notify(
            "Период завершён досрочно · " +
              date(next.at) +
              ". Прошло " +
              duration(view.elapsed) +
              ".",
          );
        } else
          notify(
            "Ход завершён · " +
              date(next.at) +
              (view ? ". Прошло " + duration(view.elapsed) : "") +
              ". Доклад сохранён в летописи.",
          );
      } else if (cmd.type !== "event")
        notify(next.journal.at(-1)?.text || "Решение принято.");
    });
  };
  const startScreen = async (cmd: Command) => {
    setModal("Течение времени");
    setMsg("");
    if (!(await run(cmd))) setModal("");
  };
  useEffect(() => {
    if (
      !w ||
      modal !== "Течение времени" ||
      busy ||
      w.pending ||
      w.turn?.status !== "running"
    )
      return;
    const timer = setTimeout(() => {
      void run({
        type: "turn",
        action: "continue",
        step: Math.max(3, Math.ceil((w.turn!.target - w.turn!.start) / 40)),
      }).then((ok) => {
        if (!ok) setModal("");
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [w, modal, busy]);
  const months = term === "custom" ? custom : Number(term);
  useEffect(() => {
    if (!w || !auto || modal || busy || w.pending) return;
    const id = setTimeout(() => {
      if (
        w.turn &&
        ["paused", "running"].includes(w.turn.status) &&
        w.remaining > 0
      )
        void startScreen({
          type: "turn",
          action: "continue",
          auto: true,
          step: 1,
        });
      else
        void startScreen({
          type: "turn",
          months,
          action: "start",
          auto: true,
          step: 1,
        });
    }, 2000);
    return () => clearTimeout(id);
  }, [auto, w, busy, modal, months]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!w || modal || e.repeat) return;
      if (e.key === "F5" || e.key === "F9") {
        e.preventDefault();
        if (e.key === "F5") void save("quick");
        else void loadSlot({ campaign: w.id, slot: "quick" });
      } else if (e.key === "Escape") {
        setAuto(false);
        setModal("Меню кампании");
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [w, modal]);
  const c = w?.countries[w.opts.player],
    m = w && c ? metric(w, c) : null,
    b = w && c ? plan(w, c) : null,
    r = c?.people[c.ruler],
    v = w ? turnView(w) : null,
    canContinue =
      !!w &&
      !!v &&
      ["running", "paused"].includes(v.status) &&
      v.remaining > 0 &&
      !w.pending,
    latest = init?.slots.find((s) => s.slot === "auto");
  const close = () => setModal("");
  const current = async (p: Prefs) => {
    await job(async () => {
      const next = await api<Prefs>("prefs", p);
      setInit((i) => (i ? { ...i, prefs: next } : i));
      native("settings", next);
      close();
      notify("Настройки сохранены.");
    });
  };
  const showToast = msg && (
    <div className="toast" role="status">
      <Icon name="quill" />
      <span>{msg}</span>
      <button aria-label="Скрыть уведомление" onClick={() => setMsg("")}>
        <Icon name="close" size={15} />
      </button>
    </div>
  );
  // Modal dialogs have their own top layer; render feedback inside the active one as well.
  useEffect(() => {
    if (!msg || !modal) return;
    const d = document.querySelector("dialog[open]");
    if (!d) return;
    const out = document.createElement("div");
    out.className = "dialog-message";
    out.setAttribute("role", "status");
    out.textContent = msg;
    d.append(out);
    return () => out.remove();
  }, [msg, modal]);
  if (!init)
    return (
      <main className="boot">
        <Rose size={74} />
        <h1>Chronos</h1>
        <p>{fatal || "Открывается государственный архив…"}</p>
        {fatal && <button onClick={() => location.reload()}>Повторить</button>}
      </main>
    );
  return (
    <>
      {!w || !c || !m || !b || !r ? (
        <Menu
          show={openModal}
          latest={latest}
          load={() => latest && void loadSlot(latest)}
        />
      ) : (
        <main className="game" aria-busy={busy}>
          <header className="mast">
            <div className="brand">
              <Rose size={38} />
              <span>Chronos</span>
            </div>
            <div className="realm">
              <Seal
                color={c.insignia?.color || defs[c.id].color}
                symbol={c.insignia?.symbol}
                pattern={c.insignia?.pattern}
              />
              <div>
                <small>ДЕРЖАВА</small>
                <strong>{c.name}</strong>
              </div>
            </div>
            <div className="ribbon">
              {[
                ["coins", "Казна", fmt(c.cash) + " ₽"],
                ["scale", "Долг", fmt(c.debt) + " ₽"],
                ["people", "Население", fmt(m.pop)],
                ["crown", "Стабильность", fmt(c.stability) + "/100"],
                ["flag", "Авторитет", fmt(c.authority)],
                ["shield", "Мощь", fmt(c.power)],
              ].map(([ic, k, v]) => (
                <div key={k}>
                  <Icon name={ic} />
                  <span>
                    <small>{k}</small>
                    <b>{v}</b>
                  </span>
                </div>
              ))}
            </div>
            <button
              className="iconbtn"
              title="Меню кампании"
              aria-label="Меню кампании"
              onClick={() => openModal("Меню кампании")}
            >
              <Icon name="menu" />
            </button>
          </header>
          <div className="gamebody">
            <aside className={"sidebar " + (nav ? "expanded" : "")}>
              <button
                className={
                  "navitem atlas-nav " + (section === "Атлас" ? "on" : "")
                }
                onClick={() => open("Атлас")}
              >
                <Icon name="compass" />
                Атлас Европы
              </button>
              <div className="navscroll">
                {sectionGroups.map(([group, ...items]) => (
                  <div key={group}>
                    <small>{group}</small>
                    {items.map((name) => (
                      <button
                        className={"navitem " + (section === name ? "on" : "")}
                        key={name}
                        onClick={() => open(name)}
                      >
                        <Icon name={navIcons[name]} size={16} />
                        {name}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </aside>
            <div className="centerpane">
              {section === "Атлас" ? (
                <Atlas
                  key={w.id + w.opts.player}
                  w={w}
                  selected={selected}
                  pick={pick}
                  open={open}
                />
              ) : (
                <Management
                  key={w.id + w.opts.player + section}
                  w={w}
                  section={section}
                  selected={selected}
                  pick={pick}
                  run={run}
                  open={open}
                  prefs={init.prefs}
                  secret={secret}
                  templates={mods}
                  notify={notify}
                />
              )}
            </div>
            <aside className="council">
              <div className="council-head">
                <small>ПАЛАТА СОВЕТА</small>
                <h2>Государев двор</h2>
              </div>
              <button className="ruler" onClick={() => open("Династия")}>
                <Portrait seed={c.ruler} />
                <div>
                  <small>
                    {c.insignia?.title ||
                      (c.form.includes("еспублика")
                        ? "Посадник"
                        : defs[c.id].title.replace("Игровой ", ""))}
                  </small>
                  <strong>{r.name}</strong>
                  <em>{r.house}</em>
                  <small>
                    {ageAt(w, r)} лет · здоровье {fmt(r.health)}%
                  </small>
                </div>
              </button>
              <Pair
                name="Управление / дипломатия"
                value={fmt(r.skill) + " / " + fmt(r.diplomacy)}
              />
              <Pair
                name="Преемник в семье"
                value={c.heir === null ? "Не определён" : c.people[c.heir].name}
              />
              <div className="council-section">
                <h3>
                  <Icon name="scroll" />
                  Повестка совета
                </h3>
                {w.pending ? (
                  <button
                    className="issue urgent"
                    onClick={() => openModal("Совет")}
                  >
                    <strong>{w.pending.title}</strong>
                    <small>Требуется решение</small>
                  </button>
                ) : (
                  <button
                    className="issue"
                    onClick={() => openModal("Государственный совет")}
                  >
                    <strong>Государственный совет</strong>
                    <small>
                      Бюджет, развитие и строительство <span>→</span>
                    </small>
                  </button>
                )}
                <button className="issue" onClick={() => open("Бюджет")}>
                  <strong>Государственная роспись</strong>
                  <small>
                    Годовой баланс{" "}
                    <b className={b.income >= b.expense ? "positive" : "warn"}>
                      {b.income >= b.expense ? "+" : ""}
                      {fmt(b.income - b.expense)} ₽
                    </b>
                  </small>
                </button>
              </div>
              <div className="council-section">
                <h3>
                  <Icon name="build" />
                  Проекты <i>{c.projects.length}</i>
                </h3>
                {c.projects.slice(0, 3).map((t, i) => (
                  <button
                    className="proj-mini"
                    key={i}
                    onClick={() => open("Национальные проекты")}
                  >
                    <span>{t.name}</span>
                    <progress value={t.done} max={t.months} />
                  </button>
                ))}
                {!c.projects.length && (
                  <button
                    className="plain"
                    onClick={() => open("Национальные проекты")}
                  >
                    Учредить первый проект →
                  </button>
                )}
              </div>
              <div className="council-section last">
                <h3>
                  <Icon name="book" />
                  Последняя запись
                </h3>
                <small>{date(w.journal.at(-1)?.at || w.at)}</small>
                <p>{w.journal.at(-1)?.text}</p>
                <button className="plain" onClick={() => open("Летопись")}>
                  Открыть летопись →
                </button>
              </div>
            </aside>
          </div>
          <footer className="turnbar">
            <button
              className="mobile-nav iconbtn"
              aria-label="Разделы державы"
              onClick={() => setNav(!nav)}
            >
              <Icon name="menu" />
            </button>
            <div className="date">
              <Icon name="clock" />
              <span>
                <small>ИГРОВАЯ ДАТА</small>
                <strong>{date(w.at)}</strong>
              </span>
            </div>
            <div className="budgetmini">
              <small>ГОДОВЫЕ ДОХОДЫ / РАСХОДЫ</small>
              <b>
                <span className="positive">+{fmt(b.income)}</span> / −
                {fmt(b.expense)} ₽
              </b>
            </div>
            <button
              className="iconbtn"
              title="Указы"
              aria-label="Указы"
              onClick={() => open("Государственные указы")}
            >
              <Icon name="quill" />
            </button>
            <button
              className="iconbtn"
              title="Доклады"
              aria-label="Доклады"
              onClick={() => open("Летопись")}
            >
              <Icon name="book" />
            </button>
            {v && (
              <div className="turn-progress" role="status">
                <div className="turn-progress-head">
                  <small>ПЕРИОД ХОДА</small>
                  <span>
                    {date(v.start)} → {date(v.target)}
                  </span>
                  <b>{v.percent}%</b>
                </div>
                <progress value={v.percent} max={100} />
                <div className="turn-progress-meta">
                  <span>Прошло: {duration(v.elapsed)}</span>
                  <span>Осталось: {duration(v.remaining)}</span>
                  <span>
                    {v.status === "running" && modal !== "Течение времени"
                      ? "На паузе · можно продолжить"
                      : v.statusText + " · " + v.reasonText}
                  </span>
                </div>
                {["running", "paused"].includes(v.status) && !w.pending && (
                  <div className="turn-progress-actions">
                    <button
                      onClick={() =>
                        startScreen({
                          type: "turn",
                          action: "continue",
                          auto,
                          step: 1,
                        })
                      }
                    >
                      Продолжить период
                    </button>
                    <button
                      onClick={() => run({ type: "turn", action: "finish" })}
                    >
                      Завершить досрочно
                    </button>
                  </div>
                )}
              </div>
            )}
            <div className="time-controls">
              <select
                aria-label="Длительность хода"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                disabled={canContinue}
                title={
                  canContinue
                    ? "Сначала продолжите или завершите текущий период"
                    : undefined
                }
              >
                {terms.map((n) => (
                  <option value={n} key={n}>
                    {duration(n)}
                  </option>
                ))}
                <option value="custom">Свой период</option>
              </select>
              {term === "custom" && (
                <input
                  aria-label="Число месяцев"
                  type="number"
                  min="1"
                  max="1200"
                  value={custom || ""}
                  onChange={(e) => setCustom(+e.target.value)}
                  disabled={canContinue}
                />
              )}
              <button
                className={"iconbtn " + (auto ? "on" : "")}
                aria-label={auto ? "Пауза" : "Автоход"}
                title={auto ? "Пауза" : "Автоход каждые 2 секунды"}
                disabled={!!w.pending || months < 1 || months > 1200}
                onClick={() => {
                  const next = !auto;
                  setAuto(next);
                  autoBeforeEvent.current = next;
                }}
              >
                <Icon name={auto ? "pause" : "play"} size={15} />
              </button>
              <button
                className="gold next"
                disabled={
                  busy ||
                  (!w.pending && !canContinue && (months < 1 || months > 1200))
                }
                onClick={() =>
                  w.pending
                    ? openModal("Совет")
                    : canContinue
                      ? startScreen({
                          type: "turn",
                          action: "continue",
                          auto,
                          step: 1,
                        })
                      : w.at >= w.opts.endYear * 12 || !lands(w, c.id).length
                        ? open("Государство")
                        : startScreen({
                            type: "turn",
                            step: 1,
                            months,
                            action: "start",
                            auto,
                          })
                }
              >
                {w.pending
                  ? "Созвать совет"
                  : canContinue
                    ? "Продолжить ход · " + duration(v?.remaining || 0)
                    : w.at >= w.opts.endYear * 12
                      ? "Итоги кампании"
                      : !lands(w, c.id).length
                        ? "Выбрать державу"
                        : "Завершить ход"}
                <Icon name="arrow" />
              </button>
            </div>
          </footer>
        </main>
      )}
      {["Новая кампания", "Песочница"].includes(modal) && (
        <Setup
          sandbox={modal === "Песочница"}
          initialDifficulty={init.prefs.difficulty}
          close={close}
          busy={busy}
          create={(o) =>
            job(async () => {
              enter(await api<World>("new", o));
              setModal("Государственный совет");
            })
          }
        />
      )}
      {modal === "Исторические сценарии" && (
        <Scenario start={() => setModal("Новая кампания")} close={close} />
      )}
      {modal === "Настройки" && (
        <Settings
          initial={init.prefs}
          usage={init.usage}
          secret={secret}
          setSecret={setSecret}
          save={current}
          close={close}
        />
      )}
      {modal === "Энциклопедия" && <Encyclopedia close={close} />}
      {modal === "Модификации" && (
        <Mods
          mods={mods}
          close={close}
          save={(arr) =>
            job(async () => {
              setMods(await api<Template[]>("mods", arr));
            })
          }
        />
      )}
      {modal === "Загрузить сохранение" && (
        <Archive
          slots={init.slots}
          w={w}
          close={close}
          load={loadSlot}
          save={save}
          importFile={(f) =>
            job(async () => {
              if (f.size > 64 * 1024 * 1024)
                throw Error("Файл превышает 64 МБ");
              enter(await api<World>("import", JSON.parse(await f.text())));
              notify("Кампания импортирована в отдельную ячейку.");
            })
          }
        />
      )}
      {modal === "Меню кампании" && w && (
        <Modal title="Меню кампании" close={close}>
          <div className="pausemenu">
            <button className="gold" onClick={close}>
              Вернуться в игру
            </button>
            <button onClick={() => save("quick")}>
              Быстрое сохранение · F5
            </button>
            <button onClick={() => loadSlot({ campaign: w.id, slot: "quick" })}>
              Быстрая загрузка · F9
            </button>
            {[
              "Загрузить сохранение",
              "Настройки",
              "Энциклопедия",
              "Модификации",
            ].map((t) => (
              <button key={t} onClick={() => openModal(t)}>
                {t === "Загрузить сохранение"
                  ? "Архив · сохранение и загрузка"
                  : t}
              </button>
            ))}
            <button
              onClick={() =>
                job(async () => {
                  await refresh();
                  setW(null);
                  close();
                })
              }
            >
              В главное меню
            </button>
            <button onClick={() => setModal("Выход")}>Выход</button>
          </div>
        </Modal>
      )}
      {modal === "Течение времени" && w?.turn && (
        <Modal
          title="Течение времени"
          wide
          close={() => {
            setAuto(false);
            close();
          }}
        >
          <TimeScreen
            w={w}
            pause={() => {
              setAuto(false);
              close();
            }}
            skip={() => {
              void run({ type: "turn", action: "continue", step: 1200 });
            }}
          />
        </Modal>
      )}
      {modal === "Государственный совет" && w && (
        <Modal title="Государственный совет" wide close={close}>
          <StateCouncil w={w} run={run} done={close} />
        </Modal>
      )}
      {modal === "Доклад" && w && w.reports.length > 0 && (
        <Modal title="Государственный доклад" wide close={close}>
          <Report
            w={w}
            r={w.reports[w.reports.length - 1]}
            council={() => openModal("Государственный совет")}
          />
        </Modal>
      )}
      {modal === "Совет" && w?.pending && (
        <Modal title={w.pending.title} wide close={close}>
          <div className="chron event-folio">
            <header className="folio">
              <small>Историческое событие · {date(w.at)}</small>
              <h3>{eventBrief(w).actors}</h3>
              <p>{w.pending.body}</p>
            </header>
            {v && (
              <p className="turn-summary">
                {date(v.start)} → {date(v.target)} · Ход приостановлен. Прошло{" "}
                {duration(v.elapsed)}, осталось {duration(v.remaining)}.
              </p>
            )}
            <blockquote>
              <strong>Мнение советника</strong>
              <p>{eventBrief(w).advice}</p>
            </blockquote>
            <Counsel
              w={w}
              task="event"
              prefs={init.prefs}
              secret={secret}
              run={run}
              notify={notify}
            />
            <div className="actions">
              {eventChoices(w.pending.kind).map((s, i) => (
                <button
                  disabled={
                    busy ||
                    (i === 0 &&
                      w.countries[w.opts.player].cash < eventBrief(w).cost)
                  }
                  className={i === 0 ? "gold" : ""}
                  key={s}
                  onClick={() => run({ type: "event", choice: i as 0 | 1 })}
                >
                  <strong>{s}</strong>
                  <small>{eventBrief(w).effects[i]}</small>
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
      {modal === "Выход" && (
        <Modal title="Закрыть Chronos?" close={close}>
          <p>
            {w
              ? "Кампания сохранена после последнего решения."
              : "Государственный архив будет доступен при следующем запуске."}
          </p>
          <div className="actions">
            <button onClick={close}>Вернуться</button>
            <button
              className="gold"
              onClick={() => {
                if (!native("exit")) {
                  window.close();
                  close();
                }
              }}
            >
              Закрыть игру
            </button>
          </div>
        </Modal>
      )}
      {!modal && showToast}
    </>
  );
}
class Boundary extends React.Component<
  { children: React.ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="boot">
        <h1>Chronos</h1>
        <p>Ошибка отображения. Последнее сохранение находится в архиве.</p>
        <button onClick={() => location.reload()}>Открыть главное меню</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
