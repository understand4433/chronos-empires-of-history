import { canSpeak, figure } from "./history1705.ts";
import type { FigureId } from "./history1705.ts";
import type { AdvisorRole, World } from "./model.ts";
import { fmt, lands, relation, restriction, techNames } from "./catalog.ts";
import { plan } from "./world.ts";
import { describeOrder } from "./orders.ts";
import type { ConcreteOrder, OrderPlan } from "./orders.ts";

export const cabinet: Record<
  AdvisorRole,
  {
    name: string;
    office: string;
    temperament: string;
    interest: string;
    position: string;
    portrait: number;
  }
> = {
  treasury: {
    position: "Бюджетная осторожность",
    name: "Марфа Волкова",
    office: "Казначей",
    temperament: "Осмотрительна",
    interest: "Защищает казну от долгов и непредвиденных расходов.",
    portrait: 0,
  },
  marshal: {
    position: "Приоритет обороны",
    name: "Фёдор Ратников",
    office: "Военный советник",
    temperament: "Прямолинеен",
    interest: "Ставит оборону и безопасность рубежей выше прочих расходов.",
    portrait: 1,
  },
  envoy: {
    position: "Договоры и открытая торговля",
    name: "Андрей Лисов",
    office: "Посольский советник",
    temperament: "Терпелив",
    interest: "Ищет соглашения с соседями и доступ к новым рынкам.",
    portrait: 2,
  },
  commons: {
    position: "Городское самоуправление",
    name: "Анна Городецкая",
    office: "Советница общин",
    temperament: "Настойчива",
    interest: "Отстаивает продовольственные запасы и здоровье жителей.",
    portrait: 3,
  },
  scholar: {
    position: "Вложения в просвещение",
    name: "Лаврентий Книжник",
    office: "Главный учёный",
    temperament: "Любознателен",
    interest: "Добивается вложений в грамотность и открытия.",
    portrait: 4,
  },
};
export function courtIdentity(w: World, role: AdvisorRole) {
  const c = w.countries[w.opts.player];
  if (w.campaign === "peter") {
    const offices: Record<AdvisorRole, FigureId[]> = {
      treasury: ["golovin", "apraksin"],
      marshal: ["sheremetev", "menshikov"],
      envoy: ["golovin", "menshikov"],
      commons: ["catherine"],
      scholar: ["lomonosov", "speransky", "sakharov"],
    };
    const historical =
      c.id === "p-rus"
        ? offices[role].find((id) => canSpeak(w, id))
        : undefined;
    const entry = figure(historical);
    return {
      name: entry?.name ?? cabinet[role].office,
      office: entry?.office ?? "Государственный докладчик",
      portrait: undefined,
      seat: entry?.born ?? c.reignStarted ?? c.ruler,
      historical,
    };
  }
  const roster: Record<AdvisorRole, string[]> = {
    treasury: ["Марфа Волкова", "Варвара Сомова", "Елена Казарина"],
    marshal: ["Фёдор Ратников", "Михаил Зубов", "Иван Корнев"],
    envoy: ["Андрей Лисов", "Гаврила Соколов", "Пётр Морозов"],
    commons: ["Анна Городецкая", "Евдокия Белова", "Аграфена Власова"],
    scholar: ["Лаврентий Книжник", "Матвей Летописец", "Семён Зорин"],
  };
  const seat = c.reignStarted ?? c.ruler;
  const name = roster[role][c.ruler % roster[role].length];
  return {
    name,
    seat,
    office: cabinet[role].office,
    portrait: cabinet[role].portrait,
    historical: undefined,
  };
}
export function audienceTrust(w: World, role: AdvisorRole) {
  const c = w.countries[w.opts.player];
  const { seat, historical } = courtIdentity(w, role);
  return Math.min(
    100,
    Math.max(
      0,
      50 +
        (historical ? (w.courtMemory?.[historical] ?? 0) : 0) +
        (w.audiences ?? [])
          .filter(
            (x) =>
              x.actor === c.id &&
              x.role === role &&
              (x.tenure === undefined || x.tenure === seat),
          )
          .reduce((n, x) => n + (x.accepted ? 7 : -4), 0) +
        (w.scenes ?? [])
          .filter((entry) => entry.actor === c.id && entry.tenure === seat)
          .reduce(
            (sum, entry) =>
              sum +
              (entry.responses?.[role] ??
                (entry.role === role ? (entry.standing ?? 0) : 0)),
            0,
          ),
    ),
  );
}
export function audience(w: World, role: AdvisorRole) {
  const c = w.countries[w.opts.player],
    p = w.provinces[c.capital],
    balance = plan(w, c),
    me = cabinet[role];
  const { seat, name } = courtIdentity(w, role);
  const previous =
    w.audiences?.filter(
      (x) =>
        x.actor === c.id &&
        x.role === role &&
        (x.tenure === undefined || x.tenure === seat),
    ) ?? [];
  const trust = audienceTrust(w, role);
  const peers = new Map<AdvisorRole, number>();
  for (const entry of w.scenes ?? []) {
    if (entry.actor !== c.id || entry.tenure !== seat || entry.continued)
      continue;
    if (!entry.lines.some((line) => line.role === role)) continue;
    for (const line of entry.lines) {
      if (
        !line.role ||
        line.role === role ||
        (!line.cue &&
          !entry.lines.some((speaker) => speaker.role === role && speaker.cue))
      )
        continue;
      peers.set(line.role, (peers.get(line.role) ?? 0) + 1);
    }
  }
  const frequentOpponent = [...peers].sort((a, b) => b[1] - a[1])[0]?.[0];
  const wars = w.wars.filter((t) => [t.a, t.b].includes(c.id)).length;
  const grain = c.market.goods.grain;
  const target =
    role !== "envoy"
      ? undefined
      : Object.values(w.countries)
          .filter(
            (o) =>
              o.id !== c.id &&
              lands(w, o.id).length &&
              !w.wars.some(
                (t) => [t.a, t.b].includes(c.id) && [t.a, t.b].includes(o.id),
              ) &&
              !w.treaties.some(
                (t) =>
                  t.kind === "Торговля" &&
                  [t.a, t.b].includes(c.id) &&
                  [t.a, t.b].includes(o.id),
              ),
          )
          .sort((a, b) => relation(w, c.id, b.id) - relation(w, c.id, a.id))[0];
  const narrations = {
    treasury:
      "Годовой баланс " +
      fmt(balance.income - balance.expense) +
      " ₽, долг " +
      fmt(c.debt) +
      " ₽. Я бы связала новые расходы с тем, что уже обещано кредиторам.",
    marshal:
      "Оборона " +
      fmt(c.defence) +
      " из 100. Открытых конфликтов " +
      wars +
      ". Стена защищает столицу и в мирное время, но её придётся содержать.",
    envoy: target
      ? "Среди держав без торгового договора начнём с переговоров с государством «" +
        target.name +
        "». Отношения " +
        fmt(relation(w, c.id, target.id)) +
        "."
      : "Сейчас подходящих партнёров вне действующих договоров нет.",
    commons:
      "В столице запас зерна " +
      fmt(p.grain, 1) +
      ". На рынке не покрыт спрос на " +
      fmt(grain.shortage, 1) +
      " ед. зерна. Я прошу защитить запасы или оплатить лечение.",
    scholar:
      "Грамотность столицы " +
      fmt(p.school, 1) +
      "%, запас знаний " +
      fmt(c.knowledge, 1) +
      ". Сначала обеспечим учёным условия для работы.",
  };
  const agendas = {
    treasury:
      balance.income < balance.expense
        ? ["release", "taxup", "repay"]
        : ["repay", "reserve"],
    marshal: ["watch"],
    envoy: [],
    commons: p.grain < 65 ? ["granary", "clinic"] : ["clinic", "granary"],
    scholar:
      p.school < 20
        ? ["school", "survey"]
        : ["survey", "press", "mechanics", "academy"],
  };
  let order: OrderPlan | undefined;
  let blocked = "";
  const potential = agendas[role].filter(
    (id) => !restriction(w, c, id, c.capital),
  );
  for (const id of potential) {
    if (techNames[id] && c.knowledge < 8) continue;
    try {
      order = describeOrder(w, {
        type: "decrees",
        ids: [id],
        place: c.capital,
      });
      break;
    } catch (e) {
      blocked = (e as Error).message;
    }
  }
  const negotiate = target && trust >= 57 && relation(w, c.id, target.id) >= 15;
  if (role === "envoy" && target && (negotiate || c.cash >= 300)) {
    const command: ConcreteOrder = {
      type: "diplomacy",
      target: target.id,
      action: negotiate ? "Торговля" : "Посольство",
    };
    order = describeOrder(w, command);
  }
  if (!order && !blocked)
    blocked = agendas[role][0]
      ? restriction(w, c, agendas[role][0], c.capital)
      : "Посольству нужны 300 ₽ и действующий партнёр.";
  const context = previous.at(-1);
  const opposition =
    role !== "treasury" && order && order.upfront > 0
      ? (() => {
          const { name, office, portrait, historical } = courtIdentity(
            w,
            "treasury",
          );
          const left = c.cash - order.upfront;
          const text =
            left < c.baseCost / 6
              ? "Я возражаю. После аванса средств останется меньше двух месяцев базовых расходов."
              : "Аванс покроем. В казне останется " +
                fmt(left) +
                " ₽, позднее предстоит доплатить " +
                fmt(order.remaining) +
                " ₽.";
          return { name, office, portrait, figure: historical, text };
        })()
      : undefined;
  const speech =
    narrations[role] +
    (trust < 40
      ? " Прежде чем рекомендовать новые расходы, я хотел бы увидеть исполнение прежнего решения."
      : "") +
    (context
      ? " Прошлый ответ — " +
        (context.accepted
          ? "вы одобрили моё предложение."
          : "вы оставили предложение без хода.")
      : "");
  return {
    ...me,
    name,
    seat,
    trust,
    speech,
    opposition,
    opponent: frequentOpponent && courtIdentity(w, frequentOpponent).name,
    order,
    blocked: blocked || "На этот месяц подходящих указов нет.",
  };
}
