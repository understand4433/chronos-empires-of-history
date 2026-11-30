import { figure } from "../game/history1705.ts";
import type { SceneFormat, World } from "../game/model.ts";
import { date, fmt } from "../game/catalog.ts";
import { sceneView } from "../game/narrative.ts";
import { turnView } from "../game/turn.ts";
import { Counsel } from "./Counsel.tsx";
import { Icon } from "./shared.tsx";
import type { Prefs, Run } from "./shared.tsx";

export function CourtPortrait({
  index,
  figureId,
}: {
  index?: number;
  figureId?: string;
}) {
  const historical = figure(figureId);
  if (historical?.portrait)
    return (
      <img
        src={"/portraits/" + historical.portrait + ".jpg"}
        className="court-portrait historical-portrait"
        alt={historical.name}
      />
    );
  if (index === undefined)
    return (
      <span className="court-portrait court-silhouette" aria-hidden="true">
        <Icon name="people" size={25} />
      </span>
    );
  const position = (index % 3) * 50 + "% " + Math.floor(index / 3) * 100 + "%";
  return (
    <span
      className="court-portrait"
      aria-hidden="true"
      style={{ backgroundPosition: position }}
    />
  );
}
const formats: Record<SceneFormat, string> = {
  audience: "Личная аудиенция",
  council: "Государственный совет",
  crisis: "Срочное дело",
  negotiation: "Переговоры",
  report: "Государственный доклад",
  private: "За закрытыми дверями",
};
type SceneRecord = NonNullable<World["scenes"]>[number];
export function DialogueLine({ line }: { line: SceneRecord["reaction"] }) {
  return (
    <div className="dialogue-line">
      <CourtPortrait index={line.portrait} figureId={line.figure} />
      <div>
        <div className="dialogue-byline">
          <strong>{line.name}</strong>
          <small>{line.office}</small>
        </div>
        {line.cue && <small className="dialogue-cue">{line.cue}</small>}
        <p>{line.text}</p>
      </div>
    </div>
  );
}
function SceneFacts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="scene-facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function SceneReceipt({ entry }: { entry: SceneRecord }) {
  return (
    <article className="scene-receipt">
      <header>
        <small>
          {date(entry.at)} · {entry.place} · {entry.category}
        </small>
        <h3>{entry.title}</h3>
      </header>
      <details>
        <summary>Восстановить разговор</summary>
        <p>{entry.question}</p>
        {entry.facts && entry.facts.length > 0 && (
          <SceneFacts facts={entry.facts} />
        )}
        {entry.lines.map((line, i) => (
          <DialogueLine key={i} line={line} />
        ))}
      </details>
      <div className="scene-answer">
        <small>Ответ государя</small>
        <p>{entry.input ?? entry.choice}</p>
        {entry.input && <small>{entry.choice}</small>}
      </div>
      <DialogueLine line={entry.reaction} />
      {entry.changes.length > 0 && (
        <div className="scene-measures" aria-label="Последствия">
          {entry.changes.map((change) => (
            <span key={change}>{change}</span>
          ))}
        </div>
      )}
      {entry.continued && (
        <small className="scene-thread">Разговор продолжается</small>
      )}
    </article>
  );
}
export type AdvisorAccess = {
  prefs: Prefs;
  secret: string;
  notify: (message: string) => void;
};
export function PendingScene({
  w,
  run,
  busy,
  prefs,
  secret,
  notify,
}: { w: World; run: Run; busy: boolean } & AdvisorAccess) {
  const scene = sceneView(w),
    v = turnView(w),
    e = w.pending!;
  const lead = scene.lines[0];
  const intimate = scene.format === "audience" || scene.format === "private";
  return (
    <article
      className={
        "story-scene event-scene narrative-event scene-" + scene.format
      }
      id="court-event"
    >
      <div className="narrative-caption">
        <span>
          {date(w.at)} <b>·</b> {scene.place}
        </span>
        <span>{scene.category}</span>
      </div>
      <header className="narrative-heading">
        {intimate && lead && (
          <CourtPortrait index={lead.portrait} figureId={lead.figure} />
        )}
        <div>
          <small>{formats[scene.format]}</small>
          <h2>{scene.title}</h2>
          {intimate && lead && (
            <>
              <strong>{lead.name}</strong>
              <small>{lead.office}</small>
            </>
          )}
        </div>
      </header>
      <p className="scene-premise">{scene.question}</p>
      {v && (
        <p className="turn-summary">
          Ход приостановлен · прошло {fmt(v.elapsed)} мес., осталось{" "}
          {fmt(v.remaining)} мес. · цель {date(v.target)}
        </p>
      )}
      {scene.history.length > 0 && (
        <details className="episode-history">
          <summary>Предыдущие решения в этой истории</summary>
          {scene.history.map((entry) => (
            <SceneReceipt key={entry.after} entry={entry} />
          ))}
        </details>
      )}
      {scene.facts.length > 0 && <SceneFacts facts={scene.facts} />}
      {intimate && lead && <p className="scene-lead-quote">{lead.text}</p>}
      {scene.lines.length > Number(intimate) && (
        <div className="narrative-lines">
          {(intimate ? scene.lines.slice(1) : scene.lines).map((line, i) => (
            <DialogueLine key={i} line={line} />
          ))}
        </div>
      )}
      <div className="narrative-actions">
        <h3>
          {e.stage === "council" || e.stage === "consultation"
            ? "Ответ после совета"
            : e.stage === "privileges"
              ? "Окончательное решение"
              : e.stage === "concessions"
                ? "Ответ на встречные условия"
                : scene.format === "report" || scene.format === "council"
                  ? "Постановление"
                  : "Ваш ответ"}
        </h3>
        <div className="scene-choices">
          {scene.options.map((option) => (
            <button
              key={option.id}
              type="button"
              className={option.id === 0 ? "gold" : ""}
              disabled={busy || !!option.blocked}
              onClick={() => void run({ type: "event", choice: option.id })}
            >
              <strong>{option.title}</strong>
              <small>{option.effect}</small>
              {option.cost > 0 &&
                !option.effect.includes("₽") &&
                !option.title.includes("₽") && (
                  <small>Из казны {fmt(option.cost)} ₽</small>
                )}
              {option.risk && <small>{option.risk}</small>}
              {option.blocked && (
                <small className="choice-blocked">{option.blocked}</small>
              )}
            </button>
          ))}
        </div>
      </div>
      {w.campaign !== "peter" && (
        <Counsel
          key={(e.scenario ?? e.kind) + e.stage}
          w={w}
          task="event"
          prefs={prefs}
          secret={secret}
          notify={notify}
          run={run}
        />
      )}
    </article>
  );
}
