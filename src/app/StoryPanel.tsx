import type { Graph } from "./selectors.js";
import type { StoryResult } from "./story.js";
import { MAX_WAYPOINTS } from "./story.js";
interface Props {
    onSaveCase?: () => void;
    graph: Graph;
    result: StoryResult;
    /** Which of the result's paths is showing. */
    path?: number;
    onPath?: (path: number) => void;
    onSelect: (id: string) => void;
}
export function StoryPanel({ graph, result, path = 0, onPath, onSelect, onSaveCase }: Props) {
    const label = (id: string) => graph.byId.get(id)?.label ?? id;
    const nodeLink = (id: string) => <button class="idlink" onClick={() => onSelect(id)}>{label(id)}</button>;
    const count = result.stories.length;
    const at = Math.min(path, count - 1);
    const story = result.stories[at];
    return <div class="storywrap">
    <h2>{story ? `Path to: ${label(story.destination)}` : "Trace path"}</h2>
    {count > 1 && <div class="storypager" role="group" aria-label="Choose which path to show">
      <button class="btn" disabled={at === 0} onClick={() => onPath?.(at - 1)}>‹ Previous path</button>
      <span aria-live="polite">Path {at + 1} of {count}</span>
      <button class="btn" disabled={at === count - 1} onClick={() => onPath?.(at + 1)}>Next path ›</button>
    </div>}
    {result.problems.map(problem => <p key={problem} class="storyproblem">{problem}</p>)}
    {story && <section class="story" key={`${at}:${story.destination}`}>
      <p class="hint">Each step depends on steps above it. This shows what would have to be true, not what happened.</p>
      <p class="hint">{story.steps.length} {story.steps.length === 1 ? "step" : "steps"}{story.gaps.length ? ` · ${story.gaps.length} ${story.gaps.length === 1 ? "gap" : "gaps"}, where the map does not show the whole requirement` : ""}</p>
      {onSaveCase && <button class="btn" onClick={onSaveCase}>Save this path as a case study</button>}
      <ol class="storysteps">{story.steps.map(step => {
                const gate = graph.index.gates[step.id]?.[step.group];
                return <li key={step.id} class={step.picked ? "picked" : undefined}>
          {nodeLink(step.id)}
          <span class="storylayer">{graph.index.layers.find(l => l.name === step.layer)?.label ?? step.layer}{step.group < 0 ? " · starting point" : ""}</span>
          {step.because.length > 0 && <details><summary>Depends on ({step.because.length})</summary><ul>{step.because.map(input => <li key={input.from}>{nodeLink(input.from)}{input.declared && <> (supplies {nodeLink(input.declared)})</>}</li>)}</ul>{gate?.note && !step.incomplete && <p>{gate.note}</p>}</details>}
          {step.incomplete && <details class="case-gap"><summary>Gap</summary><p>{gate?.note || "The listed prerequisites do not fully establish this step. Additional assumptions are required."}</p></details>}
        </li>;
            })}</ol>
    </section>}
    {!story && !result.problems.length && <p class="hint">Select a starting point and an outcome. You can include up to {MAX_WAYPOINTS} nodes in a path.</p>}
  </div>;
}
