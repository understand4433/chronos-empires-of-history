import type { World } from "../game/model.ts";
import { fmt } from "../game/catalog.ts";
import { metric, plan } from "../game/world.ts";
import { Icon, navIcons, sectionGroups } from "./shared.tsx";

const summaries = [
  "Правитель, преемники, законы и земли.",
  "Указы, государственная роспись и внутренний рынок.",
  "Школы, исследования, стройки и социальная политика.",
  "Посольства, безопасность и соседние державы.",
];
const symbols = ["crown", "coins", "build", "compass"];
export function Governance({
  w,
  open,
}: {
  w: World;
  open: (section: string) => void;
}) {
  const c = w.countries[w.opts.player],
    b = plan(w, c),
    m = metric(w, c);
  return (
    <section className="government-hub">
      <header>
        <small>{c.name}</small>
        <h1>Государство</h1>
        <p>
          {c.form} · {w.provinces[c.capital].city}
        </p>
      </header>
      <div className="state-summary">
        <button onClick={() => open("Бюджет")}>
          <small>Годовой баланс</small>
          <strong>{fmt(b.income - b.expense)} ₽</strong>
        </button>
        <button onClick={() => open("Население")}>
          <small>Население</small>
          <strong>{fmt(m.pop)}</strong>
        </button>
        <button onClick={() => open("Национальные проекты")}>
          <small>Проекты</small>
          <strong>{c.projects.length} в работе</strong>
        </button>
      </div>
      <div className="state-groups">
        {sectionGroups.map(([title, ...items], index) => (
          <details className="state-group" key={title}>
            <summary>
              <Icon name={symbols[index]} size={26} />
              <span>
                <strong>{title}</strong>
                <small>{summaries[index]}</small>
              </span>
              <Icon name="arrow" size={15} />
            </summary>
            <div className="state-links">
              {items
                .filter((name) => name !== "Летопись")
                .map((name) => (
                  <button
                    key={name}
                    onClick={() =>
                      open(name === "Государство" ? "Паспорт державы" : name)
                    }
                  >
                    <Icon name={navIcons[name]} />
                    {name === "Государство" ? "Паспорт державы" : name}
                    <Icon name="arrow" size={14} />
                  </button>
                ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
