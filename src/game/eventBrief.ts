import type { World } from "./model.ts";
import { sceneView } from "./narrative.ts";
export function eventBrief(w: World) {
  const view = sceneView(w);
  return {
    advice: view.advice,
    actors: view.lines.map((line) => line.office).join(" · "),
    effects: view.options.map((x) => x.effect),
    cost: view.options.find((x) => x.id === 0)?.cost ?? 0,
  };
}
