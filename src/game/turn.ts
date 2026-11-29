import type { World } from "./model.ts";

export function ageAt(
  w: World,
  person: { born: number; died?: number | null },
) {
  return Math.max(0, Math.floor(((person.died ?? w.at) - person.born) / 12));
}

export function turnStatusText(status: string) {
  return (
    {
      running: "Выполняется",
      paused: "Приостановлен событием",
      completed: "Завершён",
      cancelled: "Отменён",
    }[status] || status
  );
}

export function turnReasonText(reason: string | null) {
  if (!reason) return "период не запускался";
  return (
    {
      event: "событие совета",
      land: "потеря земель",
      limit: "достигнут конечный год кампании",
      completed: "срок исполнен",
      player: "решение игрока",
    }[reason] || reason
  );
}

export function turnView(w: World) {
  const t = w.turn;
  if (!t) return null;
  const total = Math.max(0, t.target - t.start),
    elapsed = Math.max(0, Math.min(total, w.at - t.start)),
    remaining = w.remaining,
    percent =
      total > 0
        ? Math.max(0, Math.min(100, Math.floor((elapsed / total) * 1000) / 10))
        : 100;
  return {
    ...t,
    total,
    elapsed,
    remaining,
    percent,
    statusText:
      t.status === "paused" && !w.pending
        ? "Готов к продолжению"
        : turnStatusText(t.status),
    reasonText: turnReasonText(t.reason),
  };
}
