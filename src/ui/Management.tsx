import { FamilyTree } from "./FamilyTree.tsx";
import { Heraldry } from "./Heraldry.tsx";
import { Counsel } from "./Counsel.tsx";
import { useState } from "react";
import type { Command, World, Metric } from "../game/model.ts";
import {
  byId,
  catalog,
  date,
  era,
  defs,
  fmt,
  lands,
  relation,
  restriction,
} from "../game/catalog.ts";
import { goods, goodNames, materials } from "../game/market.ts";
import { metric, plan } from "../game/world.ts";
import { ageAt } from "../game/turn.ts";
import { api, Icon, Pair, Stat } from "./shared.tsx";
import type { Prefs, Run } from "./shared.tsx";
export interface Template {
  name: string;
  kind: string;
}
type Props = {
  w: World;
  section: string;
  selected: string;
  pick: (s: string) => void;
  run: Run;
  open: (s: string) => void;
  prefs: Prefs;
  secret: string;
  templates: Template[];
  notify: (s: string) => void;
};
function Graph({
  series,
  other,
  label,
}: {
  series: { at: number; y: number }[];
  other?: { at: number; y: number }[];
  label: string;
}) {
  const all = series.concat(other || []);
  if (!all.length) return null;
  const min = Math.min(...all.map((a) => a.y)),
    max = Math.max(...all.map((a) => a.y)),
    first = all.reduce((a, b) => Math.min(a, b.at), Infinity),
    last = all.reduce((a, b) => Math.max(a, b.at), -Infinity);
  const line = (s: typeof series) =>
    s
      .map(
        (p, i) =>
          (i ? "L" : "M") +
          (8 + (484 * (p.at - first)) / Math.max(1, last - first)).toFixed(1) +
          " " +
          (98 - (82 * (p.y - min)) / Math.max(1, max - min)).toFixed(1),
      )
      .join(" ");
  return (
    <figure className="graph">
      <figcaption>
        {label}
        <b>{fmt(series.at(-1)?.y || 0, 2)}</b>
      </figcaption>
      <svg viewBox="0 0 500 108" role="img" aria-label={label}>
        <path
          d="M5 16H495M5 56H495M5 98H495"
          fill="none"
          stroke="#40504c"
          strokeDasharray="2 6"
        />
        <path d={line(series)} stroke="#d5b276" strokeWidth="2.4" fill="none" />
        {other && (
          <path d={line(other)} stroke="#88b3b0" strokeWidth="2" fill="none" />
        )}
        <circle
          cx="8"
          cy={98 - (82 * (series[0].y - min)) / Math.max(1, max - min)}
          r="3"
          fill="#d5b276"
        />
      </svg>
      <small>
        {date(first)}
        <span>{date(last)}</span>
      </small>
    </figure>
  );
}
const metrics: Record<string, keyof Omit<Metric, "at">> = {
  Население: "pop",
  Территория: "area",
  Казна: "cash",
  Долг: "debt",
  Экономика: "economy",
  "Экономика на душу": "perCapita",
  Грамотность: "literacy",
  "Продолжительность жизни": "life",
  Стабильность: "stability",
  Мощь: "power",
  Технологии: "science",
};
export function Management({
  w,
  section,
  selected,
  pick,
  run,
  open,
  prefs,
  secret,
  templates,
  notify,
}: Props) {
  const c = w.countries[w.opts.player],
    ps = lands(w, c.id),
    p =
      w.provinces[selected]?.owner === c.id
        ? w.provinces[selected]
        : w.provinces[c.capital],
    m = metric(w, c),
    budget = plan(w, c);
  const foreign = Object.values(w.countries).filter(
      (o) => o.id !== c.id && lands(w, o.id).length,
    ),
    [target, setTarget] = useState(
      w.provinces[selected]?.owner !== c.id
        ? w.provinces[selected].owner
        : foreign[0]?.id || "",
    ),
    [ids, setIds] = useState<string[]>([]),
    [text, setText] = useState(""),
    [filter, setFilter] = useState("Все"),
    [label, setLabel] = useState(""),
    [kind, setKind] = useState("road"),
    [requesting, setRequesting] = useState(false),
    [form, setForm] =
      useState<Extract<Command, { type: "government" }>["form"]>("Республика"),
    [what, setWhat] = useState("Население"),
    [year, setYear] = useState(String(Math.floor(w.at / 12))),
    [reportIndex, setReportIndex] = useState(w.reports.length - 1);
  const placeSelect = (
    <label>
      Провинция
      <select
        aria-label="Провинция"
        value={p.id}
        onChange={(e) => {
          pick(e.target.value);
          setIds([]);
        }}
      >
        {ps.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name} · {x.city}
          </option>
        ))}
      </select>
    </label>
  );
  const targetSelect = (
    <label>
      Держава
      <select
        aria-label="Держава для сравнения или переговоров"
        value={target}
        onChange={(e) => setTarget(e.target.value)}
      >
        {foreign.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
  const decrees = section === "Государственные указы",
    catalogSections = [
      "Наука",
      "Образование",
      "Социальная политика",
      "Строительство",
      "Оборона",
    ];
  const choose = async () => {
    if (await run({ type: "decrees", ids, place: p.id })) setIds([]);
  };
  const advice = async () => {
    setRequesting(true);
    try {
      const r = await api<{ ids: string[] }>("advice", {
        id: w.id,
        text,
        place: p.id,
        mode: prefs.modelMode,
        endpoint: prefs.endpoint,
        model: prefs.model,
        key: secret,
        cap: prefs.cap,
        rate: prefs.rate,
        consent: true,
      });
      setIds(r.ids);
      setFilter("Все");
      notify(
        "Распоряжение разобрано. Проверьте выбранные указы перед подписью.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setRequesting(false);
    }
  };
  const history = (key: keyof Omit<Metric, "at">, id = c.id) =>
    w.history[id].map((h) => ({ at: h.at, y: h[key] }));
  const btn = (
    title: string,
    fn: () => unknown,
    primary = false,
    disabled = false,
  ) => (
    <button
      key={title}
      disabled={disabled}
      className={primary ? "gold" : ""}
      onClick={() => void fn()}
    >
      {title}
    </button>
  );
  const stateStats = (
    <div className="stats">
      <Stat label="Казна">{fmt(c.cash)} ₽</Stat>
      <Stat label="Население">{fmt(m.pop)}</Stat>
      <Stat label="Территория">{fmt(m.area)} км²</Stat>
      <Stat label="Мощь">{fmt(c.power, 1)}</Stat>
    </div>
  );
  let body;
  if (decrees || catalogSections.includes(section)) {
    const show = catalog.filter((d) =>
      decrees ? filter === "Все" || d.group === filter : d.group === section,
    );
    body = (
      <>
        {placeSelect}
        {decrees && (
          <>
            <label>
              Раздел указов
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {["Все", ...new Set(catalog.map((d) => d.group))].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <details>
              <summary>Произвольное распоряжение государя</summary>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={800}
                placeholder="Например, открыть школу и проложить дорогу"
              />
              <small>
                {prefs.modelMode === "offline"
                  ? "Локальный разбор по каталогу указов."
                  : "В выбранный API будут отправлены текст и список доступных указов."}
              </small>
              {btn(
                requesting
                  ? "Советник отвечает…"
                  : prefs.modelMode === "cloud"
                    ? "Разрешить один платный запрос"
                    : "Разобрать распоряжение",
                advice,
                false,
                requesting || text.trim().length < 2,
              )}
            </details>
          </>
        )}
        {section === "Наука" && (
          <Pair name="Накопленные знания" value={fmt(c.knowledge, 1)} />
        )}
        {section === "Оборона" && (
          <>
            <Pair name="Оборонный потенциал" value={fmt(c.defence) + "/100"} />
            {btn("Перейти к переговорам", () => open("Дипломатия"))}
          </>
        )}
        <div className="decree-list">
          {show.map((d) => {
            const reason = restriction(w, c, d.id, p.id);
            return (
              <label
                className={"decree " + (ids.includes(d.id) ? "chosen" : "")}
                key={d.id}
              >
                <input
                  type="checkbox"
                  checked={ids.includes(d.id)}
                  disabled={!!reason}
                  onChange={() =>
                    setIds(
                      ids.includes(d.id)
                        ? ids.filter((i) => i !== d.id)
                        : [...ids, d.id],
                    )
                  }
                />
                <span>
                  <strong>{d.name}</strong>
                  <em>
                    {d.months
                      ? fmt(d.cost) +
                        " ₽ · " +
                        d.months +
                        " мес. · аванс " +
                        fmt(Math.ceil(d.cost * 0.2)) +
                        " ₽"
                      : d.cost
                        ? fmt(d.cost) + " ₽ · сразу"
                        : "Сразу"}
                  </em>
                  <small>{d.effect}</small>
                  <small>
                    Риск: {d.risk} Поддержка: {d.support}.
                  </small>
                  {reason && <small className="warn">{reason}</small>}
                </span>
              </label>
            );
          })}
        </div>
        <div className="sticky-actions">
          {btn(
            "Подписать указы" + (ids.length ? " · " + ids.length : ""),
            choose,
            true,
            !ids.length,
          )}
        </div>
      </>
    );
  } else if (section === "Экономика" || section === "Торговля") {
    const value = (((c.baseRevenue * 8 * m.pop) / c.basePop) * c.economy) / 100;
    body = (
      <>
        <div className="stats">
          <Stat label="Экономический индекс">{fmt(c.economy, 2)}</Stat>
          <Stat label="Уровень цен">{fmt(c.prices * 100, 2)}%</Stat>
        </div>
        <Pair
          name="Реальный выпуск в базовых ценах"
          value={fmt(value) + " ₽"}
        />
        <Pair name="Номинальный выпуск" value={fmt(value * c.prices) + " ₽"} />
        <Pair
          name="Производство продовольствия · индекс объёма"
          value={
            c.market.goods.grain.need
              ? fmt(c.production)
              : "Первый расчёт после хода"
          }
        />
        <Pair
          name="Потребление · индекс объёма"
          value={
            c.market.goods.grain.need
              ? fmt(c.demand)
              : "Первый расчёт после хода"
          }
        />
        <Pair name="Торговый потенциал" value={fmt(c.trade) + "/100"} />
        <Pair
          name="Плановые таможенные сборы"
          value={fmt(budget.customs) + " ₽"}
        />
        <h3>Товарный рынок</h3>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  "Товар",
                  "Выпуск",
                  "Спрос",
                  "Запас",
                  "Цена, ₽",
                  "Ввоз",
                  "Вывоз",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {goods.map((k) => {
                const g = c.market.goods[k];
                return (
                  <tr key={k}>
                    <th>{goodNames[k]}</th>
                    {[
                      g.output,
                      g.need,
                      g.stock,
                      g.price,
                      g.imports,
                      g.exports,
                    ].map((v, i) => (
                      <td key={i}>{fmt(v, i === 3 ? 2 : 1)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <small>
          Объёмы за последний месяц в партиях товара. Производство инструментов
          расходует древесину и железо. Торговые соглашения позволяют обменивать
          избытки за средства купцов.
        </small>
        <Pair
          name="Оборотные средства купцов"
          value={fmt(c.market.purse, 1) + " ₽"}
        />
        <Graph label="Экономический индекс" series={history("economy")} />
        {btn("Торговые договоры", () => open("Дипломатия"))}
        {btn("Экономические указы", () => open("Государственные указы"))}
      </>
    );
  } else if (section === "Бюджет") {
    const years = Object.keys(w.annual[c.id]).reverse(),
      l = w.annual[c.id][year] || w.annual[c.id][years[0]];
    body = (
      <>
        <div className="stats">
          <Stat label="Казна">{fmt(c.cash)} ₽</Stat>
          <Stat label="Государственный резерв">{fmt(c.reserve)} ₽</Stat>
          <Stat label="Долг">{fmt(c.debt)} ₽</Stat>
        </div>
        <h3>План на 12 месяцев</h3>
        <Pair
          name="Налоги / таможня / активы"
          value={
            [budget.tax, budget.customs, budget.assets]
              .map((n) => fmt(n))
              .join(" / ") + " ₽"
          }
        />
        <Pair name="Содержание государства" value={fmt(budget.admin) + " ₽"} />
        <small>
          Включает управление новыми землями и содержание денежных запасов.
          Расход на хранение составляет 1,6% в год с части запаса сверх двух
          годовых базовых доходов.
        </small>
        <Pair
          name="Социальные расходы и образование"
          value={fmt(budget.social + budget.education) + " ₽"}
        />
        <Pair
          name="Инфраструктура и проекты"
          value={fmt(budget.works + budget.investment) + " ₽"}
        />
        <Pair name="Проценты по долгу" value={fmt(budget.interest) + " ₽"} />
        <Pair
          name="Доходы / расходы"
          value={fmt(budget.income) + " / " + fmt(budget.expense) + " ₽"}
        />
        <h3>Исполненный бюджет</h3>
        {l ? (
          <>
            <select
              aria-label="Финансовый год"
              value={years.includes(year) ? year : years[0]}
              onChange={(e) => setYear(e.target.value)}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            {(
              [
                ["Открытие года", l.open],
                ["Доходы", l.income],
                ["Расходы", l.expense],
                ["Новые займы", l.loans],
                ["Погашение долга", l.repaid],
                ["Прочие операции", l.other],
                ["Конечная казна", l.close],
              ] as [string, number][]
            ).map(([k, v]) => (
              <Pair key={k} name={k} value={fmt(v) + " ₽"} />
            ))}
          </>
        ) : (
          <p>Первая проводка появится после указа или хода.</p>
        )}
        {btn("Изменить финансовую политику", () =>
          open("Государственные указы"),
        )}
      </>
    );
  } else if (section === "Население") {
    body = (
      <>
        <div className="stats">
          <Stat label="Жителей">{fmt(m.pop)}</Stat>
          <Stat label="Грамотность">{fmt(m.literacy, 2)}%</Stat>
          <Stat label="Долголетие">{fmt(m.life, 1)} лет</Stat>
        </div>
        <Pair
          name="Урбанизация"
          value={
            fmt(
              ps.reduce((s, p) => s + p.urban * p.pop, 0) / Math.max(1, m.pop),
              1,
            ) + "%"
          }
        />
        <Pair name="Миграционное сальдо за месяц" value={fmt(c.migration)} />
        <Pair
          name="Дети / трудоспособные / пожилые"
          value={[
            ps.reduce((n, p) => n + p.census.young, 0),
            ps.reduce((n, p) => n + p.pop - p.census.young - p.census.old, 0),
            ps.reduce((n, p) => n + p.census.old, 0),
          ]
            .map((v) => fmt(v))
            .join(" / ")}
        />
        <Pair
          name="Занято в хозяйстве"
          value={fmt(ps.reduce((n, p) => n + p.census.employed, 0))}
        />
        <Pair
          name="Рождения / смерти за месяц"
          value={
            fmt(ps.reduce((n, p) => n + p.census.births, 0)) +
            " / " +
            fmt(ps.reduce((n, p) => n + p.census.deaths, 0))
          }
        />
        <Graph label="Население" series={history("pop")} />
        {ps.map((p) => (
          <Pair
            key={p.id}
            name={p.name}
            value={fmt(p.pop) + " · " + p.culture + " · " + p.faith}
          />
        ))}
      </>
    );
  } else if (section === "Провинции и города") {
    body = (
      <>
        {placeSelect}
        <h3>{p.city}</h3>
        <Pair name="Интеграция в державу" value={fmt(p.integration, 1) + "%"} />
        <Pair name="Население провинции" value={fmt(p.pop)} />
        <Pair name="Инфраструктура" value={fmt(p.infra, 1) + "/100"} />
        {p.towns.length > 0 && (
          <Pair name="Основанные посады" value={p.towns.join(", ")} />
        )}
        <Pair name="Запасы зерна" value={fmt(p.grain, 1)} />
        <Pair
          name="Учреждения"
          value={
            p.buildings.map((b) => byId[b]?.name || "Посад").join(", ") ||
            "Нет завершённых строек"
          }
        />
        <label>
          Новое название
          <input
            value={label}
            maxLength={55}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <div className="actions">
          {btn(
            "Переименовать город",
            () =>
              run({ type: "city", action: "rename", name: label, place: p.id }),
            false,
            !label.trim(),
          )}
          {btn(
            "Основать посад · 1 800 ₽",
            () =>
              run({ type: "city", action: "found", name: label, place: p.id }),
            false,
            !label.trim(),
          )}
          {btn(
            "Перенести столицу · 1 500 ₽",
            () =>
              run({
                type: "city",
                action: "capital",
                name: p.city,
                place: p.id,
              }),
            false,
            c.capital === p.id,
          )}
        </div>
        {btn("Начать строительство", () => open("Строительство"))}
      </>
    );
  } else if (section === "Дипломатия") {
    const t = w.countries[target];
    body = (
      <>
        {targetSelect}
        {t && (
          <>
            <h3>{t.name}</h3>
            <Pair
              name="Отношения"
              value={fmt(relation(w, c.id, target)) + " / 100"}
            />
            <Pair name="Мощь державы" value={fmt(t.power, 1)} />
            <Pair name="Глава государства" value={t.people[t.ruler].name} />
            <h3>Договоры и переговоры</h3>
            <Pair
              name="Действующие соглашения"
              value={
                w.treaties
                  .filter(
                    (q) =>
                      [q.a, q.b].includes(c.id) && [q.a, q.b].includes(target),
                  )
                  .map((t) => t.kind)
                  .join(", ") || "Нет"
              }
            />
            {w.wars.some(
              (q) => [q.a, q.b].includes(c.id) && [q.a, q.b].includes(target),
            ) && <p className="warn">Идёт территориальный спор.</p>}
            <div className="actions">
              {(
                [
                  "Посольство",
                  "Торговля",
                  "Союз",
                  "Ненападение",
                  "Спор о границе",
                  "Мир",
                  "Династический брак",
                  "Гарантия",
                  "Династическая уния",
                  "Конфедерация",
                  "Добровольное объединение",
                  "Торговые ограничения",
                ] as const
              ).map((action) =>
                btn(
                  action +
                    (action === "Посольство"
                      ? " · 300 ₽"
                      : action === "Спор о границе"
                        ? " · 600 ₽"
                        : action === "Династический брак"
                          ? " · 700 ₽"
                          : ""),
                  () => run({ type: "diplomacy", action, target }),
                ),
              )}
            </div>
            <p className="muted">
              Посольство повышает отношения на 16 пунктов. Решение о договоре
              зависит от отношений, дипломатии правителя и стабильности
              партнёра. Конфедерации нужны союз и отношения 55. Для унии нужны
              действующий брак и отношения 45. Добровольное объединение стоит 2
              200 ₽ при согласии партнёра.
            </p>
            <h3>Последние записи</h3>
            {w.journal
              .filter((e) => e.actor === c.id)
              .slice(-3)
              .reverse()
              .map((e, i) => (
                <p key={i}>{e.text}</p>
              ))}
          </>
        )}
      </>
    );
  } else if (section === "Национальные проекты") {
    body = (
      <>
        {placeSelect}
        <h3>Учредить проект</h3>
        <label>
          Основа проекта
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {catalog
              .filter((d) => d.months)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Название проекта
          <input
            maxLength={70}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Например, Великий Волховский тракт"
          />
        </label>
        <p>
          {byId[kind].effect} Смета {fmt(byId[kind].cost)} ₽, срок{" "}
          {byId[kind].months} мес.
        </p>
        {btn(
          "Утвердить проект",
          () => run({ type: "custom", name: label, kind, place: p.id }),
          true,
          !label.trim(),
        )}
        {templates.map((t) =>
          btn(t.name, () =>
            run({ type: "custom", name: t.name, kind: t.kind, place: p.id }),
          ),
        )}
        <h3>Действующие проекты · {c.projects.length}</h3>
        {!c.projects.length && <p>Совет пока не утвердил строек.</p>}
        {c.projects.map((t, i) => (
          <article className="entry" key={i}>
            <strong>{t.name}</strong>
            <small>
              {date(t.start)} · {w.provinces[t.place].city} ·{" "}
              {t.paused
                ? "Приостановлен"
                : c.cash < Math.ceil((t.cost - t.paid) / (t.months - t.done))
                  ? "Ожидание средств"
                  : !materials(
                        c,
                        w.provinces[t.place],
                        t.kind,
                        Math.ceil((t.cost - t.paid) / (t.months - t.done)),
                      ).ready
                    ? "Ожидание сырья или работников"
                    : "В работе"}
            </small>
            <progress value={t.done} max={t.months} />
            <Pair
              name={
                fmt((t.done / t.months) * 100) +
                "% · осталось " +
                (t.months - t.done) +
                " мес."
              }
              value={fmt(t.paid) + " / " + fmt(t.cost) + " ₽"}
            />
            <small>
              Завершение по плану: {date(w.at + t.months - t.done)}.
              Обязательства {fmt(t.cost - t.paid)} ₽. Расширение увеличивает
              смету на 25%, срок на 6 месяцев и инфраструктуру по завершении.{" "}
              {byId[t.kind].effect}
            </small>
            <div className="actions">
              {(["pause", "expand", "cancel"] as const).map((a) =>
                btn(
                  a === "pause"
                    ? t.paused
                      ? "Возобновить"
                      : "Приостановить"
                    : a === "expand"
                      ? "Расширить"
                      : "Отменить",
                  () => run({ type: "project", index: i, action: a }),
                ),
              )}
            </div>
          </article>
        ))}
      </>
    );
  } else if (section === "Династия") {
    const r = c.people[c.ruler];
    body = (
      <>
        <h3>{r.house}</h3>
        <Pair name="Правитель" value={r.name} />
        <Pair name="Возраст правителя" value={ageAt(w, r) + " лет"} />
        <Pair name="Здоровье правителя" value={fmt(r.health) + "%"} />
        <Pair name="Дата рождения" value={date(r.born)} />
        <Pair
          name="Преемник в семье"
          value={
            c.heir === null
              ? "Не определён"
              : c.people[c.heir].name +
                " · " +
                ageAt(w, c.people[c.heir]) +
                " лет"
          }
        />
        <div className="actions">
          {btn(
            "Учить наследника · 450 ₽",
            () => run({ type: "heir", action: "Учить наследника" }),
            false,
            c.heir === null,
          )}
          {btn("Отречение", () => run({ type: "heir", action: "Отречение" }))}
        </div>
        <h3>Порядок преемства</h3>
        <Pair name="Действующий закон" value={c.law} />
        <div className="actions">
          {(["Первородство", "Старшинство", "Выборы совета"] as const)
            .filter((l) => l !== c.law)
            .map((law) =>
              btn(
                law + " · 600 ₽",
                () => run({ type: "law", law }),
                false,
                c.form.includes("еспублика") && law !== "Выборы совета",
              ),
            )}
        </div>
        <h3>Родословная и правители</h3>
        <FamilyTree w={w} />
        {c.people.map((q, i) => (
          <details key={i}>
            <summary>
              {q.name} · {q.house}{" "}
              {i === c.ruler
                ? "♛ правитель"
                : i === c.heir
                  ? "◇ наследник"
                  : ""}
            </summary>
            <Pair
              name="Годы жизни"
              value={
                date(q.born) + " — " + (q.died === null ? "ныне" : date(q.died))
              }
            />
            <Pair name="Возраст" value={ageAt(w, q) + " лет"} />
            <Pair name="Здоровье" value={fmt(q.health) + "%"} />
            <Pair
              name="Родитель"
              value={
                q.parent === null ? "Родоначальник" : c.people[q.parent]?.name
              }
            />
            {q.spouse && (
              <Pair
                name="Супруг или супруга"
                value={
                  w.countries[q.spouse.country].people[q.spouse.index].name +
                  " · " +
                  defs[q.spouse.country].short
                }
              />
            )}
            <Pair
              name="Дети"
              value={
                c.people
                  .filter((p) => p.parent === i)
                  .map((p) => p.name)
                  .join(", ") || "Нет записей"
              }
            />
            <Pair
              name="Управление / дипломатия"
              value={fmt(q.skill) + " / " + fmt(q.diplomacy)}
            />
          </details>
        ))}
      </>
    );
  } else if (section === "Государственное устройство") {
    body = (
      <>
        <Pair name="Действующая форма" value={c.form} />
        <label>
          Государственное имя
          <input
            value={label}
            placeholder={c.name}
            maxLength={65}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <label>
          Новый строй
          <select
            value={form}
            onChange={(e) => setForm(e.target.value as typeof form)}
          >
            {[
              "Республика",
              "Торговая республика",
              "Сословная монархия",
              "Империя",
              "Федерация",
            ].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <p>
          Для реформы нужна стабильность 50. Принятие грамоты стоит 1 800 ₽,
          снижает стабильность на 8 и повышает авторитет на 3. Для империи нужны
          пять провинций и авторитет 60.
        </p>
        {btn(
          "Принять государственную грамоту",
          () => run({ type: "government", form, name: label || c.name }),
          true,
        )}
        <Heraldry country={c} run={run} />
      </>
    );
  } else if (section === "Мировая статистика") {
    body = (
      <>
        {targetSelect}
        <label>
          Показатель
          <select value={what} onChange={(e) => setWhat(e.target.value)}>
            {Object.keys(metrics).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <Graph
          label={what}
          series={history(metrics[what])}
          other={target ? history(metrics[what], target) : undefined}
        />
        <small className="legend">
          Золото — {c.name}. Бирюза — {w.countries[target]?.name}.
        </small>
        <h3>Рейтинг держав</h3>
        {Object.values(w.countries)
          .filter((o) => lands(w, o.id).length)
          .sort(
            (a, b) => metric(w, b)[metrics[what]] - metric(w, a)[metrics[what]],
          )
          .map((o, i) => (
            <Pair
              key={o.id}
              name={i + 1 + ". " + o.name}
              value={fmt(metric(w, o)[metrics[what]], 2)}
            />
          ))}
      </>
    );
  } else if (section === "Летопись") {
    const r = w.reports[reportIndex];
    body = (
      <>
        <h3>Государственные доклады</h3>
        {r ? (
          <>
            <select
              aria-label="Доклад за период"
              value={reportIndex}
              onChange={(e) => setReportIndex(+e.target.value)}
            >
              {w.reports
                .map((r, i) => (
                  <option key={i} value={i}>
                    {date(r.from)} — {date(r.to)} · {defs[r.actor].short}
                  </option>
                ))
                .reverse()}
            </select>
            {r.lines.map(([title, line]) => (
              <article key={title} className="reportline">
                <strong>{title}</strong>
                <p>{line}</p>
              </article>
            ))}
          </>
        ) : (
          <p>Первый доклад появится после завершения хода.</p>
        )}
        <h3>Мировая летопись</h3>
        <label>
          События
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option>Все</option>
            <option>Моя держава</option>
          </select>
        </label>
        {w.journal
          .filter((e) => filter === "Все" || e.actor === c.id)
          .slice()
          .reverse()
          .map((e, i) => (
            <article className="reportline" key={i}>
              <small>
                {date(e.at)} · {defs[e.actor].short}
              </small>
              <p>{e.text}</p>
            </article>
          ))}
      </>
    );
  } else {
    body = (
      <>
        {stateStats}
        <Pair name="Государственный строй" value={c.form} />
        <Pair name="Столица" value={w.provinces[c.capital].city} />
        <Pair name="Эпоха" value={era(w.at)} />
        <Pair name="Режим кампании" value={w.opts.mode} />
        <Pair name="Сложность" value={w.opts.difficulty} />
        <Pair name="Seed" value={w.opts.seed} />
        <Pair name="Конечный год" value={w.opts.endYear} />
        {w.opts.endYear < 3000 &&
          btn("Продлить кампанию на 100 лет", () =>
            run({ type: "extend", year: Math.min(3000, w.opts.endYear + 100) }),
          )}
        {w.opts.mode === "Режим режиссёра" && (
          <>
            <h3>Режиссёрские события</h3>
            <div className="actions">
              {(
                [
                  "Расцвет",
                  "Неурожай",
                  "Кризис власти",
                  "Распад державы",
                ] as const
              ).map((event) =>
                btn(event, () => run({ type: "director", event })),
              )}
            </div>
          </>
        )}
        {(w.opts.mode === "Режим режиссёра" || !ps.length) && (
          <>
            {targetSelect}
            {btn("Принять управление", () => run({ type: "switch", target }))}
          </>
        )}
        <Graph label="Государственная мощь" series={history("power")} />
      </>
    );
  }
  return (
    <section className="management">
      <header>
        <div>
          <small>{c.name}</small>
          <h2>{section}</h2>
        </div>
        <button
          className="iconbtn"
          title="Вернуться к карте"
          aria-label="Вернуться к карте"
          onClick={() => open("Атлас")}
        >
          <Icon name="map" />
        </button>
      </header>
      <div className="management-body">
        {(section === "Дипломатия" ||
          (section === "Летопись" && w.reports.length > 0)) && (
          <Counsel
            key={target + w.at}
            w={w}
            prefs={prefs}
            secret={secret}
            task={section === "Дипломатия" ? "diplomacy" : "report"}
            target={target}
            run={run}
            notify={notify}
          />
        )}{" "}
        {body}
      </div>
    </section>
  );
}
