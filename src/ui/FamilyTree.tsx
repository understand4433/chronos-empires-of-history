import { useState } from "react";
import type { World } from "../game/model.ts";
import { date, fmt } from "../game/catalog.ts";
import { ageAt } from "../game/turn.ts";
import { Icon } from "./shared.tsx";
type Member = { country: string; index: number };
export function FamilyTree({ w }: { w: World }) {
  const [member, setMember] = useState<Member>({
    country: w.opts.player,
    index: w.countries[w.opts.player].ruler,
  });
  const c = w.countries[member.country],
    person = c.people[member.index];
  const children = c.people.flatMap((p, i) =>
    p.parent === member.index ? [{ country: c.id, index: i }] : [],
  );
  const node = (m: Member) => {
    const country = w.countries[m.country],
      p = country.people[m.index];
    return (
      <button
        type="button"
        className="kin-node"
        key={m.country + m.index}
        onClick={() => setMember(m)}
      >
        <strong>
          {p.name}
          {m.index === country.ruler
            ? " ♛"
            : m.index === country.heir
              ? " ◇"
              : ""}
        </strong>
        <small>
          {p.house} · {ageAt(w, p)} лет · р. {date(p.born)}
        </small>
      </button>
    );
  };
  return (
    <div className="family-tree">
      <label>
        Персонаж
        <select
          aria-label="Персонаж родословной"
          value={member.index}
          onChange={(e) => setMember({ country: c.id, index: +e.target.value })}
        >
          {c.people.map((p, i) => (
            <option key={i} value={i}>
              {p.name} · {p.house} · {ageAt(w, p)} лет
              {i === c.ruler
                ? " · правитель"
                : i === c.heir
                  ? " · наследник"
                  : ""}
            </option>
          ))}
        </select>
      </label>
      {person.parent !== null && (
        <div className="kin-branch">
          <small>Родитель</small>
          {node({ country: c.id, index: person.parent })}
          <i />
        </div>
      )}
      <div className="kin-focus">
        <Icon name={member.index === c.ruler ? "crown" : "people"} />
        <strong>
          {person.name} · {person.house}
        </strong>
        <small>
          {date(person.born)} —{" "}
          {person.died === null ? "ныне" : date(person.died)} ·{" "}
          {ageAt(w, person)} лет · здоровье {fmt(person.health)}%
        </small>
      </div>
      {children.length > 0 && (
        <div className="kin-branch">
          <i />
          <small>Дети</small>
          <div className="kin-row">{children.map(node)}</div>
        </div>
      )}
      {person.spouse && (
        <div className="kin-row">
          <small>Брачная связь</small>
          {node(person.spouse)}
        </div>
      )}
      <button
        className="plain"
        onClick={() =>
          setMember({
            country: w.opts.player,
            index: w.countries[w.opts.player].ruler,
          })
        }
      >
        К действующему правителю →
      </button>
    </div>
  );
}
