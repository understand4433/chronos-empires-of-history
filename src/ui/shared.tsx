import React, { useEffect, useRef } from "react";
import type { World, Command } from "../game/model.ts";
export type Run = (cmd: Command) => Promise<boolean>;
export interface Slot {
  campaign: string;
  slot: string;
  stamp: number;
  title: string;
  at: number;
}
export interface Prefs {
  scale: number;
  volume: number;
  fullscreen: boolean;
  resolution: string;
  difficulty: string;
  modelMode: "offline" | "local" | "cloud";
  endpoint: string;
  model: string;
  cap: number;
  rate: number;
}
export interface Init {
  slots: Slot[];
  prefs: Prefs;
  usage: {
    calls: number;
    cloud: number;
    tokens: number;
    reservedUSD: number;
    spentUSD: number;
  };
}
export async function api<T>(name: string, body: unknown = {}): Promise<T> {
  const r = await fetch("/api/" + name, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Не удалось выполнить действие");
  return data;
}
export const sectionGroups = [
  [
    "Держава",
    "Государство",
    "Династия",
    "Государственное устройство",
    "Провинции и города",
  ],
  [
    "Управление",
    "Государственные указы",
    "Экономика",
    "Бюджет",
    "Население",
    "Торговля",
  ],
  [
    "Развитие",
    "Наука",
    "Образование",
    "Социальная политика",
    "Строительство",
    "Национальные проекты",
  ],
  ["Внешний мир", "Дипломатия", "Оборона", "Мировая статистика", "Летопись"],
];
const glyphs: Record<string, string> = {
  compass: "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z M12 6v6l-4 4 4-4 4-4z",
  shield: "M4 4l8-2 8 2v8c0 4-4 7-8 10-4-3-8-6-8-10z M8 11l3 3 5-6",
  crown: "M3 7l5 4 4-7 4 7 5-4-2 11H5z M7 21h10",
  book: "M3 5c4-2 7-1 9 1 3-2 6-3 9-1v14c-3-1-7-1-9 1-3-2-6-2-9-1z M12 6v14",
  quill: "M4 21l10-12 M6 17c-1-7 4-13 15-14-1 7-5 13-15 14z M12 13l5 0",
  coins:
    "M3 7c0-4 16-4 16 0s-16 4-16 0z M3 7v4c0 4 16 4 16 0V7 M6 15v3c0 4 15 4 15 0v-6",
  people:
    "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21v-3c0-5 12-5 12 0v3 M16 5c5 0 5 7 0 7 M17 15c4 0 5 2 5 5",
  castle: "M3 21V8h3V4h3v4h6V4h3v4h3v13z M9 21v-6a3 3 0 0 1 6 0v6",
  scale:
    "M12 3v18 M4 6h16 M3 14l3-8 3 8c-1 3-5 3-6 0z M15 14l3-8 3 8c-1 3-5 3-6 0z M7 21h10",
  build: "M3 10l9-6 9 6z M5 20h14 M7 12v6 M12 12v6 M17 12v6",
  world:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20z",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15",
  scroll:
    "M5 4h13c3 0 4 5 1 5h-3 M5 4c3 0 3 5 3 9v4H3c0 4 2 4 5 4h8V7c0-2 1-3 2-3 M10 10h4 M10 13h4",
  gear: "M9 3h6l1 3 3 1 2 4-2 2 0 3-3 3-3-1-3 2-4-2v-3l-3-2 1-5 3-1z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  save: "M4 3h13l4 4v14H3V3z M7 3v6h9V3 M7 21v-8h10v8",
  arrow: "M3 12h17 M14 6l6 6-6 6",
  back: "M21 12H4 M10 6l-6 6 6 6",
  close: "M5 5l14 14 M19 5L5 19",
  chart: "M3 3v18h18 M6 16l5-6 4 3 6-8",
  leaf: "M4 20l11-12 M5 17c-4-9 5-15 16-14-1 11-7 18-16 14z",
  star: "M12 2l2.6 6.4L22 9l-5.6 4.8 1.7 7.2-6.1-3.8L5.9 21l1.7-7.2L2 9l7.4-.6z",
  flag: "M5 21V3c5-3 8 4 15 0v11c-7 4-10-3-15 0",
  play: "M7 3l14 9-14 9z",
  pause: "M7 4v16 M17 4v16",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  exit: "M12 4H4v16h8 M10 12h11 M17 8l4 4-4 4",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 2",
  sound: "M3 9h4l5-5v16l-5-5H3z M16 8c3 2 3 6 0 8 M19 5c6 4 6 10 0 14",
  layers: "M2 8l10-5 10 5-10 5z M3 13l9 5 9-5 M3 17l9 5 9-5",
  plus: "M12 4v16 M4 12h16",
  minus: "M4 12h16",
  target:
    "M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z",
  bell: "M4 17h16l-2-4V9c0-7-12-7-12 0v4z M9 20c1 2 5 2 6 0",
  folder: "M3 6h7l2 2h9v12H3z",
  tree: "M12 3v7 M5 15v-5h14v5 M2 16h6v5H2z M16 16h6v5h-6z M9 2h6v4H9z",
};
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyphs[name] || glyphs.scroll} />
    </svg>
  );
}
export const navIcons: Record<string, string> = {
  Государство: "crown",
  Династия: "tree",
  "Государственное устройство": "scale",
  "Провинции и города": "castle",
  "Государственные указы": "quill",
  Экономика: "chart",
  Бюджет: "coins",
  Население: "people",
  Торговля: "scale",
  Наука: "star",
  Образование: "book",
  "Социальная политика": "leaf",
  Строительство: "build",
  "Национальные проекты": "castle",
  Дипломатия: "flag",
  Оборона: "shield",
  "Мировая статистика": "world",
  Летопись: "book",
};
export function Rose({ size = 54 }: { size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
    >
      <circle cx="50" cy="50" r="31" />
      <circle cx="50" cy="50" r="35" strokeDasharray="1 5" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((r, i) => (
        <g key={r} transform={"rotate(" + r + " 50 50)"}>
          <path
            d={"M50 " + (i % 2 ? 19 : 3) + " L55 44 L50 50Z"}
            fill="currentColor"
          />
          <path d={"M50 " + (i % 2 ? 19 : 3) + " L45 44 L50 50Z"} />
        </g>
      ))}
      <circle cx="50" cy="50" r="4" fill="currentColor" />
    </svg>
  );
}
export function Seal({
  color = "#875248",
  large = false,
  symbol = "castle",
  pattern = "Одноцветное",
}: {
  color?: string;
  large?: boolean;
  symbol?: string;
  pattern?: string;
}) {
  return (
    <span
      className={"seal " + (large ? "large" : "")}
      style={{
        backgroundColor: color,
        backgroundImage:
          pattern === "Одноцветное"
            ? undefined
            : "linear-gradient(" +
              ({ Перевязь: "135deg", Пояс: "0deg", Столб: "90deg" }[pattern] ||
                "0deg") +
              ",transparent 35%,#e3c89a77 35% 60%,transparent 60%)",
      }}
    >
      <Icon name={symbol} size={large ? 31 : 21} />
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      className={"modal " + (wide ? "wide" : "")}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="iconbtn" aria-label="Закрыть" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="modalbody">{children}</div>
    </dialog>
  );
}
export function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="stat">
      <small>{label}</small>
      <b>{children}</b>
    </div>
  );
}
export function Pair({
  name,
  value,
}: {
  name: string;
  value: React.ReactNode;
}) {
  return (
    <div className="pair">
      <span>{name}</span>
      <strong>{value}</strong>
    </div>
  );
}
export function native(action: string, data: unknown = {}) {
  const host = (
    window as unknown as {
      chrome?: { webview?: { postMessage: (x: string) => void } };
    }
  ).chrome?.webview;
  if (host) {
    host.postMessage(JSON.stringify({ action, data }));
    return true;
  }
  return false;
}
export function exportWorld(w: World) {
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(w)], { type: "application/json" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download =
    "Chronos-" + w.opts.player + "-" + Math.floor(w.at / 12) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
