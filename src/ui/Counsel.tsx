import { useState } from "react";
import type { World } from "../game/model.ts";
import { api, Icon } from "./shared.tsx";
import type { Prefs, Run } from "./shared.tsx";
export function Counsel({
  w,
  prefs,
  secret,
  task,
  target,
  run,
  notify,
}: {
  w: World;
  prefs: Prefs;
  secret: string;
  task: "report" | "diplomacy" | "event";
  target?: string;
  run: Run;
  notify: (s: string) => void;
}) {
  const [note, setNote] = useState(""),
    [pending, setPending] = useState(false);
  const request = async () => {
    setPending(true);
    try {
      const value = await api<{ narrative: string }>("advice", {
        id: w.id,
        task,
        target,
        mode: prefs.modelMode,
        endpoint: prefs.endpoint,
        model: prefs.model,
        key: secret,
        cap: prefs.cap,
        rate: prefs.rate,
        consent: true,
      });
      setNote(value.narrative);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setPending(false);
    }
  };
  return (
    <details>
      <summary>
        {task === "diplomacy"
          ? "Аудиенция у посла"
          : task === "report"
            ? "Заключение советника"
            : "Описание заседания"}
      </summary>
      <small>
        {prefs.modelMode === "offline"
          ? "Ответ составляется локально по текущему состоянию."
          : task === "diplomacy"
            ? "В выбранную модель передаются дата, державы, состояние отношений и конфликта."
            : task === "report"
              ? "В выбранную модель передаются четыре раздела последнего доклада."
              : "В выбранную модель передаются дата, название державы, обстоятельства события и оценка казны и стабильности."}
      </small>
      <div className="actions">
        <button disabled={pending} onClick={request}>
          <Icon name="quill" />
          {pending
            ? "Подготовка ответа…"
            : prefs.modelMode === "cloud"
              ? "Разрешить один платный запрос"
              : "Получить ответ"}
        </button>
      </div>
      {note && (
        <>
          <p>{note}</p>
          <button
            onClick={async () => {
              if (await run({ type: "note", text: note })) setNote("");
            }}
          >
            Записать в летопись
          </button>
        </>
      )}
    </details>
  );
}
