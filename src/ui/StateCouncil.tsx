import { useState } from "react";
import {
  byId,
  catalog,
  date,
  era,
  fmt,
  lands,
  restriction,
  techNames,
} from "../game/catalog.ts";
import { plan } from "../game/world.ts";
import { quoteDecrees } from "../game/politics.ts";
import type { World } from "../game/model.ts";
import { api, Icon } from "./shared.tsx";
import type { Run } from "./shared.tsx";
export function StateCouncil({
  w,
  run,
  done,
}: {
  w: World;
  run: Run;
  done: () => void;
}) {
  const c = w.countries[w.opts.player],
    fiscal = plan(w, c);
  const [place, setPlace] = useState(c.capital),
    [choices, setChoices] = useState<Record<string, string>>({}),
    [orders, setOrders] = useState<string[]>([]),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const province = w.provinces[place];
  const research = catalog
    .filter(
      (d) =>
        techNames[d.id] &&
        !c.tech.includes(d.id) &&
        (!d.year ||
          d.year <=
            w.at / 12 + (w.opts.mode === "Альтернативная история" ? 25 : 0)),
    )
    .at(-1);
  const agenda = [
    {
      title:
        fiscal.income < fiscal.expense
          ? "Как покрыть дефицит?"
          : "Как распорядиться доходами?",
      why:
        "Годовой баланс " +
        fmt(fiscal.income - fiscal.expense) +
        " ₽. Долг " +
        fmt(c.debt) +
        " ₽.",
      ids:
        fiscal.expense > fiscal.income
          ? ["taxup", "release"]
          : ["reserve", c.debt ? "repay" : "taxdown"],
    },
    {
      title: c.form.includes("еспублика")
        ? "Что предложить городским общинам?"
        : "Как укрепить земли державы?",
      why:
        c.form +
        " · стабильность " +
        fmt(c.stability, 1) +
        "/100. Запас зерна провинции " +
        fmt(province.grain) +
        ".",
      ids: [
        c.form.includes("еспублика") ? "port" : "watch",
        province.grain < 55 ? "granary" : "road",
      ],
    },
    {
      title: "Чему учить следующее поколение?",
      why:
        era(w.at) +
        " · грамотность провинции " +
        fmt(province.school, 1) +
        "%. Накоплено знаний " +
        fmt(c.knowledge, 1) +
        ".",
      ids: [
        province.school < 40 ? "school" : "academy",
        research?.id || "clinic",
      ],
    },
  ];
  const ids = Array.from(
    new Set([...Object.values(choices).filter(Boolean), ...orders]),
  );
  let quote,
    warning = "";
  try {
    quote = quoteDecrees(w, c, ids, place);
    if (quote.upfront > c.cash)
      warning = "Для аванса не хватает " + fmt(quote.upfront - c.cash) + " ₽";
  } catch (e) {
    warning = (e as Error).message;
  }
  async function interpret() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ ids: string[] }>("advice", {
        id: w.id,
        place,
        text,
        mode: "offline",
        task: "decree",
      });
      setOrders(r.ids);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="chron">
      <header className="folio">
        <small>
          {era(w.at)} · {date(w.at)}
        </small>
        <h3>{c.name}</h3>
        <p>
          {c.people[c.ruler].name} · {c.form}
        </p>
      </header>
      <label>
        Провинция для указов
        <select
          value={place}
          onChange={(e) => {
            setPlace(e.target.value);
            setChoices({});
            setOrders([]);
          }}
        >
          {lands(w, c.id).map((p) => (
            <option key={p.id} value={p.id}>
              {p.city}
            </option>
          ))}
        </select>
      </label>
      {agenda.map((q, i) => (
        <fieldset className="agenda" key={i}>
          <legend>{q.title}</legend>
          <p>{q.why}</p>
          <div className="council-options">
            {["", ...q.ids].map((id) => {
              const d = byId[id],
                why = id ? restriction(w, c, id, place) : "";
              return (
                <label
                  className={
                    "policy " + ((choices[i] || "") === id ? "chosen" : "")
                  }
                  key={id}
                >
                  <span>
                    <input
                      type="radio"
                      name={"question-" + i}
                      checked={(choices[i] || "") === id}
                      disabled={!!why}
                      onChange={() => setChoices({ ...choices, [i]: id })}
                    />
                    {d?.name || "Сохранить политику"}
                  </span>
                  {d && (
                    <>
                      <small>
                        {fmt(id === "repay" ? Math.min(c.debt, 1000) : d.cost)}{" "}
                        ₽ · {d.months ? d.months + " мес." : "сразу"}
                      </small>
                      <span>{d.effect}</span>
                      <small>Риск · {d.risk}</small>
                      <small>
                        {why ||
                          [
                            d.requires ? byId[d.requires].name : "",
                            techNames[id] ? "8 единиц знаний" : "",
                            d.year ? "с " + d.year + " г." : "",
                          ]
                            .filter(Boolean)
                            .join(" · ") ||
                          "Дополнительных требований нет"}
                      </small>
                    </>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <details>
        <summary>Произвольное распоряжение государя</summary>
        <textarea
          aria-label="Текст распоряжения"
          value={text}
          maxLength={800}
          onChange={(e) => setText(e.target.value)}
        />
        <button disabled={busy || text.trim().length < 2} onClick={interpret}>
          Разобрать распоряжение локально
        </button>
        {orders.map((id) => (
          <button
            key={id}
            onClick={() => setOrders(orders.filter((x) => x !== id))}
          >
            {byId[id].name} ×
          </button>
        ))}
      </details>
      <footer className="council-sum">
        <div>
          <small>СМЕТА · {ids.length} УКАЗОВ</small>
          <strong>{quote ? fmt(quote.upfront) + " ₽ сейчас" : warning}</strong>
          {warning && quote && <strong>{warning}</strong>}
          {quote && (
            <span>
              Позднее {fmt(quote.committed - quote.upfront)} ₽ · в казне после
              подписи {fmt(c.cash - quote.upfront + quote.released)} ₽
            </span>
          )}
        </div>
        <button
          className="gold"
          disabled={busy || !!warning}
          onClick={async () => {
            setBusy(true);
            if (!ids.length || (await run({ type: "decrees", ids, place })))
              done();
            setBusy(false);
          }}
        >
          <Icon name="quill" />
          {ids.length ? "Подписать пакет" : "Сохранить политику"}
        </button>
      </footer>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
