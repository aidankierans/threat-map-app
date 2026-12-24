import profile from "@threat-map/data/profile.json";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { dismissWalkthroughInvitation } from "./walkthrough-state.js";
import { clampToBox, guideArrow, trimBox, uncoverPoint } from "./walkthrough-geometry.js";
import "../styles/walkthrough.css";
export { shouldInviteWalkthrough, dismissWalkthroughInvitation, requestWalkthrough, WALKTHROUGH_REQUEST_EVENT } from "./walkthrough-state.js";
export interface WalkthroughProps {
    open: boolean;
    /** Each part of the site has its own tutorial. */
    tour: "map" | "case" | "editor";
    onExit: (completed: boolean) => void;
    onOpenMap: (phase: "entry" | "map") => void | Promise<void>;
    /** Records the app's state when a step begins; Back and Restart step restore it, undoing that step's actions. */
    capture?: () => unknown;
    restore?: (state: unknown) => void;
    /** The reader was already editing their copy of the map when the editor tutorial started. */
    alreadyEditing?: boolean;
    /** The practice node the reader has added during the editor tutorial, and whether it is connected yet. */
    practice?: () => Practice;
    /** Empties the search box and drops the selection and any traced path, so the map is undimmed. */
    onClearMap?: () => void;
    /** On a narrow screen, closes the details panel and opens or closes the filter toolbar, to uncover the map. */
    onMakeRoom?: (filters: boolean) => void;
}
export interface Practice {
    node: string | null;
    connected: boolean;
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
    selector?: string | ((practice: Practice) => string);
    /** For a required step: whether the page now shows what the action was meant to achieve. */
    done?: (practice: Practice) => boolean;
    /** Steps through the matching elements from left to right, one page each. */
    paged?: boolean;
    /** Leaves the background undimmed, for steps where the reader has to look around the map. */
    unshaded?: boolean;
    /** The target is in the filter toolbar; while that is closed, point at the button that opens it. */
    inFilters?: boolean;
    /** On a narrow screen, where the map opens zoomed in, slides the highlighted box into view. */
    reveal?: boolean;
    /** Wording for a touch screen, which has no Shift key. */
    touch?: { body: string; action: string };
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
    { chapter: "entry", target: "case-menu", title: "Open the case-study menu", body: "Case studies have their own tab, which opens a menu of examples.", action: "Select the Case studies tab.", required: true },
    { chapter: "entry", target: `case-example-${profile.tutorialCase}`, title: "Choose the introductory example", body: "Choose the introductory example to follow a short sequence from an evaluation task to an external consequence. Your previous view and draft will be restored when you exit.", action: "Select the highlighted case study.", required: true },
    { chapter: "case", target: "case-timeline", title: "What a case study is", body: "A case study shows how the initial conditions of AI development can turn into threat outcomes. It follows one path through the map, told step by step on the timeline." },
    { chapter: "case", target: "case-next", title: "Move through the steps", body: "Next step advances through this example. The canvas highlights the selected step's nodes and connections, and the detail panel explains its claims.", action: "Select Next step to see the next part of this example." },
    { chapter: "case", target: "case-focus", title: "Find the current step on the map", body: "Focus current step keeps the selected step's nodes in view as you move between steps. Select it again to turn off automatic focusing.", action: "Select Focus current step.", required: true },
    { chapter: "case", target: "case-node", title: "Inspect a node on the canvas", body: "Select the highlighted node directly on the canvas to read its description, assumptions and sources. Its details open within this case study.", action: "Select the highlighted node.", required: true },
    { chapter: "case", target: "case-back", title: "Read the details, then return", body: "The details panel describes this node and lists its sources.", action: "When you have finished reading, select “Back to case study”.", required: true },
    { chapter: "case", target: "case-share", title: "Share this case study", body: "“Share this case study” lists the ways to send this case to someone else, and says what each one includes. You don’t need to choose one now." },
    { chapter: "map", target: "map-canvas", title: "Move around the map", body: "Each box on the map is a node or a group of related nodes, and the lines show what leads to what. Drag the background to move around, and scroll or pinch to zoom in and out.", action: "Try dragging the map or zooming in." },
    { chapter: "map", target: "map-fit", title: "Make the map fit your screen", body: "Fit adjusts the zoom and position to bring the whole visible map into view. Use it whenever you lose your place.", action: "Select Fit." },
    { chapter: "map", target: "map-column", paged: true, title: "Read the columns from left to right", body: "Each column holds one kind of node. Read from left to right: each column builds on the ones before it, so a path through the map tells a possible story from access to outcome." },
    { chapter: "map", target: "map-expand-group", title: "Expand a group", body: "Groups collect related nodes to keep the overview readable, and each group box says how many nodes it holds. Expand the highlighted group, or any group with a + button, to see its nodes. The − button collapses it again.", action: "Select a + button.", required: true },
    { chapter: "map", target: "map-node", unshaded: true, title: "Read a node and its connections", body: "Select a node to read its description in the details panel. The map highlights the paths connected to it. With a keyboard, Tab to the map, move with the arrow keys and press Enter.", action: "Select a node on the map." },
    { chapter: "map", target: "map-filters", title: "Find tools for narrowing the map", body: "Filters control which parts of the map are shown. Open the toolbar to search, choose a saved view, or trace a path.", action: "Select Show filters.", required: true },
    { chapter: "map", target: "map-search", unshaded: true, inFilters: true, title: "Find a topic", body: "Search highlights the nodes whose names or descriptions match, and dims the rest. Group names work too, so a match inside a collapsed group highlights the group box. Clear the search to see the whole map again.", action: "Type a word from a node or group name that you can see on the map." },
    { chapter: "map", target: "map-story-start", reveal: true, unshaded: true, selector: '#graph-canvas [data-walkthrough-layer="affordance"]', title: "Choose where a path starts", body: "A path starts with an affordance (something an agent can access or do) and ends with an outcome. You can trace one in three steps. First, select the highlighted affordance. Selecting a group box works too.", action: "Select the highlighted affordance.", required: true, done: () => selectedIn("affordance") },
    { chapter: "map", target: "map-story-end", reveal: true, unshaded: true, selector: '#graph-canvas [data-walkthrough-layer="event"]', title: "Add an outcome", touch: { body: "Next, add the highlighted outcome in the rightmost column to your selection, so both ends of the path are selected. A long press adds a box to the selection instead of replacing it, and a second long press takes it out. Drag or pinch the map if you need to.", action: "Long-press the highlighted outcome." }, body: "Next, add the highlighted outcome in the rightmost column to your selection, so both ends of the path are selected. Holding Shift adds to the selection instead of replacing it. With a keyboard, use the arrow keys to reach the outcome and press Space.", action: "Hold Shift and select the highlighted outcome.", required: true, done: () => selectedIn("affordance") && selectedIn("event") },
    { chapter: "map", target: "map-story", unshaded: true, inFilters: true, title: "Trace the path", body: "Trace path highlights a chain from what you selected on the left to the outcome on the right, dims the rest of the map, and lists the steps in the details panel. If there is more than one such path, you can step through them there, one at a time. Select Trace path again to turn it off.", action: "Select Trace path.", required: true, stay: true, done: () => !!document.querySelector('[data-walkthrough="map-story"][aria-pressed="true"]') },
    { chapter: "map", target: "map-share", title: "Link to your view", body: "“Link to this view” gives a link that reopens the map the way you have it now, and explains what the link holds. Nothing is saved on the site." },
];
const EDITOR_STEPS: Step[] = [
    { chapter: "map", target: "map-edit", title: "Edit your own copy of the map", body: "Editing lets you adapt the map to your own setting: add a risk it is missing, reword a description, or change what a node depends on. Your changes are saved only in this browser and are not sent to the site. In this tutorial you will add a practice node and connect it. Anything you change while the tutorial is open is undone when you finish or exit.", action: "Select Edit map.", required: true, done: () => document.querySelector('[data-walkthrough="map-edit"]')?.getAttribute("aria-pressed") === "true" },
    { chapter: "map", target: "map-add-node", title: "Add a node", body: "A node’s type decides which column it goes in. Add an affordance, which is something an agent can access or do, such as “Read access to a shared drive”. It also needs at least one prerequisite: what has to be there for the agent to have that access, such as a stage or a component. Each change is checked against the whole map, and a change that would break it is explained instead of saved.", action: "Select Add node, set Type to Affordance, give it a label, tick a prerequisite, then select Create node.", required: true, done: practice => !!practice.node },
    { chapter: "map", target: "map-connect", selector: practice => document.querySelector(".edt-reltools") ? ".edt-reltools" : `#graph-canvas [data-id="${practice.node}"]`, title: "Connect your node", body: "A connection says that one thing is a prerequisite of another. Select your new node on the map to open its details. Under “add relation”, choose “enables → failure mode”, pick a harmful action your affordance could make possible, and select add. If you pick an action that already has a route, yours becomes an alternative to it.", action: "Connect your node to a failure mode.", required: true, stay: true, done: practice => practice.connected },
    { chapter: "map", target: "map-export", title: "Keep or share your edits", body: "Export map file saves your copy as a file you can keep, or send to someone who can load it with Import map file. Reset to original map discards your edits. A case study shared from an edited map includes the nodes it uses. Finishing or exiting this tutorial removes the practice node and puts your map back the way it was." },
];
/** Shown instead of the first editor step to someone who is already editing. */
const ALREADY_EDITING: Partial<Step> = { action: undefined, required: false, done: undefined };
interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}
const NO_PRACTICE: Practice = { node: null, connected: false };
const selectorOf = (step: Step, practice: Practice) => (typeof step.selector === "function" ? step.selector(practice) : step.selector) ?? `[data-walkthrough="${step.target}"]`;
const onScreen = (el: Element) => { const rect = el.getBoundingClientRect(); return rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight; };
/** What sits over the middle of an element, other than this walkthrough. */
function covering(el: Element): Element | null {
    if (!document.elementsFromPoint)
        return null;
    const rect = el.getBoundingClientRect();
    const x = Math.max(1, Math.min(rect.left + rect.width / 2, window.innerWidth - 1)), y = Math.max(1, Math.min(rect.top + rect.height / 2, window.innerHeight - 1));
    const hit = document.elementsFromPoint(x, y).find(element => !element.closest(".walkthrough-layer"));
    return hit && !el.contains(hit) && !hit.contains(el) ? hit : null;
}
const obstructed = (el: Element) => !!covering(el);
/** The whole of whatever `hit` belongs to that does not also hold `el`: a panel, menu or bar. */
function coverOf(hit: Element, el: Element): Element {
    let cover = hit;
    while (cover.parentElement && !cover.parentElement.contains(el))
        cover = cover.parentElement;
    return cover;
}
const EDGE_INSET = 32;
/** Below this width the guide spans the window. */
const PHONE_W = 680;
/** Where to point when an element is out of sight: the edge it has to come out from behind. */
function revealTip(el: Element): { x: number; y: number } | null {
    const viewport = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const rect = el.getBoundingClientRect();
    const middle = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    // Has it been scrolled or dragged out of the area that shows it, or of the window?
    let area = viewport as { left: number; top: number; width: number; height: number };
    let scrolls = false;
    const outside = (box: typeof area) => middle.x < box.left || middle.x > box.left + box.width || middle.y < box.top || middle.y > box.top + box.height;
    for (let at = el.parentElement; at && at !== document.body && at !== document.documentElement; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (at.tagName.toLowerCase() !== "svg" && !/auto|scroll|hidden|clip/.test(`${style.overflowX} ${style.overflowY}`))
            continue;
        scrolls ||= !el.closest("svg") && /auto|scroll/.test(style.overflowY) && at.scrollHeight > at.clientHeight;
        if (outside(at.getBoundingClientRect())) {
            area = at.getBoundingClientRect();
            break;
        }
    }
    const map = el.closest("svg");
    if (!outside(area) && !outside(viewport)) {
        const hit = covering(el);
        if (!hit)
            return null;
        if (!map)
            return uncoverPoint(middle, coverOf(hit, el).getBoundingClientRect(), viewport, scrolls ? "y" : undefined);
        // The map is moved under what lies over it, so point from within the part of it that shows.
        area = map.getBoundingClientRect();
    }
    // Out of view counts as hidden whatever is, or is not, at the spot where it left.
    // Cut away whatever is laid over that edge, such as the filter bar or details panel over the map.
    for (let tries = 0; ; tries++) {
        // Stop inside the area, so the arrow is not mistaken for pointing at whatever borders it.
        const inset = area === viewport ? 0 : Math.min(EDGE_INSET, area.width / 4, area.height / 4);
        const edge = clampToBox(middle, { left: area.left + inset, top: area.top + inset, width: area.width - 2 * inset, height: area.height - 2 * inset }, viewport);
        const over = document.elementsFromPoint?.(edge.x, edge.y).find(element => !element.closest(".walkthrough-layer"));
        if (tries === 3 || !over || over.contains(el) || el.contains(over) || map && over.closest("svg") === map)
            return edge;
        const rest = trimBox(area, coverOf(over, el).getBoundingClientRect());
        if (!rest)
            return edge;
        area = rest;
    }
}
const FILTERS_TOGGLE = '[data-walkthrough="map-filters"]';
const filtersClosed = (step: Step) => !!step.inFilters && document.querySelector(FILTERS_TOGGLE)?.getAttribute("aria-expanded") === "false";
/** The elements matching `selector` that are drawn, on screen or not. */
function shown(selector: string): Element[] {
    return [...document.querySelectorAll(selector)].filter(el => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden]");
    });
}
function anchorsFor(step: Step, practice: Practice): Element[] {
    const found = shown(filtersClosed(step) ? FILTERS_TOGGLE : selectorOf(step, practice));
    // An outcome the map has faded out cannot be reached from the chosen affordance.
    const reachable = step.target === "map-story-end" ? found.filter(el => !el.classList.contains("cold")) : [];
    return reachable.length ? reachable : found;
}
/** `current` is the element already highlighted: it is kept until another can be used and it cannot. */
function anchorFor(step: Step, practice: Practice, page = 0, current: Element | null = null): Element | null {
    const candidates = anchorsFor(step, practice);
    if (step.paged)
        return candidates.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)[Math.min(page, candidates.length - 1)] ?? null;
    const visible = candidates.filter(onScreen);
    // Point at the largest group, which has the most to show once expanded.
    if (step.target === "map-expand-group")
        visible.sort((a, b) => Number(b.getAttribute("data-walkthrough-size")) - Number(a.getAttribute("data-walkthrough-size")));
    const pool = visible.length ? visible : candidates;
    if (step.target === "map-canvas")
        return pool[0] ?? null;
    const usable = (el: Element) => onScreen(el) && !obstructed(el);
    const kept = current && candidates.includes(current) ? current : null;
    if (kept && usable(kept))
        return kept;
    // With nothing usable, stay put: moving to another hidden control would swing the arrow around the page.
    return pool.find(usable) ?? kept ?? pool[0] ?? null;
}
const within = (node: Node | null | undefined, selector: string) => !!(node instanceof Element ? node : node?.parentElement)?.closest(selector);
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, Math.max(low, high)));
export function Walkthrough(props: WalkthroughProps) {
    return props.open ? <ActiveWalkthrough {...props}/> : null;
}
function ActiveWalkthrough({ tour, onExit, onOpenMap, capture, restore, alreadyEditing = false, practice, onClearMap, onMakeRoom }: WalkthroughProps) {
    const [steps] = useState(() => tour === "editor"
        ? EDITOR_STEPS.map((item, i) => i === 0 && alreadyEditing ? { ...item, ...ALREADY_EDITING } : item)
        : BASE_STEPS.filter(item => (item.chapter === "map") === (tour === "map")));
    const progress = useRef(practice);
    progress.current = practice;
    const made = () => progress.current?.() ?? NO_PRACTICE;
    const [started, setStarted] = useState(false);
    const [index, setIndex] = useState(0);
    const [page, setPage] = useState(0);
    const [pages, setPages] = useState<{ count: number; layer: string; label: string } | null>(null);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    const [acted, setActed] = useState(false);
    const [complete, setComplete] = useState(false);
    const [dim, setDim] = useState(true);
    const [box, setBox] = useState<Box | null>(null);
    const [blocked, setBlocked] = useState(false);
    const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
    const [closedFilters, setClosedFilters] = useState(false);
    // The part of the walkthrough whose screen has been opened; nothing is measured until it matches the step.
    const [opened, setOpened] = useState<Step["chapter"] | null>(null);
    const [scrollable, setScrollable] = useState(false);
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
    const loading = started && opened !== step.chapter;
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
        if (!started)
            return;
        if (step.chapter === "case") {
            setOpened("case");
            return;
        }
        let live = true;
        setError("");
        Promise.resolve().then(() => callbacks.current.onOpenMap(step.chapter as "entry" | "map"))
            .catch(() => { if (live)
            setError("This part of the walkthrough could not be opened. Retry, continue to the next part, or exit."); })
            .finally(() => { if (live)
            setOpened(step.chapter); });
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
        // Each step is read from its title, however far down the last one was scrolled.
        if (card.current)
            card.current.scrollTop = 0;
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
        const doneAtArrival = !!step.done?.(made());
        // Waits for the panel and toolbar to have closed, so the map has its final size.
        let revealAt = step.reveal && window.innerWidth < PHONE_W ? Date.now() + 200 : Infinity;
        const measure = () => {
            const target = anchorFor(step, made(), page, highlighted);
            if (highlighted !== target) {
                highlighted?.classList.remove("walkthrough-target");
                target?.classList.add("walkthrough-target");
                highlighted = target;
                if (target && step.target !== "map-canvas")
                    target.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
            }
            if (target && Date.now() >= revealAt) {
                revealAt = Infinity;
                // Low on the screen, where the guide, which moves to the top, leaves it clear.
                target.dispatchEvent(new CustomEvent("map-reveal", { bubbles: true, detail: { x: window.innerWidth / 2, y: window.innerHeight * .75 } }));
            }
            if (target && arrival.current.index === index && !arrival.current.recorded) {
                arrival.current.recorded = true;
                snapshots.current[index] = callbacks.current.capture?.();
            }
            if (step.paged) {
                const count = anchorsFor(step, made()).length;
                const layer = target?.getAttribute("data-layer") ?? "";
                const label = target?.textContent?.trim() ?? "";
                setPages(old => old?.count === count && old.layer === layer && old.label === label ? old : { count, layer, label });
            }
            const rect = target?.getBoundingClientRect();
            const next = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
            setBox(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
            // The map canvas fills the screen, so the guide or a menu over part of it does not get in the way.
            const hidden = target && step.target !== "map-canvas" ? revealTip(target) : null;
            setBlocked(!!hidden);
            setClosedFilters(filtersClosed(step));
            setTip(old => JSON.stringify(old) === JSON.stringify(hidden) ? old : hidden);
            setScrollable(!!card.current && card.current.scrollHeight > card.current.clientHeight);
            setViewport(old => old.width === window.innerWidth && old.height === window.innerHeight ? old : { width: window.innerWidth, height: window.innerHeight });
            const height = card.current?.getBoundingClientRect().height;
            if (height)
                setCardHeight(height);
            // A step with a `done` check is complete when the page shows its result, however the reader got there,
            // but not merely because the page already showed it on arrival.
            const complete = step.done ? step.done(made()) && (!doneAtArrival || pendingAction) : pendingAction;
            setComplete(complete);
            if (complete && step.required && !step.stay && steps[index + 1] && anchorFor(steps[index + 1]!, made()))
                advance(index + 1);
        };
        const action = (event: Event) => {
            if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ")
                return;
            const selector = selectorOf(step, made());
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
    /** Moves to a later step, first tidying away whatever would get in its way. */
    const advance = (to: number) => {
        // Cleared before the new step records its starting state, which Back and Restart step return to.
        if (steps[to]?.target === "map-story-start")
            onClearMap?.();
        if (steps[to]?.chapter === "map")
            onMakeRoom?.(!!steps[to]!.inFilters);
        setIndex(to);
    };
    const mobile = viewport.width < PHONE_W;
    const touch = window.matchMedia?.("(pointer: coarse)")?.matches ? step.touch : undefined;
    const width = Math.min(380, viewport.width - 24);
    // A hidden control is pointed at from where it will come into view, so the guide is placed around that spot.
    const aim = blocked && tip ? { left: tip.x, top: tip.y, width: 0, height: 0 } : box;
    // Further from a bare point than from a control, to leave the arrow some length.
    const apart = blocked ? 72 : 24;
    const autoLeft = !started ? (viewport.width - width) / 2 : mobile ? 12 : aim && aim.left > width + apart + 12 ? aim.left - width - apart : clamp((aim?.left ?? 0) + (aim?.width ?? 0) + apart, 12, viewport.width - width - 12);
    const mobileTop = aim && aim.height < viewport.height * .6 && aim.top + aim.height / 2 > viewport.height / 2 ? 12 : Math.max(12, viewport.height - cardHeight - 12);
    const autoTop = !started ? clamp((viewport.height - cardHeight) / 2, 12, viewport.height - cardHeight - 12) : mobile ? mobileTop : clamp(aim?.top ?? 80, 12, viewport.height - cardHeight - 12);
    const left = moved ? clamp(moved.left, 0, viewport.width - width) : autoLeft;
    const top = moved ? clamp(moved.top, 0, viewport.height - 48) : autoTop;
    const targetX = aim ? clamp(aim.left + aim.width / 2, 8, viewport.width - 8) : 0;
    const targetY = aim ? clamp(aim.top + aim.height / 2, 8, viewport.height - 8) : 0;
    const covered = step.target !== "map-canvas" && targetX >= left && targetX <= left + width && targetY >= top && targetY <= top + cardHeight;
    const arrow = aim && guideArrow({ left, top, width, height: cardHeight }, aim, blocked ? 0 : 6);
    const chapterSteps = steps.filter(item => item.chapter === step.chapter);
    const chapterIndex = chapterSteps.indexOf(step) + 1;
    const ring = box && { x: box.left - 5, y: box.top - 5, width: box.width + 10, height: box.height + 10 };
    // Steps that ask something of the reader look different from steps that only explain.
    const turn = !started ? null : step.required ? "Your turn" : step.action ? "Try it" : null;
    const finished = step.done ? complete : acted;
    return <div class={`walkthrough-layer${turn && !finished ? " acting" : ""}`} data-testid="walkthrough">
    <svg class="walkthrough-guide" width={viewport.width} height={viewport.height} aria-hidden="true">
      <defs><marker id="walkthrough-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>
      {dim && !blocked && !(started && step.unshaded) && <path class="walkthrough-shade" fill-rule="evenodd" d={`M0 0H${viewport.width}V${viewport.height}H0Z${box ? ` M${Math.max(0, box.left - 6)} ${Math.max(0, box.top - 6)}H${Math.min(viewport.width, box.left + box.width + 6)}V${Math.min(viewport.height, box.top + box.height + 6)}H${Math.max(0, box.left - 6)}Z` : ""}`}/>}
      {started && ring && !blocked && step.target !== "map-canvas" && <rect class="walkthrough-ring" {...ring} rx={8}/>}
      {started && arrow && !covered && <line class="walkthrough-arrow" {...arrow} marker-end="url(#walkthrough-arrow)"/>}
    </svg>
    <div class={`walkthrough-card${scrollable ? " scrollable" : ""}`} ref={card} style={{ left, top, width }} role="dialog" aria-modal="false" aria-labelledby="walkthrough-title" tabIndex={-1} onPointerDown={event => {
            event.stopPropagation();
            // Anywhere that is not a control drags the guide; a press on its scrollbar scrolls it instead.
            if (event.button !== 0 || (event.target as Element).closest("button, input, label, a"))
                return;
            if (scrollable && event.target === card.current && event.offsetX >= card.current!.clientWidth)
                return;
            const rect = card.current!.getBoundingClientRect();
            dragging.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, id: event.pointerId };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            event.preventDefault();
        }} onPointerMove={event => { const drag = dragging.current; if (drag?.id === event.pointerId)
            setMoved({ left: event.clientX - drag.dx, top: event.clientY - drag.dy }); }} onPointerUp={() => { dragging.current = null; }} onPointerCancel={() => { dragging.current = null; }}>
      <div class="walkthrough-heading">
        <span><span class="walkthrough-grip" aria-hidden="true" title="Drag to move this guide">⠿</span> {started ? `${tour === "editor" ? "Editor" : step.chapter === "entry" ? "Getting started" : step.chapter === "case" ? "Case study" : "Map"} · ${chapterIndex} of ${chapterSteps.length}` : "Welcome"}</span>
        <button class="walkthrough-exit" onClick={() => document.querySelector<HTMLButtonElement>('[data-walkthrough="theme-toggle"]')?.click()} aria-label="Change color theme">Light / dark</button><button class="walkthrough-exit" onClick={() => exit(false)} aria-label="Exit walkthrough">Exit</button>
      </div>
      <h2 id="walkthrough-title">{started ? step.title : "About this tutorial"}</h2>
      <p>{started ? touch?.body ?? step.body : `This tutorial shows how to ${tour === "map" ? "interact with the threat map" : tour === "editor" ? "edit your own copy of the map" : "follow and share a case study"}. Some steps will require you to interact with the page before you continue.`}</p>
      {started && step.paged && pages && pages.count > 0 && <div class="walkthrough-pager">
        <p><strong>{pages.label}</strong> · column {Math.min(page, pages.count - 1) + 1} of {pages.count}{COLUMN_TEXT[pages.layer] ? <><br/>{COLUMN_TEXT[pages.layer]}</> : null}</p>
        <div class="walkthrough-pager-buttons">
          <button disabled={page === 0} onClick={() => setPage(n => n - 1)}>‹ Previous column</button>
          <button disabled={page >= pages.count - 1} onClick={() => setPage(n => n + 1)}>Next column ›</button>
        </div>
      </div>}
      {started && <div class="walkthrough-status" aria-live="polite">
        {loading ? <p>Preparing the map…</p> : error ? <p>{error} <button onClick={() => setRetry(n => n + 1)}>Retry</button></p> : <>
          {turn && <p>{finished ? "Done. Continue when you are ready." : <><strong class="walkthrough-turn">{turn}</strong> {touch?.action ?? step.action}</>}</p>}
          {closedFilters && <p>The filter toolbar is closed. Select Show filters to open it again.</p>}
          {!box && <p>The highlighted control is not on screen. It may still be loading, or the page may have changed. Restart step puts the page back the way this step expects.</p>}
          {box && blocked && <p>The highlighted control is covered or out of view. Scroll or move the page elements to make it visible again, or select “Restart step”.</p>}
          {box && !blocked && covered && <p>The highlighted control is behind this guide. Drag the guide to move it.</p>}
        </>}
      </div>}
      <div class="walkthrough-options">
        <label class="walkthrough-dimming"><input type="checkbox" checked={dim} onChange={e => setDim(e.currentTarget.checked)}/> Dim the background</label>
        {started && <button class="walkthrough-restart" disabled={loading} onClick={() => rewind(index)} title="Put the page back the way it was when this step began">Restart step</button>}
      </div>
      <div class="walkthrough-buttons">
        {started ? <><button disabled={index === 0 || loading} onClick={() => rewind(index - 1)}>Back</button><button disabled={loading || (!!step.required && !(step.stay && complete))} onClick={() => index === steps.length - 1 ? exit(true) : advance(index + 1)}>{index === steps.length - 1 ? "Finish" : "Next"}</button></> : <button onClick={() => { dismissWalkthroughInvitation(); setStarted(true); }}>Start tutorial</button>}
      </div>
    </div>
  </div>;
}
