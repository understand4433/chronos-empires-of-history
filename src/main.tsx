import { StateCouncil } from "./ui/StateCouncil.tsx";
import { Report, TimeScreen } from "./ui/Chronicle.tsx";
import "./chronicle.css";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  date,
  fmt,
  lands,
  terms,
  realmColor,
  realmTitle,
} from "./game/catalog.ts";
import { metric } from "./game/world.ts";
import { turnView } from "./game/turn.ts";
import type { World, Command, AdvisorRole } from "./game/model.ts";
import { Menu, Settings, Archive, Mods, Encyclopedia } from "./ui/Menu.tsx";
import { Atlas } from "./ui/Atlas.tsx";
import { Management } from "./ui/Management.tsx";
import type { Template } from "./ui/Management.tsx";
import { Story, ReignPanel } from "./ui/Story.tsx";
import { campaignDate, PeterCodex, PeterStory } from "./ui/PeterStory.tsx";
import { eraAt } from "./game/history1705.ts";
import { Governance } from "./ui/Governance.tsx";
import { api, Icon, Modal, Rose, Seal, native } from "./ui/shared.tsx";
import type { Slot, Init, Prefs } from "./ui/shared.tsx";
import "./style.css";
import "./story.css";
import "./peter.css";
const peterNav = [
  ["История", "scroll"],
  ["Атлас", "compass"],
  ["Летопись", "book"],
  ["Кодекс", "book"],
  ["Настройки", "gear"],
];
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
    [section, setSection] = useState("История"),
    [detail, setDetail] = useState("Паспорт державы"),
    [storyFocus, setStoryFocus] = useState(0),
    [storyReport, setStoryReport] = useState(0),
    [showCourt, setShowCourt] = useState(true),
    [counselRole, setCounselRole] = useState<AdvisorRole>("treasury"),
    [counselFocus, setCounselFocus] = useState(0),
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
    setSection("История");
    setTerm(world.campaign === "peter" ? "3" : "12");
    setStoryFocus(0);
    setCounselRole("treasury");
    setCounselFocus(0);
    pick(world.countries[world.opts.player].capital);
    autoBeforeEvent.current = false;
    setAuto(false);
    setNav(false);
  }
  const focusStory = () => {
    setSection("История");
    setStoryFocus((n) => n + 1);
    setNav(false);
  };
  async function openModal(s: string) {
    autoBeforeEvent.current = false;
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
    if (w?.campaign === "peter" && !peterNav.some(([name]) => name === s)) {
      setDetail(s === "Государство" ? "Паспорт державы" : s);
      void openModal("Сведения державы");
      return;
    }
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
  const dismissTurn = () =>
    setModal((active) => (active === "Меню кампании" ? active : ""));
  const run = async (cmd: Command) => {
    if (!w) return false;
    return job(async () => {
      const next = await api<World>("command", { id: w.id, rev: w.rev, cmd });
      setW(next);
      if (cmd.type === "switch") {
        pick(next.countries[next.opts.player].capital);
        open("История");
      }
      if (next.pending) {
        setAuto(false);
        dismissTurn();
        focusStory();
      } else if (cmd.type === "event") {
        dismissTurn();
        if (autoBeforeEvent.current && next.remaining > 0) {
          autoBeforeEvent.current = true;
          setAuto(true);
        }
      }
      if (next.reports.length > w.reports.length) {
        setAuto(false);
        autoBeforeEvent.current = false;
        dismissTurn();
        focusStory();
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
      } else if (cmd.type === "audience" || cmd.type === "order") {
        setMsg("");
      } else if (cmd.type !== "event")
        notify(next.journal.at(-1)?.text || "Решение принято.");
    });
  };
  const startScreen = async (cmd: Command) => {
    setModal("Течение времени");
    setMsg("");
    if (!(await run(cmd))) dismissTurn();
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
        if (!ok) dismissTurn();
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
      if (!w || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (e.repeat) return;
        setAuto(false);
        autoBeforeEvent.current = false;
        setModal((active) =>
          active === "Меню кампании" ? "" : "Меню кампании",
        );
      } else if (!modal && !e.repeat && (e.key === "F5" || e.key === "F9")) {
        e.preventDefault();
        if (e.key === "F5") void save("quick");
        else void loadSlot({ campaign: w.id, slot: "quick" });
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [w, modal]);
  const peter = w?.campaign === "peter";
  useEffect(() => {
    document.body.dataset.campaign = peter ? "peter" : "";
    return () => {
      delete document.body.dataset.campaign;
    };
  }, [peter]);
  const c = w?.countries[w.opts.player],
    m = w && c ? metric(w, c) : null,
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
      {!w || !c || !m || !r ? (
        <Menu
          show={openModal}
          newGame={() =>
            void job(async () => enter(await api<World>("new-peter", {})))
          }
          busy={busy}
          latest={latest}
          load={() => latest && void loadSlot(latest)}
        />
      ) : (
        <main
          className={
            "game story-game" +
            (peter ? " peter-game era-" + eraAt(w.at)?.id : "")
          }
          aria-busy={busy}
        >
          <header className="mast story-mast">
            <div className="brand">
              <Rose size={33} />
              <span>{peter ? c.name : "Chronos"}</span>
            </div>
            <div className="story-status">
              <button
                className="date status-item"
                onClick={() => open("Летопись")}
              >
                <Icon name="clock" />
                <span>
                  <small>Дата</small>
                  <strong>{campaignDate(w)}</strong>
                </span>
              </button>
              <button
                className="ruler-status status-item"
                onClick={() => open("Династия")}
              >
                <Icon name="crown" />
                <span>
                  <small>{realmTitle(c)}</small>
                  <strong>{r.name}</strong>
                </span>
              </button>
              {[
                ["coins", "Казна", fmt(c.cash) + " ₽", "Бюджет"],
                ["people", "Население", fmt(m.pop), "Население"],
                [
                  "scale",
                  "Стабильность",
                  fmt(c.stability) + "/100",
                  "Паспорт державы",
                ],
                ["shield", "Военная мощь", fmt(c.power), "Оборона"],
              ].map(([icon, label, value, destination]) => (
                <button
                  key={label}
                  className="status-item"
                  onClick={() => open(destination)}
                >
                  <Icon name={icon} />
                  <span>
                    <small>{label}</small>
                    <strong>{value}</strong>
                  </span>
                </button>
              ))}
            </div>
            <button
              className="iconbtn campaign-toggle"
              title="Меню кампании"
              aria-label="Меню кампании"
              onClick={() => openModal("Меню кампании")}
            >
              <Icon name="menu" />
            </button>
          </header>
          <div
            className={
              "gamebody story-shell" +
              (!peter && section === "История" && showCourt ? " has-reign" : "")
            }
          >
            {peter ? (
              <nav className="peter-nav" aria-label="Основные разделы">
                {peterNav.map(([name, icon]) => (
                  <button
                    key={name}
                    aria-current={section === name ? "page" : undefined}
                    onClick={() =>
                      name === "Настройки" ? void openModal(name) : open(name)
                    }
                  >
                    <Icon name={icon} size={17} />
                    {name}
                  </button>
                ))}
              </nav>
            ) : (
              <aside
                className={"sidebar story-nav" + (nav ? " expanded" : "")}
                aria-label="Основные разделы"
              >
                <div className="nav-realm">
                  <Seal
                    color={realmColor(c)}
                    symbol={c.insignia?.symbol}
                    pattern={c.insignia?.pattern}
                  />
                  <span>{c.name}</span>
                </div>
                {[
                  ["История", "scroll"],
                  ["Атлас", "compass"],
                  ["Государство", "crown"],
                  ["Летопись", "book"],
                  ["Настройки", "gear"],
                ].map(([name, icon]) => {
                  const current =
                    name === "Государство"
                      ? !["История", "Атлас", "Летопись"].includes(section)
                      : section === name;
                  return (
                    <button
                      key={name}
                      className={"navitem" + (current ? " on" : "")}
                      aria-current={current ? "page" : undefined}
                      onClick={() =>
                        name === "Настройки"
                          ? openModal("Меню кампании")
                          : open(name)
                      }
                    >
                      <Icon name={icon} />
                      {name}
                    </button>
                  );
                })}
                <div className="nav-era">
                  <span></span>Кампания 1400
                </div>
              </aside>
            )}
            <div className="centerpane story-center">
              {section === "История" && peter ? (
                <PeterStory
                  key={w.id + w.opts.player}
                  w={w}
                  run={run}
                  busy={busy}
                  focus={storyFocus}
                  prefs={init.prefs}
                  secret={secret}
                  notify={notify}
                  open={open}
                  report={(index) => {
                    setStoryReport(index);
                    void openModal("Доклад");
                  }}
                />
              ) : section === "Кодекс" && peter ? (
                <PeterCodex w={w} open={open} />
              ) : section === "История" ? (
                <Story
                  key={w.id + w.opts.player}
                  w={w}
                  run={run}
                  busy={busy}
                  focus={storyFocus}
                  advisor={counselRole}
                  selectAdvisor={setCounselRole}
                  counselFocus={counselFocus}
                  prefs={init.prefs}
                  secret={secret}
                  notify={notify}
                  report={(index) => {
                    setStoryReport(index);
                    void openModal("Доклад");
                  }}
                  packages={() => openModal("Государственный совет")}
                  open={open}
                />
              ) : section === "Атлас" ? (
                <Atlas
                  key={w.id + w.opts.player}
                  w={w}
                  selected={selected}
                  pick={pick}
                  open={open}
                />
              ) : section === "Государство" ? (
                <Governance w={w} open={open} />
              ) : (
                <div className="nested-state">
                  {section !== "Летопись" && (
                    <button
                      className="quiet back-state"
                      onClick={() => open("Государство")}
                    >
                      <Icon name="back" size={15} /> К разделам государства
                    </button>
                  )}
                  <Management
                    key={w.id + w.opts.player + section}
                    w={w}
                    section={
                      section === "Паспорт державы" ? "Государство" : section
                    }
                    selected={selected}
                    pick={pick}
                    run={run}
                    open={open}
                    prefs={init.prefs}
                    secret={secret}
                    templates={mods}
                    notify={notify}
                  />
                </div>
              )}
            </div>
            {!peter && section === "История" && showCourt && (
              <ReignPanel
                w={w}
                open={open}
                pending={focusStory}
                collapse={() => setShowCourt(false)}
                consult={(role) => {
                  setCounselRole(role);
                  setCounselFocus((n) => n + 1);
                }}
              />
            )}
          </div>
          <footer className="turnbar story-turnbar">
            {!peter && section === "История" && !showCourt && (
              <button
                className="court-restore iconbtn"
                aria-label="Развернуть двор"
                title="Развернуть двор"
                onClick={() => setShowCourt(true)}
              >
                <Icon name="crown" />
              </button>
            )}
            {!peter && (
              <button
                className="mobile-nav iconbtn"
                aria-label="Разделы державы"
                onClick={() => setNav(!nav)}
              >
                <Icon name="menu" />
              </button>
            )}
            {v && (!peter || canContinue) && (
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
              {!peter &&
                !w.pending &&
                w.at < w.opts.endYear * 12 &&
                lands(w, c.id).length > 0 && (
                  <button
                    className="iconbtn fast-story"
                    aria-label="До события или конца хода"
                    title="До события или конца хода"
                    disabled={
                      busy || (!canContinue && (months < 1 || months > 1200))
                    }
                    onClick={() =>
                      void run(
                        canContinue
                          ? { type: "turn", action: "continue", step: 1200 }
                          : {
                              type: "turn",
                              action: "start",
                              months,
                              step: 1200,
                            },
                      )
                    }
                  >
                    <Icon name="arrow" size={16} />
                  </button>
                )}
              {(!peter || !w.pending) && (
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
                  {terms
                    .filter((n) => !peter || n <= 12)
                    .map((n) => (
                      <option value={n} key={n}>
                        {duration(n)}
                      </option>
                    ))}
                  {!peter && <option value="custom">Свой период</option>}
                </select>
              )}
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
              {!peter && (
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
              )}
              <button
                className="gold next"
                disabled={
                  busy ||
                  (!w.pending && !canContinue && (months < 1 || months > 1200))
                }
                onClick={() =>
                  w.pending
                    ? peter && section === "История"
                      ? document
                          .querySelector(".scene-choices")
                          ?.scrollIntoView({ block: "nearest" })
                      : focusStory()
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
                  ? "К срочному решению"
                  : canContinue
                    ? "Продолжить ход · " + duration(v?.remaining || 0)
                    : w.at >= w.opts.endYear * 12
                      ? "Итоги кампании"
                      : !lands(w, c.id).length
                        ? "Выбрать державу"
                        : peter
                          ? "Продвинуть время"
                          : "Завершить ход"}
                <Icon name="arrow" />
              </button>
            </div>
          </footer>
        </main>
      )}
      {modal === "Сведения державы" && w && (
        <Modal title={detail} close={close} wide>
          <Management
            key={w.id + w.opts.player + detail}
            w={w}
            section={detail === "Паспорт державы" ? "Государство" : detail}
            selected={selected}
            pick={pick}
            run={run}
            open={open}
            prefs={init.prefs}
            secret={secret}
            templates={mods}
            notify={notify}
          />
        </Modal>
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
            r={w.reports[storyReport] ?? w.reports[w.reports.length - 1]}
            council={() => {
              close();
              focusStory();
            }}
          />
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
