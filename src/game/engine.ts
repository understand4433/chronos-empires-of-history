import {
  contextualScene,
  resolveScene,
  prepareOrder,
  sceneReady,
  validStory,
} from "./narrative.ts";
import { allStories } from "./narrative.ts";
import { campaignStart, figure } from "./history1705.ts";
import { audience } from "./audience.ts";
import { demographicPhase, regionalDemography } from "./demography.ts";
import { ageAt } from "./turn.ts";
import {
  supply,
  migrate,
  exchange,
  countPeople,
  materials,
  foundingCensus,
  foundingMarket,
} from "./market.ts";
import { z } from "zod";
import { command, schema } from "./model.ts";
import type { World, Country, Ledger, Command } from "./model.ts";
import {
  byId,
  techNames,
  militaryPrograms,
  clamp,
  lands,
  fmt,
  defs,
  allPlaces,
  foundingDensity,
  scenario,
  peterScenario,
  originalOwner,
  pair,
  start,
} from "./catalog.ts";
import {
  checkpoint,
  plan,
  metric,
  settle,
  emptyLedger,
  merge,
  random,
  log,
  money,
  characters,
  historicalCalendar,
} from "./world.ts";
import {
  nearest,
  agent,
  conflicts,
  diplomacy,
  enact,
  transfer,
  heir,
} from "./politics.ts";
function construction(w: World, c: Country, l: Ledger) {
  for (const t of c.projects) {
    if (t.paused) continue;
    const p = w.provinces[t.place];
    const due = Math.ceil((t.cost - t.paid) / (t.months - t.done));
    const required = materials(c, p, t.kind, due);
    if (
      !required.ready ||
      c.cash +
        l.tax +
        l.customs +
        l.assets -
        l.admin -
        l.social -
        l.education -
        l.works -
        l.interest -
        l.investment <
        due ||
      p.pop < 500
    )
      continue;
    c.market.goods.timber.stock -= required.timber;
    c.market.goods.iron.stock -= required.iron;
    t.paid += due;
    l.investment += due;
    t.done++;
    if (t.done < t.months) continue;
    if (techNames[t.kind]) {
      c.tech.push(t.kind);
      if (Object.hasOwn(militaryPrograms, t.kind))
        c.defence = clamp(c.defence + 4);
      c.economy = Math.min(320, c.economy + (t.kind === "mechanics" ? 4 : 2));
      if (t.kind === "press") p.school = clamp(p.school + 2);
      if (w.opts.player === c.id && !w.pending)
        w.pending = {
          kind: "discovery",
          title: "Научное открытие",
          body:
            "Завершено исследование «" +
            techNames[t.kind] +
            "». Совет решает, как использовать результаты.",
        };
    } else p.buildings.push(t.kind);
    if (t.kind === "school" || t.kind === "academy")
      p.school = clamp(p.school + (t.kind === "school" ? 3 : 7));
    if (t.kind === "clinic") p.health = clamp(p.health + 8);
    if (t.kind === "road") {
      p.infra = clamp(p.infra + 9);
      c.trade = clamp(c.trade + 2);
    }
    if (t.kind === "port") c.trade = clamp(c.trade + 6);
    if (t.kind === "granary") p.grain += 35;
    if (t.kind === "palace") {
      c.authority = clamp(c.authority + 8);
      p.infra = clamp(p.infra + 3);
    }
    if (t.kind === "hospital") p.health = clamp(p.health + 12);
    if (t.kind === "water") {
      p.health = clamp(p.health + 6);
      p.infra = clamp(p.infra + 7);
    }
    if (t.kind === "railway") {
      c.trade = clamp(c.trade + 8);
      p.infra = clamp(p.infra + 19);
    }
    if (t.kind === "observatory") {
      c.knowledge = clamp(c.knowledge + 12);
      p.school = clamp(p.school + 4);
    }
    if (t.kind === "watch") c.defence = clamp(c.defence + 7);
    if (t.cost > byId[t.kind].cost)
      p.infra = clamp(
        p.infra +
          Math.min(12, Math.round((t.cost / byId[t.kind].cost - 1) * 8)),
      );
    log(
      w,
      c.id,
      "Завершено: " + t.name + " · " + p.city + ".",
      techNames[t.kind] ? "science" : undefined,
    );
  }
  c.projects = c.projects.filter((t) => t.done < t.months);
}
function monthly(w: World, c: Country, yearPlan: Ledger) {
  const ps = lands(w, c.id),
    l = emptyLedger(c.cash);
  const keys = [
    "tax",
    "customs",
    "assets",
    "admin",
    "social",
    "education",
    "works",
    "interest",
  ] as const;
  for (const k of keys) {
    const m = w.at % 12;
    l[k] =
      Math.floor((yearPlan[k] * (m + 1)) / 12) -
      Math.floor((yearPlan[k] * m) / 12);
  }
  construction(w, c, l);
  const annualWarCost = yearPlan.warCost ?? 0;
  const month = w.at % 12;
  l.warCost = Math.min(
    l.admin,
    Math.floor((annualWarCost * (month + 1)) / 12) -
      Math.floor((annualWarCost * month) / 12),
  );
  l.merchantOutlay = Math.floor(
    (l.admin + l.social + l.works) * 0.03 + l.investment * 0.5,
  );
  settle(w, c, l);
  if (c.debt > c.baseRevenue * 2.1 && w.at - c.defaultAt > 60) {
    c.defaultAt = w.at;
    const forgiven = Math.round(c.debt * 0.5);
    const adjustment = emptyLedger(c.cash);
    adjustment.debtAdjustment = -forgiven;
    settle(w, c, adjustment);
    c.stability = clamp(c.stability - 15);
    c.economy = Math.max(30, c.economy * 0.93);
    log(
      w,
      c.id,
      "Банкротство. Кредиторы списали " + fmt(forgiven) + " ₽ основного долга.",
      "economy",
    );
    if (c.id === w.opts.player && !w.pending)
      w.pending = {
        kind: "default",
        title: "Государственное банкротство",
        body: "Часть долга списана. Кредиторы требуют план восстановления бюджета.",
      };
  }
  const governingAge = ageAt(w, c.people[c.ruler]);
  const regency = governingAge < 16 && c.law !== "Выборы совета";
  const conflict = w.wars.some((t) => t.a === c.id || t.b === c.id),
    season = Math.sin((((w.at % 12) - 5) * Math.PI) / 6),
    noise = random(w) - 0.5;
  const phase = demographicPhase(w.at);
  let production = 0,
    demand = 0;
  for (const p of ps) {
    p.integration = clamp(
      p.integration +
        0.24 +
        (regency ? 40 : c.people[c.ruler].skill) * 0.0015 +
        (p.id !== c.capital && c.landRegistry === "Волостные книги" ? 0.08 : 0),
    );
    const schools =
      p.buildings.includes("school") || p.buildings.includes("academy");
    p.school = clamp(
      p.school +
        (0.001 +
          (schools ? 0.021 : 0) +
          (c.tech.includes("press") ? 0.017 : 0)) *
          (1 - p.school / 100),
    );
    const food =
      1 +
      (p.infra - 35) / 250 -
      Math.max(0, 60 - p.grain) / 190 +
      season * 0.12 +
      noise * 0.15 -
      (conflict ? 0.12 : 0);
    p.grain = clamp(
      p.grain * 0.987 +
        1 +
        (food - 1) * 4 +
        (p.buildings.includes("granary") ? 0.3 : 0),
      0,
      170,
    );
    const medicine = c.tech.includes("electric") ? 1.18 : 1;
    const region = regionalDemography(phase.year, originalOwner[p.id]);
    const farmland =
      foundingDensity[p.id] *
      phase.yield *
      region.yieldBonus *
      (1.11 + p.infra / 80 + c.tech.length * 0.043);
    const pressure = p.pop / Math.max(1, farmland);
    const shortage =
      c.market.goods.grain.shortage / Math.max(1, c.market.goods.grain.need);
    const social = Math.min(
      0.003,
      Math.max(0, p.urban - 15) * 0.00004 +
        Math.max(0, p.school - 15) * 0.00002,
    );
    const ageing =
      Math.max(0, p.census.old / Math.max(1, p.pop) - 0.18) * 0.008;
    const risk =
      Math.min(1, 0.7 / phase.yield) *
      p.urban *
      (1 - p.health / 100) *
      (0.4 + shortage + Math.max(0, pressure - 0.75));
    if (
      w.opts.events !== "Отключены" &&
      risk > 3.2 &&
      (p.epidemicUntil ?? 0) + 144 < w.at &&
      (Math.imul(
        w.opts.seed ^
          w.at ^
          [...p.id].reduce(
            (seed, ch) => Math.imul(seed, 31) + ch.charCodeAt(0),
            0,
          ),
        2654435761,
      ) >>>
        0) %
        8191 <
        risk
    ) {
      p.epidemicUntil = w.at + 8;
      log(
        w,
        c.id,
        "Эпидемия в провинции «" +
          p.name +
          "». Волна инфекции увеличивает смертность в ближайшие восемь месяцев.",
        "population",
      );
    }
    const epidemic = (p.epidemicUntil ?? 0) > w.at;
    const births =
      (p.pop *
        Math.max(
          0.006,
          phase.births -
            social -
            region.birthReduction -
            Math.max(0, pressure - 0.82) * 0.009,
        )) /
      12;
    const deaths =
      (p.pop *
        (phase.deaths +
          ageing -
          (region.mortalityReduction ?? 0) -
          (p.health - 25) * 0.000055 +
          (conflict ? 0.007 : 0) +
          Math.max(0, pressure - 0.85) * 0.025 +
          Math.max(0, 55 - p.grain) * 0.00028 +
          shortage * 0.015 +
          (epidemic ? 0.047 / medicine : 0))) /
      12;
    countPeople(p, births, deaths, 0, c.stability);
    const urbanTarget =
      8 +
      p.infra * 0.32 +
      p.school * 0.22 +
      c.tech.length * 1.3 +
      Math.log2(phase.yield) * 8;
    p.urban = clamp(p.urban + (urbanTarget - p.urban) * 0.002, 1, 94);
    production +=
      (p.pop *
        food *
        (1 + p.infra / 1000) *
        (1 + 0.13 * Math.log2(phase.yield))) /
      Math.max(1, pressure);
    demand += p.pop * (1 + p.urban / 650);
  }
  supply(c, ps, production, conflict);
  c.production = production;
  c.demand = demand;
  c.prices = clamp(
    c.prices *
      (1 +
        clamp((demand - production) / Math.max(demand, 1), -0.3, 0.3) * 0.009) +
      (0.65 * c.market.goods.grain.price +
        (0.2 * c.market.goods.timber.price) / 1.8 +
        (0.15 * c.market.goods.tools.price) / 5.8 -
        c.prices) *
        0.014,
    0.65,
    3,
  );
  const target =
    85 +
    ps.reduce((s, p) => s + p.infra * 0.45 + p.school * 0.6, 0) / ps.length +
    c.tech.length * 8 +
    (c.trade - 60) * 0.16;
  c.economy = clamp(
    c.economy +
      (target - c.economy) * 0.004 +
      noise * 0.07 -
      (c.tax - 1) * 0.05 -
      (conflict ? 0.065 : 0),
    20,
    320,
  );
  c.stability = clamp(
    c.stability +
      (68 -
        (c.tax - 1) * 45 -
        (conflict ? 17 : 0) -
        (regency ? 8 : 0) -
        Math.max(0, c.debt / c.baseRevenue - 1) * 10 -
        c.stability) *
        0.012 +
      noise * 0.13,
    0,
    100,
  );
  c.knowledge = clamp(
    c.knowledge +
      (0.022 + (ps.reduce((a, p) => a + p.school, 0) / ps.length) * 0.002) *
        (1 + c.people[c.ruler].skill / 150),
    0,
    100,
  );
  const strength =
    40 +
    c.defence * 0.45 +
    c.economy * 0.15 +
    c.authority * 0.16 +
    Math.sqrt(ps.reduce((s, p) => s + p.pop, 0) / 320000) * 7;
  c.power += 0.01 * (strength - c.power);
  characters(w, c);
  return l;
}
function baseline(w: World) {
  const c = w.countries[w.opts.player];
  const opening = metric(w, c);
  const book = w.annual[c.id][Math.floor(w.at / 12)] || emptyLedger(c.cash);
  const ruler = c.people[c.ruler];
  return {
    opening,
    book: { ...book },
    logStart: w.journal.length,
    ruler: [ruler.name, ageAt(w, ruler)] as [string, number],
  };
}
function report(w: World) {
  const t = w.turn;
  if (!t?.baseline) return;
  const { opening, book, logStart } = t.baseline;
  const from = opening.at;
  const firstYear = Math.floor(from / 12);
  const balance = emptyLedger(opening.cash);
  for (const [year, totals] of Object.entries(w.annual[w.opts.player]))
    if (+year >= firstYear) merge(balance, totals);
  for (const key of Object.keys(book) as (keyof Ledger)[])
    if (key !== "open" && key !== "close")
      balance[key] = (balance[key] ?? 0) - (book[key] ?? 0);
  balance.close = w.countries[w.opts.player].cash;
  const id = w.opts.player,
    c = w.countries[id],
    m = metric(w, c),
    ps = lands(w, id);
  const entries = w.journal
    .slice(logStart)
    .filter((e) => e.actor === id || e.participants?.includes(id));
  const list = (arr: string[]) =>
    arr.slice(-8).join(" • ").slice(0, 3100) || "За период записей нет.";
  const successions = entries.filter((e) =>
    /^(Скончался правитель|Отречение)/.test(e.text),
  );
  const finished = entries.filter((e) => e.text.startsWith("Завершено:"));
  const decisions = entries.filter((e) => e.text.startsWith("Решение совета:"));
  const periodSummary =
    "За " +
    (w.at - from) +
    " мес. " +
    c.name +
    " " +
    (balance.income >= balance.expense
      ? "завершила период с профицитом "
      : "завершила период с дефицитом ") +
    fmt(Math.abs(balance.income - balance.expense)) +
    " ₽. Завершено проектов: " +
    finished.length +
    ". Смен власти: " +
    successions.length +
    ". Решений совета: " +
    decisions.length +
    ".";
  const lines: [string, string][] = [
    [
      "Главные события периода",
      periodSummary +
        (decisions.length
          ? " Последнее решение · " +
            decisions.at(-1)!.text.replace("Решение совета: ", "")
          : ""),
    ],
    [
      "Паспорт государства",
      c.name +
        " · " +
        c.form +
        " · " +
        (ps.length ? w.provinces[c.capital].city : "утрачена столица"),
    ],
    [
      "Исполнение указов",
      list(
        w.journal
          .slice(w.reports.at(-1)?.lastEntry ?? 0)
          .filter(
            (e) =>
              e.actor === id && e.at >= from && e.text.startsWith("Подписан"),
          )
          .map((e) => e.text),
      ),
    ],
    [
      "Экономика",
      "Индекс " +
        fmt(opening.economy, 2) +
        " → " +
        fmt(m.economy, 2) +
        ". Уровень цен " +
        fmt(c.prices * 100, 1) +
        "% от начального.",
    ],
    [
      "Бюджет",
      "Казна в начале " +
        fmt(balance.open) +
        " ₽. Доходы " +
        fmt(balance.income) +
        ", расходы " +
        fmt(balance.expense) +
        ", займы " +
        fmt(balance.loans) +
        ", погашено " +
        fmt(balance.repaid) +
        ", прочие операции " +
        fmt(balance.other) +
        " ₽. Остаток " +
        fmt(balance.close) +
        " ₽.",
    ],
    [
      "Демография",
      fmt(opening.pop) +
        " → " +
        fmt(m.pop) +
        " жителей. Прирост за период " +
        fmt(m.pop - opening.pop) +
        ". Ожидаемая продолжительность жизни " +
        fmt(m.life, 1) +
        " лет.",
    ],
    [
      "Внутренняя политика",
      "Стабильность " +
        fmt(m.stability, 1) +
        "/100. Авторитет " +
        fmt(c.authority) +
        "/100.",
    ],
    [
      "Дипломатия",
      "Договоры: " +
        w.treaties.filter((t) => [t.a, t.b].includes(id)).length +
        ". Конфликты: " +
        w.wars.filter((t) => [t.a, t.b].includes(id)).length +
        ".",
    ],
    [
      "Династия",
      c.people[c.ruler].name +
        " · " +
        c.people[c.ruler].house +
        ". " +
        (successions.length ? successions.at(-1)!.text + " " : "") +
        "Возраст " +
        Math.floor((w.at - c.people[c.ruler].born) / 12) +
        ".",
    ],
    [
      "Наука",
      fmt(c.knowledge, 1) +
        " единиц знаний. Открытия: " +
        (c.tech.map((t) => techNames[t]).join(", ") || "пока нет") +
        ".",
    ],
    [
      "Образование",
      "Грамотность населения " +
        fmt(opening.literacy, 2) +
        "% → " +
        fmt(m.literacy, 2) +
        "%. Расходы по статье образования за период — " +
        fmt(balance.education) +
        " ₽.",
    ],
    [
      "Строительство",
      list(
        entries
          .filter((e) => e.text.startsWith("Завершено"))
          .map((e) => e.text),
      ),
    ],
    [
      "Национальные проекты",
      list(
        c.projects.map(
          (t) => t.name + " · " + Math.floor((t.done / t.months) * 100) + "%",
        ),
      ),
    ],
    [
      "Мировое положение",
      "Место по мощи: " +
        (1 +
          Object.values(w.countries).filter(
            (o) => lands(w, o.id).length && o.power > c.power,
          ).length) +
        ".",
    ],
    [
      "Риски и возможности",
      c.debt > c.baseRevenue
        ? "Высокая долговая нагрузка."
        : c.cash < c.baseCost / 6
          ? "Кассовый резерв меньше двух месяцев расходов."
          : c.stability < 50
            ? "Внутренние противоречия усилились."
            : "Казна позволяет планировать долгосрочные вложения.",
    ],
    [
      "Рекомендации советника",
      balance.expense > balance.income
        ? "Доходы периода ниже расходов. Перед подписанием новых строек проверьте смету и оставшиеся взносы."
        : c.debt > 0
          ? "Рассмотрите погашение долга, чтобы сократить проценты."
          : m.literacy < 40
            ? "Грамотность ниже 40%. Проверьте возможность открытия школы в провинциях."
            : "Сопоставьте свободную казну со стоимостью проектов следующего совета.",
    ],
  ];
  w.reports.push({
    from,
    to: w.at,
    actor: id,
    lines,
    balance,
    opening,
    rulers: t.baseline.ruler && [
      ...t.baseline.ruler,
      c.people[c.ruler].name,
      ageAt(w, c.people[c.ruler]),
    ],
    closing: m,
    firstEntry: logStart,
    lastEntry: w.journal.length,
    originalStart: t.start,
    target: t.target,
  });
  delete t.baseline;
}
function simulate(w: World, steps: number) {
  const c = w.countries[w.opts.player];
  for (let i = 0; i < steps; i++) {
    for (const o of Object.values(w.countries)) {
      if (!lands(w, o.id).length) continue;
      monthly(w, o, plan(w, o));
    }
    migrate(w);
    for (const [id, duty] of Object.entries(exchange(w))) {
      if (duty === 0) continue;
      const c = w.countries[id],
        l = emptyLedger(c.cash);
      l.customs = duty;
      l.tradeDuty = duty;
      settle(w, c, l);
    }
    w.at++;
    historicalCalendar(w);
    conflicts(w);
    if (w.at % 12 === 2) {
      for (const o of Object.values(w.countries)) agent(w, o);
      checkpoint(w);
    }
    contextualScene(w);
    if (
      !w.pending &&
      w.opts.events !== "Отключены" &&
      random(w) <
        { Редкие: 0.001, Обычные: 0.004, Частые: 0.016 }[w.opts.events]
    ) {
      const special = random(w);
      const early = w.at < 1550 * 12;
      const hasTrade = w.treaties.some(
        (t) => t.kind === "Торговля" && [t.a, t.b].includes(c.id),
      );
      const cooldown = { Редкие: 96, Обычные: 72, Частые: 36 }[w.opts.events];
      if (
        early &&
        c.trade >= 78 &&
        hasTrade &&
        special < 0.36 &&
        sceneReady(w, "fair", cooldown)
      ) {
        w.pending = {
          kind: "fair",
          title: "Грамота о международной ярмарке",
          body: "Купцы из договорных земель просят учредить ежегодную ярмарку. Вложения расширят торговлю и укрепят авторитет совета.",
        };
      } else if (
        early &&
        c.form.includes("еспублика") &&
        c.stability >= 54 &&
        c.authority > 50 &&
        special > 0.78 &&
        sceneReady(w, "charter", cooldown)
      ) {
        w.pending = {
          kind: "charter",
          title: "Вече требует грамоту вольностей",
          body: "Общины требуют закрепить свои права. Грамота усилит доверие и торговлю за счёт части полномочий правителя.",
        };
      } else {
        const harvestFirst = random(w) < 0.5;
        const available = [
          harvestFirst ? "harvest" : "petition",
          harvestFirst ? "petition" : "harvest",
        ].find((kind) => sceneReady(w, kind, cooldown));
        if (!available) continue;
        const harvest = available === "harvest";
        if (harvest) {
          c.market.goods.grain.stock *= 0.8;
          for (const p of lands(w, c.id)) p.grain = Math.max(0, p.grain - 18);
        }
        w.pending = {
          kind: harvest ? "harvest" : "petition",
          title: harvest ? "Скудный урожай" : "Прошение городских общин",
          body: harvest
            ? "Запасы зерна сократились. Общины просят открыть государственные склады."
            : "Купцы и ремесленники просят средств на помощь нуждающимся семьям.",
        };
      }
      log(w, c.id, w.pending.title);
    }
    if (w.pending || !lands(w, c.id).length) break;
  }
}
function advanceSegment(w: World, step: number) {
  const t = w.turn!;
  t.baseline ??= baseline(w);
  simulate(w, Math.min(step, t.target - w.at));
  w.remaining = t.target - w.at;
  t.reason = null;
  t.status = "running";
  if (!lands(w, w.opts.player).length) {
    w.pending = null;
    t.status = "cancelled";
    t.reason = "land";
    w.remaining = 0;
  } else if (w.pending) {
    t.status = "paused";
    t.reason = "event";
  } else if (!w.remaining) {
    t.status = "completed";
    t.reason = w.at >= w.opts.endYear * 12 ? "limit" : "completed";
  }
  if (t.status !== "running") checkpoint(w);
  if (t.status === "completed" || t.status === "cancelled") report(w);
}
export function advance(w: World, months: number, auto = false, step = 1200) {
  if (w.pending) throw Error("Сначала рассмотрите срочное событие");
  if (!lands(w, w.opts.player).length) throw Error("Выберите другую державу");
  if (w.turn && ["paused", "running"].includes(w.turn.status))
    return resume(w, auto, step);
  const target = Math.min(w.at + months, w.opts.endYear * 12);
  if (target <= w.at)
    throw Error("Кампания завершена. Можно продлить её в разделе государства.");
  w.turn = { start: w.at, target, status: "running", reason: null, auto };
  advanceSegment(w, step);
}
export function resume(w: World, auto?: boolean, step = 1200) {
  if (w.pending) throw Error("Сначала рассмотрите срочное событие");
  const t = w.turn;
  if (!t || !["running", "paused"].includes(t.status) || !w.remaining)
    throw Error("Нет приостановленного хода");
  if (!lands(w, w.opts.player).length) throw Error("Выберите другую державу");
  if (auto !== undefined) t.auto = auto;
  advanceSegment(w, step);
}
export function finishTurn(w: World) {
  if (w.pending) throw Error("Сначала рассмотрите срочное событие");
  const c = w.countries[w.opts.player],
    t = w.turn;
  if (!t || !["running", "paused"].includes(t.status))
    throw Error("Нет незавершённого периода");
  t.status = "completed";
  t.baseline ??= baseline(w);
  t.reason = "player";
  w.remaining = 0;
  log(w, c.id, "Период завершён досрочно. Остаток срока снят с учёта.");
  checkpoint(w);
  report(w);
}
export function cancelTurn(w: World) {
  if (w.pending) throw Error("Сначала рассмотрите срочное событие");
  const c = w.countries[w.opts.player],
    t = w.turn;
  if (!t || !["running", "paused"].includes(t.status))
    throw Error("Нет незавершённого периода");
  t.status = "cancelled";
  t.baseline ??= baseline(w);
  t.reason = "player";
  w.remaining = 0;
  log(w, c.id, "Текущий период отменён. Прошедшие месяцы сохранены.");
  checkpoint(w);
  report(w);
}
export function apply(w: World, input: Command) {
  const cmd = command.parse(input),
    c = w.countries[w.opts.player];
  if (
    w.pending &&
    cmd.type !== "event" &&
    cmd.type !== "order" &&
    cmd.type !== "switch" &&
    cmd.type !== "note"
  )
    throw Error("Рассмотрите событие совета");
  if (!lands(w, c.id).length && cmd.type !== "switch")
    throw Error("Выберите другую державу");
  if (cmd.type === "order" || cmd.type === "audience") {
    if (w.turn?.status === "running")
      throw Error(
        "Приостановите расчёт и завершите текущий период перед новой аудиенцией.",
      );
    const brief = cmd.type === "audience" ? audience(w, cmd.role) : null;
    const proposal =
      cmd.type === "order" ? prepareOrder(w, cmd.text) : brief?.order;
    if (cmd.type === "order" && proposal?.command.type === "event") {
      apply(w, proposal.command);
      w.scenes!.at(-1)!.input = cmd.text;
      return w;
    }
    const accepted = cmd.type === "order" || cmd.accept;
    const before = w.journal.length;
    let result = "Совет отложен. Действующая политика сохранена.";
    if (accepted) {
      if (!proposal) throw Error(brief?.blocked || "Указ недоступен");
      apply(w, proposal.command);
      result = w.journal
        .slice(before)
        .map((e) => e.text)
        .join(" ")
        .slice(0, 1600);
    } else w.rev++;
    (w.audiences ??= []).push({
      at: w.at,
      actor: c.id,
      after: w.journal.length,
      before,
      ...(cmd.type === "audience" && brief
        ? { role: cmd.role, speaker: brief.name, tenure: brief.seat }
        : {}),
      input:
        cmd.type === "order"
          ? cmd.text
          : accepted
            ? "Утвердить предложение"
            : "Оставить политику",
      counsel: (brief?.speech || proposal?.title || "").slice(0, 1600),
      ...(brief?.opposition ? { opposition: brief.opposition } : {}),
      result,
      accepted,
    });
    return w;
  }
  switch (cmd.type) {
    case "note":
      log(w, c.id, "Запись советника: " + cmd.text);
      break;
    case "turn": {
      const action = cmd.action || "start";
      if (action === "continue") resume(w, cmd.auto, cmd.step);
      else if (action === "finish") finishTurn(w);
      else if (action === "cancel") cancelTurn(w);
      else {
        if (!cmd.months) throw Error("Укажите длительность хода");
        advance(w, cmd.months, cmd.auto ?? false, cmd.step);
      }
      break;
    }
    case "event":
      if (w.turn?.status === "paused") w.turn.baseline ??= baseline(w);
      resolveScene(w, cmd.choice);
      if (w.turn?.status === "paused" && !w.remaining && !w.pending) {
        w.turn.status = "completed";
        w.turn.reason = w.at === w.opts.endYear * 12 ? "limit" : "completed";
        report(w);
      }
      break;
    case "decrees":
      enact(w, c, cmd.ids, cmd.place || c.capital);
      break;
    case "diplomacy":
      diplomacy(w, c, cmd);
      break;
    case "heraldry":
      c.insignia = cmd.insignia;
      log(
        w,
        c.id,
        "Утверждены герб, знамя и титул «" + cmd.insignia.title + "».",
      );
      break;
    case "law": {
      if (c.form.includes("еспублика") && cmd.law !== "Выборы совета")
        throw Error("Для наследственной власти нужна монархия");
      if (c.law === cmd.law) throw Error("Этот закон уже действует");
      money(w, c, 600);
      c.law = cmd.law;
      delete c.designatedHeir;
      c.stability = clamp(c.stability - 3);
      log(w, c.id, "Принят закон о преемстве: " + cmd.law + ".");
      break;
    }
    case "heir":
      heir(w, c, cmd.action);
      break;
    case "custom":
      if (!byId[cmd.kind]?.months) throw Error("Неверная основа проекта");
      enact(w, c, [cmd.kind], cmd.place, cmd.name.trim());
      break;
    case "project": {
      const t = c.projects[cmd.index];
      if (!t) throw Error("Проект не найден");
      if (cmd.action === "pause") t.paused = !t.paused;
      else if (cmd.action === "cancel") c.projects.splice(cmd.index, 1);
      else {
        if (t.months > 120) throw Error("Достигнут предел сметы");
        t.cost += Math.ceil(t.cost * 0.25);
        t.months += 6;
      }
      log(
        w,
        c.id,
        "Изменён проект «" +
          t.name +
          "»: " +
          {
            pause: t.paused ? "приостановлен" : "возобновлён",
            cancel: "отменён",
            expand: "смета увеличена",
          }[cmd.action] +
          ".",
      );
      break;
    }
    case "city": {
      const p = w.provinces[cmd.place];
      if (p?.owner !== c.id) throw Error("Требуется собственная провинция");
      if (cmd.action === "capital") {
        money(w, c, 1500);
        c.capital = p.id;
      } else if (cmd.action === "rename") p.city = cmd.name.trim();
      else {
        if (p.buildings.includes("borough")) throw Error("Посад уже основан");
        money(w, c, 1800);
        p.buildings.push("borough");
        p.towns.push(cmd.name.trim());
        p.urban = clamp(p.urban + 2);
        p.infra = clamp(p.infra + 3);
      }
      log(
        w,
        c.id,
        cmd.action === "capital"
          ? "Столица перенесена в " + p.city + "."
          : cmd.action === "rename"
            ? "Город получил имя " + p.city + "."
            : "Основан посад «" + cmd.name + "» при городе " + p.city + ".",
      );
      break;
    }
    case "government": {
      if (c.form === cmd.form && c.name === cmd.name.trim())
        throw Error("Эта государственная грамота уже действует");
      if (c.stability < 50) throw Error("Требуется стабильность не ниже 50");
      if (
        cmd.form === "Империя" &&
        (lands(w, c.id).length < 5 || c.authority < 60)
      )
        throw Error("Для империи нужны 5 провинций и авторитет 60");
      money(w, c, 1800);
      c.form = cmd.form;
      c.law = cmd.form.includes("еспублика") ? "Выборы совета" : "Первородство";
      delete c.designatedHeir;
      c.name = cmd.name.trim();
      c.stability = clamp(c.stability - 8);
      c.authority = clamp(c.authority + 3);
      log(
        w,
        c.id,
        "Принята государственная грамота. " + c.name + " · " + c.form + ".",
      );
      break;
    }
    case "director": {
      if (w.opts.mode !== "Режим режиссёра")
        throw Error("Требуется режим режиссёра");
      if (cmd.event === "Расцвет") {
        c.economy += 10;
        c.stability = clamp(c.stability + 8);
      } else if (cmd.event === "Кризис власти")
        c.stability = clamp(c.stability - 28);
      else if (cmd.event === "Неурожай") {
        c.market.goods.grain.stock *= 0.5;
        for (const p of lands(w, c.id)) p.grain *= 0.5;
      } else {
        for (const p of [...lands(w, c.id)]) {
          const home = Object.values(defs).find(
            (d) => d.id !== c.id && d.provinces.some((q) => q.id === p.id),
          );
          const neighbours = Object.values(w.countries).filter(
            (o) => o.id !== c.id && lands(w, o.id).length,
          );
          const nearestId = neighbours.sort(
            (a, b) =>
              nearest(w, a.id, c.id).distance - nearest(w, b.id, c.id).distance,
          )[0]?.id;
          const recipient = home?.id || nearestId;
          if (!recipient) throw Error("Нет державы для урегулирования распада");
          transfer(w, p.id, recipient);
        }
      }
      log(w, c.id, "Режиссёрское событие: " + cmd.event + ".");
      break;
    }
    case "switch":
      if (lands(w, c.id).length && w.opts.mode !== "Режим режиссёра")
        throw Error(
          "Смена державы доступна после распада или в режиме режиссёра",
        );
      if (!lands(w, cmd.target).length) throw Error("Держава отсутствует");
      w.opts.player = cmd.target;
      w.pending = null;
      w.remaining = 0;
      w.turn = null;
      w.lastSigned = {};
      delete w.lastOffer;
      delete w.declinedTrade;
      log(w, cmd.target, "Игрок принял управление державой.");
      break;
    case "extend":
      if (cmd.year <= w.opts.endYear)
        throw Error("Новый год окончания должен быть позднее");
      w.opts.endYear = cmd.year;
      break;
  }
  if (cmd.type !== "turn") checkpoint(w);
  w.rev++;
  return w;
}
export function validate(raw: unknown): World {
  const header = z.object({ version: z.number().int() }).parse(raw);
  if (header.version === 1) {
    const legacy = z
      .object({
        countries: z.record(
          z.string(),
          z
            .object({
              basePop: z.number().positive(),
              baseRevenue: z.number().positive(),
            })
            .passthrough(),
        ),
        provinces: z.record(
          z.string(),
          z.object({ pop: z.number().int().nonnegative() }).passthrough(),
        ),
      })
      .passthrough()
      .parse(raw);
    raw = {
      ...legacy,
      version: 2,
      countries: Object.fromEntries(
        Object.entries(legacy.countries).map(([id, c]) => [
          id,
          { ...c, market: foundingMarket(c.basePop, c.baseRevenue) },
        ]),
      ),
      provinces: Object.fromEntries(
        Object.entries(legacy.provinces).map(([id, p]) => [
          id,
          { ...p, census: foundingCensus(p.pop), towns: [] },
        ]),
      ),
    };
  }
  const w = schema.parse(raw);
  // Save v0.1.0 stored only the remaining months, without the period metadata.
  if (!w.turn && w.remaining > 0)
    w.turn = {
      start: w.reports.at(-1)?.to === w.at ? w.reports.at(-1)!.from : w.at,
      target: w.at + w.remaining,
      status: "paused",
      reason: "event",
      auto: false,
    };
  if (w.turn) {
    if (
      w.turn.start < campaignStart(w, start) ||
      w.turn.start > w.at ||
      w.turn.target < w.at ||
      w.turn.target > w.opts.endYear * 12 ||
      w.turn.target - w.turn.start > 1200
    )
      throw Error("Повреждено состояние хода");
    w.remaining = Math.max(0, w.turn.target - w.at);
    if (w.turn.status === "completed" || w.turn.status === "cancelled")
      w.remaining = 0;
  }
  if (
    w.at < campaignStart(w, start) ||
    w.at > w.opts.endYear * 12 ||
    !w.countries[w.opts.player]
  )
    throw Error("Нарушена хронология кампании");
  const founding = w.campaign === "peter" ? peterScenario : scenario;
  const foundingPlaces = new Set(
    founding.flatMap((c) => c.provinces.map((p) => p.id)),
  );
  if (
    founding.some((c) => !w.countries[c.id]) ||
    Object.keys(w.provinces).length !== foundingPlaces.size
  )
    throw Error("Неполный состав мира");
  for (const [id, p] of Object.entries(w.provinces))
    if (
      !foundingPlaces.has(id) ||
      p.id !== id ||
      !w.countries[p.owner] ||
      p.census.young + p.census.old + p.census.employed > p.pop
    )
      throw Error("Повреждена провинция");
  for (const [id, c] of Object.entries(w.countries)) {
    if (
      (!defs[id] &&
        (!c.founding ||
          !id.startsWith("state-") ||
          !w.countries[c.founding.parent] ||
          c.founding.parent === id ||
          !allPlaces[c.founding.province] ||
          c.founding.at < campaignStart(w, start) ||
          c.founding.at > w.at)) ||
      id !== c.id ||
      !c.people[c.ruler] ||
      (c.heir !== null && !c.people[c.heir]) ||
      (c.designatedHeir !== undefined && !c.people[c.designatedHeir]) ||
      !w.history[id]?.length ||
      !w.annual[id] ||
      !allPlaces[c.capital] ||
      (lands(w, id).length && w.provinces[c.capital].owner !== id) ||
      c.tech.some((t) => !techNames[t])
    )
      throw Error("Повреждена держава");
    if (
      c.people.some(
        (p) =>
          (w.campaign === "peter" && p.born > w.at) ||
          (p.historical !== undefined && !figure(p.historical)) ||
          (p.parent !== null && !c.people[p.parent]) ||
          (p.spouse && !w.countries[p.spouse.country]?.people[p.spouse.index]),
      )
    )
      throw Error("Повреждены родственные связи");
    if (
      c.projects.some(
        (t) =>
          !byId[t.kind] ||
          w.provinces[t.place]?.owner !== id ||
          t.paid > t.cost ||
          t.done >= t.months,
      )
    )
      throw Error("Повреждён проект");
    for (const l of Object.values(w.annual[id]))
      if (
        l.close !==
          l.open + l.income - l.expense + l.loans - l.repaid + l.other ||
        l.income !== l.tax + l.customs + l.assets ||
        l.expense !==
          l.admin +
            l.social +
            l.education +
            l.works +
            l.interest +
            l.investment ||
        (l.tradeDuty ?? 0) > l.customs ||
        (l.warCost ?? 0) > l.admin ||
        (l.merchantOutlay ?? 0) > l.expense
      )
        throw Error("Неверный финансовый баланс");
  }
  for (const scene of w.scenes ?? [])
    if (
      !w.countries[scene.actor] ||
      scene.at > w.at ||
      scene.before > scene.after ||
      scene.after > w.journal.length
    )
      throw Error("Повреждена запись повествования");
  if (w.pending && !validStory(w.pending, w))
    throw Error("Недопустимое продолжение сцены");
  for (const item of w.sceneQueue ?? []) {
    const previous = w.scenes?.[item.previous];
    if (
      !Object.hasOwn(allStories, item.scenario) ||
      !w.countries[item.actor] ||
      previous?.actor !== item.actor ||
      previous.episode !== item.episode ||
      item.due <= previous.at ||
      (item.place && !w.provinces[item.place])
    )
      throw Error("Повреждено отложенное событие");
  }
  if (w.pending?.place && w.provinces[w.pending.place]?.owner !== w.opts.player)
    throw Error("Недоступна провинция события");
  if (
    w.pending &&
    ["offer", "relief", "peace", "border"].includes(w.pending.kind) &&
    !w.pending.target
  )
    throw Error("Не указан участник события");
  for (const entry of w.audiences ?? [])
    if (
      !w.countries[entry.actor] ||
      entry.after > w.journal.length ||
      (entry.before ?? 0) > entry.after ||
      entry.at > w.at
    )
      throw Error("Повреждена история аудиенций");
  for (const entry of w.journal)
    if (
      !w.countries[entry.actor] ||
      entry.participants?.some((id) => !w.countries[id])
    )
      throw Error("Неизвестный участник летописи");
  for (const act of w.acts ?? [])
    if (!w.countries[act.actor] || act.at > w.at)
      throw Error("Повреждён реестр указов");
  for (const t of [...w.treaties, ...w.wars])
    if (!w.countries[t.a] || !w.countries[t.b] || t.a === t.b)
      throw Error("Неизвестный участник договора");
  if (w.pending?.target && !w.countries[w.pending.target])
    throw Error("Неизвестный участник события");
  if (
    w.pending?.kind === "peace" &&
    !w.wars.some(
      (t) => pair(t.a, t.b) === pair(w.opts.player, w.pending!.target || ""),
    )
  )
    throw Error("Не найден конфликт");
  return w;
}
