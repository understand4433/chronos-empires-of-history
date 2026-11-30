import {
  eraAt,
  figure,
  figures,
  month,
  peterStart,
  russianRealm,
} from "./history1705.ts";
import { demographicPhase } from "./demography.ts";
import { foundingMarket, foundingCensus } from "./market.ts";
import { options, difficultyNames } from "./model.ts";
import type { World, Country, Options, Metric, Ledger } from "./model.ts";
import {
  scenario,
  peterScenario,
  pair,
  start,
  lands,
  clamp,
  fmt,
  originalOwner,
} from "./catalog.ts";
export function random(w: World) {
  w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0;
  return w.rng / 4294967296;
}
type Entry = World["journal"][number];
export function log(
  w: World,
  actor: string,
  text: string,
  category?: Entry["category"],
  participants?: string[],
) {
  w.journal.push({
    actor,
    text,
    at: w.at,
    ...(category && { category }),
    ...(participants && { participants }),
  });
}
export function emptyLedger(open: number): Ledger {
  return {
    open,
    income: 0,
    expense: 0,
    loans: 0,
    repaid: 0,
    other: 0,
    close: open,
    tax: 0,
    customs: 0,
    assets: 0,
    admin: 0,
    social: 0,
    education: 0,
    works: 0,
    interest: 0,
    investment: 0,
  };
}
export function merge(to: Ledger, l: Ledger) {
  for (const key of Object.keys(l) as (keyof Ledger)[])
    if (key !== "open" && key !== "close")
      to[key] = (to[key] ?? 0) + (l[key] ?? 0);
  to.close = l.close;
}
export function settle(w: World, c: Country, l: Ledger) {
  l.income = l.tax + l.customs + l.assets;
  l.expense =
    l.admin + l.social + l.education + l.works + l.interest + l.investment;
  const balance = l.open + l.income - l.expense - l.repaid + l.other;
  l.loans = Math.max(0, -balance);
  l.close = balance + l.loans;
  c.cash = l.close;
  c.debt += l.loans - l.repaid + (l.debtAdjustment ?? 0);
  c.reserve += l.reserveChange ?? 0;
  c.market.purse += l.merchantOutlay ?? 0;
  const year = String(Math.floor(w.at / 12)),
    book = w.annual[c.id];
  merge((book[year] ??= emptyLedger(l.open)), l);
}
export function realTaxBase(w: World, c: Country) {
  const productivity = Math.pow(demographicPhase(w.at - 2).yield, 0.55);
  const conditions =
    c.demand > 0 ? clamp(c.production / c.demand, 0.65, 1.4) : 1;
  return (
    (c.baseRevenue * c.economy * productivity * (0.8 + conditions * 0.2)) / 100
  );
}
export function plan(w: World, c: Country) {
  const ps = lands(w, c.id),
    pop = ps.reduce((t, p) => t + p.pop, 0),
    ratio = pop / c.basePop;
  const livingStandard =
    c.production > 0
      ? Math.max(0.7, Math.min(1.13, c.production / Math.max(1, c.demand)))
      : 1;
  const taxCapacity = 1 / (1 + Math.max(0, ratio - 1) * 0.12);
  const base = realTaxBase(w, c) * ratio * c.prices;
  const hardship = [0.91, 0.96, 1, 1.07, 1.15][
    difficultyNames.indexOf(w.opts.difficulty)
  ];
  const cost =
    (c.baseCost -
      (c.id === "nov" ? 105 : Math.round(c.baseRevenue * 0.16 * 0.05))) *
    ratio *
    Math.pow(demographicPhase(w.at - 2).yield, 0.55) *
    c.prices *
    hardship;
  const buildings = ps.reduce((s, p) => s + p.buildings.length, 0);
  const era = w.campaign === "peter" ? eraAt(w.at) : undefined;
  const l = emptyLedger(c.cash);
  l.tax = Math.round(base * 0.65 * c.tax * livingStandard * taxCapacity);
  l.customs = Math.round(
    base *
      0.23 *
      (0.5 + c.trade / (2 * (c.id === "nov" ? 84 : 62))) *
      (era?.trade ?? 1),
  );
  l.assets = Math.round(base * 0.12);
  const serviceLoad =
    ps.reduce(
      (sum, p) =>
        sum +
        Math.max(0, p.urban - 16) * p.pop * 0.0017 +
        0.5 * Math.max(0, p.census.old - p.pop * 0.085),
      0,
    ) / Math.max(1, pop);
  l.social = Math.round(cost * (0.14 + serviceLoad));
  l.education = Math.round(cost * 0.08 + buildings * 14);
  l.works = Math.round(
    cost * 0.19 +
      buildings * 25 +
      ps.reduce(
        (sum, p) => sum + (Math.max(0, p.infra - 35) * p.pop) / c.basePop,
        0,
      ) *
        c.baseCost *
        0.0035,
  );
  l.warCost = w.wars
    .filter((a) => a.a === c.id || a.b === c.id)
    .reduce(
      (sum, war) =>
        sum +
        Math.round(base * (war.history === "northern-war" ? 0.125 : 0.22)),
      0,
    );
  l.admin =
    Math.round(cost) -
    Math.round(cost * 0.14) -
    Math.round(cost * 0.08) -
    Math.round(cost * 0.19) +
    l.warCost;
  const integration =
    ps.reduce((sum, p) => sum + ((100 - p.integration) / 100) * p.pop, 0) /
    Math.max(pop, 1);
  l.tax = Math.round(l.tax * (1 - integration * 0.2));
  l.admin += Math.round(
    cost *
      integration *
      (w.acts?.some((a) => a.actor === c.id && a.id === "senate")
        ? 0.09
        : 0.16),
  );
  l.admin += Math.round(Math.max(0, c.cash + c.reserve - base * 2) * 0.016);
  l.interest = Math.round(
    c.debt *
      (0.05 +
        Math.min(0.12, 0.035 * Math.max(0, c.debt / Math.max(1, base) - 0.7))),
  );
  l.investment = c.projects
    .filter((p) => !p.paused)
    .reduce(
      (s, p) =>
        s +
        Math.min(
          p.cost - p.paid,
          Math.ceil((p.cost - p.paid) / (p.months - p.done)) * 12,
        ),
      0,
    );
  l.income = l.tax + l.customs + l.assets;
  l.expense =
    l.admin + l.social + l.education + l.works + l.interest + l.investment;
  return l;
}
export function metric(w: World, c: Country): Metric {
  const ps = lands(w, c.id),
    pop = ps.reduce((s, p) => s + p.pop, 0),
    mean = (k: "school" | "health") =>
      ps.reduce((s, p) => s + p[k] * p.pop, 0) / Math.max(1, pop);
  return {
    at: w.at,
    pop,
    area: ps.reduce((s, p) => s + p.area, 0),
    cash: c.cash,
    debt: c.debt,
    economy: c.economy,
    perCapita: (realTaxBase(w, c) * 8) / c.basePop,
    literacy: mean("school"),
    life:
      20 +
      mean("health") * 0.5 +
      demographicPhase(w.at).life -
      demographicPhase(start).life,
    stability: c.stability,
    power: c.power,
    science: c.tech.length,
  };
}
export function checkpoint(w: World) {
  for (const c of Object.values(w.countries)) {
    const h = w.history[c.id],
      m = metric(w, c);
    if (h.at(-1)?.at === w.at) h[h.length - 1] = m;
    else h.push(m);
  }
}
export const basic: Options = {
  player: "nov",
  name: "",
  house: "",
  seed: 14000301,
  difficulty: "Нормальная",
  mode: "Исторический реализм",
  events: "Обычные",
  endYear: 2026,
};
export function createPeter(
  identifier: string,
  seed = 17050101,
  preferredDifficulty = basic.difficulty as string,
): World {
  const difficulty =
    difficultyNames.find((name) => name === preferredDifficulty) ??
    basic.difficulty;
  return create(
    { ...basic, player: russianRealm, seed, difficulty },
    identifier,
    true,
  );
}
export function create(
  input: Options,
  identifier: string,
  peter = false,
): World {
  const opts = options.parse(input);
  const founding = peter ? peterScenario : scenario;
  if (!founding.some((d) => d.id === opts.player))
    throw Error("Неизвестная держава");
  const began = peter ? peterStart : start;
  const w: World = {
    version: 2,
    id: identifier,
    rev: 0,
    opts,
    at: began,
    ...(peter && { campaign: "peter" as const }),
    rng: opts.seed,
    countries: {},
    provinces: {},
    annual: {},
    history: {},
    relations: {},
    treaties: [],
    wars: [],
    journal: [],
    reports: [],
    pending: null,
    remaining: 0,
    turn: null,
    lastSigned: {},
  };
  for (const d of founding) {
    const nov = d.id === "nov",
      rev = nov ? 12400 : Math.round(11100 * (d.pop / 320000) ** 0.76),
      house = (d.id === opts.player && opts.house) || d.house;
    const historic = "figure" in d ? String(d.figure) : undefined;
    const leader = figure(historic);
    const born =
      leader?.born ?? began - (nov ? 44 : 32 + Math.floor(random(w) * 18)) * 12;
    const person = (name: string, born: number, parent: number | null) => ({
      name,
      born,
      parent,
      house,
      spouse: null,
      died: null,
      skill: Math.round(48 + random(w) * 35),
      diplomacy: Math.round(40 + random(w) * 43),
      health: 82,
    });
    const c: Country = {
      law: d.form.includes("еспублика") ? "Выборы совета" : "Первородство",
      market: foundingMarket(d.pop, rev),
      id: d.id,
      name: d.name,
      form: d.form,
      capital: d.provinces[0].id,
      basePop: d.pop,
      baseRevenue: rev,
      baseCost: nov ? 10800 : Math.round(rev * 0.87),
      cash: nov ? 18500 : Math.round(rev * 1.4),
      debt: nov ? 2100 : Math.round(rev * 0.16),
      reserve: 0,
      tax: 1,
      economy: 100,
      power: nov ? 92 : Math.round(85 * (d.pop / 320000) ** 0.22),
      stability: 68,
      trade: nov ? 84 : 62,
      defence: nov ? 46 : 53,
      authority: 64,
      prices: 1,
      tech: [],
      knowledge: 8,
      ruler: 0,
      reignStarted: began,
      people: [
        {
          ...person((d.id === opts.player && opts.name) || d.ruler, born, null),
          ...(historic && { historical: historic }),
        },
        ...(peter
          ? d.id === russianRealm
            ? [
                {
                  ...person(figures.alexei.name, figures.alexei.born, 0),
                  historical: "alexei",
                },
              ]
            : []
          : [person(successorName(w, d.id), born + 25 * 12, 0)]),
      ],
      heir: !peter || d.id === russianRealm ? 1 : null,
      projects: [],
      defaultAt: -10000,
      production: 0,
      demand: 0,
      migration: 0,
    };
    w.countries[d.id] = c;
    w.history[d.id] = [];
    w.annual[d.id] = {};
    let left = d.pop;
    d.provinces.forEach((p, i) => {
      const pop =
        i === d.provinces.length - 1
          ? left
          : Math.round(
              (d.pop * (d.provinces.length - i)) /
                ((d.provinces.length * (d.provinces.length + 1)) / 2),
            );
      left -= pop;
      w.provinces[p.id] = {
        integration: 100,
        census: foundingCensus(pop),
        towns: [],
        id: p.id,
        name: p.name,
        owner: d.id,
        city: p.city,
        pop,
        area: d.area / d.provinces.length,
        infra: nov ? 35 : i === 0 ? 42 : 28 + (p.lat < 50 ? 4 : 0),
        school: nov ? 11.5 : i === 0 ? 15 : 8,
        health: nov ? 25 : 24 + (p.lat < 50 ? 3 : 0),
        urban: nov ? 12 : i === 0 ? 18 : 8,
        grain: nov ? 80 : 74 + (p.lat < 50 ? 8 : 0),
        culture: d.culture,
        faith: d.faith,
        buildings: [],
      };
    });
  }
  if (peter) {
    const c = w.countries[russianRealm];
    c.tech.push("press", "mechanics");
    c.knowledge = 18;
    c.trade = 64;
    c.defence = 60;
    c.stability = 62;
    w.provinces["p-neva"].integration = 58;
    w.provinces["p-neva"].pop = 23000;
    w.provinces["p-neva"].census = foundingCensus(23000);
    const settlements = lands(w, c.id).filter((p) => p.id !== "p-neva");
    const scale =
      (c.basePop - w.provinces["p-neva"].pop) /
      settlements.reduce((sum, p) => sum + p.pop, 0);
    let population = c.basePop - w.provinces["p-neva"].pop;
    for (const [index, p] of settlements.entries()) {
      p.pop =
        index === settlements.length - 1
          ? population
          : Math.round(p.pop * scale);
      population -= p.pop;
      p.census = foundingCensus(p.pop);
    }
    w.provinces["p-neva"].buildings.push("port", "watch");
    w.provinces["p-arkhangelsk"].buildings.push("port");
    w.wars.push({
      a: russianRealm,
      b: "p-swe",
      start: month(1700, 8),
      claim: "p-riga",
      score: 0,
      history: "northern-war",
    });
    w.relations[pair(russianRealm, "p-swe")] = -65;
    w.relations[pair(russianRealm, "p-pol")] = 20;
    w.pending = {
      kind: "story",
      scenario: "peter-winter",
      title: "Книги, люди и Балтика",
      body: "Зима 1705 года. Северная война продолжается. Москва должна накормить армию и удержать новую крепость на Неве.",
      episode: "peter-winter",
    };
  }
  for (const [a, b] of peter
    ? []
    : [
        ["den", "nor"],
        ["den", "swe"],
        ["nor", "swe"],
        ["pol", "lit"],
      ])
    w.treaties.push({ a, b, kind: "Союз", at: began });
  log(
    w,
    opts.player,
    "Открыта государственная летопись. " +
      w.countries[opts.player].name +
      " начинает кампанию.",
  );
  checkpoint(w);
  return w;
}
export function successorName(w: World, id: string) {
  const choices = (
    {
      nov: ["Фёдор", "Онисим", "Михаил", "Андрей"],
      mos: ["Иван", "Василий", "Юрий"],
      hor: ["Тимур", "Улуг", "Ахмед"],
      ott: ["Мехмед", "Мурад", "Сулейман"],
      eng: ["Генрих", "Эдуард", "Ричард"],
      fra: ["Людовик", "Карл", "Филипп"],
      byz: ["Иоанн", "Мануил", "Константин"],
      swe: ["Эрик", "Карл", "Олаф"],
      den: ["Кристиан", "Эрик", "Олуф"],
      nor: ["Хокон", "Олаф", "Эрик"],
      pol: ["Ян", "Казимир", "Владислав"],
      lit: ["Казимир", "Александр", "Сигизмунд"],
      hre: ["Фридрих", "Альбрехт", "Карл"],
      liv: ["Конрад", "Готфрид", "Отто"],
    } as Record<string, string[]>
  )[id] ?? ["Иван", "Юрий", "Фёдор"];
  return choices[Math.floor(random(w) * choices.length)];
}
export function selectHeir(c: Country) {
  const ruler = c.people[c.ruler];
  const candidates = c.people
    .map((p, index) => ({ p, index }))
    .filter(
      ({ p, index }) =>
        index !== c.ruler && p.died === null && p.house === ruler.house,
    );
  const byAge = (
    a: (typeof candidates)[number],
    b: (typeof candidates)[number],
  ) => a.p.born - b.p.born || a.index - b.index;
  if (
    c.designatedHeir !== undefined &&
    candidates.some(({ index }) => index === c.designatedHeir)
  )
    return c.designatedHeir;
  if (c.law === "Старшинство") return candidates.sort(byAge)[0]?.index ?? null;
  const children = candidates
    .filter(({ p }) => p.parent === c.ruler)
    .sort(byAge);
  return (
    children[0]?.index ??
    (c.heir !== null && candidates.some(({ index }) => index === c.heir)
      ? c.heir
      : (candidates.filter(({ index }) => index > c.ruler).sort(byAge)[0]
          ?.index ?? null))
  );
}
export function succession(w: World, c: Country, abdicate = false) {
  const old = c.people[c.ruler];
  if (!abdicate) old.died = w.at;
  const republican = c.form.includes("еспублика") || c.law === "Выборы совета";
  const previous = c.ruler;
  c.heir = selectHeir(c);
  if (republican || c.heir === null) {
    c.people.push({
      spouse: null,
      name: successorName(
        w,
        c.founding ? originalOwner[c.founding.province] : c.id,
      ),
      house: republican
        ? random(w) < 0.55
          ? old.house
          : "Дом " +
            successorName(
              w,
              c.founding ? originalOwner[c.founding.province] : c.id,
            )
        : "Дом " +
          successorName(
            w,
            c.founding ? originalOwner[c.founding.province] : c.id,
          ),
      born: w.at - (30 + Math.floor(random(w) * 18)) * 12,
      died: null,
      parent: null,
      health: 87,
      skill: Math.round(40 + random(w) * 45),
      diplomacy: Math.round(38 + random(w) * 46),
    });
    c.ruler = c.people.length - 1;
  } else c.ruler = c.heir;
  const ruler = c.people[c.ruler];
  c.heir = null;
  delete c.designatedHeir;
  c.reignStarted = w.at;
  log(
    w,
    c.id,
    (abdicate ? "Отречение. " : "Скончался правитель " + old.name + ". ") +
      (republican ? "Вече избрало: " : "Власть принимает: ") +
      ruler.name +
      " · " +
      ruler.house +
      "." +
      (ruler.house !== old.house ? " К власти пришёл новый дом." : ""),
    "dynasty",
  );
  c.authority = clamp(40 + ruler.skill * 0.3);
  if (c.ruler !== previous && !republican) c.heir = selectHeir(c);
  if (!republican && w.at - ruler.born < 16 * 12)
    log(
      w,
      c.id,
      "Учреждено регентство до совершеннолетия наследника.",
      "dynasty",
    );
}
export function characters(w: World, c: Country) {
  const ruler = c.people[c.ruler],
    age = (w.at - ruler.born) / 12;
  if (
    w.at - ruler.born === 16 * 12 &&
    !c.form.includes("еспублика") &&
    c.law !== "Выборы совета"
  ) {
    log(
      w,
      c.id,
      "Правитель достиг совершеннолетия и принял государственные полномочия.",
      "dynasty",
    );
  }
  for (const [index, p] of c.people.entries()) {
    if (index === c.ruler || p.died !== null || p.historical) continue;
    const years = (w.at - p.born) / 12;
    p.health = clamp(p.health - (years > 55 ? 0.09 : 0.012));
    if (years > 91 || (years > 55 && random(w) < (years - 54) / 14500)) {
      p.died = w.at;
      if (index === c.heir) c.heir = null;
      log(
        w,
        c.id,
        "Скончался член семьи: " + p.name + " · " + p.house + ".",
        "dynasty",
      );
    }
  }
  const children = c.people.filter(
    (p) => p.parent === c.ruler && p.died === null,
  );
  const childDue =
    children.length === 0 ||
    (age < 57 &&
      children.length < 4 &&
      !ruler.historical &&
      w.at - (c.reignStarted ?? start) >= 60 &&
      w.at - children.at(-1)!.born >= 36);
  if (
    age > 20 &&
    age < 65 &&
    childDue &&
    random(w) < (children.length ? 0.009 : ruler.spouse ? 0.026 : 0.018)
  ) {
    c.people.push({
      spouse: null,
      name: successorName(
        w,
        c.founding ? originalOwner[c.founding.province] : c.id,
      ),
      house: ruler.house,
      born: w.at,
      died: null,
      parent: c.ruler,
      health: 95,
      skill: Math.round(35 + random(w) * 40),
      diplomacy: Math.round(35 + random(w) * 45),
    });
    c.heir = selectHeir(c);
    log(
      w,
      c.id,
      "В семье правителя родился ребёнок: " + c.people.at(-1)!.name + ".",
      "dynasty",
    );
  }
  if (c.heir === null) c.heir = selectHeir(c);
  ruler.health = clamp(ruler.health - (age > 48 ? 0.12 : 0.025));
  if (
    !ruler.historical &&
    (age > 90 ||
      (age > 48 &&
        random(w) < ((age - 47) / 12000) * (1 + (80 - ruler.health) / 120)))
  ) {
    const dispute =
      !c.form.includes("еспублика") &&
      c.law !== "Выборы совета" &&
      selectHeir(c) === null;
    succession(w, c);
    if (dispute && c.id === w.opts.player && !w.pending)
      w.pending = {
        kind: "succession",
        title: "Спор о престоле",
        body: "Совет провозгласил правителя. Сословия требуют подтверждения его прав.",
      };
  }
}
export function money(
  w: World,
  c: Country,
  amount: number,
  kind: "investment" | "reserve" | "transfer" | "repaid" = "investment",
) {
  if (amount > c.cash)
    throw Error(
      "В казне недостаточно средств: требуется " + fmt(amount) + " ₽",
    );
  const l = emptyLedger(c.cash);
  if (kind === "reserve" || kind === "transfer") {
    l.other = -amount;
    if (kind === "reserve") l.reserveChange = amount;
    else l.treasuryTransfer = -amount;
  } else {
    l[kind] = amount;
    if (kind === "investment") l.merchantOutlay = Math.floor(amount * 0.5);
  }
  settle(w, c, l);
}

export function shiftBalance(
  w: World,
  from: Country,
  to: Country,
  debt: number,
  reserve: number,
) {
  const payer = emptyLedger(from.cash),
    recipient = emptyLedger(to.cash);
  payer.debtAdjustment = -debt;
  recipient.debtAdjustment = debt;
  payer.reserveChange = -reserve;
  recipient.reserveChange = reserve;
  settle(w, from, payer);
  settle(w, to, recipient);
}

export function historicalCalendar(w: World) {
  if (w.campaign !== "peter") return;
  const russia = w.countries[russianRealm];
  const peter = russia.people.findIndex((p) => p.historical === "peter");
  if (peter >= 0 && russia.people[peter].died === null) {
    for (const id of ["anna", "elizabeth", "catherine"] as const) {
      const f = figures[id],
        begins = "active" in f ? f.active : f.born;
      if (w.at !== begins || russia.people.some((p) => p.historical === id))
        continue;
      russia.people.push({
        name: f.name,
        historical: id,
        born: f.born,
        died: null,
        parent: id === "catherine" ? null : peter,
        house: "Романовы",
        health: 88,
        skill: 59,
        diplomacy: 66,
        spouse:
          id === "catherine" ? { country: russianRealm, index: peter } : null,
      });
      if (id === "catherine")
        russia.people[peter].spouse = {
          country: russianRealm,
          index: russia.people.length - 1,
        };
      log(
        w,
        russianRealm,
        id === "catherine"
          ? "Пётр и Екатерина заключили брак."
          : "В семье Петра родилась " + f.name + ".",
        "dynasty",
      );
      russia.heir = selectHeir(russia);
    }
  }
  for (const c of Object.values(w.countries)) {
    if (!lands(w, c.id).length) continue;
    for (const p of c.people) {
      const f = figure(p.historical);
      if (f && p.died === null && w.at >= f.end && p !== c.people[c.ruler]) {
        p.died = f.end;
        log(w, c.id, "Известие о смерти: " + p.name + ".", "dynasty");
        c.heir = selectHeir(c);
      }
    }
    const current = c.people[c.ruler];
    const f = figure(current.historical);
    if (f && w.at >= f.end) succession(w, c);
  }
}
