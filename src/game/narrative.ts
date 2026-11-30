import { resolveOrder, targetFor } from "./orders.ts";
import type { OrderPlan } from "./orders.ts";
import { courtIdentity } from "./audience.ts";
import { clamp, fmt, lands, pair, relation, start } from "./catalog.ts";
import type {
  AdvisorRole,
  Country,
  Province,
  SceneCategory,
  World,
} from "./model.ts";
import { finishWar, foundState, nearest } from "./politics.ts";
import { log, money } from "./world.ts";

type Event = NonNullable<World["pending"]>;
type Choice = 0 | 1 | 2 | 3;
type Line = NonNullable<World["scenes"]>[number]["reaction"];
type Effect = (ctx: Context) => string;
type Context = {
  w: World;
  e: Event;
  c: Country;
  p: Province;
  other?: Country;
  war?: World["wars"][number];
};
type Option = {
  id: Choice;
  title: string;
  effect: string;
  cost: number;
  apply: Effect;
  blocked?: string;
  risk?: string;
  standing?: number;
};
type Rule = {
  category: SceneCategory;
  lead: AdvisorRole;
  voice: string;
  plea: (ctx: Context) => string;
  options: (ctx: Context) => Option[];
};
const decide = (
  id: Choice,
  title: string,
  effect: string,
  apply: Effect,
  cost = 0,
  standing = id === 0 ? 2 : -2,
): Option => ({ id, title, effect, cost, apply, standing });
const royal = (w: World) => w.countries[w.opts.player];
const outcome = (text: string) => () => text;
const stability = (c: Country, n: number) => {
  c.stability = clamp(c.stability + n);
};
const authority = (c: Country, n: number) => {
  c.authority = clamp(c.authority + n);
};
function offerTerms(ctx: Context) {
  const { w, c, other } = ctx;
  if (!other || !lands(w, other.id).length)
    return { valid: false, agree: false };
  const atWar = w.wars.some((t) => pair(t.a, t.b) === pair(c.id, other.id));
  const active = w.treaties.some(
    (t) => t.kind === "Торговля" && pair(t.a, t.b) === pair(c.id, other.id),
  );
  return {
    valid: !atWar && !active,
    agree:
      relation(w, c.id, other.id) + (c.people[c.ruler].diplomacy - 50) * 0.2 >=
      14,
  };
}
function sign(ctx: Context, mutual = false) {
  const { w, c, other } = ctx;
  if (!other || !offerTerms(ctx).valid)
    throw Error("Грамота больше недоступна");
  if (mutual) {
    money(w, c, 300);
    c.trade = clamp(c.trade + 3);
    other.trade = clamp(other.trade + 3);
  }
  w.treaties.push({ a: other.id, b: c.id, kind: "Торговля", at: w.at });
  w.relations[pair(c.id, other.id)] = clamp(
    relation(w, c.id, other.id) + (mutual ? 12 : 8),
    -100,
    100,
  );
  return mutual
    ? "Мы приложили встречные условия к грамоте. Торговые конторы обеих держав займутся исполнением."
    : "Мы обменялись грамотами. Наши купцы теперь смогут торговать на ваших рынках.";
}
function refuse({ w, other, e }: Context) {
  if (other) (w.declinedTrade ??= {})[other.id] = w.at;
  return e.stage === "privileges"
    ? "Условия остались без подписи. Делегация возвращается с докладом."
    : "Грамота осталась без вашей печати. Мы передадим решение двору.";
}
function offerOptions(ctx: Context): Option[] {
  const { e } = ctx,
    terms = offerTerms(ctx);
  const blocked = terms.valid
    ? undefined
    : "Нужен действующий партнёр без войны и действующей торговой грамоты.";
  const decline = decide(
    1,
    "Отказать послам",
    "Договор останется без подписи. ИИ-партнёр не повторит предложение в ближайшие 12 лет.",
    refuse,
  );
  if (e.stage === "privileges")
    return [
      {
        ...decide(
          0,
          "Подписать встречную грамоту · 300 ₽",
          "Договор откроет обмен. Отношения +12, торговый потенциал обеих держав +3 в пределах шкал.",
          (x) => sign(x, true),
          300,
        ),
        blocked:
          blocked ??
          (terms.agree
            ? undefined
            : "Послы не согласились на встречные условия."),
      },
      decline,
    ];
  const signOriginal = {
    ...decide(
      0,
      "Подписать торговую грамоту",
      "Откроется товарообмен. Отношения +8 в пределах шкалы.",
      (x) => sign(x),
    ),
    blocked,
  };
  const counter = {
    ...decide(
      2,
      "Потребовать взаимных привилегий",
      "Откроется ответ делегации. Позиция зависит от отношений и дипломатии правителя.",
      (x) => {
        x.e.stage = "privileges";
        return offerTerms(x).agree
          ? "Мы готовы дать вашим купцам встречные права при оплате оформления грамот."
          : "У меня нет согласия двора на встречные льготы. Такие условия мы не подпишем.";
      },
      0,
      1,
    ),
    blocked,
  };
  if (e.stage === "council") return [signOriginal, counter, decline];
  return [
    signOriginal,
    counter,
    decide(
      3,
      "Передать вопрос совету",
      "Советники выскажутся до подписи. Календарь останется на этой дате.",
      (x) => {
        x.e.stage = "council";
        return "Мы подождём в приёмной. Грамота ещё не подписана.";
      },
      0,
      0,
    ),
    decline,
  ];
}
const aid = (title: string, deny: string, cost = 450) => [
  decide(
    0,
    title,
    "Стабильность +4. Запасы зерна в каждой вашей провинции +8.",
    ({ w, c }) => {
      money(w, c, cost);
      stability(c, 4);
      for (const p of lands(w, c.id)) p.grain += 8;
      return "Общины получили поддержку. Распоряжения об открытии складов переданы на места.";
    },
    cost,
  ),
  decide(1, deny, "Стабильность −3.", ({ c }) => {
    stability(c, -3);
    return "Государево решение понесут в общины. Просители уходят без помощи.";
  }),
];
const rules: Record<Event["kind"], Rule> = {
  harvest: {
    category: "Экономика",
    lead: "commons",
    voice: "Голос сельских общин",
    plea: ({ p }) =>
      "Государь, с прилавков уходит зерно. Запас при столице оцениваем в " +
      fmt(p.grain, 1) +
      ". Откроете житницы до следующего урожая?",
    options: () => aid("Выдать зерно · 450 ₽", "Сохранить запасы"),
  },
  petition: {
    category: "Социальный конфликт",
    lead: "commons",
    voice: "Голос городских общин",
    plea: ({ c }) =>
      "Государь, ремесленники ждут решения о помощи. Стабильность сейчас " +
      fmt(c.stability, 1) +
      " из 100. Могу передать в кварталы ваше распоряжение.",
    options: () => aid("Помочь общинам · 450 ₽", "Отклонить прошение"),
  },
  succession: {
    category: "Династия",
    lead: "commons",
    voice: "Новый правитель",
    plea: () =>
      "Сословия спрашивают, кто подтвердит мои права. Готов выслушать их при дворе, если соберётся совет.",
    options: () => [
      decide(
        0,
        "Созвать совет · 600 ₽",
        "Авторитет +8.",
        ({ w, c }) => {
          money(w, c, 600);
          authority(c, 8);
          return "Сословия выслушали правителя и подтвердили его полномочия.";
        },
        600,
      ),
      decide(
        1,
        "Утвердить власть",
        "Созыв отменён. Стабильность −4.",
        ({ c }) => {
          stability(c, -4);
          return "Указ оглашён. Часть сословий покинула двор без аудиенции.";
        },
      ),
    ],
  },
  default: {
    category: "Государственный кризис",
    lead: "treasury",
    voice: "Казна",
    plea: ({ c }) =>
      "Кредиторы ждут нового порядка. Остаток долга " +
      fmt(c.debt) +
      " ₽. Сборы сейчас " +
      fmt(c.tax * 100) +
      "% базовой ставки.",
    options: () => [
      decide(
        0,
        "Повысить сборы",
        "Ставка сбора +10 п. п. в пределах шкалы. Стабильность −3.",
        ({ c }) => {
          c.tax = clamp(c.tax + 0.1, 0.5, 1.6);
          stability(c, -3);
          return "В провинции разослана новая роспись. Сборщики начнут по утверждённой ставке.";
        },
      ),
      decide(
        1,
        "Приостановить стройки",
        "Действующие проекты остановятся. Построенное и уплаченные взносы останутся.",
        ({ c }) => {
          for (const p of c.projects) p.paused = true;
          return "Казначей остановила выплаты по действующим проектам.";
        },
      ),
    ],
  },
  discovery: {
    category: "Наука и образование",
    lead: "scholar",
    voice: "Исследовательский двор",
    plea: ({ c }) =>
      "Государь, труд завершён. В распоряжении двора " +
      fmt(c.knowledge, 1) +
      " единиц знаний. Нужна ли поддержка для следующей работы?",
    options: () => [
      decide(
        0,
        "Поддержать учёных · 350 ₽",
        "Знания +4.",
        ({ w, c }) => {
          money(w, c, 350);
          c.knowledge += 4;
          return "Исследователи получили средства и продолжат работу.";
        },
        350,
      ),
      decide(1, "Огласить открытие", "Авторитет +1.", ({ c }) => {
        authority(c, 1);
        return "Открытие оглашено при дворе.";
      }),
    ],
  },
  peace: {
    category: "Военное дело",
    lead: "marshal",
    voice: "Условия перемирия",
    plea: ({ other, war }) =>
      "Двор «" +
      other?.name +
      "» готов остановить спор. Нужна ваша печать на одном из условий. " +
      (war ? "Спор идёт с момента подачи пограничной претензии." : ""),
    options: ({ war }) => [
      {
        ...decide(
          0,
          "Утвердить условия",
          "Мир на пять лет. Если перевес больше 35 и доступна провинция, границу изменят.",
          ({ w, war }) => {
            if (!war) throw Error("Конфликт завершён");
            finishWar(w, war, true);
            return "Мирная грамота утверждена. Казначейство и смотрители границы получат её условия.";
          },
        ),
        blocked: war ? undefined : "Конфликт завершён.",
      },
      {
        ...decide(
          1,
          "Сохранить границы",
          "Мир на пять лет с прежней границей.",
          ({ w, war }) => {
            if (!war) throw Error("Конфликт завершён");
            finishWar(w, war, false);
            return "Делегации приняли мир по прежней границе.";
          },
        ),
        blocked: war ? undefined : "Конфликт завершён.",
      },
    ],
  },
  border: {
    category: "Военное дело",
    lead: "marshal",
    voice: "Пограничные переговоры",
    plea: ({ other }) =>
      "Нам велено отстаивать землю от имени державы «" +
      other?.name +
      "». Вы готовы остановить спор сейчас?",
    options: () => [
      decide(
        0,
        "Договориться о перемирии",
        "Перемирие без уступок. Авторитет −4.",
        ({ w, c, war }) => {
          if (war) finishWar(w, war, false);
          authority(c, -4);
          return "Стороны прекратили спор по прежней границе.";
        },
      ),
      decide(
        1,
        "Отстаивать границу",
        "Спор продолжится. Авторитет +2.",
        ({ c }) => {
          authority(c, 2);
          return "Ваш отказ передадут пограничным воеводам.";
        },
      ),
    ],
  },
  offer: {
    category: "Дипломатия",
    lead: "envoy",
    voice: "Приём иностранной делегации",
    plea: ({ e, other }) =>
      e.stage === "council"
        ? "Послы из державы «" +
          other?.name +
          "» ждут за дверью. Во что обойдётся уступка, если попросить больше?"
        : e.stage === "privileges"
          ? "Мы передали встречные условия. Теперь нужна ваша подпись или окончательный отказ."
          : "От имени державы «" +
            other?.name +
            "» предлагаю открыть наши рынки для взаимной торговли. Согласны приложить печать?",
    options: offerOptions,
  },
  fair: {
    category: "Международное событие",
    lead: "envoy",
    voice: "Ярмарочная грамота",
    plea: ({ c }) =>
      "Купцы готовы приехать на общие торги. Торговый потенциал державы " +
      fmt(c.trade) +
      " из 100. Позволите учредить ярмарку?",
    options: () => [
      decide(
        0,
        "Учредить ярмарку · 800 ₽",
        "Торговый потенциал +4. Авторитет +2.",
        ({ w, c }) => {
          money(w, c, 800);
          c.trade = clamp(c.trade + 4);
          authority(c, 2);
          return "Купцы получили ярмарочную грамоту.";
        },
        800,
      ),
      decide(1, "Оставить местные торги", "Стабильность +1.", ({ c }) => {
        stability(c, 1);
        return "Город продолжит торги по привычному порядку.";
      }),
    ],
  },
  charter: {
    category: "Внутренняя политика",
    lead: "commons",
    voice: "Проект грамоты",
    plea: ({ c }) =>
      "Стабильность " +
      fmt(c.stability, 1) +
      ". Общины просят закрепить права на собрания и торговлю. Приложите печать к их грамоте?",
    options: () => [
      decide(
        0,
        "Утвердить грамоту",
        "Стабильность +6, торговля +2, авторитет −3.",
        ({ c }) => {
          stability(c, 6);
          c.trade = clamp(c.trade + 2);
          authority(c, -3);
          return "Грамота оглашена, общины получили оговорённые права.";
        },
      ),
      decide(
        1,
        "Сохранить полномочия",
        "Авторитет +3, стабильность −3.",
        ({ c }) => {
          authority(c, 3);
          stability(c, -3);
          return "Вече получило отказ. Полномочия остались у правителя.";
        },
      ),
    ],
  },
  clerical: {
    category: "Религия",
    lead: "commons",
    voice: "Приходское прошение",
    plea: ({ p }) =>
      "Наш приход просит средства на помощь при храме. В провинции «" +
      p.name +
      "» запас зерна " +
      fmt(p.grain, 1) +
      ". Возьмёт ли двор часть расходов?",
    options: () => [
      decide(
        0,
        "Помочь приходу · 400 ₽",
        "Зерно в провинции +10. Стабильность +3.",
        ({ w, c, p }) => {
          money(w, c, 400);
          p.grain += 10;
          stability(c, 3);
          return "Приходу выделены припасы. Старосты примут людей у храма.";
        },
        400,
      ),
      decide(
        1,
        "Оставить расходы приходу",
        "Стабильность −2. Казна не расходуется.",
        ({ c }) => {
          stability(c, -2);
          return "Представитель прихода передаст решение общине.";
        },
      ),
    ],
  },
  relief: {
    category: "Международное событие",
    lead: "envoy",
    voice: "Припасы для соседей",
    plea: ({ other }) =>
      "Война сорвала поставки для державы «" +
      other?.name +
      "». Просим продовольствия для рынков. Двор сможет оплатить доставку?",
    options: (ctx) => {
      const amount = Math.floor(ctx.c.market.goods.grain.stock * 0.15);
      return [
        {
          ...decide(
            0,
            "Отправить хлебный обоз · 550 ₽",
            fmt(amount) + " единиц зерна перейдут соседу. Отношения +10.",
            ({ w, c, other }) => {
              if (!other || amount < 1) throw Error("Нет запасов для обоза");
              money(w, c, 550);
              c.market.goods.grain.stock -= amount;
              other.market.goods.grain.stock += amount;
              w.relations[pair(c.id, other.id)] = clamp(
                relation(w, c.id, other.id) + 10,
                -100,
                100,
              );
              return "Обоз отправлен. Его объём учтён на обоих рынках.";
            },
            550,
          ),
          blocked: amount > 0 ? undefined : "Нет запасов для отправки.",
        },
        decide(
          1,
          "Оставить зерно на своих рынках",
          "Расходов и передачи припасов не будет.",
          outcome("Делегация уйдёт без обоза."),
        ),
      ];
    },
  },
  unrest: {
    category: "Восстание",
    lead: "marshal",
    voice: "Сход провинции",
    plea: ({ p }) =>
      "В провинции «" +
      p.name +
      "» земля признаёт вашу грамоту только отчасти. Интеграция " +
      fmt(p.integration) +
      " из 100. Старосты ждут, кого вы пришлёте на сход.",
    options: () => [
      decide(
        0,
        "Послать примирительную делегацию · 650 ₽",
        "Интеграция провинции +18, стабильность +3.",
        ({ w, c, p }) => {
          money(w, c, 650);
          p.integration = clamp(p.integration + 18);
          stability(c, 3);
          return "Старосты приняли делегацию и вновь признали губернатора.";
        },
        650,
      ),
      {
        ...decide(
          2,
          "Признать независимость",
          "Провинция и её жители перейдут в новую державу вместе с долей обязательств и активов.",
          ({ w, c, p }) => {
            foundState(w, c, p);
            return "Местное правительство приняло грамоту о независимости.";
          },
        ),
        risk: "Граница изменится сразу. Казна, резервы и долг будут разделены.",
      },
      decide(
        1,
        "Сохранить порядок управления",
        "Авторитет +3, интеграция провинции −8. Возможность распада сохраняется.",
        ({ c, p }) => {
          authority(c, 3);
          p.integration = clamp(p.integration - 8);
          return "Губернатор остался у власти. Старосты отказались от соглашения.";
        },
      ),
    ],
  },
};

function context(w: World): Context {
  const e = w.pending;
  if (!e) throw Error("Нет решения на рассмотрении");
  const c = royal(w);
  return {
    w,
    e,
    c,
    p: w.provinces[e.place ?? c.capital],
    other: e.target ? w.countries[e.target] : undefined,
    war: w.wars.find((t) => pair(t.a, t.b) === pair(c.id, e.target || "")),
  };
}
const say = (w: World, role: AdvisorRole, text: string): Line => {
  const { name, office, portrait } = courtIdentity(w, role);
  return { name, office, portrait, text };
};
export function sceneView(w: World) {
  const ctx = context(w),
    { e, c, p, other } = ctx,
    rule = rules[e.kind];
  const lines: Line[] = [];
  const plea = rule.plea(ctx);
  const speaker =
    other && (e.kind !== "offer" || !e.stage || e.stage === "privileges")
      ? {
          name: "Делегация «" + other.name + "»",
          office: "Иностранный посол",
          portrait: 5,
          text: plea,
        }
      : e.kind === "succession"
        ? {
            name: c.people[c.ruler].name,
            office: "Преемник престола",
            text: plea,
          }
        : e.kind === "clerical"
          ? { name: "Представитель прихода", office: "Духовенство", text: plea }
          : say(w, rule.lead, plea);
  lines.push(speaker);
  const advice = other
    ? "Отношения с этой державой " +
      fmt(relation(w, c.id, other.id)) +
      ". " +
      (ctx.war
        ? "Перевес с нашей стороны " +
          fmt(ctx.war.score * (ctx.war.a === c.id ? 1 : -1), 1) +
          "."
        : "Ни одна сторона ещё не подписала новые условия.")
    : e.kind === "default"
      ? "При остановке выплат приостановятся проекты. Активных сейчас " +
        c.projects.filter((p) => !p.paused).length +
        "."
      : e.kind === "unrest"
        ? "Сход требует ответа. Признание независимости изменит карту и разделит обязательства."
        : "Свободная казна " +
          fmt(c.cash) +
          " ₽. Стабильность " +
          fmt(c.stability, 1) +
          " из 100.";
  const responder = rule.lead === "treasury" ? "commons" : "treasury";
  lines.push(say(w, responder, advice));
  if (e.kind === "offer" && e.stage === "council")
    lines.push(
      say(
        w,
        "envoy",
        "Встречные привилегии стоит запросить прежде, чем подписывать исходную грамоту. Сам ответ зависит от полномочий послов.",
      ),
    );
  if (e.kind === "offer" && e.stage === "privileges")
    lines.push(
      say(
        w,
        "envoy",
        offerTerms(ctx).agree
          ? "Послы согласны на встречную грамоту. Оформление обойдётся в 300 ₽."
          : "Послы отказались. Встречная грамота останется без их печати.",
      ),
    );
  const options = rule.options(ctx).map(({ apply, standing, ...r }) => ({
    ...r,
    blocked:
      r.blocked ??
      (r.cost > c.cash
        ? "Казне недостаёт " + fmt(r.cost - c.cash) + " ₽."
        : undefined),
  }));
  return {
    title: e.title,
    category: rule.category,
    voice: rule.voice,
    place: p.city,
    question: e.body,
    lines,
    options,
    advice,
  };
}
function effects(ctx: Context) {
  const { w, c, other } = ctx;
  return {
    ["Казна, ₽"]: c.cash,
    ["Стабильность"]: c.stability,
    ["Авторитет"]: c.authority,
    ["Ставка сборов, п. п."]: c.tax * 100,
    ["Торговый потенциал"]: c.trade,
    ["Знания"]: c.knowledge,
    ["Запас зерна в провинции"]: ctx.p.grain,
    ["Зерно на рынке"]: c.market.goods.grain.stock,
    ["Интеграция провинции"]: ctx.p.integration,
    ["Отношения"]: other ? relation(w, c.id, other.id) : 0,
    ["Торговый потенциал партнёра"]: other?.trade ?? 0,
    ["Действующие проекты"]: c.projects.filter((p) => !p.paused).length,
    ["Провинции"]: lands(w, c.id).length,
  };
}
export function resolveScene(w: World, choice: Choice) {
  const ctx = context(w),
    { e, c, other } = ctx,
    rule = rules[e.kind];
  const view = sceneView(w),
    visible = view.options.find((x) => x.id === choice);
  const decision = rule.options(ctx).find((x) => x.id === choice);
  if (!decision || !visible)
    throw Error("Это решение недоступно в текущей сцене");
  if (visible.blocked) throw Error(visible.blocked);
  const before = w.journal.length,
    snapshot = effects(ctx),
    stage = e.stage,
    oldOwner = ctx.p.owner;
  const reaction = decision.apply(ctx);
  const continued = stage !== e.stage;
  if (!continued) w.pending = null;
  const changes = Object.entries(effects(ctx)).flatMap(([label, value]) => {
    const delta = value - snapshot[label as keyof typeof snapshot];
    return Math.abs(delta) < 1e-8
      ? []
      : [label + " · " + (delta > 0 ? "+" : "") + fmt(delta, 2)];
  });
  if (oldOwner !== ctx.p.owner)
    changes.push(
      "Провинция «" + ctx.p.name + "» · " + w.countries[ctx.p.owner].name,
    );
  log(
    w,
    c.id,
    "Решение совета: " + e.title + " · " + decision.title + ". " + reaction,
    other
      ? "diplomacy"
      : e.kind === "succession"
        ? "dynasty"
        : e.kind === "unrest"
          ? "territory"
          : undefined,
    other ? [c.id, other.id] : undefined,
  );
  const identity = courtIdentity(w, rule.lead);
  (w.scenes ??= []).push({
    actor: c.id,
    at: w.at,
    before,
    after: w.journal.length,
    title: e.title,
    place: view.place,
    category: rule.category,
    question: view.question,
    lines: view.lines,
    choice: decision.title,
    reaction: { ...view.lines[0], text: reaction },
    changes,
    role: rule.lead,
    tenure: identity.seat,
    standing: decision.standing,
    continued,
  });
}
export function contextualScene(w: World) {
  if (
    w.pending ||
    w.opts.events === "Отключены" ||
    w.at - start < 120 ||
    w.at % 12 !== 3
  )
    return;
  const c = royal(w),
    capital = w.provinces[c.capital];
  const local = lands(w, c.id);
  if (!local.length) return;
  const contested = local.find(
    (p) =>
      p.id !== c.capital &&
      p.pop > 0 &&
      p.integration < 60 &&
      p.culture !== capital.culture,
  );
  const neighbour = Object.values(w.countries).find(
    (other) =>
      other !== c &&
      w.wars.some(
        (t) => [t.a, t.b].includes(other.id) && ![t.a, t.b].includes(c.id),
      ) &&
      other.market.goods.grain.shortage > other.market.goods.grain.need * 0.2 &&
      nearest(w, c.id, other.id).distance < 7,
  );
  const candidates = [
    contested && c.stability < 58
      ? {
          kind: "unrest",
          place: contested.id,
          title: "Сход за закрытыми воротами",
          body: "Губернатор удерживает город, но сельские старосты перестали исполнять распоряжения.",
        }
      : null,
    capital.grain < 66 && w.at < 1650 * 12 && c.authority < 59
      ? {
          kind: "clerical",
          place: capital.id,
          title: "Просьба приходского двора",
          body: "Приход просит пополнить запасы помощи, когда городские склады пустеют.",
        }
      : null,
    neighbour
      ? {
          kind: "relief",
          target: neighbour.id,
          title: "Хлеб для соседнего двора",
          body: "Иностранная делегация сообщает о перебоях с продовольствием из-за войны.",
        }
      : null,
  ] satisfies (Event | null)[];
  const wait = { Редкие: 360, Обычные: 180, Частые: 84 }[w.opts.events];
  const next = candidates.find(
    (e) => e && w.at - (w.sceneCooldown?.[c.id + "-" + e.kind] ?? 0) >= wait,
  );
  if (!next) return;
  w.pending = next;
  (w.sceneCooldown ??= {})[c.id + "-" + next.kind] = w.at;
  log(
    w,
    c.id,
    next.title,
    next.target
      ? "diplomacy"
      : next.kind === "unrest"
        ? "territory"
        : "population",
    next.target ? [c.id, next.target] : undefined,
  );
}

export function prepareOrder(w: World, text: string): OrderPlan {
  if (!w.pending) return resolveOrder(w, text);
  const event = w.pending;
  if (event.kind !== "offer")
    throw Error("Сначала ответьте на срочное событие.");
  const reply = /встречн|привилеги|не соглаш|первоначальн/iu.test(text)
    ? 2
    : /обсуд|совет/iu.test(text)
      ? 3
      : null;
  if (reply === null)
    throw Error(
      "На этой аудиенции можно попросить встречные условия или совет. Остальные распоряжения доступны после ответа послам.",
    );
  if (/переговор.* с /iu.test(text) && targetFor(w, text).id !== event.target)
    throw Error("Сейчас при дворе другая делегация.");
  const option = sceneView(w).options.find((x) => x.id === reply);
  if (!option || option.blocked)
    throw Error(
      option?.blocked ?? "Этот ответ недоступен на текущем этапе переговоров.",
    );
  return {
    command: { type: "event", choice: reply },
    title: option.title,
    effects: [option.effect],
    risks: option.risk ? [option.risk] : [],
    requirements: ["Активная торговая аудиенция"],
    upfront: option.cost,
    remaining: 0,
  };
}
