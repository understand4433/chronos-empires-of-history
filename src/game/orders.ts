import { byId, defs, fmt, lands, relation } from "./catalog.ts";
import { quoteDecrees } from "./politics.ts";
import type { Command, World } from "./model.ts";
export type ConcreteOrder = Extract<
  Command,
  { type: "decrees" | "diplomacy" | "city" | "government" }
>;
export interface OrderPlan {
  title: string;
  command: ConcreteOrder | Extract<Command, { type: "event" }>;
  place?: string;
  effects: string[];
  risks: string[];
  upfront: number;
  remaining: number;
  requirements: string[];
}
const dictionary = {
  school: /школ|грамот|училищ/i,
  academy: /академ|университет/i,
  clinic: /лечеб|медиц|больниц/i,
  road: /дорог|тракт/i,
  granary: /зерн|житниц/i,
  port: /порт|подворье/i,
  watch: /стен|оборон/i,
  survey: /кадастр|землемер/i,
  press: /книгопечат/i,
  mechanics: /механик/i,
  taxdown: /снизить налог|снижение налог/i,
  taxup: /повысить налог|увеличить налог/i,
  repay: /долг/i,
  reserve: /пополнить резерв/i,
  release: /открыть резерв/i,
};

export function recognizedDecrees(text: string) {
  return Object.entries(dictionary)
    .filter(([, pattern]) => pattern.test(text))
    .map(([id]) => id);
}
const normalize = (value: string) =>
  value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();
const inflected: Record<string, RegExp> = {
  tve: /твер[ьиьюе]/iu,
  lit: /литв[аыуое]/iu,
  mos: /москв[аыуое]/iu,
  nov: /новгород[ауе]?/iu,
};
export function targetFor(w: World, text: string) {
  const words = normalize(text).match(/[а-яa-z0-9-]+/gu) ?? [];
  const states = Object.values(w.countries).filter(
    (c) => c.id !== w.opts.player && lands(w, c.id).length,
  );
  const matches = states.filter(
    (c) =>
      (inflected[c.id] && words.some((word) => inflected[c.id].test(word))) ||
      [c.name, defs[c.id]?.short ?? ""].some((key) => {
        const name = normalize(key);
        if (!name) return false;
        return name.includes(" ")
          ? normalize(text).includes(name)
          : words.some(
              (word) =>
                word === name ||
                (name.length > 4 && word.startsWith(name.slice(0, -1))),
            );
      }),
  );
  if (matches.length !== 1)
    throw Error(
      matches.length
        ? "Укажите одну державу для переговоров."
        : "Назовите действующую иностранную державу, например «Начать переговоры с Тверью».",
    );
  return matches[0];
}
export function describeOrder(w: World, command: ConcreteOrder): OrderPlan {
  const c = w.countries[w.opts.player];
  if (command.type === "decrees") {
    const place = command.place ?? c.capital;
    const quote = quoteDecrees(w, c, command.ids, place);
    if (quote.upfront > c.cash)
      throw Error("В казне недостаточно средств для аванса.");
    const decrees = command.ids.map((id) => byId[id]);
    return {
      command,
      title: decrees.map((d) => d.name).join(" · "),
      place: w.provinces[place].city,
      upfront: quote.upfront,
      remaining: quote.committed - quote.upfront,
      effects: decrees.map(
        (d) => d.effect + (d.months ? " Срок " + d.months + " мес." : ""),
      ),
      risks: decrees.map((d) => d.risk),
      requirements: decrees.flatMap((d) => [
        ...(d.requires ? [byId[d.requires].name] : []),
        ...(d.year ? ["Эпоха исследования · " + d.year + " г."] : []),
      ]),
    };
  }
  if (command.type === "diplomacy") {
    const other = w.countries[command.target];
    const envoy = command.action === "Посольство";
    return {
      command,
      title: command.action + " · " + other.name,
      upfront: envoy ? 300 : 0,
      remaining: 0,
      effects: [
        envoy
          ? "Отношения улучшатся на 16 пунктов в пределах шкалы."
          : "При согласии партнёра откроется товарообмен и вырастут отношения.",
      ],
      risks: [
        envoy
          ? "Посольство потребует средств из казны."
          : "Партнёр может отклонить договор.",
      ],
      requirements: [
        "Действующая иностранная держава",
        "Текущие отношения " + fmt(relation(w, c.id, other.id)),
      ],
    };
  }
  if (command.type === "city")
    return {
      command,
      title: "Основать посад «" + command.name + "»",
      place: w.provinces[command.place].city,
      upfront: 1800,
      remaining: 0,
      effects: ["Урбанизация +2 п. п., инфраструктура +3."],
      risks: ["Единовременные расходы казны."],
      requirements: ["Собственная провинция без ранее основанного посада."],
    };
  return {
    command,
    title: "Принять грамоту · " + command.form,
    upfront: 1800,
    remaining: 0,
    effects: [
      "Смена государственного строя и порядка преемства. Авторитет +3, стабильность −8.",
    ],
    risks: ["Временное снижение устойчивости власти."],
    requirements: [
      "Стабильность не ниже 50.",
      ...(command.form === "Империя"
        ? ["Пять провинций и авторитет не ниже 60."]
        : []),
    ],
  };
}
export function resolveOrder(w: World, text: string): OrderPlan {
  const c = w.countries[w.opts.player];
  const location = text.match(
    /\s+(?:в провинции|при городе)\s+[«"]?(.+?)[»"]?[.!]?$/iu,
  );
  const wording = location ? text.slice(0, location.index) : text;
  const t = normalize(wording);
  if (/ганз|ганзей/iu.test(t))
    throw Error(
      "Ганзейский союз отсутствует как самостоятельная держава в кампании. Укажите действующего партнёра на атласе.",
    );
  if (/налогов.*реформ|реформ.*налог/iu.test(t)) {
    const tax = /пониз|снизи|сократ|снижен/iu.test(t)
      ? "taxdown"
      : /повыс|увелич|повышен/iu.test(t)
        ? "taxup"
        : null;
    if (!tax)
      throw Error(
        "Уточните направление налоговой реформы: повысить или снизить сборы.",
      );
    return describeOrder(w, { type: "decrees", ids: [tax], place: c.capital });
  }
  if (/кампани|поход/iu.test(t) && /военн|против/iu.test(t))
    throw Error(
      "Планирование похода как отдельная механика пока недоступно. В разделе дипломатии доступен пограничный спор с проверкой казны и договоров.",
    );
  const matches = location
    ? lands(w, c.id).filter((p) =>
        [p.id, p.name, p.city].some(
          (value) => normalize(value) === normalize(location[1]),
        ),
      )
    : [];
  if (location && matches.length !== 1)
    throw Error(
      "Укажите точное название своей провинции или города из атласа.",
    );
  const place = matches[0]?.id ?? c.capital;
  if (/переговор.*(?:не соглаш|без подпис)/iu.test(t))
    return describeOrder(w, {
      type: "diplomacy",
      target: targetFor(w, t).id,
      action: "Посольство",
    });
  if (/(?:^|[\s,.;])(?:не|или|без)(?:[\s,.;]|$)/iu.test(t))
    throw Error(
      "Переформулируйте в виде одного однозначного поручения без отрицаний или альтернатив.",
    );
  if (/освобод|отмен.*крепост|крепостн/iu.test(t))
    throw Error(
      "Статус крепостных подданных и реформа освобождения пока отсутствуют в правилах кампании.",
    );
  if (/реформ|государственн.*устройств/iu.test(t)) {
    const forms = [
      ["торгов.*республик", "Торговая республика"],
      ["сословн.*монарх", "Сословная монархия"],
      ["федерац", "Федерация"],
      ["импери", "Империя"],
      ["республик", "Республика"],
    ] as const;
    const form = forms.find(([pattern]) =>
      new RegExp(pattern, "iu").test(t),
    )?.[1];
    if (!form)
      throw Error(
        "Уточните желаемый строй. Доступны республика, торговая республика, сословная монархия, империя и федерация.",
      );
    return describeOrder(w, { type: "government", form, name: c.name });
  }
  if (/(?:город|посад)/iu.test(t) && /(?:постро|основа|учреди)/iu.test(t)) {
    const name = wording
      .match(/(?:город|посад)\s+[«"]?(.+?)[»"]?[.!]?$/iu)?.[1]
      ?.trim();
    if (
      !name ||
      /^(?:и|в|при|новых?)\s/iu.test(name) ||
      /\b[2-9]\b|пять|четыре|три|дв[ае]|шесть|семь|несколько/iu.test(t)
    )
      throw Error(
        "Назовите каждый посад отдельным распоряжением. Основание стоит 1 800 ₽, на провинцию приходится один новый посад. Пример «Основать город Белый Холм».",
      );
    return describeOrder(w, {
      type: "city",
      action: "found",
      place,
      name,
    });
  }
  const diplomacy =
    /(?:переговор|посольств|посла|торг.*\sс\s|торгов.*договор)/iu.test(t);
  const ids = recognizedDecrees(t);
  if (
    !diplomacy &&
    ids.length &&
    !/(?:учред|созда|откры|постро|пролож|основа|состав|осво|разви|расшир|сниз|повыс|увелич|погаси|пополни|укрепи|подготов)/iu.test(
      t,
    )
  )
    throw Error(
      "Сформулируйте конкретное действие. Например «Учредить школу».",
    );
  if (diplomacy) {
    if (location)
      throw Error("Для переговоров укажите державу, а не провинцию.");
    if (ids.length)
      throw Error(
        "Разделите дипломатическое предложение и строительные указы на два распоряжения.",
      );
    const other = targetFor(w, t);
    return describeOrder(w, {
      type: "diplomacy",
      target: other.id,
      action: /торг/iu.test(t) ? "Торговля" : "Посольство",
    });
  }
  if (/арм|военн|оборон/iu.test(t)) {
    if (/сниз|сократ|уменьш|замороз|отмен/iu.test(t))
      throw Error(
        "Сокращение военного бюджета пока отсутствует в правилах. Доступно строительство укреплений.",
      );
    if (!ids.includes("watch")) ids.push("watch");
  }
  if (!ids.length)
    throw Error(
      "Совет не нашёл исполнимого указа. Уточните действие или выберите поручение у советников.",
    );
  return describeOrder(w, { type: "decrees", ids, place });
}
