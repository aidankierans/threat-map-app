import { expect, it } from "vitest";
import { applyFrontmatterPatch, parseDocFile } from "./fileio.js";
const unix = "---\nid: AF-example\nlabel: Example\n---\n\nFirst line.\nSecond line.\n";
const windows = unix.replaceAll("\n", "\r\n");
it("reads a file with Windows line endings the same way, but detects the difference on disk", () => {
    const a = parseDocFile(unix), b = parseDocFile(windows);
    expect([b.prefix, b.body]).toEqual([a.prefix, a.body]);
    expect(b.hash).not.toBe(a.hash);
});
it("does not leave mixed line endings after an edit", () => {
    const patch = { set: { label: "Renamed" } };
    expect(applyFrontmatterPatch(windows, patch)).toBe(applyFrontmatterPatch(unix, patch));
});
