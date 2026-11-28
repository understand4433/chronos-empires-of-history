import { z } from "zod";
import { catalog, restriction, date, relation } from "../src/game/catalog.ts";
const answer = z
  .object({
    ids: z
      .array(z.enum(catalog.map((d) => d.id)))
      .min(1)
      .max(4),
  })
  .strict();
export function parseAdvice(content, allowed) {
  let data;
  try {
    data = answer.parse(JSON.parse(content));
  } catch {
    throw Error("Советник вернул ответ неправильного формата");
  }
  if (
    new Set(data.ids).size !== data.ids.length ||
    data.ids.some((id) => !allowed.includes(id))
  )
    throw Error("Советник предложил недоступный указ");
  return data.ids;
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
export function localAdvice(text, allowed) {
  const ids = Object.entries(dictionary)
    .filter(([id, re]) => allowed.includes(id) && re.test(text))
    .map(([id]) => id)
    .slice(0, 4);
  if (!ids.length)
    throw Error(
      "Не найден доступный указ. Уточните распоряжение или выберите его в каталоге.",
    );
  return ids;
}
export async function advise(store, w, req, request = fetch) {
  const c = w.countries[w.opts.player],
    place = req.place || c.capital,
    allowed = catalog
      .filter((d) => !restriction(w, c, d.id, place))
      .map((d) => d.id);
  const task = z
    .enum(["decree", "report", "diplomacy", "event"])
    .parse(req.task || "decree");
  let text = "",
    fallback = "";
  if (task === "decree")
    text = z.string().trim().min(2).max(800).parse(req.text);
  if (task === "report") {
    const report = w.reports.at(-1);
    if (!report) throw Error("Сначала завершите ход");
    text = JSON.stringify(
      report.lines.filter(([title]) =>
        [
          "Паспорт государства",
          "Экономика",
          "Бюджет",
          "Риски и возможности",
        ].includes(title),
      ),
    );
    fallback = report.lines[3][1] + " " + report.lines[13][1];
  }
  if (task === "diplomacy") {
    const other = w.countries[req.target];
    if (!other || other.id === c.id)
      throw Error("Выберите иностранную державу");
    const score = relation(w, c.id, other.id);
    text = JSON.stringify({
      date: date(w.at),
      state: other.name,
      partner: c.name,
      relations: score,
      atWar: w.wars.some(
        (t) => [t.a, t.b].includes(c.id) && [t.a, t.b].includes(other.id),
      ),
    });
    fallback =
      other.name +
      " передаёт ответ послам: «" +
      (score >= 25
        ? "Мы готовы обсуждать союз и совместную торговлю."
        : score < 0
          ? "Сначала предстоит уладить наши разногласия."
          : "Мы выслушаем ваши предложения на ближайшем совете.") +
      "»";
  }
  if (task === "event") {
    if (!w.pending) throw Error("Нет события для описания");
    text = JSON.stringify({
      date: date(w.at),
      state: c.name,
      title: w.pending.title,
      body: w.pending.body,
    });
    fallback = w.pending.title + ". " + w.pending.body;
  }
  if (req.mode === "offline")
    return task === "decree"
      ? { ids: localAdvice(text, allowed) }
      : { narrative: fallback };
  const prompt =
    task === "decree"
      ? 'Верни только JSON {"ids":["id"]}. Выбери до четырёх доступных указов по тексту. Каталог: ' +
        JSON.stringify(
          catalog
            .filter((d) => allowed.includes(d.id))
            .map((d) => [d.id, d.name]),
        )
      : "Ты летописец игры. По данным составь на русском " +
        {
          report: "краткое государственное заключение",
          diplomacy: "реплику посла от первого лица",
          event: "сцену заседания по указанному событию",
        }[task] +
        '. Не объявляй новых решений, сумм, договоров или последствий. Только JSON {"narrative":"текст до 500 символов"}.';
  const messages = [
    { role: "system", content: prompt },
    { role: "user", content: text },
  ];
  if (!["local", "cloud"].includes(req.mode) || req.consent !== true)
    throw Error("Требуется разрешение на этот запрос");
  const endpoint = new URL(req.endpoint);
  if (
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw Error("Проверьте адрес API");
  if (
    (req.mode === "local" &&
      !(
        ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname) &&
        ["http:", "https:"].includes(endpoint.protocol)
      )) ||
    (req.mode === "cloud" && endpoint.protocol !== "https:")
  )
    throw Error("Для локальной модели нужен loopback, для облачной — HTTPS");
  const model = z.string().trim().min(1).max(150).parse(req.model);
  const usage = store.pref("usage", {
    calls: 0,
    cloud: 0,
    tokens: 0,
    reservedUSD: 0,
  });
  const cloud = req.mode === "cloud";
  if (cloud) {
    const cap = z.number().positive().max(1000).parse(req.cap),
      maxRate = z.number().positive().max(10000).parse(req.rate);
    // Reserve against a conservative upper bound in UTF-8 bytes plus output allowance.
    const ceiling =
      ((Buffer.byteLength(JSON.stringify(messages)) + 1200) * maxRate) /
      1000000;
    if (usage.reservedUSD + ceiling > cap)
      throw Error("Достигнут заданный лимит расходов");
    usage.reservedUSD += ceiling;
    usage.cloud++;
  }
  usage.calls++;
  store.setPref("usage", usage);
  let response;
  try {
    response = await request(
      endpoint.href.replace(/\/$/, "") + "/chat/completions",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(25000),
        headers: {
          "Content-Type": "application/json",
          ...(req.key ? { Authorization: "Bearer " + req.key } : {}),
        },
        body: JSON.stringify({
          model,
          max_tokens: task === "decree" ? 160 : 480,
          temperature: task === "decree" ? 0 : 0.55,
          messages,
        }),
      },
    );
  } catch {
    throw Error("Советник недоступен. Локальная кампания сохранена.");
  }
  if (!response.ok) throw Error("Советник вернул HTTP " + response.status);
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  let result;
  if (task === "decree") result = { ids: parseAdvice(content, allowed) };
  else {
    try {
      result = z
        .object({ narrative: z.string().trim().min(2).max(600) })
        .strict()
        .parse(JSON.parse(content));
    } catch {
      throw Error("Советник вернул неверный формат заметки");
    }
  }
  const latest = store.pref("usage", usage);
  latest.tokens += Math.max(
    0,
    Math.min(100000, Number(payload.usage?.total_tokens) || 0),
  );
  store.setPref("usage", latest);
  return result;
}
