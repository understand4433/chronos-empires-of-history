import type { World, Country, Command, Province } from "./model.ts";
import {
  byId,
  catalog,
  originalOwner,
  realmColor,
  clamp,
  lands,
  relation,
  pair,
  restriction,
  techNames,
  allPlaces,
} from "./catalog.ts";
import {
  money,
  random,
  log,
  succession,
  plan,
  shiftBalance,
  metric,
  successorName,
} from "./world.ts";
import { foundingMarket, goods } from "./market.ts";

export function quoteDecrees(
  w: World,
  c: Country,
  ids: string[],
  place: string,
) {
  if (
    new Set(ids).size !== ids.length ||
    (ids.includes("taxup") && ids.includes("taxdown")) ||
    (ids.includes("reserve") && ids.includes("release"))
  )
    throw Error("Пакет содержит повторяющиеся или взаимоисключающие указы");
  let total = 0,
    committed = 0;
  for (const id of ids) {
    const why = restriction(w, c, id, place);
    if (why) throw Error(why);
    const d = byId[id];
    committed += id === "repay" ? Math.min(c.debt, 1000) : d.cost;
    total +=
      id === "repay"
        ? Math.min(c.debt, 1000)
        : d.months
          ? Math.ceil(d.cost * 0.2)
          : d.cost;
  }
  if (ids.filter((id) => techNames[id]).length * 8 > c.knowledge)
    throw Error("Недостаточно знаний для всего пакета");
  return {
    upfront: total,
    committed,
    released: ids.includes("release") ? Math.min(c.reserve, 1000) : 0,
  };
}
export function enact(
  w: World,
  c: Country,
  ids: string[],
  place: string,
  customName = "",
) {
  if (quoteDecrees(w, c, ids, place).upfront > c.cash)
    throw Error("Недостаточно средств на весь пакет");
  for (const id of ids) {
    const d = byId[id];
    if (d.months) {
      const deposit = Math.ceil(d.cost * 0.2);
      money(w, c, deposit);
      c.projects.push({
        kind: id,
        name: customName || d.name,
        place,
        start: w.at,
        months: d.months,
        done: 0,
        cost: d.cost,
        paid: deposit,
        paused: false,
      });
      if (techNames[id]) c.knowledge -= 8;
    } else if (id === "taxup" || id === "taxdown") {
      const dir = id === "taxup" ? 1 : -1;
      c.tax = clamp(Math.round((c.tax + 0.1 * dir) * 100) / 100, 0.5, 1.6);
      c.stability = clamp(c.stability - 3 * dir);
    } else if (id === "repay") money(w, c, Math.min(c.debt, 1000), "repaid");
    else if (id === "reserve") {
      money(w, c, 1000, "reserve");
    } else if (id === "release") {
      const take = Math.min(1000, c.reserve);
      money(w, c, -take, "reserve");
    }
    if (w.opts.player === c.id) w.lastSigned[id] = w.at;
    log(w, c.id, "Подписан указ «" + (customName || d.name) + "».");
  }
}
export function transfer(w: World, place: string, to: string) {
  const p = w.provinces[place],
    from = w.countries[p.owner];
  if (!w.countries[to] || from.id === to)
    throw Error("Недействительная передача провинции");
  const recipient = w.countries[to];
  const restored = !lands(w, to).length;
  const abandoned = from.projects.filter((t) => t.place === place);
  p.owner = to;
  p.integration = restored ? 85 : 25;
  from.projects = from.projects.filter((t) => t.place !== place);
  recipient.projects.push(...abandoned.map((t) => ({ ...t, paused: true })));
  if (restored) {
    recipient.capital = place;
    recipient.stability = 55;
  }
  if (restored && recipient.founding?.at !== w.at) {
    log(
      w,
      to,
      "Восстановлена независимость державы «" +
        recipient.name +
        "». Столица — " +
        p.city +
        ".",
      "territory",
      [to, from.id],
    );
  }
  const remaining = lands(w, from.id);
  if (from.capital === place && remaining.length)
    from.capital = remaining[0].id;
  w.countries[to].stability = clamp(w.countries[to].stability - 4);
  log(
    w,
    to,
    "Провинция " +
      p.name +
      " переходит от государства «" +
      from.name +
      "» к государству «" +
      w.countries[to].name +
      "»." +
      (abandoned.length
        ? " Приостановленные проекты переданы новому владельцу."
        : ""),
    "territory",
    [from.id, to],
  );
  if (!remaining.length) {
    w.wars = w.wars.filter((a) => a.a !== from.id && a.b !== from.id);
    w.treaties = w.treaties.filter((a) => a.a !== from.id && a.b !== from.id);
    log(
      w,
      from.id,
      "Держава утратила последнюю провинцию и прекратила самостоятельное управление.",
      "territory",
      [from.id, to],
    );
  }
}
const realmCulture = (w: World, c: Country) => w.provinces[c.capital].culture;

function foundState(w: World, from: Country, p: Province) {
  const baseId = "state-" + p.id + "-" + w.at;
  let id = baseId,
    suffix = 2;
  while (w.countries[id]) id = baseId + "-" + suffix++;
  const share =
    p.pop /
    Math.max(
      1,
      lands(w, from.id).reduce((sum, p) => sum + p.pop, 0),
    );
  const relativeSize = Math.min(0.9, share);
  const baseRevenue = Math.max(
    100,
    Math.round((from.baseRevenue * p.pop) / from.basePop),
  );
  const market = foundingMarket(p.pop, baseRevenue);
  market.purse = from.market.purse * relativeSize;
  from.market.purse -= market.purse;
  for (const key of goods) {
    market.goods[key].stock = from.market.goods[key].stock * relativeSize;
    market.goods[key].price = from.market.goods[key].price;
    from.market.goods[key].stock -= market.goods[key].stock;
  }
  const palette = [
    "#ae9570",
    "#7f9b91",
    "#a87c8e",
    "#8295af",
    "#b39969",
    "#9c9c76",
  ];
  const parentColor = realmColor(from),
    n = Object.values(w.countries).filter((c) => c.founding).length;
  const color =
    palette.find(
      (_, i) => i >= n % palette.length && palette[i] !== parentColor,
    ) ?? palette[0];
  const republic = p.urban >= 17;
  const state: Country = {
    id,
    name: p.city + (republic ? " · вольный город" : " · княжество"),
    founding: { province: p.id, parent: from.id, at: w.at, color },
    form: republic ? "Республика" : "Княжество",
    law: republic ? "Выборы совета" : "Первородство",
    capital: p.id,
    basePop: Math.max(1, p.pop),
    baseRevenue,
    baseCost: Math.round(baseRevenue * 0.88),
    market,
    cash: 0,
    reserve: 0,
    debt: 0,
    tax: from.tax,
    economy: from.economy,
    power: Math.max(15, from.power * Math.sqrt(relativeSize)),
    stability: 55,
    trade: from.trade,
    defence: from.defence * 0.65,
    authority: 46,
    prices: from.prices,
    tech: [...from.tech],
    knowledge: from.knowledge * 0.4,
    ruler: 0,
    people: [
      {
        name: successorName(w, originalOwner[p.id]),
        house: "Дом " + p.city,
        born: w.at - 35 * 12,
        died: null,
        skill: 55,
        diplomacy: 50,
        health: 76,
        spouse: null,
        parent: null,
      },
    ],
    heir: null,
    projects: [],
    defaultAt: w.at,
    production: 0,
    demand: 0,
    migration: 0,
    reignStarted: w.at,
  };
  w.countries[id] = state;
  w.annual[id] = {};
  w.history[id] = [];
  const treasury = Math.floor(from.cash * relativeSize);
  money(w, from, treasury, "transfer");
  money(w, state, -treasury, "transfer");
  shiftBalance(
    w,
    from,
    state,
    Math.floor(from.debt * relativeSize),
    Math.floor(from.reserve * relativeSize),
  );
  for (const other of Object.values(w.countries)) {
    if (other === state || !lands(w, other.id).length) continue;
    w.relations[pair(id, other.id)] =
      other === from ? -45 : Math.trunc(relation(w, from.id, other.id) / 3);
  }
  (w.truces ??= {})[pair(id, from.id)] = w.at + 60;
  transfer(w, p.id, id);
  w.history[id].push(metric(w, state));
  log(
    w,
    id,
    "Основано государство «" +
      state.name +
      "». Приняты местные запасы и доля обязательств.",
    "territory",
    [id, from.id],
  );
}
export function nearest(w: World, a: string, b: string) {
  let best = { distance: Infinity, place: "" };
  for (const x of lands(w, a))
    for (const y of lands(w, b)) {
      const p = allPlaces[x.id],
        q = allPlaces[y.id],
        distance = Math.hypot(
          (p.lon - q.lon) * Math.cos(((p.lat + q.lat) * Math.PI) / 360),
          p.lat - q.lat,
        );
      if (distance < best.distance) best = { distance, place: y.id };
    }
  return best;
}
export function diplomacy(
  w: World,
  c: Country,
  cmd: Extract<Command, { type: "diplomacy" }>,
) {
  const { target: b, action } = cmd,
    other = w.countries[b];
  if (!other || b === c.id || !lands(w, b).length)
    throw Error("Выберите действующее иностранное государство");
  const key = pair(c.id, b),
    r = relation(w, c.id, b),
    war = w.wars.find((t) => pair(t.a, t.b) === key);
  if (action === "Мир") {
    if (!war) throw Error("Конфликта нет");
    w.wars = w.wars.filter((t) => t !== war);
    w.relations[key] = -12;
    (w.truces ??= {})[key] = w.at + 60;
    log(
      w,
      c.id,
      "Подписан мир с государством «" + other.name + "». Границы сохранены.",
    );
    return;
  }
  if (war) throw Error("Сначала заключите мир");
  if (action === "Спор о границе") {
    if ((w.truces?.[key] ?? 0) > w.at)
      throw Error("Действует пятилетнее перемирие");
    if (w.treaties.some((t) => pair(t.a, t.b) === key && t.kind !== "Торговля"))
      throw Error("Договор исключает территориальный конфликт");
    const claim = nearest(w, c.id, b);
    if (claim.distance > 7) throw Error("Нет близкой пограничной провинции");
    money(w, c, 600);
    w.wars.push({ a: c.id, b, start: w.at, claim: claim.place, score: 0 });
    w.treaties = w.treaties.filter((t) => pair(t.a, t.b) !== key);
    w.relations[key] = -55;
    log(
      w,
      c.id,
      "Начался пограничный спор с государством «" +
        other.name +
        "». Предмет спора — " +
        w.provinces[claim.place].name +
        ".",
      "diplomacy",
      [c.id, b],
    );
    return;
  }
  if (action === "Торговые ограничения") {
    const before = w.treaties.length;
    w.treaties = w.treaties.filter(
      (t) => pair(t.a, t.b) !== key || t.kind !== "Торговля",
    );
    if (before === w.treaties.length)
      throw Error("Нет торгового договора, который можно ограничить");
    w.relations[key] = clamp(r - 15, -100, 100);
    log(w, c.id, "Приостановлен торговый договор: " + other.name + ".");
    return;
  }
  if (action === "Добровольное объединение") {
    const bond = w.treaties.find(
      (t) =>
        pair(t.a, t.b) === key &&
        ["Конфедерация", "Династическая уния"].includes(t.kind) &&
        w.at - t.at >= 36,
    );
    if (!bond || r < 65 || c.power < other.power * 1.1) {
      log(
        w,
        c.id,
        other.name +
          " отклоняет объединение. Нужны три года унии или конфедерации, отношения 65 и превосходство по мощи в 10%.",
      );
      return;
    }
    money(w, c, 2200);
    const treasury = other.cash;
    money(w, other, treasury, "transfer");
    money(w, c, -treasury, "transfer");
    shiftBalance(w, other, c, other.debt, other.reserve);
    c.market.purse += other.market.purse;
    other.market.purse = 0;
    for (const k of ["iron", "timber", "tools", "grain"] as const) {
      c.market.goods[k].stock += other.market.goods[k].stock;
      other.market.goods[k].stock = 0;
    }
    for (const p of [...lands(w, b)]) transfer(w, p.id, c.id);
    log(
      w,
      c.id,
      "Завершено добровольное объединение с державой «" +
        other.name +
        "». Приняты её активы и долг.",
      "territory",
      [c.id, b],
    );
    return;
  }
  if (
    action === "Династическая уния" &&
    !c.people.some(
      (p) =>
        p.died === null &&
        p.spouse?.country === b &&
        other.people[p.spouse.index]?.died === null,
    )
  )
    throw Error("Нужен действующий династический брак");
  if (
    action === "Конфедерация" &&
    !w.treaties.some((t) => pair(t.a, t.b) === key && t.kind === "Союз")
  )
    throw Error("Сначала заключите союз");
  if (action === "Династический брак") {
    const a = c.heir ?? c.ruler,
      bIndex = other.heir ?? other.ruler,
      x = c.people[a],
      y = other.people[bIndex];
    const livingSpouse = (p: typeof x) =>
      p.spouse &&
      w.countries[p.spouse.country]?.people[p.spouse.index]?.died === null;
    if (livingSpouse(x) || livingSpouse(y))
      throw Error("Один из кандидатов уже состоит в браке");
    if (w.at - x.born < 18 * 12 || w.at - y.born < 18 * 12)
      throw Error("Оба кандидата должны достичь совершеннолетия");
    if (r < 20) {
      log(
        w,
        c.id,
        other.name +
          " отклоняет брачное предложение. Необходимо укрепить отношения.",
      );
      return;
    }
    money(w, c, 700);
    x.spouse = { country: b, index: bIndex };
    y.spouse = { country: c.id, index: a };
    w.relations[key] = clamp(r + 18, -100, 100);
    log(
      w,
      c.id,
      "Династический брак: " +
        x.name +
        " (" +
        x.house +
        ") и " +
        y.name +
        " (" +
        y.house +
        ").",
    );
    return;
  }
  if (action === "Посольство") {
    money(w, c, 300);
    w.relations[key] = clamp(r + 16, -100, 100);
    log(
      w,
      c.id,
      "Посольство в государстве «" + other.name + "». Отношения улучшились.",
    );
    return;
  }
  if (w.treaties.some((t) => pair(t.a, t.b) === key && t.kind === action))
    throw Error("Договор уже действует");
  const threshold =
    action === "Конфедерация"
      ? 55
      : action === "Династическая уния"
        ? 45
        : action === "Гарантия"
          ? 0
          : action === "Союз"
            ? 28
            : action === "Ненападение"
              ? 8
              : -7;
  const approval =
    r +
    (c.people[c.ruler].diplomacy - 55) * 0.12 +
    (other.stability - 60) * 0.1;
  if (approval < threshold) {
    log(
      w,
      c.id,
      other.name +
        " отклоняет предложение «" +
        action +
        "». Поможет обмен посольствами.",
    );
    return;
  }
  w.treaties.push({ a: c.id, b, kind: action, at: w.at });
  w.relations[key] = clamp(r + 7, -100, 100);
  log(
    w,
    c.id,
    "Заключён договор «" + action + "». Партнёр — " + other.name + ".",
    "diplomacy",
    [c.id, b],
  );
}
export function conflicts(w: World) {
  for (const war of [...w.wars]) {
    if (!w.wars.includes(war)) continue;
    const a = w.countries[war.a],
      b = w.countries[war.b];
    if (!lands(w, a.id).length || !lands(w, b.id).length) continue;
    const strength = (c: Country) =>
      c.defence * 0.5 +
      c.stability * 0.17 +
      c.economy * 0.13 +
      Math.min(20, (c.cash / c.baseRevenue) * 6) +
      w.treaties.filter(
        (t) =>
          (["Союз", "Конфедерация", "Династическая уния"].includes(t.kind) &&
            (t.a === c.id || t.b === c.id)) ||
          (t.kind === "Гарантия" && t.b === c.id),
      ).length *
        4;
    war.score += strength(a) - strength(b) + (random(w) - 0.5) * 35;
    if (w.at - war.start < 15) continue;
    if (w.opts.player === a.id || w.opts.player === b.id) {
      if (!w.pending)
        w.pending = {
          kind: "peace",
          title: "Условия мира",
          body: "Совет рассматривает территориальные уступки. Можно утвердить рассчитанный результат или сохранить прежнюю границу.",
          target: w.opts.player === a.id ? b.id : a.id,
        };
    } else finishWar(w, war, true);
  }
}
export function finishWar(
  w: World,
  war: World["wars"][number],
  accept: boolean,
) {
  const { a, b } = war;
  if (accept && Math.abs(war.score) > 35) {
    const to = war.score > 0 ? a : b,
      loser = to === a ? b : a;
    const place =
      to === a && w.provinces[war.claim].owner === loser
        ? war.claim
        : nearest(w, to, loser).place;
    if (place) transfer(w, place, to);
  }
  w.wars = w.wars.filter((t) => t !== war);
  w.relations[pair(a, b)] = -8;
  (w.truces ??= {})[pair(a, b)] = w.at + 60;
  log(
    w,
    a,
    "Завершён конфликт с государством «" +
      w.countries[b].name +
      "». Перемирие на пять лет.",
    "diplomacy",
    [a, b],
  );
}
export function resolve(w: World, choice: 0 | 1) {
  const e = w.pending;
  if (!e) throw Error("Нет решения на рассмотрении");
  const c = w.countries[w.opts.player];
  if (e.kind === "fair") {
    if (choice === 0) {
      money(w, c, 800);
      c.trade = clamp(c.trade + 4);
      c.authority = clamp(c.authority + 2);
    } else c.stability = clamp(c.stability + 1);
  } else if (e.kind === "charter") {
    if (choice === 0) {
      c.authority = clamp(c.authority - 3);
      c.stability = clamp(c.stability + 6);
      c.trade = clamp(c.trade + 2);
    } else {
      c.authority = clamp(c.authority + 3);
      c.stability = clamp(c.stability - 3);
    }
  } else if (e.kind === "border") {
    if (choice === 0) {
      const war = w.wars.find((t) => pair(t.a, t.b) === pair(c.id, e.target!));
      if (war) finishWar(w, war, false);
      c.authority = clamp(c.authority - 4);
    } else c.authority = clamp(c.authority + 2);
  } else if (e.kind === "offer") {
    const other = w.countries[e.target!];
    if (
      choice === 0 &&
      !w.treaties.some(
        (t) => t.kind === "Торговля" && pair(t.a, t.b) === pair(c.id, other.id),
      )
    ) {
      w.treaties.push({ a: other.id, b: c.id, kind: "Торговля", at: w.at });
      w.relations[pair(c.id, other.id)] = clamp(
        relation(w, c.id, other.id) + 8,
        -100,
        100,
      );
    }
    if (choice === 1) (w.declinedTrade ??= {})[other.id] = w.at;
  } else if (e.kind === "peace") {
    const war = w.wars.find((t) => pair(t.a, t.b) === pair(c.id, e.target!));
    if (war) finishWar(w, war, choice === 0);
  } else if (e.kind === "harvest" || e.kind === "petition") {
    if (choice === 0) {
      money(w, c, 450);
      c.stability = clamp(c.stability + 4);
      for (const p of lands(w, c.id)) p.grain += 8;
    } else c.stability = clamp(c.stability - 3);
  } else if (e.kind === "succession") {
    if (choice === 0) {
      money(w, c, 600);
      c.authority = clamp(c.authority + 8);
    } else c.stability = clamp(c.stability - 4);
  } else if (e.kind === "default") {
    if (choice === 0) {
      c.tax = clamp(c.tax + 0.1, 0.5, 1.6);
      c.stability = clamp(c.stability - 3);
    } else for (const p of c.projects) p.paused = true;
  } else if (e.kind === "discovery") {
    if (choice === 0) {
      money(w, c, 350);
      c.knowledge += 4;
    } else c.authority = clamp(c.authority + 1);
  }
  log(
    w,
    c.id,
    "Решение совета: " + e.title + " · " + eventChoices(e.kind)[choice] + ".",
    e.target ? "diplomacy" : undefined,
    e.target ? [c.id, e.target] : undefined,
  );
  w.pending = null;
}
export function eventChoices(kind: string) {
  return (
    {
      fair: ["Учредить ярмарку · 800 ₽", "Оставить местные торги"],
      charter: ["Утвердить грамоту", "Сохранить полномочия"],
      border: ["Договориться о перемирии", "Отстаивать границу"],
      offer: ["Подписать торговую грамоту", "Отказать послам"],
      harvest: ["Выдать зерно · 450 ₽", "Сохранить запасы"],
      petition: ["Помочь общинам · 450 ₽", "Отклонить прошение"],
      succession: ["Созвать совет · 600 ₽", "Утвердить власть"],
      default: ["Повысить сборы", "Приостановить стройки"],
      peace: ["Утвердить условия", "Сохранить границы"],
      discovery: ["Поддержать учёных · 350 ₽", "Огласить открытие"],
    } as Record<string, string[]>
  )[kind];
}
export function agent(w: World, c: Country) {
  const provinces = lands(w, c.id);
  if (!provinces.length) return;
  const occupation = provinces.find(
    (p) =>
      p.pop > 0 &&
      p.id !== c.capital &&
      p.integration < 65 &&
      (c.stability < 46 || c.debt > c.baseRevenue * 1.6) &&
      realmCulture(w, c) !== p.culture,
  );
  if (occupation) {
    const home = w.countries[originalOwner[occupation.id]];
    log(
      w,
      c.id,
      "Восстание в провинции «" +
        occupation.name +
        "». Низкая лояльность и кризис власти лишили центр контроля.",
      "territory",
      [c.id],
    );
    if (
      home &&
      home !== c &&
      home.id !== w.opts.player &&
      !lands(w, home.id).length
    )
      transfer(w, occupation.id, home.id);
    else foundState(w, c, occupation);
  }
  if (c.id === w.opts.player || !lands(w, c.id).length) return;
  if (
    c.stability < 40 &&
    c.authority < 48 &&
    w.at - (c.crisisAt ?? -10000) > 120
  ) {
    c.crisisAt = w.at;
    const elective = c.law === "Выборы совета";
    c.form = elective ? "Сословная монархия" : "Республика";
    c.law = elective ? "Первородство" : "Выборы совета";
    c.authority = clamp(c.authority + 10);
    c.stability = clamp(c.stability + 9);
    log(
      w,
      c.id,
      "Политический кризис изменил государственный строй. Новый порядок — " +
        c.form +
        ".",
      "reform",
    );
  }
  const budget = plan(w, c);
  const war = w.wars.some((t) => t.a === c.id || t.b === c.id);
  if (
    budget.income < budget.expense &&
    c.cash < budget.expense / 2 &&
    c.stability > 53 &&
    !restriction(w, c, "taxup", c.capital)
  ) {
    enact(w, c, ["taxup"], c.capital);
  } else if (
    c.stability < 52 &&
    budget.income > budget.expense &&
    !restriction(w, c, "taxdown", c.capital)
  ) {
    enact(w, c, ["taxdown"], c.capital);
  }
  if (c.debt > 0 && c.cash > budget.expense && budget.income > budget.expense)
    enact(w, c, ["repay"], c.capital);
  if (c.projects.length < 2 && c.cash > budget.expense / 3) {
    const candidates = lands(w, c.id).flatMap((p) =>
      catalog
        .filter(
          (d) =>
            d.months &&
            c.cash - d.cost > budget.expense / 4 &&
            !restriction(w, c, d.id, p.id),
        )
        .map((d) => {
          const score = techNames[d.id]
            ? 32 + c.knowledge / 2
            : d.id === "watch"
              ? (war ? 65 : 24) + (60 - c.defence) / 3
              : d.id === "granary"
                ? 68 - p.grain / 2
                : d.id === "school" || d.id === "academy"
                  ? 55 - p.school / 2
                  : d.id === "clinic" || d.id === "hospital"
                    ? 53 - p.health / 2
                    : d.id === "port"
                      ? 18 + c.trade / 4
                      : 45 - p.infra / 3;
          return { id: d.id, place: p.id, score };
        }),
    );
    const best = candidates.sort((a, b) => b.score - a.score)[0];
    if (best) enact(w, c, [best.id], best.place);
  }
  if (war) return;
  const neighbours = Object.values(w.countries)
    .filter(
      (other) =>
        other !== c &&
        (other.id !== w.opts.player || w.opts.events !== "Отключены"),
    )
    .map((other) => {
      const frontier = nearest(w, c.id, other.id);
      const distance = frontier.distance;
      const key = pair(c.id, other.id);
      const bonds = w.treaties.filter((t) => pair(t.a, t.b) === key);
      return { other, distance, key, bonds, frontier };
    })
    .filter((n) => n.distance < 7);
  const candidates = neighbours.flatMap(
    ({ other, distance, key, bonds, frontier }) => {
      if (w.wars.some((t) => pair(t.a, t.b) === key)) return [];
      const compatible =
        realmCulture(w, c) === realmCulture(w, other) ||
        c.people[c.ruler].house === other.people[other.ruler].house;
      const r = relation(w, c.id, other.id);
      const treaty = (kind: string) => bonds.some((t) => t.kind === kind);
      const warTarget = w.provinces[frontier.place];
      const claim =
        originalOwner[warTarget.id] === c.id ||
        c.founding?.province === warTarget.id ||
        warTarget.integration < 70 ||
        c.defence - other.defence >= 9;
      const localRival =
        distance < 4.1 &&
        c.power > other.power * 1.14 &&
        !treaty("Союз") &&
        realmCulture(w, c) !== realmCulture(w, other);
      const tradeBenefit = Object.values(other.market.goods).reduce(
        (sum, g) => sum + g.shortage / Math.max(1, g.need),
        0,
      );
      type Action = Extract<Command, { type: "diplomacy" }>["action"];
      const proposal = (action: Action, utility: number) => [
        { other, action, score: utility - distance * 2 },
      ];
      const player = other.id === w.opts.player;
      const hasMatureUnion = bonds.some(
        (t) =>
          (t.kind === "Конфедерация" || t.kind === "Династическая уния") &&
          w.at - t.at >= 144,
      );
      if (
        !player &&
        hasMatureUnion &&
        r >= 78 &&
        c.power >= other.power * 1.2 &&
        c.cash > budget.expense / 2 + 2200 &&
        (compatible || other.stability < 48)
      )
        return proposal("Добровольное объединение", 50);
      const hasPoliticalTreaty = bonds.some((t) => t.kind !== "Торговля");
      const dispute =
        (claim || localRival) && (r < -10 || (localRival && r <= 0));
      if (
        dispute &&
        distance < 5 &&
        c.stability >= 53 &&
        c.cash > budget.expense * 0.45 + 600 &&
        c.power > other.power * 1.1 &&
        !hasPoliticalTreaty &&
        (w.truces?.[key] ?? 0) <= w.at &&
        (!player || (r < -28 && !w.pending))
      )
        return proposal("Спор о границе", 42);
      if (player) {
        if (
          !w.pending &&
          r >= 0 &&
          !treaty("Торговля") &&
          w.at - (w.lastOffer ?? 0) >= 60 &&
          w.at - (w.declinedTrade?.[c.id] ?? 0) >= 144
        )
          return proposal("Торговля", 24 + tradeBenefit * 3);
        return [];
      }
      if (r >= 57 && treaty("Союз") && !treaty("Конфедерация"))
        return proposal("Конфедерация", 30);
      if (
        r >= 30 &&
        !treaty("Союз") &&
        (c.power < other.power || c.stability < 60)
      )
        return proposal("Союз", 30);
      if (r >= -2 && !treaty("Торговля"))
        return proposal("Торговля", 24 + tradeBenefit * 3);
      if (r >= 0 && r < 74 && c.cash > budget.expense * 0.7 + 300)
        return proposal("Посольство", 8);
      return [];
    },
  );
  const aim = candidates.sort((a, b) => b.score - a.score)[0];
  if (!aim) return;
  const { other, action } = aim;
  if (other.id === w.opts.player && action === "Торговля") {
    w.lastOffer = w.at;
    w.pending = {
      kind: "offer",
      title: "Предложение торгового договора",
      body:
        c.name + " предлагает открыть рынки и обмениваться излишками товаров.",
      target: c.id,
    };
    log(
      w,
      other.id,
      "Прибыли торговые послы. " + c.name + " предлагает договор.",
      "diplomacy",
      [c.id, other.id],
    );
    return;
  }
  diplomacy(w, c, { type: "diplomacy", target: other.id, action });
  if (other.id === w.opts.player && action === "Спор о границе") {
    w.pending = {
      kind: "border",
      title: "Пограничный спор",
      body:
        c.name +
        " оспаривает пограничную землю. Совет решает, заключить ли перемирие.",
      target: c.id,
    };
  }
}
export function heir(w: World, c: Country, action: string) {
  if (action === "Отречение") {
    succession(w, c, true);
    return;
  }
  if (c.heir === null) throw Error("Преемник пока не определён");
  money(w, c, 450);
  const p = c.people[c.heir];
  p.skill = clamp(p.skill + 5);
  p.diplomacy = clamp(p.diplomacy + 3);
  log(w, c.id, "Оплачено обучение преемника.");
}
