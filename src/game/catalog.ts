import list from "../../data/scenario.json" with { type: "json" };
import second from "../../data/scenario-1705.json" with { type: "json" };
import type { World, Country } from "./model.ts";
export const scenario = list;
export const peterScenario = second;
const atlasRealms = [...list, ...second];
export const defs = Object.fromEntries(atlasRealms.map((c) => [c.id, c]));
export const allPlaces = Object.fromEntries(
  atlasRealms.flatMap((c) => c.provinces.map((p) => [p.id, p])),
);
export const originalOwner = Object.fromEntries(
  atlasRealms.flatMap((c) => c.provinces.map((p) => [p.id, c.id])),
);
export const realmColor = (c: Country) =>
  c.insignia?.color ?? c.founding?.color ?? defs[c.id]?.color ?? "#a68f63";
export const realmTitle = (c: Country) =>
  (c.id === "p-rus" && c.form === "Империя" ? "Император" : undefined) ??
  c.insignia?.title ??
  defs[c.id]?.title.replace("Игровой ", "") ??
  (c.form.includes("еспублика") ? "Председатель совета" : "Правитель");
export const realmShort = (w: World, id: string) =>
  defs[id]?.name === w.countries[id]?.name
    ? defs[id]?.short
    : (w.countries[id]?.name ?? id);
export const foundingDensity = Object.fromEntries(
  atlasRealms.flatMap((c) =>
    c.provinces.map((p, i) => [
      p.id,
      (c.pop * (c.provinces.length - i) * 2) /
        (c.provinces.length * (c.provinces.length + 1)),
    ]),
  ),
);
export const start = 1400 * 12 + 2;
export const date = (at: number) =>
  [
    "Январь",
    "Февраль",
    "Март",
    "Апрель",
    "Май",
    "Июнь",
    "Июль",
    "Август",
    "Сентябрь",
    "Октябрь",
    "Ноябрь",
    "Декабрь",
  ][at % 12] +
  " " +
  Math.floor(at / 12);
export const fmt = (x: number, d = 0) =>
  x.toLocaleString("ru-RU", { maximumFractionDigits: d });
export const clamp = (v: number, lo = 0, hi = 100) =>
  Math.min(hi, Math.max(lo, v));
export const lands = (w: World, id: string) =>
  Object.values(w.provinces).filter((p) => p.owner === id);
export const pop = (w: World, id: string) =>
  lands(w, id).reduce((s, p) => s + p.pop, 0);
export const pair = (a: string, b: string) => [a, b].sort().join(":");
export const relation = (w: World, a: string, b: string) =>
  w.relations[pair(a, b)] ?? 0;
export const terms = [1, 3, 6, 12, 36, 60, 120, 240, 360, 600, 1200];
export interface Decree {
  id: string;
  name: string;
  group: string;
  cost: number;
  months: number;
  effect: string;
  risk: string;
  support: string;
  requires?: string;
  year?: number;
  peter?: boolean;
}
export const catalog: Decree[] = [
  {
    id: "school",
    name: "Учредить городскую школу",
    group: "Образование",
    cost: 1250,
    months: 14,
    effect: "Грамотность провинции +3 п. п., постоянный рост обучения.",
    risk: "Расходы на содержание.",
    support: "Духовенство и горожане",
  },
  {
    id: "road",
    name: "Проложить торговый тракт",
    group: "Строительство",
    cost: 1800,
    months: 18,
    effect: "Инфраструктура +9, торговый потенциал +2.",
    risk: "Задержки при нехватке рабочих.",
    support: "Купцы и землевладельцы",
  },
  {
    id: "clinic",
    name: "Открыть лечебный двор",
    group: "Социальная политика",
    cost: 1100,
    months: 12,
    effect: "Здоровье провинции +8, ниже смертность.",
    risk: "Постоянные социальные расходы.",
    support: "Духовенство и ремесленники",
  },
  {
    id: "granary",
    name: "Построить житницу",
    group: "Строительство",
    cost: 950,
    months: 9,
    effect: "Запас зерна и устойчивость к неурожаю.",
    risk: "Строительство занимает работников.",
    support: "Крестьяне",
  },
  {
    id: "port",
    name: "Расширить торговое подворье",
    group: "Торговля",
    cost: 2300,
    months: 24,
    effect: "Торговый потенциал +6, растут таможенные доходы.",
    risk: "Доход зависит от объёма торговли.",
    support: "Купеческие гильдии",
  },
  {
    id: "watch",
    name: "Укрепить городские стены",
    group: "Оборона",
    cost: 1650,
    months: 16,
    effect: "Оборонный потенциал +7.",
    risk: "Содержание стен требует средств.",
    support: "Городской совет",
  },
  {
    id: "academy",
    name: "Основать академию",
    group: "Национальные проекты",
    cost: 5400,
    months: 48,
    effect: "Грамотность +7, накопление знаний ускоряется.",
    risk: "Требуются школа и длительное финансирование.",
    support: "Учёные и духовенство",
    requires: "school",
  },
  {
    id: "survey",
    name: "Составить земельный кадастр",
    group: "Наука",
    cost: 1450,
    months: 20,
    effect: "Открытие «Землемерие», экономический индекс +2.",
    risk: "Нужен запас научных знаний.",
    support: "Землевладельцы",
  },
  {
    id: "press",
    name: "Освоить книгопечатание",
    group: "Наука",
    cost: 2800,
    months: 30,
    effect: "Открытие «Книгопечатание», рост грамотности.",
    risk: "Требуются землемерие и научные знания.",
    support: "Учёные и купцы",
    requires: "survey",
    year: 1440,
  },
  {
    id: "mechanics",
    name: "Развить прикладную механику",
    group: "Наука",
    cost: 4200,
    months: 36,
    effect: "Открытие «Механика», прирост производительности.",
    risk: "Требуется книгопечатание.",
    support: "Мастера и учёные",
    requires: "press",
    year: 1500,
  },
  {
    id: "taxup",
    name: "Повысить ставку сборов",
    group: "Бюджет",
    cost: 0,
    months: 0,
    effect: "Ставка +10 п. п., стабильность −3.",
    risk: "Высокие сборы замедляют рост.",
    support: "Казначейство",
  },
  {
    id: "taxdown",
    name: "Снизить ставку сборов",
    group: "Бюджет",
    cost: 0,
    months: 0,
    effect: "Ставка −10 п. п., стабильность +3.",
    risk: "Меньше поступлений в казну.",
    support: "Купцы и горожане",
  },
  {
    id: "repay",
    name: "Погасить часть долга",
    group: "Бюджет",
    cost: 0,
    months: 0,
    effect: "До 1 000 ₽ из казны на погашение основного долга.",
    risk: "Сокращение свободных средств.",
    support: "Кредиторы",
  },
  {
    id: "reserve",
    name: "Пополнить резерв",
    group: "Бюджет",
    cost: 1000,
    months: 0,
    effect: "Перевести 1 000 ₽ в государственный резерв.",
    risk: "Средства исключаются из оборотной казны.",
    support: "Казначейство",
  },
  {
    id: "release",
    name: "Открыть резерв",
    group: "Бюджет",
    cost: 0,
    months: 0,
    effect: "Вернуть до 1 000 ₽ из резерва в казну.",
    risk: "Уменьшение запаса на кризис.",
    support: "Городской совет",
  },
];
const discoveries: [string, string, string, number, number, number][] = [
  ["optics", "Практическая оптика", "mechanics", 1530, 4500, 36],
  ["instruments", "Научное приборостроение", "optics", 1600, 6400, 50],
  ["steam", "Паровой двигатель", "instruments", 1700, 9200, 60],
  ["rail", "Железнодорожное дело", "steam", 1800, 13500, 64],
  ["electric", "Электротехника", "rail", 1830, 16500, 72],
  ["radio", "Радиосвязь", "electric", 1890, 21000, 76],
  ["computer", "Вычислительная техника", "radio", 1935, 29000, 84],
  ["space", "Космические исследования", "computer", 1950, 42000, 100],
  ["net", "Информационные сети", "computer", 1960, 31000, 72],
  ["ai", "Машинное обучение", "net", 1970, 36000, 90],
];
for (const [id, name, requires, year, cost, months] of discoveries)
  catalog.push({
    id,
    name,
    requires,
    year,
    cost,
    months,
    group: "Наука",
    effect:
      "Новая технология, рост производительности и экономического индекса.",
    risk: "Длительное содержание научной программы.",
    support: "Учёные и производители",
  });
catalog.push(
  {
    id: "palace",
    name: "Возвести дворец совета",
    group: "Национальные проекты",
    cost: 4800,
    months: 40,
    effect: "Авторитет +8, инфраструктура провинции +3.",
    risk: "Длительные выплаты из казны.",
    support: "Правящий дом",
  },
  {
    id: "hospital",
    name: "Учредить городскую больницу",
    group: "Социальная политика",
    cost: 5400,
    months: 38,
    requires: "clinic",
    effect: "Здоровье населения +12.",
    risk: "Расходы на содержание.",
    support: "Горожане",
  },
  {
    id: "water",
    name: "Построить городской водопровод",
    group: "Строительство",
    cost: 4800,
    months: 32,
    requires: "mechanics",
    effect: "Здоровье +6 и инфраструктура +7.",
    risk: "Требуются строительные материалы.",
    support: "Горожане",
  },
  {
    id: "railway",
    name: "Построить железнодорожную магистраль",
    group: "Национальные проекты",
    cost: 19800,
    months: 90,
    requires: "rail",
    effect: "Инфраструктура +19, торговый потенциал +8.",
    risk: "Высокая потребность в железе.",
    support: "Промышленники",
  },
  {
    id: "observatory",
    name: "Основать астрономическую обсерваторию",
    group: "Образование",
    cost: 6800,
    months: 48,
    requires: "optics",
    effect: "Знания +12, грамотность провинции +4.",
    risk: "Нужны обученные специалисты.",
    support: "Университеты",
  },
);
export function era(at: number) {
  const y = Math.floor(at / 12);
  return y < 1450
    ? "Средневековье"
    : y < 1492
      ? "Возрождение"
      : y < 1600
        ? "Великие географические открытия"
        : y < 1700
          ? "Раннее Новое время"
          : y < 1760
            ? "Просвещение"
            : y < 1815
              ? "Промышленная революция"
              : y < 1900
                ? "XIX век"
                : y < 2000
                  ? "XX век"
                  : "Современность";
}
export const militaryPrograms = {
  "naval-charts": {
    name: "Штурманские классы",
    year: 1705,
    cost: 4400,
    months: 28,
    requires: "mechanics",
  },
  "engineering-corps": {
    name: "Инженерные классы",
    year: 1721,
    cost: 6200,
    months: 34,
    requires: "naval-charts",
  },
  "gunnery-college": {
    name: "Артиллерийское образование",
    year: 1762,
    cost: 7800,
    months: 38,
    requires: "engineering-corps",
  },
  "staff-college": {
    name: "Подготовка штабных офицеров",
    year: 1801,
    cost: 9800,
    months: 48,
    requires: "gunnery-college",
  },
  "rail-supply": {
    name: "Тыловое железнодорожное снабжение",
    year: 1855,
    cost: 13800,
    months: 54,
    requires: "rail",
  },
  "field-signals": {
    name: "Служба связи",
    year: 1914,
    cost: 18600,
    months: 60,
    requires: "radio",
  },
  "civil-defense": {
    name: "Послевоенная гражданская оборона",
    year: 1945,
    cost: 22400,
    months: 72,
    requires: "field-signals",
  },
  "joint-logistics": {
    name: "Единое планирование тыла",
    year: 1991,
    cost: 28000,
    months: 70,
    requires: "net",
  },
} satisfies Record<
  string,
  { name: string; year: number; cost: number; months: number; requires: string }
>;
for (const [id, program] of Object.entries(militaryPrograms))
  catalog.push({
    id,
    ...program,
    peter: true,
    group: "Наука",
    effect: "Оборона +4, новая технология и рост производства.",
    risk: "Обучение требует многолетнего финансирования.",
    support: "Военные учебные учреждения",
  });
export const byId = Object.fromEntries(catalog.map((d) => [d.id, d]));
export const techNames: Record<string, string> = {
  survey: "Землемерие",
  press: "Книгопечатание",
  mechanics: "Механика",
  ...Object.fromEntries(
    Object.entries(militaryPrograms).map(([id, program]) => [id, program.name]),
  ),
  ...Object.fromEntries(discoveries.map((d) => [d[0], d[1]])),
};
export function restriction(w: World, c: Country, id: string, place: string) {
  const d = byId[id],
    p = w.provinces[place];
  if (!d || !p || p.owner !== c.id) return "Выберите свою провинцию";
  if (d.peter && w.campaign !== "peter")
    return "Исследование относится к кампании 1705 года";
  if (w.lastSigned[id] === w.at && c.id === w.opts.player)
    return "Уже подписан в этом месяце";
  if (
    d.requires &&
    !(c.tech.includes(d.requires) || p.buildings.includes(d.requires))
  )
    return "Требуется: " + byId[d.requires].name;
  const literacy =
    d.peter && d.year === 1705 ? 15 : (d.year ?? 0) >= 1900 ? 40 : 24;
  if (d.year && d.year >= 1700 && p.school < literacy)
    return "Требуется грамотность провинции " + literacy + "%";
  if (
    d.year &&
    w.at / 12 < d.year - (w.opts.mode === "Альтернативная история" ? 25 : 0)
  )
    return (
      "Доступно с " +
      (d.year - (w.opts.mode === "Альтернативная история" ? 25 : 0)) +
      " года"
    );
  if (
    c.projects.some(
      (t) => t.kind === id && (t.place === place || techNames[id]),
    )
  )
    return "Уже выполняется";
  if (techNames[id] && (c.tech.includes(id) || c.knowledge < 8))
    return c.tech.includes(id) ? "Уже открыто" : "Требуется 8 единиц знаний";
  if (p.buildings.includes(id)) return "Уже построено";
  if (id === "repay" && !c.debt) return "Долг погашен";
  if (id === "release" && !c.reserve) return "Резерв пуст";
  if ((id === "taxup" && c.tax >= 1.59) || (id === "taxdown" && c.tax <= 0.51))
    return "Предел ставки";
  return "";
}
