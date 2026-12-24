import { expect, it } from "vitest";
import { guideArrow, uncoverPoint } from "./walkthrough-geometry.js";

it.each([
  { left: 0, top: 100, width: 100, height: 40 },
  { left: 500, top: 100, width: 100, height: 40 },
  { left: 250, top: 0, width: 100, height: 40 },
  { left: 250, top: 400, width: 100, height: 40 },
])("keeps the arrowhead outside a target above, below or beside the guide: %j", target => {
  const card = { left: 200, top: 100, width: 200, height: 200 };
  const line = guideArrow(card, target)!;
  expect(line).not.toBeNull();
  const horizontalGap = Math.max(target.left - line.x2, 0, line.x2 - target.left - target.width);
  const verticalGap = Math.max(target.top - line.y2, 0, line.y2 - target.top - target.height);
  expect(Math.hypot(horizontalGap, verticalGap)).toBeGreaterThan(5);
  expect(line.x1 === card.left || line.x1 === card.left + card.width || line.y1 === card.top || line.y1 === card.top + card.height).toBe(true);
});
it("omits an arrow when the target overlaps the guide", () => {
  expect(guideArrow({ left: 0, top: 0, width: 300, height: 300 }, { left: 100, top: 100, width: 30, height: 30 })).toBeNull();
});
it("points at the edge a covered control comes out from", () => {
  const viewport = { left: 0, top: 0, width: 1000, height: 800 };
  // A panel down the right side: only its left edge leads anywhere.
  const panel = { left: 700, top: 0, width: 300, height: 800 };
  expect(uncoverPoint({ x: 750, y: 300 }, panel, viewport)).toEqual({ x: 700, y: 300 });
  // A bar over a scrolled list: scrolling moves the control down past its lower edge, even with a side edge nearer.
  const bar = { left: 100, top: 0, width: 600, height: 120 };
  expect(uncoverPoint({ x: 110, y: 40 }, bar, viewport, "y")).toEqual({ x: 110, y: 120 });
  expect(uncoverPoint({ x: 110, y: 40 }, bar, viewport)).toEqual({ x: 100, y: 40 });
});
