/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { App } from './App.js';
import { configureHosting, hosting, resetHosting } from './hosting.js';
import { WALKTHROUGH_STORAGE_KEY } from './walkthrough-state.js';
let root: HTMLDivElement;
beforeEach(() => {
    resetHosting();
    configureHosting({ ...hosting(), capabilities: { ...hosting().capabilities, localMap: true } });
    window.location.hash = '';
    localStorage.clear();
    localStorage.setItem(WALKTHROUGH_STORAGE_KEY, JSON.stringify({ dismissed: true, completed: false }));
    // jsdom has no layout; the tutorial only points at controls that have a box.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 20, top: 60, width: 80, height: 44, right: 100, bottom: 104, x: 20, y: 60, toJSON() { } }));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        for (const file of ['case-data.json', 'prose.json', 'map-source.json'])
            if (String(url).endsWith(`data/${file}`))
                return Response.json(JSON.parse(readFileSync(`public/data/${file}`, 'utf8')));
        return new Response(null, { status: 404 });
    }));
});
afterEach(() => { act(() => render(null, root)); root.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); resetHosting(); });
const card = () => root.querySelector('.walkthrough-card')!;
const title = () => card().querySelector('h2')!.textContent;
const cardButton = (label: string) => [...card().querySelectorAll('button')].find(b => b.textContent === label)!;
const target = (name: string) => root.querySelector<HTMLElement>(`[data-walkthrough="${name}"]`)!;
const click = async (element: Element) => act(async () => { element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
const enter = async (element: Element) => act(async () => { element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
/** Waits for the step and for its control to be highlighted, which is when the tutorial starts listening for it. */
async function reach(heading: string) {
    await vi.waitFor(() => {
        expect(title()).toBe(heading);
        expect(card().textContent).not.toContain('Preparing the map');
        expect(root.querySelector('.walkthrough-target')).toBeTruthy();
    }, { timeout: 4000 });
}
/** Starts a tutorial from the splash, as a first-time visitor does. */
async function begin(choice: string) {
    localStorage.clear();
    root = document.createElement('div');
    document.body.append(root);
    await act(async () => render(<App/>, root));
    await click([...root.querySelectorAll('.welcome-choices button')].find(b => b.querySelector('strong')!.textContent === choice)!);
    await vi.waitFor(() => expect(root.querySelector('.walkthrough-card')).toBeTruthy());
    await click(cardButton('Start tutorial'));
}
it('undoes each step of the case study tutorial when going back', async () => {
    await begin('Case study tutorial');
    await reach('Open the case-study menu');
    const menu = () => root.querySelector<HTMLDetailsElement>('details.case-menu');
    await click(target('case-menu'));
    await reach('Choose the introductory example');
    expect(menu()?.open).toBe(true);
    // Back closes the menu again, so opening it is still the next action.
    await click(cardButton('Back'));
    await reach('Open the case-study menu');
    await vi.waitFor(() => expect(menu()?.open).toBe(false));
    await click(target('case-menu'));
    await reach('Choose the introductory example');
    await vi.waitFor(() => expect(target('case-example-collective-intrusion')).toBeTruthy());
    await click(target('case-example-collective-intrusion'));
    await reach('What a case study is');
    // Back leaves the case for the map with the menu open, where the example can be chosen again.
    await click(cardButton('Back'));
    await reach('Choose the introductory example');
    await vi.waitFor(() => expect(root.querySelector('.case-workspace')).toBeNull());
    await vi.waitFor(() => expect(menu()?.open).toBe(true));
    await click(target('case-example-collective-intrusion'));
    await reach('What a case study is');
    await click(cardButton('Next'));
    await reach('Move through the steps');
    const stepLabel = () => root.querySelector('[aria-live="polite"]')?.textContent;
    const first = stepLabel();
    await click(target('case-next'));
    await vi.waitFor(() => expect(stepLabel()).not.toBe(first));
    await click(cardButton('Next'));
    await reach('Find the current step on the map');
    // Back returns to the step of the case that was showing when the tutorial reached it.
    await click(cardButton('Back'));
    await reach('Move through the steps');
    await vi.waitFor(() => expect(stepLabel()).toBe(first));
    await click(cardButton('Next'));
    await reach('Find the current step on the map');
    await click(target('case-focus'));
    await reach('Inspect a node on the canvas');
    expect(target('case-focus').getAttribute('aria-pressed')).toBe('true');
    // Back undoes Focus current step, so the required action is available again.
    await click(cardButton('Back'));
    await reach('Find the current step on the map');
    await vi.waitFor(() => expect(target('case-focus').getAttribute('aria-pressed')).toBe('false'));
    await click(target('case-focus'));
    await reach('Inspect a node on the canvas');
    await enter(target('case-node'));
    await reach('Read the details, then return');
    await click(cardButton('Back'));
    await reach('Inspect a node on the canvas');
    await vi.waitFor(() => expect(root.querySelector('.case-node-details')).toBeNull());
    await vi.waitFor(() => expect(target('case-focus').getAttribute('aria-pressed')).toBe('true'));
    await enter(target('case-node'));
    await reach('Read the details, then return');
    await click(target('case-back'));
    await reach('Share this case study');
    await click(cardButton('Finish'));
    await vi.waitFor(() => expect(root.querySelector('.walkthrough-card')).toBeNull());
}, 30000);
it('keeps the map tutorial on the map, even when started from a case study', async () => {
    await begin('Case study tutorial');
    await reach('Open the case-study menu');
    await click(target('case-menu'));
    await reach('Choose the introductory example');
    await click(target('case-example-collective-intrusion'));
    await reach('What a case study is');
    await click(cardButton('Exit'));
    await vi.waitFor(() => expect(root.querySelector('.walkthrough-card')).toBeNull());
    window.localStorage.clear();
    await act(async () => render(null, root));
    await begin('Threat map tutorial');
    await reach('Move around the map');
    await click(cardButton('Next'));
    await reach('Make the map fit your screen');
    await click(cardButton('Next'));
    await reach('Read the columns from left to right');
    // Going back to the first map step stays on the map, not the case study that preceded it.
    await click(cardButton('Back'));
    await reach('Make the map fit your screen');
    await click(cardButton('Back'));
    await reach('Move around the map');
    expect(root.querySelector('.case-workspace')).toBeNull();
    for (const heading of ['Make the map fit your screen', 'Read the columns from left to right'])
        await click(cardButton('Next')).then(() => reach(heading));
    // The column pager moves the highlight from one column header to the next.
    const pager = () => card().querySelector('.walkthrough-pager')?.textContent ?? '';
    await vi.waitFor(() => expect(pager()).toContain('column 1 of'));
    const highlighted = () => root.querySelector('.walkthrough-target')?.getAttribute('data-layer');
    const firstColumn = highlighted();
    await click(cardButton('Next column ›'));
    await vi.waitFor(() => expect(pager()).toContain('column 2 of'));
    await vi.waitFor(() => expect(highlighted()).not.toBe(firstColumn));
    await click(cardButton('Next'));
    await reach('Expand a group');
    const expandable = () => root.querySelectorAll('[data-walkthrough="map-expand-group"]').length;
    await vi.waitFor(() => expect(expandable()).toBeGreaterThan(0));
    const collapsed = expandable();
    await click(target('map-expand-group'));
    await reach('Read a node and its connections');
    await vi.waitFor(() => expect(expandable()).toBe(collapsed - 1));
    // Back collapses the group again, so its expand control returns.
    await click(cardButton('Back'));
    await reach('Expand a group');
    await vi.waitFor(() => expect(expandable()).toBe(collapsed));
    await click(target('map-expand-group'));
    await reach('Read a node and its connections');
    await click(cardButton('Next'));
    await reach('Find tools for narrowing the map');
    await click(target('map-filters'));
    await reach('Find a topic');
    await click(cardButton('Back'));
    await reach('Find tools for narrowing the map');
    await vi.waitFor(() => expect(target('map-filters').getAttribute('aria-expanded')).toBe('false'));
    await click(target('map-filters'));
    await reach('Find a topic');
    // A group's name finds the group, even while it is collapsed.
    await act(async () => { const search = target('map-search') as HTMLInputElement; search.value = 'actions'; search.dispatchEvent(new Event('input', { bubbles: true })); });
    await vi.waitFor(() => expect(root.querySelector('#graph-canvas .node.fold.hit')).toBeTruthy());
    // The rest of the page stays usable, and Restart step puts back what this step expects.
    await click(target('map-filters'));
    await vi.waitFor(() => expect(target('map-filters').getAttribute('aria-expanded')).toBe('false'));
    await click(cardButton('Restart step'));
    await reach('Find a topic');
    await vi.waitFor(() => expect(target('map-filters').getAttribute('aria-expanded')).toBe('true'));
    await click(cardButton('Next'));
    await reach('Choose where a path starts');
    // The search from the step before is cleared, so it does not dim the boxes to choose from.
    await vi.waitFor(() => expect(root.querySelector('#graph-canvas .node.hit')).toBeNull());
    expect(root.querySelector<HTMLInputElement>('[data-walkthrough="map-search"]')!.value).toBe('');
    // SVG attribute names are case-sensitive; anything but `tabindex` leaves a box unreachable by keyboard.
    for (const box of root.querySelectorAll('#graph-canvas .node'))
        expect(box.getAttributeNames()).toContain('tabindex');
    const inLayer = (layer: string) => root.querySelector(`#graph-canvas [data-walkthrough-layer="${layer}"]`)!;
    await enter(inLayer('affordance'));
    await reach('Add an outcome');
    await act(async () => { inLayer('event').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })); });
    await reach('Trace the path');
    expect(cardButton('Next').disabled).toBe(true);
    // With the toolbar closed, the tutorial points at the button that opens it again.
    await click(target('map-filters'));
    await vi.waitFor(() => expect(target('map-filters').classList.contains('walkthrough-target')).toBe(true));
    expect(card().textContent).toContain('The filter toolbar is closed');
    await click(target('map-filters'));
    await vi.waitFor(() => expect(target('map-story')?.classList.contains('walkthrough-target')).toBe(true));
    await click(target('map-story'));
    await vi.waitFor(() => expect(cardButton('Next').disabled).toBe(false));
    await click(cardButton('Next'));
    await reach('Link to your view');
    await click(cardButton('Finish'));
    await vi.waitFor(() => expect(root.querySelector('.walkthrough-card')).toBeNull());
}, 30000);
it('has the reader add and connect a node in the editor tutorial, then removes it', async () => {
    root = document.createElement('div');
    document.body.append(root);
    await act(async () => render(<App/>, root));
    const start = [...root.querySelectorAll('.header-menu button')].find(b => b.textContent === 'Editor tutorial')!;
    await click(start);
    await vi.waitFor(() => expect(root.querySelector('.walkthrough-card')).toBeTruthy());
    await click(cardButton('Start tutorial'));
    await reach('Edit your own copy of the map');
    expect(card().textContent).toContain('Your turn');
    await click(target('map-edit'));
    await reach('Add a node');
    await click(target('map-add-node'));
    const form = () => root.querySelector<HTMLFormElement>('.local-dataset-panel form')!;
    await vi.waitFor(() => expect(form().querySelector('button[type="submit"]')!.hasAttribute('disabled')).toBe(false));
    const set = async (element: HTMLInputElement | HTMLSelectElement, value: string, type: string) => act(async () => { element.value = value; element.dispatchEvent(new Event(type, { bubbles: true })); });
    await set(form().querySelector('select')!, 'affordance', 'change');
    await set(form().querySelector('input')!, 'Practice access', 'input');
    await click(form().querySelector('input[type="checkbox"]')!);
    const submit = async () => act(async () => { form().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await submit();
    await reach('Connect your node');
    const node = () => root.querySelector<HTMLElement>('#graph-canvas [data-id="AF-practice-access"]');
    await vi.waitFor(() => expect(node()).toBeTruthy());
    expect(cardButton('Next').disabled).toBe(true);
    // Back removes the node again.
    await click(cardButton('Back'));
    await reach('Add a node');
    await vi.waitFor(() => expect(node()).toBeNull());
    await click(target('map-add-node'));
    await vi.waitFor(() => expect(form().querySelector('button[type="submit"]')!.hasAttribute('disabled')).toBe(false));
    await set(form().querySelector('select')!, 'affordance', 'change');
    await set(form().querySelector('input')!, 'Practice access', 'input');
    await click(form().querySelector('input[type="checkbox"]')!);
    await submit();
    await reach('Connect your node');
    await vi.waitFor(() => expect(node()).toBeTruthy());
    await enter(node()!);
    const tools = () => [...root.querySelectorAll<HTMLSelectElement>('.edt-reltools select')];
    await vi.waitFor(() => expect(tools().length).toBeGreaterThan(1));
    await set(tools()[0]!, 'to-failure-mode', 'change');
    await set(tools()[1]!, 'FM-seizechannel', 'change');
    await click([...root.querySelectorAll('.edt-reltools button')].find(b => b.textContent === 'add')!);
    await vi.waitFor(() => expect(cardButton('Next').disabled).toBe(false));
    await click(cardButton('Next'));
    await reach('Keep or share your edits');
    await click(cardButton('Finish'));
    await vi.waitFor(() => expect(root.querySelector('.walkthrough-card')).toBeNull());
    await vi.waitFor(() => expect(node()).toBeNull());
    expect(localStorage.getItem('threat-map:local-map:v1')).toBeNull();
    expect(target('map-edit').textContent).toBe('Edit map');
}, 30000);
