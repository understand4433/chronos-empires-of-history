import { useState } from "react";
import { date, realmShort, era, fmt } from "../game/catalog.ts";
import type { Metric, World } from "../game/model.ts";
import { turnView } from "../game/turn.ts";
import { Graph } from "./Graph.tsx";
import { Icon } from "./shared.tsx";

function Timeline({
  w,
  entries,
  actor,
}: {
  w: World;
  entries: World["journal"];
  actor: string;
}) {
  const [tab, setTab] = useState("Держава"),
    [limit, setLimit] = useState(12);
  const filtered = entries.filter((e) =>
    tab === "Мир"
      ? e.actor !== actor && !e.participants?.includes(actor)
      : (e.actor === actor || !!e.participants?.includes(actor)) &&
        (tab === "Проекты"
          ? e.text.startsWith("Завершено")
          : tab === "Династия"
            ? /Скончался правитель|Отречение|регентство|Вече избрало|наследник/i.test(
                e.text,
              )
            : true),
  );
  return (
    <section className="annals">
      <div className="chron-tabs">
        {["Держава", "Проекты", "Династия", "Мир"].map((t) => (
          <button
            className={tab === t ? "on" : ""}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              setLimit(12);
            }}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>
      <ol>
        {filtered
          .slice(-limit)
          .reverse()
          .map((e, i) => (
            <li key={i}>
              <small>
                {date(e.at)} ·{" "}
                {(e.participants ?? [e.actor])
                  .map((id) => realmShort(w, id))
                  .join(" · ")}
              </small>
              <p>{e.text}</p>
            </li>
          ))}
      </ol>
      {!filtered.length && <p>За этот период записей в разделе нет.</p>}
      {filtered.length > limit && (
        <button onClick={() => setLimit(limit + 25)}>
          Более ранние записи
        </button>
      )}
    </section>
  );
}
export function TimeScreen({
  w,
  skip,
  pause,
}: {
  w: World;
  skip: () => void;
  pause: () => void;
}) {
  const t = turnView(w)!;
  return (
    <div className="chron">
      <header className="folio">
        <small>
          {era(w.at)} · {w.countries[w.opts.player].name}
        </small>
        <h3>{date(w.at)}</h3>
        <p>
          До {date(t.target)} · осталось {fmt(t.remaining)} мес.
        </p>
        <progress
          aria-label="Течение периода"
          value={t.elapsed}
          max={t.total}
        />
        <small>
          {fmt(t.elapsed)} из {fmt(t.total)} мес. · {fmt(t.percent, 1)}%
        </small>
      </header>
      <div className="chron-tools">
        <button onClick={pause}>
          <Icon name="pause" /> Приостановить
        </button>
        <button onClick={skip}>Пропустить анимацию</button>
      </div>
      <Timeline
        w={w}
        entries={w.journal.slice(
          w.turn?.baseline?.logStart ?? w.journal.length,
        )}
        actor={w.opts.player}
      />
    </div>
  );
}
const labels: Record<Exclude<keyof Metric, "at">, string> = {
  pop: "Население",
  cash: "Казна, ₽",
  debt: "Долг, ₽",
  economy: "Индекс экономики",
  area: "Площадь",
  perCapita: "Доход на жителя",
  literacy: "Грамотность, %",
  life: "Ожидаемая жизнь, лет",
  stability: "Стабильность",
  power: "Мощь",
  science: "Открытия",
};
export function Report({
  w,
  r,
  council,
}: {
  w: World;
  r: World["reports"][number];
  council?: () => void;
}) {
  const [tab, setTab] = useState("Обзор"),
    [metric, setMetric] = useState<keyof typeof labels>("cash");
  const a = r.opening,
    b = r.closing;
  const series =
    a && b
      ? [
          a,
          ...w.history[r.actor].filter((p) => p.at > r.from && p.at < r.to),
          b,
        ]
      : [];
  return (
    <div className="chron">
      <header className="folio">
        <small>
          {realmShort(w, r.actor)} · {r.to - r.from} мес.
        </small>
        <h3>
          {date(r.from)} — {date(r.to)}
        </h3>
        {r.rulers && (
          <p>
            {r.rulers[0]} · {r.rulers[1]} лет → {r.rulers[2]} · {r.rulers[3]}{" "}
            лет
          </p>
        )}
        {r.target !== undefined && r.target !== r.to && (
          <p>Первоначальная цель · {date(r.target)}</p>
        )}
        {r.originalStart !== undefined && r.originalStart < r.from && (
          <p>
            Ход начат {date(r.originalStart)} в прежней версии. Показатели
            доступны с {date(r.from)}.
          </p>
        )}
      </header>
      <div className="chron-tools">
        <div className="chron-tabs">
          {["Обзор", "Показатели", "Хронология"].map((t) => (
            <button
              aria-pressed={t === tab}
              className={tab === t ? "on" : ""}
              onClick={() => setTab(t)}
              key={t}
            >
              {t}
            </button>
          ))}
        </div>
        {council && (
          <button className="gold" onClick={council}>
            Следующий совет →
          </button>
        )}
      </div>
      {tab === "Хронология" ? (
        <Timeline
          w={w}
          actor={r.actor}
          entries={
            r.firstEntry === undefined
              ? w.journal.filter((e) => e.at >= r.from && e.at <= r.to)
              : w.journal.slice(r.firstEntry, r.lastEntry)
          }
        />
      ) : tab === "Показатели" && a && b ? (
        <>
          <label>
            Показатель для графика
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value as keyof typeof labels)}
            >
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <Graph
            label={labels[metric]}
            series={series.map((p) => ({ at: p.at, y: p[metric] }))}
          />
          <div className="metric-grid">
            {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => {
              const delta = b[k] - a[k];
              return (
                <article key={k}>
                  <small>{labels[k]}</small>
                  <strong>
                    {fmt(a[k], 2)} → {fmt(b[k], 2)}
                  </strong>
                  <span>
                    {delta > 0 ? "+" : ""}
                    {fmt(delta, 2)} ·{" "}
                    {a[k] === 0
                      ? "нет процентной базы"
                      : (delta > 0 ? "+" : "") +
                        fmt((100 * delta) / a[k], 2) +
                        "%"}
                  </span>
                </article>
              );
            })}
          </div>
        </>
      ) : tab === "Показатели" ? (
        <p>В этом архивном докладе сохранена только текстовая сводка.</p>
      ) : (
        <>
          <div className="dispatch">
            {r.lines.map(([title, line]) => (
              <article key={title}>
                <h4>{title}</h4>
                <p>{line}</p>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
