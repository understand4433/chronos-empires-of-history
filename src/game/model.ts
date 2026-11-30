import { z } from "zod";
export const difficultyNames = [
  "Песочница",
  "Лёгкая",
  "Нормальная",
  "Сложная",
  "Исторический хардкор",
] as const;
export const modes = [
  "Исторический реализм",
  "Альтернативная история",
  "Режим режиссёра",
] as const;
const n = z.number().finite(),
  pos = n.nonnegative(),
  score = n.min(0).max(100),
  word = z.string().min(1).max(220),
  id = z.string().regex(/^[a-z0-9_-]{1,80}$/);
export const options = z.object({
  player: id,
  seed: z.number().int().min(0).max(4294967295),
  difficulty: z.enum(difficultyNames),
  mode: z.enum(modes),
  events: z.enum(["Редкие", "Обычные", "Частые", "Отключены"]),
  endYear: z.number().int().min(1401).max(3000),
  name: z.string().trim().max(55),
  house: z.string().trim().max(55),
});
const person = z.object({
  spouse: z.object({ country: id, index: pos.int() }).nullable().default(null),
  name: word,
  historical: id.optional(),
  house: word,
  born: n.int(),
  died: n.int().nullable(),
  parent: n.int().nullable(),
  skill: score,
  diplomacy: score,
  health: score,
});
const project = z.object({
  kind: id,
  name: word,
  place: id,
  start: n.int(),
  months: pos.int().min(1),
  done: pos.int(),
  cost: pos.int(),
  paid: pos.int(),
  paused: z.boolean(),
});
const commodity = z.object({
  stock: pos,
  price: pos.positive(),
  output: pos,
  need: pos,
  consumed: pos,
  imports: pos,
  exports: pos,
  shortage: pos,
});
const market = z.object({
  purse: pos,
  goods: z.object({
    grain: commodity,
    timber: commodity,
    iron: commodity,
    tools: commodity,
  }),
});
const census = z.object({
  young: pos.int(),
  old: pos.int(),
  births: pos.int(),
  deaths: pos.int(),
  migrants: n.int(),
  arrivals: pos.int().optional(),
  foreignArrivals: pos.int().optional(),
  employed: pos.int(),
});
const province = z.object({
  integration: score.default(100),
  census,
  towns: z.array(word),
  id,
  owner: id,
  name: word,
  city: word,
  pop: pos.int(),
  area: pos,
  infra: score,
  school: score,
  health: score,
  urban: score,
  grain: pos,
  culture: word,
  faith: word,
  buildings: z.array(id),
  epidemicUntil: n.int().optional(),
});
export const colors = [
  "#a75c49",
  "#71865f",
  "#bea062",
  "#809f91",
  "#aa8564",
  "#927791",
  "#b87c73",
  "#b1965b",
  "#98a6a2",
  "#8498ac",
  "#a48576",
  "#8e8da4",
  "#ae8270",
  "#738eaa",
  "#ada473",
  "#a17c99",
  "#789584",
] as const;
const insignia = z.object({
  color: z.enum(colors),
  symbol: z.enum([
    "castle",
    "crown",
    "book",
    "star",
    "tree",
    "shield",
    "compass",
  ]),
  pattern: z.enum(["Одноцветное", "Перевязь", "Пояс", "Столб"]),
  title: word,
});
const nation = z.object({
  insignia: insignia.optional(),
  founding: z
    .object({
      province: id,
      parent: id,
      at: n.int(),
      color: z.string().regex(/^#[0-9a-f]{6}$/),
    })
    .optional(),
  law: z
    .enum(["Старшинство", "Первородство", "Выборы совета"])
    .default("Первородство"),
  market,
  id,
  name: word,
  form: word,
  capital: id,
  basePop: pos.positive(),
  baseRevenue: pos,
  baseCost: pos,
  cash: pos.int(),
  debt: pos.int(),
  reserve: pos.int(),
  tax: n.min(0.5).max(1.6),
  economy: pos,
  power: pos,
  stability: score,
  trade: score,
  defence: score,
  authority: score,
  prices: pos,
  tech: z.array(id),
  knowledge: pos,
  ruler: pos.int(),
  people: z.array(person).min(1),
  heir: pos.int().nullable(),
  designatedHeir: pos.int().optional(),
  landRegistry: z.enum(["Единая писцовая книга", "Волостные книги"]).optional(),
  projects: z.array(project),
  defaultAt: n.int(),
  production: pos,
  demand: pos,
  migration: n.int(),
  reignStarted: n.int().optional(),
  crisisAt: n.int().optional(),
});
export const ledger = z.object({
  open: n,
  income: pos,
  expense: pos,
  loans: pos,
  repaid: pos,
  other: n,
  close: n,
  tax: pos,
  customs: pos,
  assets: pos,
  admin: pos,
  social: pos,
  education: pos,
  works: pos,
  interest: pos,
  investment: pos,
  tradeDuty: pos.int().optional(),
  warCost: pos.int().optional(),
  reserveChange: n.int().optional(),
  debtAdjustment: n.int().optional(),
  treasuryTransfer: n.int().optional(),
  merchantOutlay: pos.int().optional(),
});
const metric = z.object({
  at: n.int(),
  pop: pos,
  area: pos,
  cash: pos,
  debt: pos,
  economy: pos,
  perCapita: pos,
  literacy: score,
  life: pos,
  stability: score,
  power: pos,
  science: pos,
});
const report = z.object({
  from: n.int(),
  to: n.int(),
  actor: id,
  lines: z.array(z.tuple([word, z.string().max(3200)])),
  balance: ledger,
  opening: metric.optional(),
  rulers: z.tuple([word, pos.int(), word, pos.int()]).optional(),
  closing: metric.optional(),
  firstEntry: pos.int().optional(),
  lastEntry: pos.int().optional(),
  originalStart: n.int().optional(),
  target: n.int().optional(),
});
export const turnStatuses = [
  "running",
  "paused",
  "completed",
  "cancelled",
] as const;
export const turnReasons = [
  "event",
  "land",
  "limit",
  "completed",
  "player",
] as const;
export const turnState = z.object({
  start: n.int(),
  target: n.int(),
  status: z.enum(turnStatuses),
  reason: z.enum(turnReasons).nullable(),
  auto: z.boolean().default(false),
  baseline: z
    .object({
      opening: metric,
      book: ledger,
      logStart: pos.int(),
      ruler: z.tuple([word, pos.int()]).optional(),
    })
    .optional(),
});
export const advisorRoles = [
  "treasury",
  "marshal",
  "envoy",
  "commons",
  "scholar",
] as const;
export type AdvisorRole = (typeof advisorRoles)[number];
export const sceneCategories = [
  "Внутренняя политика",
  "Экономика",
  "Дипломатия",
  "Военное дело",
  "Династия",
  "Религия",
  "Наука и образование",
  "Социальный конфликт",
  "Государственный кризис",
  "Международное событие",
  "Восстание",
] as const;
export type SceneCategory = (typeof sceneCategories)[number];
export const sceneFormats = [
  "audience",
  "council",
  "crisis",
  "negotiation",
  "report",
  "private",
] as const;
export type SceneFormat = (typeof sceneFormats)[number];
const spokenLine = z.object({
  figure: id.optional(),
  cue: word.optional(),
  role: z.enum(advisorRoles).optional(),
  position: word.optional(),
  name: word,
  office: word,
  portrait: pos.int().max(5).optional(),
  text: z.string().min(1).max(1800),
});
export const schema = z.object({
  version: z.literal(2),
  id,
  campaign: z.literal("peter").optional(),
  rev: pos.int(),
  opts: options,
  at: pos.int(),
  rng: n.int(),
  countries: z.record(id, nation),
  provinces: z.record(id, province),
  journal: z.array(
    z.object({
      at: n.int(),
      actor: id,
      text: z.string().max(700),
      participants: z.array(id).optional(),
      category: z
        .enum([
          "dynasty",
          "territory",
          "diplomacy",
          "economy",
          "reform",
          "science",
          "population",
        ])
        .optional(),
    }),
  ),
  reports: z.array(report),
  audiences: z
    .array(
      z.object({
        at: n.int(),
        actor: id,
        after: pos.int(),
        before: pos.int().optional(),
        role: z.enum(advisorRoles).optional(),
        speaker: z.string().max(100).optional(),
        tenure: pos.int().optional(),
        input: z.string().max(800),
        counsel: z.string().max(1600),
        opposition: spokenLine.optional(),
        result: z.string().max(1600),
        accepted: z.boolean(),
      }),
    )
    .optional(),
  scenes: z
    .array(
      z.object({
        at: n.int(),
        actor: id,
        before: pos.int(),
        after: pos.int(),
        title: word,
        place: word,
        category: z.enum(sceneCategories),
        question: z.string().max(700),
        input: z.string().max(800).optional(),
        sceneId: id.optional(),
        episode: id.optional(),
        previous: pos.int().optional(),
        format: z.enum(sceneFormats).optional(),
        lines: z.array(spokenLine).max(8),
        facts: z
          .array(z.tuple([word, word]))
          .max(8)
          .optional(),
        choice: word,
        reaction: spokenLine,
        changes: z.array(z.string().max(320)),
        role: z.enum(advisorRoles).optional(),
        tenure: pos.int().optional(),
        standing: n.int().min(-5).max(5).optional(),
        responses: z
          .partialRecord(z.enum(advisorRoles), n.int().min(-5).max(5))
          .optional(),
        continued: z.boolean(),
      }),
    )
    .optional(),
  sceneCooldown: z.record(id, n.int()).optional(),
  courtMemory: z.record(id, n.int().min(-50).max(50)).optional(),
  acts: z
    .array(z.object({ actor: id, at: pos.int(), id, title: word }))
    .optional(),
  sceneQueue: z
    .array(
      z.object({
        actor: id,
        scenario: id,
        episode: id,
        due: pos.int(),
        previous: pos.int(),
        place: id.optional(),
      }),
    )
    .optional(),
  history: z.record(id, z.array(metric)),
  annual: z.record(id, z.record(z.string().regex(/^\d{4}$/), ledger)),
  treaties: z.array(
    z.object({
      a: id,
      b: id,
      kind: z.enum([
        "Торговля",
        "Союз",
        "Ненападение",
        "Конфедерация",
        "Династическая уния",
        "Гарантия",
      ]),
      at: n.int(),
    }),
  ),
  relations: z.record(
    z.string().regex(/^[a-z0-9_-]{1,80}:[a-z0-9_-]{1,80}$/),
    n.min(-100).max(100),
  ),
  lastOffer: n.int().optional(),
  declinedTrade: z.record(id, n.int()).optional(),
  truces: z
    .record(z.string().regex(/^[a-z0-9_-]{1,80}:[a-z0-9_-]{1,80}$/), n.int())
    .optional(),
  wars: z.array(
    z.object({
      a: id,
      b: id,
      start: n.int(),
      claim: id,
      score: n,
      history: z.literal("northern-war").optional(),
    }),
  ),
  pending: z
    .object({
      kind: z.enum([
        "harvest",
        "succession",
        "default",
        "peace",
        "discovery",
        "petition",
        "offer",
        "fair",
        "charter",
        "border",
        "clerical",
        "relief",
        "unrest",
        "story",
      ]),
      title: word,
      body: word,
      target: id.optional(),
      place: id.optional(),
      stage: z
        .enum([
          "council",
          "privileges",
          "testimony",
          "concessions",
          "consultation",
        ])
        .optional(),
      scenario: id.optional(),
      episode: id.optional(),
      previous: pos.int().optional(),
    })
    .nullable(),
  remaining: pos.int(),
  turn: turnState.nullable().default(null),
  lastSigned: z.record(id, n.int()),
});
export type World = z.infer<typeof schema>;
export type Country = World["countries"][string];
export type Province = World["provinces"][string];
export type Ledger = z.infer<typeof ledger>;
export type Metric = z.infer<typeof metric>;
export type Options = z.infer<typeof options>;
export const command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("order"),
    text: z.string().trim().min(2).max(800),
  }),
  z.object({
    type: z.literal("audience"),
    role: z.enum(advisorRoles),
    accept: z.boolean(),
  }),
  z.object({
    type: z.literal("turn"),
    months: n.int().min(1).max(1200).optional(),
    action: z.enum(["start", "continue", "finish", "cancel"]).optional(),
    auto: z.boolean().optional(),
    step: n.int().min(1).max(1200).optional(),
  }),
  z.object({
    type: z.literal("decrees"),
    ids: z.array(id).min(1).max(12),
    place: id.optional(),
  }),
  z.object({
    type: z.literal("diplomacy"),
    target: id,
    action: z.enum([
      "Посольство",
      "Торговля",
      "Союз",
      "Ненападение",
      "Спор о границе",
      "Мир",
      "Династический брак",
      "Конфедерация",
      "Династическая уния",
      "Гарантия",
      "Добровольное объединение",
      "Торговые ограничения",
    ]),
  }),
  z.object({
    type: z.literal("event"),
    choice: z.union([
      z.literal(0),
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
    ]),
  }),
  z.object({
    type: z.literal("project"),
    index: pos.int(),
    action: z.enum(["pause", "cancel", "expand"]),
  }),
  z.object({ type: z.literal("custom"), name: word, kind: id, place: id }),
  z.object({
    type: z.literal("city"),
    place: id,
    name: word,
    action: z.enum(["rename", "capital", "found"]),
  }),
  z.object({
    type: z.literal("government"),
    form: z.enum([
      "Республика",
      "Торговая республика",
      "Сословная монархия",
      "Империя",
      "Федерация",
    ]),
    name: word,
  }),
  z.object({
    type: z.literal("director"),
    event: z.enum(["Расцвет", "Неурожай", "Кризис власти", "Распад державы"]),
  }),
  z.object({ type: z.literal("switch"), target: id }),
  z.object({ type: z.literal("extend"), year: n.int().max(3000) }),
  z.object({
    type: z.literal("note"),
    text: z.string().trim().min(2).max(600),
  }),
  z.object({ type: z.literal("heraldry"), insignia }),
  z.object({
    type: z.literal("law"),
    law: z.enum(["Старшинство", "Первородство", "Выборы совета"]),
  }),
  z.object({
    type: z.literal("heir"),
    action: z.enum(["Учить наследника", "Отречение"]),
  }),
]);
export type Command = z.infer<typeof command>;
