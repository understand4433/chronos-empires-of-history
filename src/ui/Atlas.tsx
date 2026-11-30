import React, { useEffect, useRef, useState } from "react";
import type { World, Province } from "../game/model.ts";
import {
  allPlaces,
  fmt,
  lands,
  relation,
  realmColor,
} from "../game/catalog.ts";
import { Icon, Rose, Seal } from "./shared.tsx";
interface AtlasData {
  paths: Record<string, string>;
  back: string[];
  rivers: string[];
}
const modes = [
  "Политический",
  "Экономический",
  "Демографический",
  "Религиозный",
  "Культурный",
  "Торговый",
  "Дипломатический",
  "Административный",
  "Технологический",
  "Инфраструктура",
  "Природные ресурсы",
];
const px = (x: number) => (x + 15) * 12,
  py = (y: number) => (72 - y) * 20;
const palettes = [
  "#b28c61",
  "#82748c",
  "#749786",
  "#af715f",
  "#8e9867",
  "#748ca5",
  "#b39f76",
];
function color(w: World, p: Province, mode: string) {
  const c = w.countries[p.owner];
  if (mode === modes[0]) return realmColor(c);
  if (mode === modes[3] || mode === modes[4]) {
    let h = 0;
    for (const ch of mode === modes[3] ? p.faith : p.culture)
      h = (h * 31 + ch.charCodeAt(0)) | 0;
    return palettes[Math.abs(h) % palettes.length];
  }
  const val =
    (
      {
        Экономический: c.economy / 180,
        Демографический: Math.log10(Math.max(1, p.pop)) / 7,
        Торговый: c.trade / 100,
        Дипломатический:
          c.id === w.opts.player
            ? 1
            : (relation(w, w.opts.player, c.id) + 100) / 200,
        Административный: p.id === c.capital ? 0.85 : 0.38,
        Технологический: (c.tech.length + 1) / 4,
        Инфраструктура: p.infra / 100,
        "Природные ресурсы": p.grain / 160,
      } as Record<string, number>
    )[mode] ?? 0.5;
  return (
    "hsl(" +
    Math.round(38 + val * 125) +
    " 23% " +
    Math.round(73 - val * 34) +
    "%)"
  );
}
const mountainBands = [
  [6, 45.8, 16, 47.1],
  [18, 49.1, 26, 46.5],
  [5.3, 61.4, 15.7, 67.5],
  [58, 52, 60, 66],
  [0.1, 42.7, 2.4, 42.6],
];
export function Atlas({
  w,
  selected,
  pick,
  open,
}: {
  w: World;
  selected: string;
  pick: (id: string) => void;
  open: (s: string) => void;
}) {
  const [geo, setGeo] = useState<AtlasData | null>(null),
    [error, setError] = useState(""),
    [mode, setMode] = useState(modes[0]),
    [zoom, setZoom] = useState(1),
    [labels, setLabels] = useState(true);
  const focus = allPlaces[w.countries[w.opts.player].capital],
    home = [px(focus.lon) - 27, py(focus.lat) + 15],
    [center, setCenter] = useState(home);
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<{
      x: number;
      y: number;
      cx: number;
      cy: number;
      moved: boolean;
    } | null>(null),
    moved = useRef(false);
  useEffect(() => {
    fetch(w.campaign === "peter" ? "/atlas-1705.json" : "/atlas.json")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setGeo)
      .catch(() => setError("Не удалось прочитать файл атласа."));
  }, [w.campaign]);
  const width = 615 / zoom,
    height = 480 / zoom,
    view = [center[0] - width / 2, center[1] - height / 2, width, height];
  const delta = (v: number) =>
    setZoom((z) => Math.max(0.55, Math.min(4, z * v)));
  const loc = w.provinces[selected],
    c = w.countries[loc.owner];
  function pan(e: React.PointerEvent) {
    const t = drag.current;
    if (!t || !svg.current) return;
    const scale = svg.current.getScreenCTM()?.a || 1,
      dx = e.clientX - t.x,
      dy = e.clientY - t.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      t.moved = true;
      svg.current.setPointerCapture(e.pointerId);
      setCenter([
        Math.max(-25, Math.min(1000, t.cx - dx / scale)),
        Math.max(-15, Math.min(780, t.cy - dy / scale)),
      ]);
    }
  }
  const capitals = new Set(Object.values(w.countries).map((c) => c.capital));
  return (
    <div className="atlas">
      <div className="atlas-title">
        <div>
          <small>КАРТОГРАФИЧЕСКАЯ ПАЛАТА</small>
          <h2>Атлас Европы</h2>
        </div>
        <label className="layer">
          <Icon name="layers" />
          <select
            aria-label="Режим карты"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <p className="error">{error}</p>
      ) : !geo ? (
        <p>Открывается атлас…</p>
      ) : (
        <svg
          ref={svg}
          className="mapcanvas"
          viewBox={view.join(" ")}
          preserveAspectRatio="xMidYMid slice"
          role="img"
          aria-label="Интерактивная карта Европы"
          onWheel={(e) => delta(e.deltaY < 0 ? 1.12 : 1 / 1.12)}
          onPointerDown={(e) => {
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              cx: center[0],
              cy: center[1],
              moved: false,
            };
            moved.current = false;
          }}
          onPointerMove={pan}
          onPointerUp={(e) => {
            moved.current = !!drag.current?.moved;
            drag.current = null;
            if (svg.current?.hasPointerCapture(e.pointerId))
              svg.current.releasePointerCapture(e.pointerId);
          }}
          onPointerCancel={() => (drag.current = null)}
        >
          <defs>
            <pattern
              id="water"
              width="11"
              height="9"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M2 5q2-1 4 0t4 0"
                fill="none"
                stroke="#9daf9e"
                strokeWidth=".45"
                opacity=".3"
              />
            </pattern>
            <pattern
              id="grid"
              width="60"
              height="100"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M60 0H0V100"
                fill="none"
                stroke="#434a40"
                opacity=".3"
                strokeWidth=".6"
                strokeDasharray="2 2"
              />
            </pattern>
            <pattern
              id="hatch"
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M-2 6l8-8M2 9l8-8"
                stroke="#4d4331"
                opacity=".12"
                strokeWidth=".55"
              />
            </pattern>
            <filter id="paper">
              <feTurbulence
                baseFrequency=".56"
                numOctaves="3"
                stitchTiles="stitch"
                type="fractalNoise"
              />
            </filter>
          </defs>
          <rect x="-1500" y="-1500" width="4000" height="4000" fill="#6c9291" />
          <rect
            x="-1500"
            y="-1500"
            width="4000"
            height="4000"
            fill="url(#water)"
          />
          <g
            fill="#beb59a"
            stroke="#817b66"
            strokeWidth=".65"
            fillRule="evenodd"
          >
            {geo.back.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          {Object.entries(geo.paths).map(([id, d]) => (
            <path
              key={id}
              data-province={id}
              data-owner={w.provinces[id].owner}
              className="territory"
              fillRule="evenodd"
              d={d}
              fill={color(w, w.provinces[id], mode)}
              stroke={id === selected ? "#f6e1a3" : "#625e4b"}
              strokeWidth={id === selected ? 2.1 : 0.85}
              onClick={() => {
                if (!moved.current) pick(id);
              }}
            >
              <title>
                {w.provinces[id].name} ·{" "}
                {w.countries[w.provinces[id].owner].name}
              </title>
            </path>
          ))}
          <g pointerEvents="none">
            <rect width="990" height="800" fill="url(#grid)" />
            <g fill="url(#hatch)">
              {Object.entries(geo.paths).map(([id, d]) => (
                <path key={id} d={d} />
              ))}
            </g>
            <g stroke="#647e85" fill="none" opacity=".75" strokeWidth=".65">
              {geo.rivers.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
            <g stroke="#5a5746" opacity=".55" fill="#a99d7d">
              {mountainBands.map(([x, y, a, b], i) => (
                <g key={i}>
                  {Array.from({ length: 14 }, (_, j) => {
                    const t = j / 13,
                      xx = px(x + (a - x) * t),
                      yy = py(y + (b - y) * t) + Math.sin(j * 3) * 2;
                    return (
                      <path
                        key={j}
                        d={"M" + (xx - 3) + " " + (yy + 2) + "l3 -5 3 5 -3 -2z"}
                        strokeWidth=".4"
                      />
                    );
                  })}
                </g>
              ))}
            </g>
            <g className="sea-label">
              {[
                [19.4, 57.3, "БАЛТИЙСКОЕ МОРЕ"],
                [3, 56, "СЕВЕРНОЕ МОРЕ"],
                [33.6, 43.1, "ЧЁРНОЕ МОРЕ"],
                [38, 65.8, "БЕЛОЕ МОРЕ"],
              ].map(([x, y, n]) => (
                <text
                  key={n}
                  x={px(+x)}
                  y={py(+y)}
                  transform={"rotate(-12 " + px(+x) + " " + py(+y) + ")"}
                >
                  {n}
                </text>
              ))}
            </g>
            <rect
              width="100%"
              height="100%"
              x={view[0]}
              y={view[1]}
              style={{
                width: width * 2,
                height: height * 2,
                mixBlendMode: "multiply",
              }}
              filter="url(#paper)"
              opacity=".13"
            />
          </g>
          {labels && mode === modes[0] && (
            <g className="country-label" pointerEvents="none">
              {Object.values(w.countries).map((c) => {
                const provinces = lands(w, c.id);
                if (!provinces.length) return null;
                const area = provinces.reduce((sum, p) => sum + p.area, 0);
                const x = px(
                  provinces.reduce(
                    (sum, p) => sum + allPlaces[p.id].lon * p.area,
                    0,
                  ) / area,
                );
                const y =
                  py(
                    provinces.reduce(
                      (sum, p) => sum + allPlaces[p.id].lat * p.area,
                      0,
                    ) / area,
                  ) - 12;
                return (
                  <text
                    key={c.id}
                    data-country={c.id}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    transform={"rotate(-6 " + x + " " + y + ")"}
                  >
                    {c.name.toLocaleUpperCase("ru")}
                  </text>
                );
              })}
            </g>
          )}
          {labels &&
            Object.keys(w.provinces).map((id) => {
              const p = allPlaces[id];
              const capital = capitals.has(id),
                active = id === selected;
              if (!capital && !active && zoom < 1.25) return null;
              return (
                <g
                  key={id}
                  className="citymark"
                  transform={"translate(" + px(p.lon) + " " + py(p.lat) + ")"}
                  onClick={() => {
                    if (!moved.current) pick(id);
                  }}
                >
                  <title>{w.provinces[id].city}</title>
                  {active && (
                    <circle
                      r="7.5"
                      fill="none"
                      stroke="#fff1be"
                      strokeWidth="1.1"
                    />
                  )}
                  <circle
                    r={capital ? 2.8 : 1.8}
                    fill={active ? "#e5be72" : "#433e35"}
                    stroke="#f3e5c6"
                    strokeWidth=".9"
                  />
                  <text
                    x="4.4"
                    y={id === "tve0" ? -4 : 6}
                    fontSize={capital ? 6.8 : 5.5}
                  >
                    {w.provinces[id].city}
                  </text>
                </g>
              );
            })}
        </svg>
      )}
      <div className="maprose">
        <b>С</b>
        <Rose size={56} />
      </div>
      <div className="map-tools">
        <button
          title="Приблизить"
          aria-label="Приблизить"
          onClick={() => delta(1.25)}
        >
          <Icon name="plus" />
        </button>
        <button
          title="Отдалить"
          aria-label="Отдалить"
          onClick={() => delta(0.8)}
        >
          <Icon name="minus" />
        </button>
        <button
          title="К столице"
          aria-label="К столице"
          onClick={() => {
            setCenter(home);
            setZoom(1);
            pick(w.countries[w.opts.player].capital);
          }}
        >
          <Icon name="target" />
        </button>
        <button
          title="Названия городов"
          aria-label="Названия городов"
          aria-pressed={labels}
          onClick={() => setLabels(!labels)}
        >
          Аа
        </button>
      </div>
      <div className="map-caption">
        <span>Европа и сопредельные земли</span>
        <span>Масштаб ×{fmt(zoom, 2)}</span>
      </div>
      <button
        className="province-card"
        onClick={() =>
          open(
            loc.owner === w.opts.player ? "Провинции и города" : "Дипломатия",
          )
        }
      >
        <Seal
          color={realmColor(c)}
          symbol={c.insignia?.symbol}
          pattern={c.insignia?.pattern}
        />
        <span>
          <strong>{loc.name}</strong>
          <small>
            {c.name} · {fmt(loc.pop)} жителей
          </small>
        </span>
        <Icon name="arrow" />
      </button>
    </div>
  );
}
