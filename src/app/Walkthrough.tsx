import profile from "@threat-map/data/profile.json";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { dismissWalkthroughInvitation } from "./walkthrough-state.js";
import { guideArrow } from "./walkthrough-geometry.js";
import "../styles/walkthrough.css";
export { shouldInviteWalkthrough, dismissWalkthroughInvitation, requestWalkthrough, WALKTHROUGH_REQUEST_EVENT } from "./walkthrough-state.js";
export interface WalkthroughProps {
    open: boolean;
    onExit: (completed: boolean) => void;
    onOpenMap: (phase: "entry" | "map") => void | Promise<void>;
    /** Records the app's state when a step begins; Back and Restart step restore it, undoing that step's actions. */
    capture?: () => unknown;
    restore?: (state: unknown) => void;
    /** Adds the steps for editing a local copy of the map. */
    mapEditing?: boolean;
}
interface Step {
    chapter: "entry" | "case" | "map";
    target: string;
    title: string;
    body: string;
    action?: string;
    /** Next stays disabled until the action is done; the walkthrough then moves on by itself unless `stay` is set. */
    required?: boolean;
    stay?: boolean;
    /** The elements this step points at, when they are not the `[data-walkthrough=target]` controls. */
    selector?: string;
    /** For a required step: whether the page now shows what the action was meant to achieve. */
    done?: () => boolean;
    /** Steps through the matching elements from left to right, one page each. */
    paged?: boolean;
}
const selectedIn = (layer: string) => !!document.querySelector(`#graph-canvas [data-walkthrough-layer="${layer}"].sel`);
/** What each column holds, keyed by layer. Columns without an entry show only their name. */
const COLUMN_TEXT: Record<string, string> = {
    component: "The parts of a system involved, such as a package registry or memory that agents share. Components give context; a path does not run through them.",
    stage: "Where in an AI system's lifecycle the setting sits, such as development and evaluation. Like components, stages give context.",
    affordance: "What an agent can access or do in that setting. Paths start here.",
    "failure-mode": "Harmful actions an agent could take with that access.",
    condition: "The situations those actions bring about.",
    event: "The outcomes the map is concerned with. Paths end here.",
};
const BASE_STEPS: Step[] = [
    { chapter: "entry", target: "case-menu", title: "Open the case-study menu", body: "Case studies are available from this button on both the map and the case-study screen. Open the menu to choose an example.", action: "Select Case studies.", required: true },
    { chapter: "entry", target: `case-example-${profile.tutorialCase}`, title: "Choose the introductory example", body: "Choose the introductory example to follow a short sequence from an evaluation task to an external consequence. Your previous view and draft will be restored when you exit.", action: "Select the highlighted case study.", required: true },
    { chapter: "case", target: "case-timeline", title: "Start with one case study", body: "This example follows a sequence through the map. Read its steps in order using the timeline." },
    { chapter: "case", target: "case-next", title: "Move through the steps", body: "Next step advances through this example. The canvas highlights the selected step's nodes and connections, and the detail panel explains its claims.", action: "Select Next step to see the next part of this example." },
    { chapter: "case", target: "case-focus", title: "Find the current step on the map", body: "Focus current step keeps the selected step's nodes in view as you move between steps. Select it again to turn off automatic focusing.", action: "Select Focus current step.", required: true },
    { chapter: "case", target: "case-node", title: "Inspect a node on the canvas", body: "Select the highlighted node directly on the canvas to read its description, assumptions and sources. Its details open within this case study.", action: "Select the highlighted node.", required: true },
    { chapter: "case", target: "case-back", title: "Read the details, then return", body: "The details panel describes this node and lists its sources. When you have finished reading, return to the current step.", action: "Select Back to step.", required: true },
    { chapter: "case", target: "case-share", title: "Copy a link to this case", body: "Copy link opens a preview of the case-study link. The preview explains what the link includes." },
    { chapter: "map", target: "map-canvas", title: "Move around the map", body: "Each box on the map is a node, and the lines show which nodes lead to which. Drag the background to move around, and scroll or pinch to zoom in and out.", action: "Try dragging the map or zooming in." },
    { chapter: "map", target: "map-fit", title: "Make the map fit your screen", body: "Fit adjusts the zoom and position to bring the whole visible map into view. Use it whenever you lose your place.", action: "Select Fit." },
    { chapter: "map", target: "map-column", paged: true, title: "Read the columns from left to right", body: "Each column holds one kind of node. Read from left to right: each column builds on the ones before it, so a path through the map tells a possible story from access to outcome." },
    { chapter: "map", target: "map-expand-group", title: "Expand a group", body: "Groups collect related nodes to keep the overview readable, and each group box says how many nodes it holds. Expand the highlighted group, or any group with a + button, to see its nodes. The − button collapses it again.", action: "Select a + button.", required: true },
    { chapter: "map", target: "map-node", title: "Read a node and its connections", body: "Select a node to open its description and the paths connected to it in the details panel. With a keyboard, press Tab until a node on the map is focused, then press Enter.", action: "Select a node on the map." },
    { chapter: "map", target: "map-filters", title: "Find tools for narrowing the map", body: "Filters control which parts of the map are shown. Open the toolbar to search, choose a saved view, or trace a path.", action: "Select Show filters.", required: true },
    { chapter: "map", target: "map-search", title: "Find a topic", body: "Search highlights the nodes whose names or descriptions match, and dims the rest. Group names work too, so a match inside a collapsed group highlights the group box. Clear the search to see the whole map again.", action: "Type a word from a node or group name that you can see on the map." },
    { chapter: "map", target: "map-story-start", selector: '#graph-canvas [data-walkthrough-layer="affordance"]', title: "Choose where a path starts", body: "A path starts with an affordance (something an agent can access or do) and ends with an outcome. You can trace one in three steps. First, select the highlighted affordance. Selecting a group box works too.", action: "Select the highlighted affordance.", required: true, done: () => selectedIn("affordance") },
    { chapter: "map", target: "map-story-end", selector: '#graph-canvas [data-walkthrough-layer="event"]', title: "Add an outcome", body: "Next, add the highlighted outcome in the rightmost column to your selection, so both ends of the path are selected. Holding Shift adds to the selection instead of replacing it. With a keyboard, focus the outcome and press Shift+Enter.", action: "Hold Shift and select the highlighted outcome.", required: true, done: () => selectedIn("affordance") && selectedIn("event") },
    { chapter: "map", target: "map-story", title: "Trace the path", body: "Story: all draws one path that runs through everything you selected, from the furthest left to the furthest right, and dims the rest of the map. Story: any instead draws a separate path for each selected node. Select the same button again to turn the story off.", action: "Select Story: all.", required: true, stay: true, done: () => !!document.querySelector('[data-walkthrough="map-story"][aria-pressed="true"]') },
    { chapter: "map", target: "map-share", title: "Copy a link to your view", body: "Copy link creates a URL for the current selection, filters and column arrangement. Send that URL to let someone open the same map view." },
];
const EDITOR_STEPS: Step[] = [
    { chapter: "map", target: "map-edit", title: "Edit your own copy of the map", body: "Editing lets you adapt the map to your own setting: add a risk it is missing, reword a description, or change what a node depends on. Your changes are saved only in this browser and are not sent to the site, so you can experiment freely.", action: "Select Edit map.", required: true },
    { chapter: "map", target: "map-add-node", title: "Add nodes and groups", body: "Add node opens a short form. Its type decides which column it goes in: for example, an affordance for a form of access, or a failure mode for a harmful action. Give it a short label and a description of what it means in your setting. Add group creates a group of related nodes. To change an existing node, open its details and use the editor there. Each change is checked against the whole map, and a change that would break it is explained instead of saved.", action: "Open Add node to look at the form if you like, then close it." },
    { chapter: "map", target: "map-export", title: "Keep or share your edits", body: "Export map file saves your copy as a file you can keep, or send to someone who can load it with Import map file. Reset to original map discards your edits. A case study shared from an edited map includes the nodes it uses. Exiting this tutorial turns editing off without changing the map." },
];
interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}
const selectorOf = (step: Step) => step.selector ?? `[data-walkthrough="${step.target}"]`;
const onScreen = (el: Element) => { const rect = el.getBoundingClientRect(); return rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight; };
/** Whether something other than this walkthrough sits over the middle of an element. */
function obstructed(el: Element): boolean {
    if (!document.elementsFromPoint)
        return false;
    const rect = el.getBoundingClientRect();
    const x = Math.max(1, Math.min(rect.left + rect.width / 2, window.innerWidth - 1)), y = Math.max(1, Math.min(rect.top + rect.height / 2, window.innerHeight - 1));
    const hit = document.elementsFromPoint(x, y).find(element => !element.closest(".walkthrough-layer"));
    return !!hit && !el.contains(hit) && !hit.contains(el);
}
function anchorsFor(step: Step): Element[] {
    return [...document.querySelectorAll(selectorOf(step))].filter(el => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden]");
    });
}
function anchorFor(step: Step, page = 0): Element | null {
    const candidates = anchorsFor(step);
    if (step.paged)
        return candidates.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)[Math.min(page, candidates.length - 1)] ?? null;
    const visible = candidates.filter(onScreen);
    // Point at the largest group, which has the most to show once expanded.
    if (step.target === "map-expand-group")
        visible.sort((a, b) => Number(b.getAttribute("data-walkthrough-size")) - Number(a.getAttribute("data-walkthrough-size")));
    const pool = visible.length ? visible : candidates;
    if (step.target === "map-canvas")
        return pool[0] ?? null;
    return pool.find(el => !obstructed(el)) ?? pool[0] ?? null;
}
const within = (node: Node | null | undefined, selector: string) => !!(node instanceof Element ? node : node?.parentElement)?.closest(selector);
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, Math.max(low, high)));
export function Walkthrough(props: WalkthroughProps) {
    return props.open ? <ActiveWalkthrough {...props}/> : null;
}
function ActiveWalkthrough({ onExit, onOpenMap, capture, restore, mapEditing = false }: WalkthroughProps) {
    const [steps] = useState(() => mapEditing ? [...BASE_STEPS, ...EDITOR_STEPS] : BASE_STEPS);
    const [started, setStarted] = useState(false);
    const [index, setIndex] = useState(0);
    const [page, setPage] = useState(0);
    const [pages, setPages] = useState<{ count: number; layer: string; label: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    const [acted, setActed] = useState(false);
    const [complete, setComplete] = useState(false);
    const [dim, setDim] = useState(true);
    const [box, setBox] = useState<Box | null>(null);
    const [blocked, setBlocked] = useState(false);
    const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
    const [cardHeight, setCardHeight] = useState(310);
    // Where the reader dragged the guide; it stays there for the following steps.
    const [moved, setMoved] = useState<{ left: number; top: number } | null>(null);
    const dragging = useRef<{ dx: number; dy: number; id: number } | null>(null);
    const card = useRef<HTMLDivElement>(null);
    const callbacks = useRef({ onExit, onOpenMap, capture, restore });
    callbacks.current = { onExit, onOpenMap, capture, restore };
    const snapshots = useRef<unknown[]>([]);
    const returning = useRef(false);
    // A step's starting state is recorded once its control is on screen, so loading has finished.
    const arrival = useRef({ index: -1, recorded: false });
    const step = steps[index];
    const exit = (completed: boolean) => {
        dismissWalkthroughInvitation(completed);
        callbacks.current.onExit(completed);
    };
    const exitRef = useRef(exit);
    exitRef.current = exit;
    // The page stays fully usable during the walkthrough. Pointer capture on the canvas retargets a
    // node's pointerup and click to the canvas itself, so the node that was pressed is remembered.
    const pointerOrigin = useRef<Node | null>(null);
    useLayoutEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        const down = (event: PointerEvent) => { pointerOrigin.current = event.target instanceof Node ? event.target : null; };
        const key = (event: KeyboardEvent) => {
            const active = document.activeElement;
            if (event.key === "Escape" && (!active || active === document.body || card.current?.contains(active))) {
                event.preventDefault();
                exitRef.current(false);
            }
        };
        window.addEventListener("pointerdown", down, true);
        window.addEventListener("keydown", key);
        return () => {
            window.removeEventListener("pointerdown", down, true);
            window.removeEventListener("keydown", key);
            if (previous?.isConnected)
                previous.focus();
        };
    }, []);
    useEffect(() => {
        if (!started || step.chapter === "case")
            return;
        let live = true;
        setLoading(true);
        setError("");
        Promise.resolve().then(() => callbacks.current.onOpenMap(step.chapter as "entry" | "map"))
            .catch(() => { if (live)
            setError("This part of the walkthrough could not be opened. Retry, continue to the next part, or exit."); })
            .finally(() => { if (live)
            setLoading(false); });
        return () => { live = false; };
    }, [started, step.chapter, retry]);
    useLayoutEffect(() => {
        setActed(false);
        setComplete(false);
        setPage(0);
        // Keep the reader's place when they were working on the page; otherwise bring them to the new step.
        const active = document.activeElement;
        if (!active || active === document.body || !active.isConnected || card.current?.contains(active))
            card.current?.focus();
        // Returning to a step restores its recorded state, which must not be overwritten.
        arrival.current = { index, recorded: returning.current };
        returning.current = false;
    }, [index, started]);
    /** Restores the nearest recorded starting state at or before `from`, and returns to that step. */
    const rewind = (from: number) => {
        let at = from;
        while (at > 0 && snapshots.current[at] === undefined)
            at--;
        const saved = snapshots.current[at];
        if (saved !== undefined)
            callbacks.current.restore?.(saved);
        if (at === index) {
            setActed(false);
            setPage(0);
            return;
        }
        returning.current = saved !== undefined;
        setIndex(at);
    };
    useEffect(() => {
        if (!started || loading) {
            setBox(null);
            return;
        }
        let highlighted: Element | null = null;
        let pendingAction = false;
        const doneAtArrival = !!step.done?.();
        const measure = () => {
            const target = anchorFor(step, page);
            if (highlighted !== target) {
                highlighted?.classList.remove("walkthrough-target");
                target?.classList.add("walkthrough-target");
                highlighted = target;
                if (target && step.target !== "map-canvas")
                    target.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
            }
            if (target && arrival.current.index === index && !arrival.current.recorded) {
                arrival.current.recorded = true;
                snapshots.current[index] = callbacks.current.capture?.();
            }
            if (step.paged) {
                const count = anchorsFor(step).length;
                const layer = target?.getAttribute("data-layer") ?? "";
                const label = target?.textContent?.trim() ?? "";
                setPages(old => old?.count === count && old.layer === layer && old.label === label ? old : { count, layer, label });
            }
            const rect = target?.getBoundingClientRect();
            const next = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
            setBox(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
            setBlocked(!!target && step.target !== "map-canvas" && obstructed(target));
            setViewport(old => old.width === window.innerWidth && old.height === window.innerHeight ? old : { width: window.innerWidth, height: window.innerHeight });
            const height = card.current?.getBoundingClientRect().height;
            if (height)
                setCardHeight(height);
            // A step with a `done` check is complete when the page shows its result, however the reader got there,
            // but not merely because the page already showed it on arrival.
            const complete = step.done ? step.done() && (!doneAtArrival || pendingAction) : pendingAction;
            setComplete(complete);
            if (complete && step.required && !step.stay && steps[index + 1] && anchorFor(steps[index + 1]))
                setIndex(n => n === index ? n + 1 : n);
        };
        const action = (event: Event) => {
            if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ")
                return;
            const selector = selectorOf(step);
            const origin = event.type === "pointerup" || event.type === "click" ? pointerOrigin.current : null;
            if (within(event.target as Node, selector) || within(origin, selector)) {
                setActed(true);
                if (step.required && (event.type === "click" || event.type === "pointerup" || event instanceof KeyboardEvent)) {
                    pendingAction = true;
                    window.setTimeout(measure, 0);
                }
            }
        };
        measure();
        const interval = window.setInterval(measure, 250);
        window.addEventListener("resize", measure);
        document.addEventListener("scroll", measure, true);
        document.addEventListener("click", action, true);
        document.addEventListener("pointerup", action, true);
        document.addEventListener("input", action, true);
        document.addEventListener("keydown", action, true);
        return () => {
            clearInterval(interval);
            highlighted?.classList.remove("walkthrough-target");
            window.removeEventListener("resize", measure);
            document.removeEventListener("scroll", measure, true);
            document.removeEventListener("click", action, true);
            document.removeEventListener("input", action, true);
            document.removeEventListener("pointerup", action, true);
            document.removeEventListener("keydown", action, true);
        };
    }, [started, loading, step.target, index, page]);
    const mobile = viewport.width < 680;
    const width = Math.min(380, viewport.width - 24);
    const autoLeft = !started ? (viewport.width - width) / 2 : mobile ? 12 : box && box.left > width + 36 ? box.left - width - 24 : clamp((box?.left ?? 0) + (box?.width ?? 0) + 24, 12, viewport.width - width - 12);
    const mobileTop = box && box.height < viewport.height * .6 && box.top + box.height / 2 > viewport.height / 2 ? 12 : Math.max(12, viewport.height - cardHeight - 12);
    const autoTop = !started ? clamp((viewport.height - cardHeight) / 2, 12, viewport.height - cardHeight - 12) : mobile ? mobileTop : clamp(box?.top ?? 80, 12, viewport.height - cardHeight - 12);
    const left = moved ? clamp(moved.left, 0, viewport.width - width) : autoLeft;
    const top = moved ? clamp(moved.top, 0, viewport.height - 48) : autoTop;
    const targetX = box ? clamp(box.left + box.width / 2, 8, viewport.width - 8) : 0;
    const targetY = box ? clamp(box.top + box.height / 2, 8, viewport.height - 8) : 0;
    const covered = targetX >= left && targetX <= left + width && targetY >= top && targetY <= top + cardHeight;
    const arrow = box && guideArrow({ left, top, width, height: cardHeight }, box);
    const chapterSteps = steps.filter(item => item.chapter === step.chapter);
    const chapterIndex = chapterSteps.indexOf(step) + 1;
    const ring = box && { x: box.left - 5, y: box.top - 5, width: box.width + 10, height: box.height + 10 };
    return <div class="walkthrough-layer" data-testid="walkthrough">
    <svg class="walkthrough-guide" width={viewport.width} height={viewport.height} aria-hidden="true">
      <defs><marker id="walkthrough-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>
      {dim && <path class="walkthrough-shade" fill-rule="evenodd" d={`M0 0H${viewport.width}V${viewport.height}H0Z${box ? ` M${Math.max(0, box.left - 6)} ${Math.max(0, box.top - 6)}H${Math.min(viewport.width, box.left + box.width + 6)}V${Math.min(viewport.height, box.top + box.height + 6)}H${Math.max(0, box.left - 6)}Z` : ""}`}/>}
      {started && ring && step.target !== "map-canvas" && <rect class="walkthrough-ring" {...ring} rx={8}/>}
      {started && arrow && !covered && <line class="walkthrough-arrow" {...arrow} marker-end="url(#walkthrough-arrow)"/>}
    </svg>
    <div class="walkthrough-card" ref={card} style={{ left, top, width }} role="dialog" aria-modal="false" aria-labelledby="walkthrough-title" tabIndex={-1} onPointerDown={event => event.stopPropagation()}>
      <div class="walkthrough-heading" onPointerDown={event => {
            if (event.button !== 0 || (event.target as Element).closest("button"))
                return;
            const rect = card.current!.getBoundingClientRect();
            dragging.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, id: event.pointerId };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            event.preventDefault();
        }} onPointerMove={event => { const drag = dragging.current; if (drag?.id === event.pointerId)
            setMoved({ left: event.clientX - drag.dx, top: event.clientY - drag.dy }); }} onPointerUp={() => { dragging.current = null; }} onPointerCancel={() => { dragging.current = null; }}>
        <span><span class="walkthrough-grip" aria-hidden="true" title="Drag to move this guide">⠿</span> {started ? `${step.chapter === "entry" ? "Getting started" : step.chapter === "case" ? "Case study" : "Map"} · ${chapterIndex} of ${chapterSteps.length}` : "Welcome"}</span>
        <button class="walkthrough-exit" onClick={() => document.querySelector<HTMLButtonElement>('[data-walkthrough="theme-toggle"]')?.click()} aria-label="Change color theme">Light / dark</button><button class="walkthrough-exit" onClick={() => exit(false)} aria-label="Exit walkthrough">Exit</button>
      </div>
      <h2 id="walkthrough-title">{started ? step.title : "Follow one case, then explore the map"}</h2>
      <p>{started ? step.body : "This map explores how an AI agent's access could lead to harmful actions and outcomes. A short guided example introduces the case-study tools, then shows how to explore the wider map."}</p>
      {!started && <p>You will open the case yourself. The whole page stays usable while this guide is open, and you can drag the guide by its top bar. If the page stops matching a step, Restart step puts it back. Exit restores your previous view.</p>}
      {started && step.paged && pages && pages.count > 0 && <div class="walkthrough-pager">
        <p><strong>{pages.label}</strong> · column {Math.min(page, pages.count - 1) + 1} of {pages.count}{COLUMN_TEXT[pages.layer] ? <><br/>{COLUMN_TEXT[pages.layer]}</> : null}</p>
        <div class="walkthrough-pager-buttons">
          <button disabled={page === 0} onClick={() => setPage(n => n - 1)}>‹ Previous column</button>
          <button disabled={page >= pages.count - 1} onClick={() => setPage(n => n + 1)}>Next column ›</button>
        </div>
      </div>}
      {started && <div class="walkthrough-status" aria-live="polite">
        {loading ? <p>Preparing the map…</p> : error ? <p>{error} <button onClick={() => setRetry(n => n + 1)}>Retry</button></p> : <>
          {step.action && <p>{(step.done ? complete : acted) ? "Done. Continue when you are ready." : step.action}</p>}
          {!box && <p>The highlighted control is not on screen. It may still be loading, or the page may have changed. Restart step puts the page back the way this step expects.</p>}
          {box && blocked && <p>Something is covering the highlighted control. Close the panel or form over it, move the map, or select Restart step.</p>}
          {box && !blocked && covered && <p>The highlighted control is behind this guide. Drag the guide by its top bar to move it.</p>}
        </>}
      </div>}
      <div class="walkthrough-options">
        <label class="walkthrough-dimming"><input type="checkbox" checked={dim} onChange={e => setDim(e.currentTarget.checked)}/> Dim the background</label>
        {started && <button class="walkthrough-restart" disabled={loading} onClick={() => rewind(index)} title="Put the page back the way it was when this step began">Restart step</button>}
      </div>
      <div class="walkthrough-buttons">
        {started ? <><button disabled={index === 0 || loading} onClick={() => rewind(index - 1)}>Back</button><button disabled={loading || (!!step.required && !(step.stay && complete))} onClick={() => index === steps.length - 1 ? exit(true) : setIndex(n => n + 1)}>{index === steps.length - 1 ? "Finish" : "Next"}</button></> : <button onClick={() => { dismissWalkthroughInvitation(); setStarted(true); }}>Start guided example</button>}
      </div>
      {started && step.chapter === "case" && <button class="walkthrough-skip" disabled={loading} onClick={() => setIndex(steps.findIndex(item => item.chapter === "map"))}>Skip to map tools</button>}
    </div>
  </div>;
}
