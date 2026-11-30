import type { World } from "../game/model.ts";
import { date, fmt } from "../game/catalog.ts";
import { sceneView } from "../game/narrative.ts";
import { turnView } from "../game/turn.ts";
import { Counsel } from "./Counsel.tsx";
import { Icon } from "./shared.tsx";
import type { Prefs, Run } from "./shared.tsx";

export function CourtPortrait({ index }: { index?: number }) {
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
type Record = NonNullable<World["scenes"]>[number];
export function DialogueLine({ line }: { line: Record["reaction"] }) {
  return (
    <div className="dialogue-line">
      <CourtPortrait index={line.portrait} />
      <div>
        <div className="dialogue-byline">
          <strong>{line.name}</strong>
          <small>{line.office}</small>
        </div>
        <p>{line.text}</p>
      </div>
    </div>
  );
}
export function SceneReceipt({ entry }: { entry: Record }) {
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
        <small className="scene-thread">Переговоры продолжаются</small>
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
  return (
    <article
      className="story-scene event-scene narrative-event"
      id="court-event"
    >
      <div className="narrative-caption">
        <span>
          {date(w.at)} <b>·</b> {scene.place}
        </span>
        <span>{scene.category}</span>
      </div>
      <header className="narrative-heading">
        <CourtPortrait index={lead.portrait} />
        <div>
          <small>{scene.voice}</small>
          <h2>{scene.title}</h2>
          <strong>{lead.name}</strong>
          <small>{lead.office}</small>
        </div>
      </header>
      <p className="scene-premise">{scene.question}</p>
      {v && (
        <p className="turn-summary">
          Ход приостановлен · прошло {fmt(v.elapsed)} мес., осталось{" "}
          {fmt(v.remaining)} мес. · цель {date(v.target)}
        </p>
      )}
      <p className="scene-lead-quote">{lead.text}</p>
      <div className="narrative-lines">
        {scene.lines.slice(1).map((line, i) => (
          <DialogueLine key={i} line={line} />
        ))}
      </div>
      <div className="narrative-actions">
        <h3>
          {e.stage === "council"
            ? "Ответ после совета"
            : e.stage === "privileges"
              ? "Окончательное решение"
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
              {option.risk && <small>{option.risk}</small>}
              {option.blocked && (
                <small className="choice-blocked">{option.blocked}</small>
              )}
            </button>
          ))}
        </div>
      </div>
      <Counsel
        key={e.kind + e.stage}
        w={w}
        task="event"
        prefs={prefs}
        secret={secret}
        notify={notify}
        run={run}
      />
    </article>
  );
}
