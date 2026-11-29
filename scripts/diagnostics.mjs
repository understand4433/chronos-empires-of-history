// Долгосрочная диагностика экономики и демографии Chronos.
//
// Скрипт не является тестом и ничего не «исправляет»: он прогоняет кампании,
// печатает наблюдаемые траектории и явно перечисляет известные ограничения.
// Искусственные потолки и «зелёные» подгонки здесь намеренно не применяются.
//
// Запуск: node --experimental-strip-types scripts/diagnostics.mjs
//         node --experimental-strip-types scripts/diagnostics.mjs --years=300 --seeds=515,13

import { create, basic, metric, plan } from "../src/game/world.ts";
import { apply, validate } from "../src/game/engine.ts";
import { start, techNames } from "../src/game/catalog.ts";
import { ageAt } from "../src/game/turn.ts";

const MONTHS = 12;

export function play(seed, years, events = "Обычные") {
  const w = create({ ...basic, seed, events }, "diagnostics-" + seed);
  if (
    !Number.isSafeInteger(years) ||
    years < 1 ||
    start + years * MONTHS > w.opts.endYear * 12
  )
    throw Error("Период диагностики вне кампании");
  const target = start + years * MONTHS;
  let resolved = 0;
  while (w.at < target) {
    if (w.pending) {
      apply(w, { type: "event", choice: 1 });
      resolved++;
      continue;
    }
    apply(w, { type: "turn", months: Math.min(1200, target - w.at) });
  }
  return { w, resolved };
}

function snapshot(w, c) {
  const m = metric(w, c),
    l = plan(w, c),
    ps = Object.values(w.provinces).filter((p) => p.owner === c.id),
    ruler = c.people[c.ruler];
  return {
    year: Math.floor((w.at - start) / MONTHS),
    at: w.at,
    pop: m.pop,
    cash: c.cash,
    debt: c.debt,
    reserve: c.reserve,
    prices: c.prices,
    economy: c.economy,
    perCapita: m.perCapita,
    literacy: m.literacy,
    life: m.life,
    stability: c.stability,
    power: c.power,
    science: c.tech.length,
    provinces: ps.length,
    ruler: ruler.name,
    rulerAge: ageAt(w, ruler),
    rulerHealth: ruler.health,
    people: c.people.length,
    income: l.income,
    expense: l.expense,
    treasuryMonths: l.expense > 0 ? (12 * c.cash) / l.expense : Infinity,
    techTotal: Object.keys(techNames).length,
  };
}

function growth(series) {
  if (series.length < 2) return 0;
  const first = series[0].pop,
    last = series.at(-1).pop;
  if (!first) return 0;
  const years = series.at(-1).year - series[0].year;
  if (years <= 0) return 0;
  return Math.pow(last / first, 1 / years) - 1;
}

export function diagnose(seed, years = 200, step = 25) {
  const { w, resolved } = play(seed, years),
    c = w.countries[w.opts.player],
    series = [],
    landmarks = new Set();
  for (let y = 0; y <= years; y += step) landmarks.add(y);
  landmarks.add(years);
  for (const h of w.history[c.id] || []) {
    const y = Math.floor((h.at - start) / MONTHS);
    if (landmarks.has(y) && series.at(-1)?.year !== y) {
      series.push({ year: y, pop: h.pop, cash: h.cash, debt: h.debt });
    }
  }
  const final = snapshot(w, c);
  if (!series.length || series.at(-1).year !== final.year)
    series.push({
      year: final.year,
      pop: final.pop,
      cash: final.cash,
      debt: final.debt,
    });

  const annualGrowth = growth(series),
    rulerChanges = (w.journal || []).filter(
      (e) => e.actor === c.id && /Скончался правитель/.test(e.text),
    ).length,
    defaults = (w.journal || []).filter((e) =>
      /Дефолт|банкрот|Неплатёжеспособ/i.test(e.text),
    ).length,
    wars = w.journal.filter((e) =>
      e.text.startsWith("Начался пограничный спор"),
    ).length,
    treaties = w.treaties.length,
    uniqueTreaties = new Set(
      w.treaties.map((t) => [t.a, t.b].sort().join(":") + ":" + t.kind),
    ).size,
    cashGrowth = final.cash / Math.max(1, series[0]?.cash || 1),
    techShare = final.techTotal ? final.science / final.techTotal : 0;

  const checks = [
    {
      id: "DEM-01",
      title:
        "Рост населения ограничен только здоровьем, а не землёй и продовольствием",
      observed: annualGrowth > 0.002,
      detail:
        "среднегодовой прирост " +
        (annualGrowth * 100).toFixed(2) +
        "%, население " +
        series[0].pop +
        " → " +
        final.pop,
    },
    {
      id: "ECO-01",
      title: "Казна может накапливаться без обязательных крупных расходов",
      observed: cashGrowth > 5,
      detail:
        "казна выросла в " +
        cashGrowth.toFixed(1) +
        " раз, запас " +
        final.treasuryMonths.toFixed(1) +
        " месячных расходов, долг " +
        final.debt,
    },
    {
      id: "ECO-02",
      title: "Индекс цен уходит от единицы без возврата к среднему",
      observed: final.prices > 1.5 || final.prices < 0.67,
      detail: "цены " + final.prices.toFixed(3),
    },
    {
      id: "DYN-01",
      title: "Сменяемость правителей и поколений работает",
      observed: rulerChanges > 0,
      detail:
        "смен правителя " + rulerChanges + ", людей в династии " + final.people,
    },
    {
      id: "TECH-01",
      title: "Технологическое дерево может насыщаться без новых эпох",
      observed: techShare > 0.8,
      detail:
        "изучено " + final.science + " из " + final.techTotal + " технологий",
    },
    {
      id: "POL-01",
      title: "Мир может жить без войн и договоров при автономной политике",
      observed: wars + treaties === 0,
      detail: "войн " + wars + ", договоров " + treaties,
    },
    {
      id: "POL-02",
      title: "Повторные договоры накапливаются без объединения дублей",
      observed: treaties > uniqueTreaties,
      detail: "всего " + treaties + ", уникальных " + uniqueTreaties,
    },
    {
      id: "SOC-01",
      title: "Дефолты и банкротства не должны быть скрыты или обнулены",
      observed: defaults > 0,
      detail: "событий дефолта " + defaults,
    },
  ];

  const invariants = [];
  for (const p of Object.values(w.provinces)) {
    if (!(p.pop >= 0) || !Number.isSafeInteger(p.pop))
      invariants.push("Отрицательное или дробное население: " + p.id);
    if (p.census.young + p.census.old + p.census.employed > p.pop)
      invariants.push("Возрастные группы больше населения: " + p.id);
  }
  for (const o of Object.values(w.countries)) {
    if (o.cash < 0 || o.debt < 0 || o.reserve < 0)
      invariants.push("Отрицательные финансы: " + o.id);
  }
  try {
    validate(w);
  } catch (error) {
    invariants.push("validate(): " + error.message);
  }

  return {
    seed,
    years,
    resolved,
    series,
    final,
    annualGrowth,
    checks,
    invariants,
    known: [
      "Историческая достоверность цен, урожаев и налогов не проверяется автоматически.",
      "Влияние ИИ-советника на решения игрока не входит в этот прогон.",
      "События разрешаются вторым вариантом — это технический прогон, а не оценка баланса решений.",
      "Указы игрока не подписываются, поэтому рост казны показывает верхнюю границу без расходов.",
      "Средняя длительность правления и историчность династий требуют сверки с источниками.",
      "Долгосрочная социальная мобильность и реальная демография требуют отдельных источников.",
    ],
  };
}

function print(report) {
  const f = report.final;
  console.log("\n=== seed " + report.seed + " · " + report.years + " лет ===");
  console.log(
    "Население " +
      f.pop +
      " · казна " +
      f.cash +
      " · долг " +
      f.debt +
      " · цены " +
      f.prices.toFixed(3) +
      " · экономика " +
      f.economy.toFixed(1),
  );
  console.log(
    "Грамотность " +
      f.literacy.toFixed(1) +
      " · жизнь " +
      f.life.toFixed(1) +
      " · стабильность " +
      f.stability.toFixed(1) +
      " · мощь " +
      f.power.toFixed(1),
  );
  console.log(
    "Провинций " +
      f.provinces +
      " · правитель " +
      f.ruler +
      " (" +
      f.rulerAge +
      " лет) · технологий " +
      f.science +
      "/" +
      f.techTotal +
      " · событий разрешено " +
      report.resolved,
  );
  console.log("\nГод\tНаселение\tКазна\tДолг");
  for (const p of report.series)
    console.log(p.year + "\t" + p.pop + "\t\t" + p.cash + "\t" + p.debt);
  console.log("\nИзвестные ограничения и наблюдения:");
  for (const c of report.checks)
    console.log(
      (c.observed ? "[наблюдается] " : "[не проявилось] ") +
        c.id +
        " " +
        c.title +
        " — " +
        c.detail,
    );
  console.log("\nИнварианты:");
  if (!report.invariants.length) console.log("Нарушений не найдено.");
  else for (const i of report.invariants) console.log("НАРУШЕНИЕ: " + i);
  console.log("\nНе проверено автоматически (известно):");
  for (const k of report.known) console.log("- " + k);
}

const isMain =
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("scripts/diagnostics.mjs");
if (isMain) {
  const arg = (name, fallback) => {
    const hit = process.argv.find((a) => a.startsWith("--" + name + "="));
    return hit ? hit.split("=")[1] : fallback;
  };
  const years = Number(arg("years", 200)),
    seeds = String(arg("seeds", "515,14000301"))
      .split(",")
      .map(Number)
      .filter(Number.isFinite);
  for (const seed of seeds) print(diagnose(seed, years));
}
