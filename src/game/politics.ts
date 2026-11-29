import type { World, Country, Command } from "./model.ts";
import {
  byId,
  catalog,
  clamp,
  lands,
  relation,
  pair,
  restriction,
  techNames,
  allPlaces,
} from "./catalog.ts";
import { money, random, log, succession } from "./world.ts";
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
      money(w, c, 1000, "other");
      c.reserve += 1000;
    } else if (id === "release") {
      const take = Math.min(1000, c.reserve);
      c.reserve -= take;
      money(w, c, -take, "other");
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
  p.owner = to;
  p.integration = 25;
  from.projects = from.projects.filter((t) => t.place !== place);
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
      "».",
  );
  if (!remaining.length) {
    w.wars = w.wars.filter((a) => a.a !== from.id && a.b !== from.id);
    w.treaties = w.treaties.filter((a) => a.a !== from.id && a.b !== from.id);
    log(w, from.id, "Держава утратила последнюю провинцию.");
  }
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
    log(
      w,
      c.id,
      "Подписан мир с государством «" + other.name + "». Границы сохранены.",
    );
    return;
  }
  if (war) throw Error("Сначала заключите мир");
  if (action === "Спор о границе") {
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
      "Начался пограничный спор с государством «" + other.name + "».",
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
    money(w, other, treasury, "other");
    money(w, c, -treasury, "other");
    c.debt += other.debt;
    other.debt = 0;
    c.reserve += other.reserve;
    other.reserve = 0;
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
  );
}
export function conflicts(w: World) {
  for (const war of [...w.wars]) {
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
  log(w, a, "Завершён конфликт с государством «" + w.countries[b].name + "».");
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
  if (c.id === w.opts.player || !lands(w, c.id).length) return;
  if (c.cash < c.baseRevenue * 0.15 && c.tax < 1.3) {
    c.tax += 0.04;
    return;
  }
  if (c.projects.length === 0 && c.cash > c.baseCost * 0.55) {
    const ps = lands(w, c.id),
      p = ps[Math.floor(random(w) * ps.length)];
    const choices = catalog.filter(
      (d) =>
        d.months && c.cash > d.cost * 0.7 && !restriction(w, c, d.id, p.id),
    );
    if (choices.length)
      enact(w, c, [choices[Math.floor(random(w) * choices.length)].id], p.id);
  }
  const others = Object.values(w.countries).filter(
    (o) => o !== c && lands(w, o.id).length,
  );
  if (!others.length) return;
  const o = others[Math.floor(random(w) * others.length)],
    key = pair(o.id, c.id);
  w.relations[key] = clamp(
    (w.relations[key] ?? 0) + Math.round((random(w) - 0.44) * 12),
    -100,
    100,
  );
  if (
    random(w) < 0.16 &&
    !w.treaties.some((t) => pair(t.a, t.b) === key) &&
    !w.wars.some((t) => pair(t.a, t.b) === key)
  ) {
    if (o.id === w.opts.player) {
      if (
        !w.pending &&
        relation(w, o.id, c.id) < -8 &&
        c.defence > o.defence &&
        c.cash > 1000 &&
        nearest(w, c.id, o.id).distance < 5
      ) {
        diplomacy(w, c, {
          type: "diplomacy",
          target: o.id,
          action: "Спор о границе",
        });
        w.pending = {
          kind: "border",
          title: "Пограничный спор",
          body:
            c.name +
            " оспаривает принадлежность пограничной земли. Совет решает, принять ли немедленное перемирие.",
          target: c.id,
        };
        return;
      }
      if (
        !w.pending &&
        w.opts.events !== "Отключены" &&
        relation(w, o.id, c.id) >= 0
      ) {
        w.pending = {
          kind: "offer",
          title: "Предложение торгового договора",
          body:
            c.name +
            " предлагает открыть рынки и обмениваться излишками товаров.",
          target: c.id,
        };
        log(
          w,
          o.id,
          "Прибыли торговые послы. " + c.name + " предлагает договор.",
        );
      }
      return;
    }
    if (relation(w, o.id, c.id) > -5)
      diplomacy(w, c, { type: "diplomacy", target: o.id, action: "Торговля" });
    else if (
      c.defence > o.defence &&
      nearest(w, c.id, o.id).distance < 5 &&
      c.cash > 1000
    )
      diplomacy(w, c, {
        type: "diplomacy",
        target: o.id,
        action: "Спор о границе",
      });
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
