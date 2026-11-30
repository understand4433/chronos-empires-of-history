import { useEffect, useRef, useState } from "react";
import type { AdvisorRole, World } from "../game/model.ts";
import { audience, cabinet } from "../game/audience.ts";
import { date, era, fmt } from "../game/catalog.ts";
import type { OrderPlan } from "../game/orders.ts";
import { api, Icon } from "./shared.tsx";
import {
  CourtPortrait,
  PendingScene,
  SceneReceipt,
  DialogueLine,
} from "./NarrativeScene.tsx";
import type { AdvisorAccess } from "./NarrativeScene.tsx";
import type { Run } from "./shared.tsx";
import { Portrait } from "./Portrait.tsx";

function OrderDetails({
  order,
  forecast,
}: {
  order: OrderPlan;
  forecast?: string;
}) {
  return (
    <div className="order-details">
      <h3>{order.title}</h3>
      <div className="order-cost">
        <span>{order.place}</span>
        <strong>{fmt(order.upfront)} ₽ сейчас</strong>
        {order.remaining > 0 && (
          <span>{fmt(order.remaining)} ₽ по ходу работ</span>
        )}
      </div>
      {order.effects.map((value, i) => (
        <p key={i}>{value}</p>
      ))}
      {forecast && <p className="order-forecast">{forecast}</p>}
      {order.risks.map((value, i) => (
        <small key={i}>Риск · {value}</small>
      ))}
      {!!order.requirements.length && (
        <small>Условия · {order.requirements.join(" · ")}</small>
      )}
    </div>
  );
}
function reportMeasures(report: World["reports"][number]) {
  const a = report.opening,
    b = report.closing;
  if (!a || !b) return null;
  const change = (from: number, to: number) =>
    (to > from ? "+" : "") + fmt(to - from, 1);
  return (
    <p className="dispatch-changes">
      Казна {change(a.cash, b.cash)} ₽ · жители {change(a.pop, b.pop)} ·
      стабильность {change(a.stability, b.stability)}
    </p>
  );
}
type Draft = OrderPlan & { forecast: string; rev: number; text: string };
type Props = {
  w: World;
  run: Run;
  busy: boolean;
  focus: number;
  advisor: AdvisorRole;
  selectAdvisor: (role: AdvisorRole) => void;
  counselFocus: number;
  report: (index: number) => void;
  packages: () => void;
  open: (section: string) => void;
} & AdvisorAccess;
export function Story({
  w,
  run,
  busy,
  focus,
  advisor,
  selectAdvisor,
  counselFocus,
  report,
  packages,
  open,
  prefs,
  secret,
  notify,
}: Props) {
  const c = w.countries[w.opts.player],
    r = c.people[c.ruler];
  const [text, setText] = useState(""),
    [draft, setDraft] = useState<Draft | null>(null),
    [error, setError] = useState(""),
    [reading, setReading] = useState(false),
    [limit, setLimit] = useState(7);
  const composer = useRef<HTMLTextAreaElement>(null);
  const latestEvent = useRef<HTMLDivElement>(null);
  const diaryEnd = useRef<HTMLDivElement>(null);
  const draftBox = useRef<HTMLDivElement>(null);
  const discussion = audience(w, advisor);
  const council = useRef<HTMLElement>(null);
  const lastFocus = useRef(counselFocus);
  useEffect(() => {
    if (counselFocus > 0 && counselFocus !== lastFocus.current)
      council.current?.scrollIntoView({ block: "start" });
    lastFocus.current = counselFocus;
  }, [counselFocus]);
  const locked = !!w.pending || busy || w.turn?.status === "running";
  const ownAudiences = (w.audiences ?? []).filter(
    (entry) => entry.actor === c.id,
  );
  const scenes = (w.scenes ?? []).filter((entry) => entry.actor === c.id);
  const count = ownAudiences.length + scenes.length;
  const ordersLocked =
    busy ||
    w.turn?.status === "running" ||
    (!!w.pending && w.pending.kind !== "offer");
  const lastShown = useRef(count);
  useEffect(() => {
    if (w.pending) latestEvent.current?.scrollIntoView({ block: "start" });
    else if (count > lastShown.current || focus > 0)
      diaryEnd.current?.scrollIntoView({ block: "nearest" });
    lastShown.current = count;
  }, [w.pending?.title, w.pending?.stage, count, focus]);
  useEffect(() => {
    if (draft || error) draftBox.current?.scrollIntoView({ block: "nearest" });
  }, [draft, error]);
  const narrated = new Set(
    [...ownAudiences, ...scenes].flatMap((entry) =>
      entry.before === undefined
        ? []
        : Array.from(
            { length: entry.after - entry.before },
            (_, i) => entry.before! + i,
          ),
    ),
  );
  const entries = [
    ...w.journal.flatMap((entry, index) =>
      !narrated.has(index) &&
      (entry.actor === c.id || entry.participants?.includes(c.id))
        ? [
            {
              kind: "journal" as const,
              index: index * 2,
              at: entry.at,
              text: entry.text,
              category: entry.category,
            },
          ]
        : [],
    ),
    ...ownAudiences.map((entry, index) => ({
      kind: "audience" as const,
      index: entry.after * 2 - 1,
      at: entry.at,
      entry,
      key: index,
    })),
    ...scenes.map((entry, key) => ({
      kind: "scene" as const,
      index: entry.after * 2 - 1,
      at: entry.at,
      entry,
      key,
    })),
    ...w.reports.flatMap((entry, key) =>
      entry.actor === c.id
        ? [
            {
              kind: "report" as const,
              index:
                entry.lastEntry === undefined
                  ? Number.MAX_SAFE_INTEGER
                  : entry.lastEntry * 2 - 0.5,
              at: entry.to,
              entry,
              key,
            },
          ]
        : [],
    ),
  ].sort((a, b) => a.at - b.at || a.index - b.index);
  const prior = entries.slice(-limit);
  const request = async () => {
    if (ordersLocked || reading || text.trim().length < 2) return;
    const value = text.trim(),
      rev = w.rev;
    setDraft(null);
    setError("");
    setReading(true);
    try {
      const preview = await api<OrderPlan & { forecast: string }>(
        "order-preview",
        { id: w.id, rev, text: value },
      );
      setDraft({ ...preview, rev, text: value });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  };
  return (
    <section className="court-story" aria-label="История кампании">
      <div className="story-scroll" tabIndex={0}>
        <header className="story-hero">
          <div className="story-hero-content">
            <span className="history-kicker">
              {date(w.at)} <i /> {era(w.at)}
            </span>
            <h1>История державы</h1>
            <p>
              {c.name} <span>·</span> {r.name}
            </p>
            <div className="hero-actions">
              <button
                onClick={() =>
                  document
                    .getElementById("court-council")
                    ?.scrollIntoView({ block: "start", behavior: "smooth" })
                }
              >
                <Icon name="scroll" /> Государственный совет
              </button>
              <button onClick={() => open("Атлас")}>
                <Icon name="compass" /> Открыть атлас
              </button>
            </div>
          </div>
          <span className="hero-monogram" aria-hidden="true">
            C
          </span>
        </header>
        <div className="story-content">
          <div className="history-divider">
            <span>{date(w.at)}</span>
          </div>
          {!!prior.length && (
            <section className="story-entries" aria-label="История решений">
              {entries.length > limit && (
                <button className="quiet" onClick={() => setLimit(limit + 12)}>
                  Более ранние записи ↑
                </button>
              )}
              {prior.map((item) =>
                item.kind === "journal" ? (
                  <article className="history-entry" key={"j" + item.index}>
                    <span className="history-mark">
                      <Icon
                        size={15}
                        name={
                          item.category === "dynasty"
                            ? "crown"
                            : item.category === "diplomacy"
                              ? "flag"
                              : item.category === "territory"
                                ? "compass"
                                : item.category === "economy"
                                  ? "coins"
                                  : "scroll"
                        }
                      />
                    </span>
                    <div>
                      <small>
                        {date(item.at)} ·{" "}
                        {item.category === "dynasty"
                          ? "Династия"
                          : item.category === "diplomacy"
                            ? "Дипломатия"
                            : item.category === "territory"
                              ? "Изменение границ"
                              : item.category === "economy"
                                ? "Казначейство"
                                : "Государственная летопись"}
                      </small>
                      <p>{item.text}</p>
                    </div>
                  </article>
                ) : item.kind === "scene" ? (
                  <SceneReceipt key={"s" + item.key} entry={item.entry} />
                ) : item.kind === "report" ? (
                  <article className="story-dispatch" key={"r" + item.key}>
                    <Icon name="book" />
                    <div>
                      <small>{date(item.at)} · Государственный архив</small>
                      <h3>Доклад за завершённый период</h3>
                      <p>
                        {item.entry.lines.find(
                          ([title]) => title === "Главные события периода",
                        )?.[1] ??
                          date(item.entry.from) + " — " + date(item.entry.to)}
                      </p>
                      {reportMeasures(item.entry)}
                    </div>
                    <button onClick={() => report(item.key)}>
                      Читать доклад <Icon name="arrow" size={14} />
                    </button>
                  </article>
                ) : (
                  <article
                    className="history-entry spoken-entry"
                    key={"a" + item.key}
                  >
                    {item.entry.role ? (
                      <CourtPortrait
                        index={cabinet[item.entry.role].portrait}
                      />
                    ) : (
                      <span className="history-mark">
                        <Icon name="quill" size={16} />
                      </span>
                    )}
                    <div>
                      <small>
                        {date(item.at)} ·{" "}
                        {item.entry.speaker ??
                          (item.entry.role
                            ? cabinet[item.entry.role].name
                            : "Распоряжение государя")}
                      </small>
                      <strong>{item.entry.input}</strong>
                      <p>{item.entry.counsel}</p>
                      {item.entry.opposition && (
                        <DialogueLine line={item.entry.opposition} />
                      )}
                      <p className={item.entry.accepted ? "order-result" : ""}>
                        {item.entry.result}
                      </p>
                    </div>
                  </article>
                ),
              )}
            </section>
          )}
          <div ref={latestEvent}>
            {w.pending && (
              <PendingScene
                w={w}
                run={run}
                busy={busy}
                prefs={prefs}
                secret={secret}
                notify={notify}
              />
            )}
          </div>
          <div ref={diaryEnd} />
          <section className="story-scene" id="court-council" ref={council}>
            <div className="council-title">
              <div>
                <small>ДВОР</small>
                <h2>Государственный совет</h2>
              </div>
              <button className="quiet" onClick={packages}>
                Пакет указов <Icon name="arrow" size={15} />
              </button>
            </div>
            <div className="counsel-tabs" aria-label="Советники">
              {(
                Object.entries(cabinet) as [
                  AdvisorRole,
                  (typeof cabinet)[AdvisorRole],
                ][]
              ).map(([key, person]) => (
                <button
                  key={key}
                  className={advisor === key ? "on" : ""}
                  aria-pressed={advisor === key}
                  onClick={() => selectAdvisor(key)}
                >
                  <CourtPortrait index={person.portrait} />
                  <span>{person.office}</span>
                </button>
              ))}
            </div>
            <div className="scene-person">
              <CourtPortrait index={discussion.portrait} />
              <div>
                <small>
                  {discussion.office} · Доверие {discussion.trust}/100
                </small>
                <h3>{discussion.name}</h3>
              </div>
            </div>
            <div className="scene-copy">
              <p>{discussion.speech}</p>
              {discussion.opposition && (
                <blockquote className="council-reply">
                  <DialogueLine line={discussion.opposition} />
                </blockquote>
              )}
              <small className="scene-actors">
                {discussion.temperament}. {discussion.position}.{" "}
                {discussion.interest}
                {discussion.opponent &&
                  " Споры на совете: " + discussion.opponent + "."}
              </small>
              {discussion.order ? (
                <OrderDetails order={discussion.order} />
              ) : (
                <p className="scene-actors">{discussion.blocked}</p>
              )}
              <div className="scene-choices">
                {discussion.order && (
                  <button
                    type="button"
                    className="gold"
                    disabled={locked}
                    onClick={() =>
                      void run({
                        type: "audience",
                        role: advisor,
                        accept: true,
                      })
                    }
                  >
                    Утвердить предложение
                  </button>
                )}
                <button
                  type="button"
                  disabled={locked}
                  onClick={() =>
                    void run({
                      type: "audience",
                      role: advisor,
                      accept: false,
                    })
                  }
                >
                  Оставить политику
                </button>
              </div>
            </div>
          </section>
          {(draft || error) && (
            <div
              ref={draftBox}
              className="story-scene order-scene"
              aria-live="polite"
            >
              <small>
                {draft ? "ПРОЕКТ К ПОДПИСИ" : "РАЗБОР РАСПОРЯЖЕНИЯ"}
              </small>
              {draft && (
                <>
                  <p className="player-order">{draft.text}</p>
                  <OrderDetails order={draft} forecast={draft.forecast} />
                  {draft.rev !== w.rev && (
                    <p role="status">
                      Обстановка изменилась. Выполните новый разбор.
                    </p>
                  )}
                  <div className="scene-choices">
                    <button
                      className="gold"
                      disabled={
                        ordersLocked ||
                        draft.rev !== w.rev ||
                        draft.text !== text.trim()
                      }
                      onClick={async () => {
                        if (await run({ type: "order", text: draft.text })) {
                          setDraft(null);
                          setText("");
                        }
                      }}
                    >
                      <Icon name="quill" /> Подписать распоряжение
                    </button>
                    <button
                      onClick={() => {
                        setDraft(null);
                        composer.current?.focus();
                      }}
                    >
                      Вернуться к тексту
                    </button>
                  </div>
                </>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
          )}
        </div>
      </div>
      <form
        className="order-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void request();
        }}
      >
        <label htmlFor="court-order">
          <Icon name="quill" size={17} /> Распоряжение государя
        </label>
        <div>
          <textarea
            ref={composer}
            id="court-order"
            placeholder="Например, начать переговоры с Тверью"
            rows={1}
            value={text}
            maxLength={800}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void request();
              }
            }}
          />
          <button
            type="submit"
            aria-label="Разобрать распоряжение"
            disabled={reading || ordersLocked || text.trim().length < 2}
          >
            {reading ? "Совет разбирает…" : "Разобрать"}{" "}
            <Icon name="arrow" size={15} />
          </button>
        </div>
        <small>
          {w.pending?.kind === "offer"
            ? "Можно запросить встречные условия или передать вопрос совету."
            : w.pending
              ? "Сначала ответьте на срочное событие."
              : w.turn?.status === "running"
                ? "Завершите или продолжите текущий период."
                : "Указ вступает в силу после подписи."}
        </small>
      </form>
    </section>
  );
}
export function ReignPanel({
  w,
  open,
  pending,
  consult,
  collapse,
}: {
  w: World;
  open: (s: string) => void;
  pending: () => void;
  consult: (role: AdvisorRole) => void;
  collapse: () => void;
}) {
  const c = w.countries[w.opts.player],
    r = c.people[c.ruler],
    next = w.turn?.target;
  return (
    <aside className="reign-panel" aria-label="Состояние двора">
      <div className="reign-label">
        <Icon name="crown" /> <span>ДЕЙСТВУЮЩИЙ ДВОР</span>
        <button
          className="iconbtn quiet"
          aria-label="Свернуть двор"
          onClick={collapse}
        >
          <Icon name="arrow" size={16} />
        </button>
      </div>
      <button className="reign-ruler" onClick={() => open("Династия")}>
        <Portrait seed={c.ruler} />
        <span>
          <strong>{r.name}</strong>
          <small>{r.house}</small>
        </span>
        <Icon name="arrow" size={15} />
      </button>
      <dl>
        <div>
          <dt>Столица</dt>
          <dd>{w.provinces[c.capital].city}</dd>
        </div>
        <div>
          <dt>Устройство</dt>
          <dd>{c.form}</dd>
        </div>
        <div>
          <dt>Преемник</dt>
          <dd>{c.heir === null ? "Не назначен" : c.people[c.heir].name}</dd>
        </div>
      </dl>
      {w.pending && (
        <button className="urgent-action" onClick={pending}>
          <Icon name="flag" />
          {w.pending.title}
        </button>
      )}
      <section className="reign-counsel">
        <h3>Советники</h3>
        {(Object.keys(cabinet) as AdvisorRole[]).map((role) => (
          <button key={role} className="quiet" onClick={() => consult(role)}>
            <CourtPortrait index={cabinet[role].portrait} />
            <span>{cabinet[role].office}</span>
          </button>
        ))}
      </section>
      <div className="reign-projects">
        <div>
          <Icon name="build" />
          <h3>В работе</h3>
          <small>{c.projects.length}</small>
        </div>
        {c.projects.slice(0, 3).map((p, i) => (
          <button
            className="proj-mini"
            key={i}
            onClick={() => open("Национальные проекты")}
          >
            <span>{p.name}</span>
            <progress value={p.done} max={p.months} />
          </button>
        ))}
        {!c.projects.length && <p>Действующих проектов нет.</p>}
      </div>
      {next && w.remaining > 0 && (
        <div className="reign-time">
          <small>Цель периода</small>
          <strong>{date(next)}</strong>
        </div>
      )}
    </aside>
  );
}
