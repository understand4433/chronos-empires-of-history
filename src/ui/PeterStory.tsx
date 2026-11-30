import { audience, cabinet, courtIdentity } from "../game/audience.ts";
import { advisorRoles } from "../game/model.ts";
import type { AdvisorRole } from "../game/model.ts";
import { useEffect, useRef, useState } from "react";
import { date, lands, realmTitle } from "../game/catalog.ts";
import { canSpeak, eraAt, figures, peterStart } from "../game/history1705.ts";
import type { FigureId } from "../game/history1705.ts";
import type { Command, World } from "../game/model.ts";
import { api, Icon } from "./shared.tsx";
import type { Run } from "./shared.tsx";
import {
  CourtPortrait,
  PendingScene,
  SceneReceipt,
} from "./NarrativeScene.tsx";
import type { AdvisorAccess } from "./NarrativeScene.tsx";

type Draft = {
  command: Command;
  title: string;
  requirements: string[];
  effects: string[];
  risks: string[];
};
export function campaignDate(w: World) {
  return w.at === peterStart && w.campaign === "peter"
    ? "1 января 1705"
    : date(w.at);
}
export function PeterStory({
  w,
  run,
  busy,
  focus,
  prefs,
  secret,
  notify,
  open,
  report,
}: {
  w: World;
  run: Run;
  busy: boolean;
  focus: number;
  open: (s: string) => void;
  report: (i: number) => void;
} & AdvisorAccess) {
  const article = useRef<HTMLDivElement>(null);
  const country = w.countries[w.opts.player];
  const ruler = country.people[country.ruler];
  const era = eraAt(w.at);
  const opening = w.pending?.scenario === "peter-winter" && !w.pending.stage;
  const latest = w.scenes?.filter((e) => e.actor === country.id).at(-1);
  const lastReport = w.reports.findLastIndex((r) => r.actor === country.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const [adviser, setAdviser] = useState<AdvisorRole>("marshal");
  const counsel =
    w.pending || w.turn?.status === "running" ? null : audience(w, adviser);
  const adviserIdentity = courtIdentity(w, adviser);
  useEffect(() => {
    if (focus > 0) article.current?.scrollIntoView({ block: "start" });
  }, [focus]);
  async function preview() {
    setDraft(null);
    setError("");
    setPreparing(true);
    try {
      setDraft(
        await api<Draft>("order-preview", { id: w.id, rev: w.rev, text }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPreparing(false);
    }
  }
  return (
    <div className="peter-story" ref={article}>
      <div className="peter-edition">
        <span>{era?.label}</span>
        <span>{campaignDate(w)}</span>
      </div>
      {opening && (
        <header className="peter-prologue">
          <CourtPortrait figureId={ruler.historical} />
          <div>
            <small>Москва · {country.form}</small>
            <h1>{country.name}</h1>
            <p>
              <strong>{ruler.name}.</strong> Государю предстоит решить, кто
              оплатит войну на Балтике и как удержать новую гавань на Неве.
            </p>
          </div>
        </header>
      )}
      {w.pending ? (
        <PendingScene
          key={(w.pending.episode ?? w.pending.title) + (w.pending.stage ?? "")}
          w={w}
          run={run}
          busy={busy}
          prefs={prefs}
          secret={secret}
          notify={notify}
        />
      ) : (
        <section className="peter-interlude">
          <h1>{latest?.title ?? "Государевы бумаги"}</h1>
          {latest ? (
            <SceneReceipt entry={latest} />
          ) : (
            <p>
              На ближайшую дату срочных донесений нет. Следующие бумаги поступят
              с продвижением времени.
            </p>
          )}
          {lastReport >= 0 && (
            <button onClick={() => report(lastReport)}>
              Открыть последний доклад <Icon name="book" size={16} />
            </button>
          )}
          <details className="peter-dispatch">
            <summary>Подготовить распоряжение</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void preview();
              }}
            >
              <label>
                Распоряжение для канцелярии
                <textarea
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setDraft(null);
                  }}
                  maxLength={800}
                  placeholder="Например, учредить школу в столице"
                />
              </label>
              <button disabled={busy || preparing || text.trim().length < 2}>
                Проверить проект
              </button>
            </form>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {draft && (
              <div className="peter-draft">
                <h3>{draft.title}</h3>
                {[...draft.effects, ...draft.risks, ...draft.requirements].map(
                  (s, i) => (
                    <p key={i}>{s}</p>
                  ),
                )}
                <button
                  className="gold"
                  disabled={busy}
                  onClick={async () => {
                    if (await run({ type: "order", text })) {
                      setDraft(null);
                      setText("");
                    }
                  }}
                >
                  Подписать распоряжение
                </button>
              </div>
            )}
          </details>
          {counsel && (
            <details className="peter-dispatch">
              <summary>Выслушать советника</summary>
              <label>
                Собеседник
                <select
                  value={adviser}
                  onChange={(event) =>
                    setAdviser(event.target.value as AdvisorRole)
                  }
                >
                  {advisorRoles.map((role) => (
                    <option key={role} value={role}>
                      {cabinet[role].office}
                    </option>
                  ))}
                </select>
              </label>
              <div className="peter-biography">
                <CourtPortrait figureId={adviserIdentity.historical} />
                <div>
                  <strong>{counsel.name}</strong>
                  <p>{counsel.speech}</p>
                  {counsel.opposition && (
                    <blockquote>
                      {counsel.opposition.name} · {counsel.opposition.text}
                    </blockquote>
                  )}
                  {counsel.order ? (
                    <>
                      <h3>{counsel.order.title}</h3>
                      {counsel.order.effects.map((effect) => (
                        <p key={effect}>{effect}</p>
                      ))}
                      <button
                        className="gold"
                        disabled={busy}
                        onClick={() =>
                          void run({
                            type: "audience",
                            role: adviser,
                            accept: true,
                          })
                        }
                      >
                        Подписать предложение
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run({
                            type: "audience",
                            role: adviser,
                            accept: false,
                          })
                        }
                      >
                        Отклонить предложение
                      </button>
                    </>
                  ) : (
                    <p>{counsel.blocked}</p>
                  )}
                </div>
              </div>
            </details>
          )}
          <details className="peter-dispatch">
            <summary>Сведения и действующие дела</summary>
            {[
              "Дипломатия",
              "Экономика",
              "Строительство",
              "Государственное устройство",
              "Династия",
              "Мировая статистика",
            ].map((section) => (
              <button key={section} onClick={() => open(section)}>
                {section}
              </button>
            ))}
          </details>
        </section>
      )}
    </div>
  );
}

export function PeterCodex({
  w,
  open,
}: {
  w: World;
  open: (s: string) => void;
}) {
  const [tab, setTab] = useState("Персонажи");
  const [selected, setSelected] = useState<FigureId>("peter");
  const era = eraAt(w.at)!;
  const entry = figures[selected];
  const roster = (Object.keys(figures) as FigureId[]).filter(
    (id) => figures[id].born <= w.at,
  );
  const acts = (w.acts ?? [])
    .filter((act) => act.actor === w.opts.player)
    .slice()
    .reverse();
  return (
    <article className="peter-codex">
      <h1>Кодекс</h1>
      <div className="peter-tabs" role="group" aria-label="Разделы кодекса">
        {["Персонажи", "Державы", "Эпоха", "Указы"].map((label) => (
          <button
            key={label}
            onClick={() => setTab(label)}
            aria-pressed={tab === label}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "Персонажи" && (
        <div className="peter-roster">
          <label>
            Историческая фигура
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value as FigureId)}
            >
              {roster.map((id) => (
                <option key={id} value={id}>
                  {figures[id].name}
                </option>
              ))}
            </select>
          </label>
          <div className="peter-biography">
            <CourtPortrait figureId={selected} />
            <div>
              <small>
                {Math.floor(entry.born / 12)}–{Math.floor(entry.end / 12)} ·{" "}
                {w.at >= entry.end
                  ? "В архиве"
                  : canSpeak(w, selected, selected === "alexei" ? 16 : 18)
                    ? "Доступен по календарю"
                    : "Ожидает появления"}
              </small>
              <h2>{entry.name}</h2>
              <p>{entry.bio}</p>
              <p>{entry.conviction}</p>
              {w.courtMemory?.[selected] !== undefined && (
                <p>
                  Отношение к государю ·{" "}
                  {w.courtMemory[selected] > 0 ? "+" : ""}
                  {w.courtMemory[selected]}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      {tab === "Державы" && (
        <ul className="peter-realm-list">
          {Object.values(w.countries)
            .filter((c) => lands(w, c.id).length > 0)
            .map((c) => (
              <li key={c.id}>
                <strong>{c.name}</strong>
                <span>
                  {realmTitle(c)} {c.people[c.ruler].name} ·{" "}
                  {w.provinces[c.capital].city}
                </span>
              </li>
            ))}
        </ul>
      )}
      {tab === "Эпоха" && (
        <>
          <h2>{era.label}</h2>
          <dl className="scene-facts">
            {[
              ["Повестка управления", era.office],
              ["Экономика", era.economy],
              ["Военное дело", era.technology],
              ["Дипломатия", era.diplomacy],
            ].map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
          <button onClick={() => open("Наука")}>Доступные исследования</button>
        </>
      )}
      {tab === "Указы" && (
        <>
          {acts.length === 0 && (
            <p>Подписанные сюжетные решения появятся в этой книге.</p>
          )}
          <ul className="peter-realm-list">
            {acts.map((act, i) => (
              <li key={act.id + i}>
                <strong>{act.title}</strong>
                <span>
                  {date(act.at)} · <b className="act-signed">Подписано</b>
                </span>
              </li>
            ))}
          </ul>
          <button onClick={() => open("Государственные указы")}>
            Действующий реестр
          </button>
        </>
      )}
    </article>
  );
}
