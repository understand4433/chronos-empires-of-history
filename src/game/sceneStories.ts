import type { FigureId } from "./history1705.ts";
import { clamp, fmt, lands, pair, relation } from "./catalog.ts";
import { nearest } from "./politics.ts";
import { money } from "./world.ts";
import type {
  AdvisorRole,
  Country,
  Province,
  SceneCategory,
  SceneFormat,
  World,
} from "./model.ts";

export type SceneEvent = NonNullable<World["pending"]>;
export type Choice = 0 | 1 | 2 | 3 | 4;
export type SceneContext = {
  w: World;
  e: SceneEvent;
  c: Country;
  p: Province;
  other?: Country;
  war?: World["wars"][number];
};
export type SceneOption = {
  id: Choice;
  title: string;
  effect: string;
  cost: number;
  apply: (ctx: SceneContext) => string;
  blocked?: string;
  risk?: string;
  standing?: number;
  responses?: Partial<Record<AdvisorRole, number>>;
  support?: Partial<Record<FigureId, number>>;
  decree?: string;
};
export type Exchange = [
  AdvisorRole | FigureId | "guest" | "heir",
  string,
  string?,
];
type Condition = (ctx: SceneContext) => boolean;
export type Story = {
  category: SceneCategory;
  format: SceneFormat;
  title: string;
  body: string;
  lead: AdvisorRole;
  dialogue: Exchange[] | ((ctx: SceneContext) => Exchange[]);
  options: (ctx: SceneContext) => SceneOption[];
  when: Condition;
  priority?: number;
  cooldown?: number;
  target?: (ctx: SceneContext) => Country | undefined;
  place?: (ctx: SceneContext) => Province | undefined;
  facts?: (ctx: SceneContext) => [string, string][];
};
type Delta = Partial<
  Record<
    | "authority"
    | "stability"
    | "trade"
    | "defence"
    | "knowledge"
    | "tax"
    | "integration"
    | "grain"
    | "infra"
    | "school"
    | "health"
    | "relations",
    number
  >
>;

export function ruling(
  id: Choice,
  title: string,
  effect: string,
  reply: string,
  delta: Delta,
  cost = 0,
  standing: number | SceneOption["responses"] = 1,
): SceneOption {
  return {
    id,
    title,
    effect,
    cost,
    standing: typeof standing === "number" ? standing : undefined,
    responses: typeof standing === "object" ? standing : undefined,
    apply({ w, c, p, other }) {
      if (cost) money(w, c, cost);
      for (const key of ["authority", "stability", "trade", "defence"] as const)
        c[key] = clamp(c[key] + (delta[key] ?? 0));
      c.tax = clamp(c.tax + (delta.tax ?? 0), 0.5, 1.6);
      c.knowledge = Math.max(0, c.knowledge + (delta.knowledge ?? 0));
      for (const key of ["integration", "infra", "school", "health"] as const)
        p[key] = clamp(p[key] + (delta[key] ?? 0));
      p.grain = Math.max(0, p.grain + (delta.grain ?? 0));
      if (other && delta.relations)
        w.relations[pair(c.id, other.id)] = clamp(
          relation(w, c.id, other.id) + delta.relations,
          -100,
          100,
        );
      return reply;
    },
  };
}
export const step = (
  id: Choice,
  title: string,
  effect: string,
  stage: SceneEvent["stage"],
  reply: string,
): SceneOption => ({
  id,
  title,
  effect,
  cost: 0,
  standing: 0,
  apply({ e }) {
    e.stage = stage;
    return reply;
  },
});
function registry(
  option: SceneOption,
  law?: Country["landRegistry"],
): SceneOption {
  return {
    ...option,
    apply(ctx) {
      const result = option.apply(ctx);
      if (law) ctx.c.landRegistry = law;
      else delete ctx.c.landRegistry;
      return result;
    },
  };
}
export function later(
  option: SceneOption,
  scenario: string,
  months: number,
  local = true,
): SceneOption {
  return {
    ...option,
    apply(ctx) {
      const result = option.apply(ctx);
      const { w, c, e, p } = ctx;
      (w.sceneQueue ??= []).push({
        actor: c.id,
        scenario,
        episode: e.episode ?? "story-" + w.journal.length,
        due: w.at + months,
        previous: w.scenes?.length ?? 0,
        place: local ? p.id : undefined,
      });
      return result;
    },
  };
}
const atWar = ({ w, c }: SceneContext) =>
  w.wars.some((t) => t.a === c.id || t.b === c.id);
const hasTreaty = ({ w, c }: SceneContext) =>
  w.treaties.some((t) => t.kind === "Торговля" && [t.a, t.b].includes(c.id));
const capitalFacts = ({ c, p }: SceneContext): [string, string][] => [
  ["Свободная казна", fmt(c.cash) + " ₽"],
  ["Сборы", fmt(c.tax * 100) + "% от базовой ставки"],
  ["Население", fmt(p.pop)],
  ["Устойчивость", fmt(c.stability, 1) + " / 100"],
];
function neighbour(ctx: SceneContext, accept: (country: Country) => boolean) {
  const { w, c } = ctx;
  return Object.values(w.countries)
    .filter((o) => o.id !== c.id && lands(w, o.id).length && accept(o))
    .map((o) => ({ o, distance: nearest(w, c.id, o.id).distance }))
    .filter((o) => o.distance < 8)
    .sort((a, b) => a.distance - b.distance || a.o.id.localeCompare(b.o.id))[0]
    ?.o;
}
const noWarWith = ({ w, c }: SceneContext, o: Country) =>
  !w.wars.some((t) => pair(t.a, t.b) === pair(c.id, o.id));
const frontier = ({ w, c }: SceneContext) =>
  lands(w, c.id)
    .filter((p) => p.id !== c.capital)
    .sort((a, b) => a.integration - b.integration)[0];
const heir = ({ c }: SceneContext) =>
  c.heir === null ? undefined : c.people[c.heir];
const adultHeir = (ctx: SceneContext) => {
  const person = heir(ctx);
  return (
    !ctx.c.form.includes("еспублика") &&
    ctx.c.law !== "Выборы совета" &&
    !!person &&
    person.died === null &&
    ctx.w.at - person.born >= 15 * 12
  );
};
const marketTight = ({ c }: SceneContext) =>
  c.market.goods.grain.shortage > c.market.goods.grain.need * 0.06;

export const stories: Record<string, Story> = {
  "ford-passage": {
    category: "Дипломатия",
    format: "negotiation",
    lead: "envoy",
    priority: 56,
    title: "Один брод на две державы",
    body: "Соседи просят пропустить обозы через пограничный брод. Они хотят поставить у переправы своих надсмотрщиков.",
    when: ({ c }) => c.trade >= 58,
    target: (ctx) => neighbour(ctx, (o) => noWarWith(ctx, o)),
    dialogue: (ctx) => {
      const trust = relation(ctx.w, ctx.c.id, ctx.other!.id);
      if (ctx.e.stage === "concessions")
        return [
          [
            "guest",
            trust >= 12
              ? "Хорошо. Караул ваш, наших людей оставим в обозе."
              : "Мой двор не даст обозу идти под чужим караулом.",
          ],
          [
            "marshal",
            "За оба берега отвечает один дозор. Иначе драка у брода станет войной.",
          ],
        ];
      if (ctx.e.stage === "consultation")
        return [
          [
            "envoy",
            "Уступим право прохода, а надзор сохраним. Посол сможет вернуться с ответом.",
          ],
          [
            "marshal",
            "Кто станет разнимать вооружённых людей, когда обоз встанет посреди реки?",
          ],
          [
            "treasury",
            "Обход по просёлку тоже стоит денег. Местные возчики уже подняли плату.",
          ],
        ];
      return [
        [
          "guest",
          "За нашими телегами стоят купцы, а не полки. Дайте нам самим следить за порядком.",
        ],
      ];
    },
    options: (ctx) => {
      const grant = ruling(
        0,
        "Пропустить обоз под надзором обеих сторон",
        "Торговля +3, отношения +7, оборона −2.",
        "Списки надсмотрщиков обменяли у переправы.",
        { trade: 3, relations: 7, defence: -2 },
      );
      const deny = ruling(
        1,
        "Оставить брод под прежней охраной",
        "Оборона +2, отношения −6.",
        "Соседний обоз повернул к дальней переправе.",
        { defence: 2, relations: -6 },
        0,
        -2,
      );
      const counter = step(
        2,
        "Сохранить свой караул и запросить согласие",
        "Посол ответит с учётом отношений между державами.",
        "concessions",
        "Посол запросил слово, прежде чем ставить печать.",
      );
      if (ctx.e.stage === "concessions") {
        const guarded = ruling(
          3,
          "Пропустить обоз под своим караулом",
          "Торговля +2, отношения +4. Расход 220 ₽.",
          "Брод открыли, караул остался на своём берегу.",
          { trade: 2, relations: 4 },
          220,
        );
        if (relation(ctx.w, ctx.c.id, ctx.other!.id) < 12)
          guarded.blocked = "Посол отклонил встречное условие.";
        return [guarded, deny];
      }
      return ctx.e.stage
        ? [grant, counter, deny]
        : [
            grant,
            counter,
            step(
              3,
              "Созвать совет перед ответом",
              "Вы услышите посольского и военного советников.",
              "consultation",
              "Делегация покинула зал до ответа совета.",
            ),
            deny,
          ];
    },
  },
  "missing-envoy": {
    category: "Дипломатия",
    format: "audience",
    lead: "envoy",
    title: "Печать без гонца",
    body: "Посол просит вернуть своего гонца. Последним его видел наш караул, но в сторожевой книге записи нет.",
    when: ({ c }) => c.authority >= 48,
    target: (ctx) =>
      neighbour(
        ctx,
        (o) => noWarWith(ctx, o) && relation(ctx.w, ctx.c.id, o.id) < 14,
      ),
    dialogue: ({ e }) =>
      e.stage === "testimony"
        ? [
            [
              "guest",
              "Вы спросили, что он вёз. Да, в седельной суме есть письмо к вашему соседу. Мне поручили вернуть и письмо.",
            ],
          ]
        : [
            [
              "guest",
              "Я принёс оттиск его печати. Его имя у вас могут назвать иначе.",
            ],
          ],
    options: ({ e }) => [
      ...(e.stage
        ? []
        : [
            step(
              3,
              "Спросить, что вёз пропавший гонец",
              "Посол ответит до решения о розыске.",
              "testimony",
              "Посол попросил отпустить переводчика перед ответом.",
            ),
          ]),
      ruling(
        0,
        "Вести розыск совместно с посольством",
        "Отношения +9, авторитет −2. Расход 240 ₽.",
        "Караул открыл книги поверенным с обеих сторон.",
        { relations: 9, authority: -2 },
        240,
      ),
      ruling(
        1,
        "Допрашивать караул без чужих поверенных",
        "Авторитет +2, отношения −4.",
        "Послу передали только сроки собственного дознания.",
        { authority: 2, relations: -4 },
        0,
        -1,
      ),
      ruling(
        2,
        "Оплатить новые дорожные грамоты и сопровождение",
        "Отношения +4, торговля +1. Расход 140 ₽.",
        "Новые посыльные отправились по обходной дороге.",
        { relations: 4, trade: 1 },
        140,
      ),
    ],
  },
  "toll-dispute": {
    category: "Дипломатия",
    format: "council",
    lead: "envoy",
    title: "Две пошлины на одну телегу",
    body: "Торговый партнёр берёт второй сбор за разгрузку. Наши купцы предъявили обе расписанные квитанции.",
    when: hasTreaty,
    target: (ctx) =>
      neighbour(ctx, (o) =>
        ctx.w.treaties.some(
          (t) =>
            t.kind === "Торговля" && pair(t.a, t.b) === pair(ctx.c.id, o.id),
        ),
      ),
    dialogue: [
      [
        "treasury",
        "Вот две расписки на один товар. Суммы сходятся только в чужой казне.",
      ],
      [
        "envoy",
        "Потребуйте расчёта, но удержите ответный сбор. Договор нужен обеим сторонам.",
        "Перебивает казначея",
      ],
      [
        "commons",
        "Пока вы спорите о строках, ремесленник платит за железо вдвое.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Обменяться поверенными на торгах",
        "Торговля +4, отношения +6. Расход 260 ₽.",
        "Поверенные стали сверять сборы на обоих торгах.",
        { trade: 4, relations: 6 },
        260,
      ),
      ruling(
        1,
        "Ограничить доступ сборщиков партнёра",
        "Авторитет +4, торговля −3, отношения −8.",
        "Чужие сборщики ушли с торга. Часть купцов ушла вместе с ними.",
        { authority: 4, trade: -3, relations: -8 },
        0,
        -2,
      ),
    ],
  },
  "neutral-road": {
    category: "Дипломатия",
    format: "report",
    lead: "envoy",
    title: "Дорога мимо чужой войны",
    body: "Посольский приказ нашёл путь в обход войны. Дорога длиннее, зато можно обойти спорные земли.",
    when: (ctx) => !atWar(ctx),
    target: (ctx) =>
      neighbour(ctx, (o) =>
        ctx.w.wars.some((t) => t.a === o.id || t.b === o.id),
      ),
    facts: ({ w, c, other }) => [
      ["Отношения с державой", fmt(relation(w, c.id, other!.id))],
      ["Ближайший путь", fmt(nearest(w, c.id, other!.id).distance, 1)],
      ["Торговый потенциал", fmt(c.trade, 1) + " / 100"],
    ],
    dialogue: [],
    options: () => [
      ruling(
        0,
        "Оплатить межевые знаки на обходной дороге",
        "Торговля +4, инфраструктура столицы +2. Расход 350 ₽.",
        "Первые обозы прошли по дороге с новыми знаками.",
        { trade: 4, infra: 2 },
        350,
      ),
      ruling(
        1,
        "Временно сократить движение через рубеж",
        "Оборона +2, торговля −2.",
        "Пограничные дозоры получили короткие списки пропусков.",
        { defence: 2, trade: -2 },
      ),
    ],
  },
  "land-register": {
    category: "Внутренняя политика",
    format: "council",
    lead: "treasury",
    priority: 66,
    cooldown: 300,
    title: "Межа под новой печатью",
    body: "Владельцы поместий удерживают спорные наделы без единой писцовой книги. Казначей предлагает пересмотреть межи.",
    when: ({ c }) => !c.form.includes("еспублика") && c.authority >= 52,
    place: frontier,
    dialogue: ({ e }) =>
      e.stage === "testimony"
        ? [
            [
              "commons",
              "Писец записал пашню за владельцем, а водопой — вовсе ни за кем. Спросите, кто его чистит.",
            ],
            [
              "treasury",
              "Эту ошибку исправлю на месте. Но правила межевания всё равно должны быть одинаковыми.",
            ],
          ]
        : [
            [
              "treasury",
              "Пока у трёх писцов три книги, один двор платит дважды, а сосед ни разу.",
            ],
            [
              "marshal",
              "Землевладелец выведет людей на вал. Писец — нет.",
              "Возражает",
            ],
            [
              "commons",
              "Тогда позовите к межеванию тех, кто пашет спорную землю.",
            ],
          ],
    options: ({ e }) => [
      later(
        registry(
          ruling(
            0,
            "Ввести единую книгу и пересчитать сборы",
            "Сборы +6 п. п., авторитет +4, устойчивость −4. Через 4 месяца придут жалобы.",
            "Писцы ушли в уезды с одинаковыми наказами.",
            { tax: 0.06, authority: 4, stability: -4 },
            380,
            { treasury: 4, commons: -3, marshal: -2 },
          ),
          "Единая писцовая книга",
        ),
        "land-objections",
        4,
      ),
      later(
        registry(
          ruling(
            1,
            "Отдать межевание местным свидетелям",
            "Устойчивость +3, авторитет −2. Интеграция провинций ускорится. Через 4 месяца прибудет выборный сход.",
            "В каждый уезд зовут по два свидетеля от дворов.",
            { stability: 3, authority: -2 },
            160,
            { treasury: -2, commons: 4, marshal: 1 },
          ),
          "Волостные книги",
        ),
        "land-compromise",
        4,
      ),
      ruling(
        2,
        "Подтвердить прежние льготы владельцев",
        "Сборы −3 п. п., устойчивость +2.",
        "Старые книги остались у землевладельцев.",
        { tax: -0.03, stability: 2 },
        0,
        -2,
      ),
      ...(e.stage
        ? []
        : [
            step(
              3,
              "Потребовать показания свидетелей",
              "Общины принесут пример спорной записи.",
              "testimony",
              "В зал пригласили выборных.",
            ),
          ]),
      ruling(
        4,
        "Отложить общую реформу и сверить одну волость",
        "Интеграция провинции +3. Расход 130 ₽.",
        "Размер спорного выгона сверили по показаниям соседей.",
        { integration: 3 },
        130,
      ),
    ],
  },
  "land-objections": {
    category: "Внутренняя политика",
    format: "crisis",
    lead: "marshal",
    title: "Владельцы заперли писцов",
    body: "После пересчёта сборов владельцы спорных земель закрыли въезд государевым писцам.",
    when: () => false,
    dialogue: [
      [
        "marshal",
        "Писцы ждут за воротами. Если пошлю дружину — войдут, но за подать потом не поручусь.",
      ],
      [
        "commons",
        "Крестьяне готовы свидетельствовать, если разбор проведут при них.",
      ],
    ],
    options: () => [
      later(
        ruling(
          0,
          "Допустить открытый разбор жалоб",
          "Интеграция +8, устойчивость +3. Через 6 месяцев вернутся писцы.",
          "Свидетелей вызвали к открытым воротам.",
          { integration: 8, stability: 3 },
          200,
        ),
        "land-settlement",
        6,
      ),
      ruling(
        1,
        "Послать дружину и оставить расчёт",
        "Авторитет +6, интеграция −9, устойчивость −4.",
        "Книги доставили с конвоем. Сход разошёлся.",
        { authority: 6, integration: -9, stability: -4 },
        0,
        3,
      ),
      registry(
        ruling(
          2,
          "Отозвать писцов и снизить сборы",
          "Сборы −6 п. п., устойчивость +4, авторитет −4.",
          "Писцы покинули волость до конца разбирательства.",
          { tax: -0.06, stability: 4, authority: -4 },
          0,
          -3,
        ),
      ),
    ],
  },
  "land-compromise": {
    category: "Внутренняя политика",
    format: "audience",
    lead: "commons",
    title: "Выборные принесли две книги",
    body: "Выборные разделили общественные угодья и пашни владельцев. Несколько спорных наделов так и остались между списками.",
    when: () => false,
    dialogue: [
      [
        "commons",
        "Там, где пустая строка, сейчас общий выпас. Оставьте её пустой, пока обе стороны не согласятся.",
      ],
    ],
    options: () => [
      later(
        ruling(
          0,
          "Подтвердить общий выпас",
          "Интеграция +6 при потере 2 п. п. сборов. Через 6 месяцев писцы отчитаются.",
          "Спорные угодья оставили в общем пользовании.",
          { integration: 6, tax: -0.02 },
        ),
        "land-settlement",
        6,
      ),
      ruling(
        1,
        "Признать владельческие записи",
        "Авторитет +3, интеграция −5.",
        "Владельцы получили выписки, выборные ушли без подписи.",
        { authority: 3, integration: -5 },
        0,
        -2,
      ),
    ],
  },
  "land-settlement": {
    category: "Внутренняя политика",
    format: "report",
    lead: "treasury",
    title: "Последняя строка межевой книги",
    body: "Писцы завершили обход спорных участков. Остаётся решить, кто будет принимать новые жалобы.",
    when: () => false,
    dialogue: [],
    facts: ({ p, c }) => [
      ["Согласие с центральной властью", fmt(p.integration, 1) + " / 100"],
      ["Действующая ставка сборов", fmt(c.tax * 100) + "%"],
    ],
    options: () => [
      ruling(
        0,
        "Учредить разбор тяжб в волости",
        "Интеграция +5, инфраструктура +1. Расход 190 ₽.",
        "Жалобы стали принимать в волостной избе.",
        { integration: 5, infra: 1 },
        190,
      ),
      ruling(
        1,
        "Передать книги в государев архив",
        "Авторитет +4, знания +1.",
        "Копию отправили в столицу, взыскания ведут по новой книге.",
        { authority: 4, knowledge: 1 },
      ),
    ],
  },
  "market-court": {
    category: "Внутренняя политика",
    format: "council",
    lead: "commons",
    title: "Чей суд на торговой площади",
    body: "Городские старосты и наместник требуют права решать один и тот же спор о весах и мерах.",
    when: ({ c }) => c.form.includes("еспублика") || c.trade >= 70,
    dialogue: [
      ["commons", "Выборный суд знает в лицо и торговца, и весовщика."],
      [
        "treasury",
        "Вот потому я и прошу прислать поверенного, который не обязан им местом.",
      ],
      [
        "scholar",
        "Один набор мер можно дать обоим судьям. Тогда спор начнётся с доказательств.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Оставить суд выборным, утвердить общие меры",
        "Торговля +3, устойчивость +2, авторитет −2. Расход 150 ₽.",
        "Поверенные развезли образцовые гири.",
        { trade: 3, stability: 2, authority: -2 },
        150,
      ),
      ruling(
        1,
        "Передать право суда наместнику",
        "Авторитет +5, устойчивость −3.",
        "Старосты сдали книги наместнику.",
        { authority: 5, stability: -3 },
        0,
        -2,
      ),
      ruling(
        2,
        "Ввести раздельную подсудность",
        "Торговля +1, интеграция +4. Расход 190 ₽.",
        "Наместник разбирает подлог, старосты оставляют мелкие тяжбы.",
        { trade: 1, integration: 4 },
        190,
      ),
    ],
  },
  "sealed-orders": {
    category: "Внутренняя политика",
    format: "private",
    lead: "scholar",
    title: "Две печати на одном наказе",
    body: "При переписке наказов обнаружились две версии одного распоряжения. Второй текст мог быть подписан без ведома двора.",
    when: ({ c }) => c.authority < 60,
    dialogue: [
      [
        "scholar",
        "Я узнал почерк переписчика. О том, кто принёс ему печать, могу сказать лишь с глазу на глаз.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Ввести сверку всех государственных грамот",
        "Авторитет +4, знания +2. Расход 310 ₽.",
        "Два писца будут сверять грамоты до отправки.",
        { authority: 4, knowledge: 2 },
        310,
      ),
      ruling(
        1,
        "Снять спорное распоряжение с исполнения",
        "Устойчивость +2, авторитет −2.",
        "По волостям послали старый наказ и отзыв спорного.",
        { stability: 2, authority: -2 },
      ),
    ],
  },
  "province-ledgers": {
    category: "Внутренняя политика",
    format: "report",
    lead: "treasury",
    title: "Уездные книги расходятся",
    body: "Счётчики нашли расхождение между людскими списками и податными книгами удалённой провинции.",
    when: (ctx) => !!frontier(ctx) && frontier(ctx)!.integration < 80,
    place: frontier,
    dialogue: [],
    facts: ({ p }) => [
      ["Жители провинции", fmt(p.pop)],
      ["Занятые по переписи", fmt(p.census.employed)],
      ["Интеграция", fmt(p.integration, 1) + " / 100"],
    ],
    options: () => [
      ruling(
        0,
        "Поручить сверку людям провинции",
        "Интеграция +6, устойчивость +2. Расход 220 ₽.",
        "Волости прислали уточнённые списки.",
        { integration: 6, stability: 2 },
        220,
      ),
      ruling(
        1,
        "Отрядить столичных писцов",
        "Интеграция +3, авторитет +3. Расход 370 ₽.",
        "Столичные писцы закончили сверку при наместнике.",
        { integration: 3, authority: 3 },
        370,
      ),
      ruling(
        2,
        "Сохранить действующую роспись до новой переписи",
        "Интеграция −2, авторитет +1.",
        "Наместнику велели до новой переписи пользоваться прежними списками.",
        { integration: -2, authority: 1 },
      ),
    ],
  },
  "granary-accounts": {
    category: "Экономика",
    format: "report",
    lead: "treasury",
    title: "Недостача в амбарных книгах",
    body: "Список городских запасов отстаёт от расхода зерна. Кладовщики предлагают разные способы пережить недостачу.",
    when: marketTight,
    priority: 75,
    dialogue: [],
    facts: ({ c, p }) => [
      ["Городской амбар", fmt(p.grain, 1)],
      ["Нехватка зерна на рынке", fmt(c.market.goods.grain.shortage, 1)],
      ["Текущая потребность рынка", fmt(c.market.goods.grain.need, 1)],
    ],
    options: () => [
      ruling(
        0,
        "Купить зерно для городского резерва",
        "Местный запас +14, устойчивость +3. Расход 460 ₽.",
        "В амбар приняли новые мешки за государев счёт.",
        { grain: 14, stability: 3 },
        460,
      ),
      ruling(
        1,
        "Временно облегчить подати мельникам",
        "Сборы −4 п. п., торговля +2.",
        "Мельники получили льготные записи.",
        { tax: -0.04, trade: 2 },
      ),
      ruling(
        2,
        "Сохранить резерв и объявить норму выдачи",
        "Авторитет +2, устойчивость −3.",
        "По амбарам вывесили порядок выдачи.",
        { authority: 2, stability: -3 },
        0,
        -1,
      ),
    ],
  },
  "bridge-levy": {
    category: "Экономика",
    format: "council",
    lead: "treasury",
    title: "Кому чинить мост",
    body: "Торговый мост изношен. Сборщики хотят ввести проездную плату, а возчики готовы дать лес и работников.",
    when: ({ p, c }) => p.infra < 76 && c.trade >= 52,
    dialogue: [
      ["treasury", "Без платы нужно достать из казны дерево и железо."],
      [
        "commons",
        "Лес уже свезли. Дайте плотникам работать, пока дорога сухая.",
        "Перебивает казначея",
      ],
      [
        "marshal",
        "Пусть настил выдерживает телегу с припасами. У меня нет второй дороги.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Заплатить плотникам из казны",
        "Инфраструктура +7, торговля +2. Расход 510 ₽.",
        "Плотникам передали задаток и принятый государем план настила.",
        { infra: 7, trade: 2 },
        510,
      ),
      ruling(
        1,
        "Принять работу возчиков и освободить их от части сборов",
        "Инфраструктура +4, сборы −3 п. п.",
        "Возчики своими силами восстановили переезд.",
        { infra: 4, tax: -0.03 },
      ),
      ruling(
        2,
        "Усилить сборы для мостовой казны",
        "Сборы +4 п. п., инфраструктура +2, торговля −3.",
        "Проездная плата уменьшила движение через мост.",
        { tax: 0.04, infra: 2, trade: -3 },
        0,
        -2,
      ),
    ],
  },
  "mint-weight": {
    category: "Экономика",
    format: "crisis",
    lead: "treasury",
    title: "Монета спорного веса",
    body: "Купцы перестали принимать часть монет по счёту. При расчёте за крупные партии теперь требуют взвешивания.",
    when: ({ c }) => c.debt > c.cash * 0.6 || c.trade > 71,
    dialogue: [
      [
        "treasury",
        "Серебро различается. Обещать одинаковый вес от имени казны я не буду.",
      ],
      [
        "envoy",
        "За пределами наших рынков уже требуют надбавку. Слух добрался туда быстрее обозов.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Оплатить проверку монет и раздать образцовые гири",
        "Торговля +5, авторитет +2. Расход 440 ₽.",
        "На торгах открыли места для проверки веса.",
        { trade: 5, authority: 2 },
        440,
      ),
      ruling(
        1,
        "Принимать спорную монету только по весу",
        "Авторитет +3, торговля −2.",
        "Споры о чистоте серебра остались торговцам.",
        { authority: 3, trade: -2 },
      ),
    ],
  },
  "workshop-water": {
    category: "Экономика",
    format: "audience",
    lead: "commons",
    title: "Мельница держит верхнюю воду",
    body: "Артель просит отвод от мельничной плотины. Владельцы мельницы держат шлюз закрытым.",
    when: ({ p, c }) => p.infra >= 24 && c.market.goods.tools.need > 0,
    dialogue: [
      [
        "commons",
        "Они готовы работать ночью. Тогда мельница получит свой напор днём.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Развести часы работы шлюза",
        "Торговля +3, устойчивость +1.",
        "Артель получила ночной отвод, мельница сохранила дневной.",
        { trade: 3, stability: 1 },
      ),
      ruling(
        1,
        "Оплатить второй отвод",
        "Инфраструктура +5, торговля +1. Расход 350 ₽.",
        "Городские мастера проложили отдельный отвод.",
        { infra: 5, trade: 1 },
        350,
      ),
      ruling(
        2,
        "Сохранить исключительное право мельницы",
        "Авторитет +2, устойчивость −2.",
        "Артель оставила государю письменную жалобу.",
        { authority: 2, stability: -2 },
        0,
        -2,
      ),
    ],
  },
  "watch-in-winter": {
    category: "Военное дело",
    format: "report",
    lead: "marshal",
    title: "Зимняя смена дозоров",
    body: "Военный приказ обнаружил пустые посты в зимних списках. Часть людей ещё числится в дальних гарнизонах.",
    when: ({ w, c }) => w.at % 12 <= 2 && c.defence < 66,
    dialogue: [],
    facts: ({ c, w }) => [
      ["Оборона", fmt(c.defence, 1) + " / 100"],
      [
        "Войны державы",
        fmt(w.wars.filter((t) => t.a === c.id || t.b === c.id).length),
      ],
      ["Казна", fmt(c.cash) + " ₽"],
    ],
    options: () => [
      ruling(
        0,
        "Оплатить зимний караул",
        "Оборона +6. Расход 430 ₽.",
        "На пустые посты назначили смену с жалованьем.",
        { defence: 6 },
        430,
      ),
      ruling(
        1,
        "Караулить только узкие дороги",
        "Оборона +2, торговля −2.",
        "Часть дорог оставили без сопровождения.",
        { defence: 2, trade: -2 },
      ),
    ],
  },
  "retinue-arrears": {
    category: "Военное дело",
    format: "crisis",
    lead: "marshal",
    priority: 85,
    title: "Дружина ждёт кормовых",
    body: "Люди отказались выходить на разъезд до выдачи денег. Воевода ещё удерживает караулы на стенах.",
    when: (ctx) => atWar(ctx) && (ctx.c.cash < 4500 || ctx.c.stability < 64),
    dialogue: [
      [
        "marshal",
        "До утра у ворот свои люди. Кто встанет завтра, решит кошель.",
      ],
      [
        "treasury",
        "Если тронем всю казну, следующая выдача станет ещё труднее.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Выдать кормовые из казны",
        "Оборона +6, устойчивость +2. Расход 690 ₽.",
        "Дружина вернулась в разъезды.",
        { defence: 6, stability: 2 },
        690,
      ),
      ruling(
        1,
        "Сократить разъезды и сохранить караулы",
        "Оборона −4, авторитет −2.",
        "Оплату отложили, сторожевые команды уменьшили.",
        { defence: -4, authority: -2 },
        0,
        -3,
      ),
      ruling(
        2,
        "Поручить местным дворам ночной дозор",
        "Оборона +2, устойчивость −4.",
        "На ночной дозор встали люди ближайших дворов.",
        { defence: 2, stability: -4 },
      ),
    ],
  },
  "detour-levy": {
    category: "Военное дело",
    format: "council",
    lead: "marshal",
    title: "Подводы на осеннем тракте",
    body: "Воевода требует подводы под припасы. Сельские старосты просят не забирать последних лошадей до конца жатвы.",
    when: (ctx) => atWar(ctx),
    dialogue: [
      ["marshal", "Без подвод припасы останутся в столице."],
      [
        "commons",
        "Заберите последнюю лошадь — и в следующий раз везти с этого двора будет нечего.",
        "Прерывает воеводу",
      ],
      [
        "treasury",
        "Наём обойдётся дороже. Зато можно предъявить цену, а не обещание вернуть коня.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Нанять подводы на городском торгу",
        "Оборона +5, торговля +2. Расход 510 ₽.",
        "Купцы вывели подводы за оговорённую плату.",
        { defence: 5, trade: 2 },
        510,
      ),
      ruling(
        1,
        "Взять подводы по повинности",
        "Оборона +7, устойчивость −5, запас зерна −6.",
        "Припасы ушли на рубеж. Несколько дворов отложили жатву.",
        { defence: 7, stability: -5, grain: -6 },
        0,
        2,
      ),
      ruling(
        2,
        "Отправить меньший обоз",
        "Оборона −2, устойчивость +1.",
        "Воевода принял только груз, который можно увезти без сельских подвод.",
        { defence: -2, stability: 1 },
        0,
        -2,
      ),
    ],
  },
  "stone-gate": {
    category: "Военное дело",
    format: "audience",
    lead: "marshal",
    title: "Трещина над воротами",
    body: "Каменная кладка над въездом дала трещину. Воевода принёс небольшой обломок и просит закрыть ворота.",
    when: ({ p, c }) => p.infra >= 25 && c.defence < 68,
    dialogue: [
      [
        "marshal",
        "Я могу задержать телеги до утра. Если свод упадёт ночью, утром задерживать будет нечего.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Сразу оплатить разбор свода и ремонт",
        "Оборона +5, инфраструктура +2. Расход 520 ₽.",
        "Каменщики закончили крепление после закрытия въезда.",
        { defence: 5, infra: 2 },
        520,
      ),
      ruling(
        1,
        "Сделать объезд и поставить временный караул",
        "Оборона +2, торговля −2. Расход 140 ₽.",
        "Телеги пошли через запасной въезд.",
        { defence: 2, trade: -2 },
        140,
      ),
      ruling(
        2,
        "Закрыть ворота до сбора средств",
        "Торговля −4, оборона −2.",
        "Караул закрыл въезд, возы пошли через дальние ворота.",
        { trade: -4, defence: -2 },
      ),
    ],
  },
  "heir-apprentice": {
    category: "Династия",
    format: "private",
    lead: "scholar",
    title: "Наследник просит собственных людей",
    body: "Назначенный наследник хочет вести переписку и держать небольшую свиту. Кто войдёт в неё, он пока не называет.",
    when: adultHeir,
    dialogue: [
      [
        "heir",
        "Поручите мне дело с моим именем под ним. Иначе при дворе так и будут говорить вместо меня.",
      ],
    ],
    options: (ctx) => [
      {
        ...ruling(
          0,
          "Поручить наследнику вести посольские грамоты",
          "Дипломатия наследника +8. Расход 250 ₽.",
          "Наследник получил право сопровождать посольскую переписку.",
          {},
          250,
        ),
        apply(x) {
          money(x.w, x.c, 250);
          const person = heir(x)!;
          person.diplomacy = clamp(person.diplomacy + 8);
          return "Наследник получил право сопровождать посольскую переписку.";
        },
      },
      {
        ...ruling(
          1,
          "Оставить свиту малой и поручить учение",
          "Умение наследника +5, авторитет +2.",
          "Наставник начал занятия при дворе.",
          { authority: 2 },
        ),
        apply(x) {
          const person = heir(x)!;
          person.skill = clamp(person.skill + 5);
          x.c.authority = clamp(x.c.authority + 2);
          return "Наставник начал занятия при дворе.";
        },
        blocked: adultHeir(ctx) ? undefined : "Нужен живой взрослый наследник.",
      },
    ],
  },
  "choice-of-heirs": {
    category: "Династия",
    format: "private",
    lead: "envoy",
    cooldown: 360,
    title: "Два имени в родословце",
    body: "У двух членов рода есть сторонники. Старшие родственники просят заранее назвать имя, которое будет в наказе о наследовании.",
    when: (ctx) =>
      !ctx.c.form.includes("еспублика") &&
      ctx.c.law !== "Выборы совета" &&
      claimant(ctx) !== -1,
    dialogue: [
      [
        "envoy",
        "Обе ветви готовы присягнуть. Каждая думает, что вы назовёте её имя.",
      ],
      ["marshal", "Главное, чтобы утром присягу приносили одному человеку."],
    ],
    options: (ctx) => {
      const rival = claimant(ctx);
      return [
        {
          ...ruling(
            0,
            rival >= 0
              ? "Назначить наследником: " + ctx.c.people[rival].name
              : "Назначить другого наследника",
            "В государевых книгах будет новый наследник, устойчивость −3.",
            "Родственники разъехались после оглашения имени.",
            { stability: -3 },
          ),
          blocked: rival < 0 ? "Нет доступного претендента." : undefined,
          apply(x) {
            x.c.designatedHeir = rival;
            x.c.heir = rival;
            x.c.stability = clamp(x.c.stability - 3);
            return "Родственники разъехались после оглашения имени.";
          },
        },
        ruling(
          1,
          "Подтвердить прежний порядок",
          "Авторитет +3, устойчивость +1.",
          "Копию прежнего наказа зачли обеим ветвям.",
          { authority: 3, stability: 1 },
        ),
      ];
    },
  },
  "court-fever": {
    category: "Династия",
    format: "crisis",
    lead: "scholar",
    priority: 90,
    title: "Лихорадка в государевых покоях",
    body: "Лекарь просит закрыть доступ в покои. Из-за хвори правитель пропустил очередную аудиенцию.",
    when: ({ c }) => c.people[c.ruler].health < 70,
    dialogue: [
      [
        "scholar",
        "Покой поможет больше нового отвара. Мне придётся попросить, чтобы даже близких впускали по одному.",
      ],
      [
        "envoy",
        "Я приму гонцов внизу. Им не обязательно знать, кого не было у большой печати.",
      ],
    ],
    options: () => [
      {
        ...ruling(
          0,
          "Вызвать лекарей и ограничить приём",
          "Здоровье правителя +10. Расход 350 ₽.",
          "Лекари сменили распорядок государевых покоев.",
          {},
          350,
        ),
        apply({ w, c }) {
          money(w, c, 350);
          c.people[c.ruler].health = clamp(c.people[c.ruler].health + 10);
          return "Лекари сменили распорядок государевых покоев.";
        },
      },
      ruling(
        1,
        "Передать срочные дела советникам",
        "Авторитет −4, устойчивость +2.",
        "Советники приняли посланных по очереди.",
        { authority: -4, stability: 2 },
      ),
    ],
  },
  "kinsman-office": {
    category: "Династия",
    format: "audience",
    lead: "treasury",
    title: "Родич просит землю под кормление",
    body: "Один из родственников просит расходы на собственный двор. Он надеется получить доходы с ближайшего торга.",
    when: ({ c }) =>
      c.people.filter((p) => p.died === null).length > 2 &&
      !c.form.includes("еспублика"),
    dialogue: [
      [
        "treasury",
        "Если уступим ему сбор, город увидит только новую руку в прежнем кошеле.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Назначить содержание из казны",
        "Авторитет +3. Единовременный расход 310 ₽.",
        "Родич получил содержание по отдельной записи.",
        { authority: 3 },
        310,
      ),
      ruling(
        1,
        "Оставить сбор за общинами",
        "Устойчивость +3, авторитет −2.",
        "Родич покинул приём с отказом, торг остался за общинами.",
        { stability: 3, authority: -2 },
        0,
        -2,
      ),
      ruling(
        2,
        "Уменьшить подать и примирить общины с двором",
        "Сборы −3 п. п., устойчивость +4.",
        "Двор отменил часть сборов без передачи права родственнику.",
        { tax: -0.03, stability: 4 },
      ),
    ],
  },
  "parish-yard": {
    category: "Религия",
    format: "audience",
    lead: "commons",
    title: "Двор для путников",
    body: "Духовенство просит открыть приют у дороги. Городские старосты согласны выделить двор, если им отпустят зерно.",
    when: ({ p }) => p.grain >= 48 && p.health < 75,
    dialogue: [
      [
        "commons",
        "Путники ночуют у стен, а утром стоят в очереди к городскому колодцу. Двора на всех хватит.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Оплатить общий приют",
        "Здоровье провинции +5, устойчивость +2. Расход 270 ₽.",
        "Приют принимает путников с обеих дорог.",
        { health: 5, stability: 2 },
        270,
      ),
      ruling(
        1,
        "Выделить зерно и оставить содержание старостам",
        "Местный запас −10, здоровье +2, авторитет +1.",
        "Старосты приняли зерно и ключи от двора.",
        { grain: -10, health: 2, authority: 1 },
      ),
    ],
  },
  "market-calendar": {
    category: "Религия",
    format: "council",
    lead: "commons",
    title: "Торг в день праздника",
    body: "Город назначил торг на день богослужения. Купцы уже отправили вести о дате в соседние земли.",
    when: ({ c }) => c.trade >= 62,
    dialogue: [
      [
        "commons",
        "Торговцы согласны ждать до полудня. Кто оплатит день стоянки приезжим?",
      ],
      ["envoy", "Если сменить день сейчас, приезжие узнают у закрытых ворот."],
      [
        "scholar",
        "Оставьте торговлю за стеной. Городской обход пройдёт по прежней улице.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Развести торг и праздник по разным местам",
        "Торговля +2, устойчивость +3. Расход 210 ₽.",
        "За воротами открыли место для возов.",
        { trade: 2, stability: 3 },
        210,
      ),
      ruling(
        1,
        "Перенести торг и принять расходы купцов",
        "Устойчивость +4, торговля −2. Расход 140 ₽.",
        "Глашатаи объявили новый день и выдали деньги за стоянку.",
        { stability: 4, trade: -2 },
        140,
      ),
      ruling(
        2,
        "Сохранить дату и путь городского обхода",
        "Авторитет +3, устойчивость −3.",
        "Город оставил оба распоряжения в силе.",
        { authority: 3, stability: -3 },
        0,
        -2,
      ),
    ],
  },
  "two-worships": {
    category: "Социальный конфликт",
    format: "crisis",
    lead: "commons",
    priority: 81,
    title: "Один колодец на две общины",
    body: "После драки на площади старосты разделили доступ к колодцу. Соседние дворы перестали признавать их распоряжения.",
    when: (ctx) => !!distinctFaith(ctx),
    place: distinctFaith,
    dialogue: [
      ["commons", "Дворы спорят о ключе. Ребёнку всё равно, чьё имя на нём."],
      [
        "marshal",
        "Поставьте караул на день, и я разведу толпу. На месяц — получите второй спор.",
      ],
    ],
    options: () => [
      ruling(
        0,
        "Поручить доступ двум выборным старостам",
        "Интеграция +7, устойчивость +3, авторитет −2.",
        "Обе общины получили ключи и приняли общий порядок.",
        { integration: 7, stability: 3, authority: -2 },
      ),
      ruling(
        1,
        "Установить дозор и отдельные часы",
        "Оборона +2, интеграция −5, авторитет +3.",
        "Дозор разводит общины по времени.",
        { defence: 2, integration: -5, authority: 3 },
        0,
        -2,
      ),
      ruling(
        2,
        "Оплатить второй колодец",
        "Инфраструктура +4, здоровье +4. Расход 480 ₽.",
        "Мастера сдали второй колодец общинам.",
        { infra: 4, health: 4 },
        480,
      ),
    ],
  },
  "letters-for-clerks": {
    category: "Религия",
    format: "report",
    lead: "scholar",
    title: "Книги на городском дворе",
    body: "Составлена опись рукописей и учебных мест. Часть книг можно дать для обучения писцов, если устроить охраняемый двор.",
    when: ({ p }) => p.school < 72,
    dialogue: [],
    facts: (ctx) => [
      ...capitalFacts(ctx).slice(0, 1),
      ["Просвещение провинции", fmt(ctx.p.school, 1) + " / 100"],
      ["Государственные знания", fmt(ctx.c.knowledge, 1)],
    ],
    options: () => [
      ruling(
        0,
        "Содержать училище для писцов",
        "Просвещение +7, знания +4. Расход 390 ₽.",
        "В новый набор записали учеников из городских дворов.",
        { school: 7, knowledge: 4 },
        390,
      ),
      ruling(
        1,
        "Заказать только копии книг",
        "Знания +2. Расход 110 ₽.",
        "Копии разделили между приказами.",
        { knowledge: 2 },
        110,
      ),
      ruling(
        2,
        "Оставить книги при их владельцах и обменяться описями",
        "Знания +1.",
        "Владельцы оставили книги у себя и прислали списки писцам.",
        { knowledge: 1 },
      ),
    ],
  },
};

function claimant({ c, w }: SceneContext) {
  return c.people.findIndex(
    (p, i) =>
      i !== c.ruler &&
      i !== c.heir &&
      p.died === null &&
      p.house === c.people[c.ruler].house &&
      w.at - p.born >= 15 * 12,
  );
}
function distinctFaith({ w, c, p }: SceneContext) {
  return lands(w, c.id).find(
    (o) => o.faith !== p.faith && o.pop > 0 && o.integration < 80,
  );
}
