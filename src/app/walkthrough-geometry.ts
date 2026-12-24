export interface GuideBox {
    left: number;
    top: number;
    width: number;
    height: number;
}
interface Point {
    x: number;
    y: number;
}
/** The point of `box`, within `viewport`, closest to a point outside it. */
export function clampToBox(point: Point, box: GuideBox, viewport: GuideBox): Point {
    const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));
    return {
        x: clamp(clamp(point.x, box.left, box.left + box.width), 2, viewport.width - 2),
        y: clamp(clamp(point.y, box.top, box.top + box.height), 2, viewport.height - 2),
    };
}
/**
 * The point on a covering box's edge that a hidden point is closest to coming out from. `axis` limits it to the
 * way the reader can move things: "y" when scrolling; either way when dragging. Edges at the window's border lead nowhere.
 */
export function uncoverPoint(hidden: Point, cover: GuideBox, viewport: GuideBox, axis?: "x" | "y"): Point {
    const right = cover.left + cover.width, bottom = cover.top + cover.height;
    const edges = [
        { x: hidden.x, y: cover.top, open: cover.top > 2, sideways: false },
        { x: hidden.x, y: bottom, open: bottom < viewport.height - 2, sideways: false },
        { x: cover.left, y: hidden.y, open: cover.left > 2, sideways: true },
        { x: right, y: hidden.y, open: right < viewport.width - 2, sideways: true },
    ].filter(edge => edge.open);
    const preferred = axis ? edges.filter(edge => edge.sideways === (axis === "x")) : edges;
    const pool = preferred.length ? preferred : edges;
    const distance = (p: Point) => Math.hypot(p.x - hidden.x, p.y - hidden.y);
    const nearest = pool.sort((a, b) => distance(a) - distance(b))[0];
    return clampToBox(nearest ?? hidden, cover, viewport);
}
/** The largest part of `box` on one side of `cover`, or null if the cover leaves none of it. */
export function trimBox(box: GuideBox, cover: GuideBox): GuideBox | null {
    // Copied field by field: spreading a DOMRect copies nothing.
    const { left, top, width, height } = box;
    const whole = { left, top, width, height }, right = left + width, bottom = top + height;
    const rest = [
        { ...whole, width: Math.min(right, cover.left) - left },
        { ...whole, left: Math.max(left, cover.left + cover.width), width: right - Math.max(left, cover.left + cover.width) },
        { ...whole, height: Math.min(bottom, cover.top) - top },
        { ...whole, top: Math.max(top, cover.top + cover.height), height: bottom - Math.max(top, cover.top + cover.height) },
    ].filter(part => part.width > 0 && part.height > 0);
    return rest.sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? null;
}
export function guideArrow(card: GuideBox, target: GuideBox, gap = 6) {
    const cx = card.left + card.width / 2, cy = card.top + card.height / 2;
    const tx = target.left + target.width / 2, ty = target.top + target.height / 2;
    const dx = tx - cx, dy = ty - cy, length = Math.hypot(dx, dy);
    if (!length)
        return null;
    const cardRatio = Math.min(dx ? card.width / (2 * Math.abs(dx)) : Infinity, dy ? card.height / (2 * Math.abs(dy)) : Infinity);
    const targetRatio = Math.min(dx ? (target.width / 2 + gap) / Math.abs(dx) : Infinity, dy ? (target.height / 2 + gap) / Math.abs(dy) : Infinity);
    if ((1 - cardRatio - targetRatio) * length <= 2)
        return null;
    return {
        x1: cx + dx * cardRatio, y1: cy + dy * cardRatio,
        x2: tx - dx * targetRatio,
        y2: ty - dy * targetRatio,
    };
}
