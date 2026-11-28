import { useState } from "react";
import { colors } from "../game/model.ts";
import type { Country } from "../game/model.ts";
import { defs } from "../game/catalog.ts";
import { Seal } from "./shared.tsx";
import type { Run } from "./shared.tsx";
type Insignia = NonNullable<Country["insignia"]>;
const names = {
  castle: "Крепость",
  crown: "Корона",
  book: "Книга",
  star: "Звезда",
  tree: "Древо",
  shield: "Щит",
  compass: "Роза ветров",
};
export function Heraldry({ country, run }: { country: Country; run: Run }) {
  const [draft, setDraft] = useState<Insignia>(
    country.insignia || {
      color: colors.find((x) => x === defs[country.id].color) || colors[0],
      symbol: "castle",
      pattern: "Одноцветное",
      title: defs[country.id].title.replace("Игровой ", ""),
    },
  );
  return (
    <details>
      <summary>Герб, знамя и титул</summary>
      <div className="herald">
        <Seal large {...draft} />
        <div
          className={"banner banner-" + draft.pattern}
          style={{ backgroundColor: draft.color }}
        >
          <Seal {...draft} />
        </div>
      </div>
      <label>
        Титул правителя
        <input
          value={draft.title}
          maxLength={45}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </label>
      <div className="swatches">
        {colors.map((color, i) => (
          <button
            key={color}
            title={"Цвет " + (i + 1)}
            aria-label={"Цвет " + (i + 1)}
            aria-pressed={draft.color === color}
            style={{ backgroundColor: color }}
            onClick={() => setDraft({ ...draft, color })}
          >
            {draft.color === color ? "✓" : ""}
          </button>
        ))}
      </div>
      <div className="form-grid">
        <label>
          Геральдическая фигура
          <select
            value={draft.symbol}
            onChange={(e) =>
              setDraft({
                ...draft,
                symbol: e.target.value as Insignia["symbol"],
              })
            }
          >
            {Object.entries(names).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Деление знамени
          <select
            value={draft.pattern}
            onChange={(e) =>
              setDraft({
                ...draft,
                pattern: e.target.value as Insignia["pattern"],
              })
            }
          >
            {["Одноцветное", "Перевязь", "Пояс", "Столб"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <button
        disabled={!draft.title.trim()}
        onClick={() =>
          run({
            type: "heraldry",
            insignia: { ...draft, title: draft.title.trim() },
          })
        }
      >
        Утвердить символику
      </button>
    </details>
  );
}
