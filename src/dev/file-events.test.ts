import { afterEach, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const silent = vi.hoisted(() => ({ on: false }));
vi.mock('node:fs', async original => {
    const fs = await original<typeof import('node:fs')>();
    return { ...fs, watch: (...args: Parameters<typeof fs.watch>) => silent.on ? { on() {}, close() {} } : fs.watch(...args) };
});
const { reportsFileChanges } = await import('./file-events.js');
const root = mkdtempSync(join(tmpdir(), 'threat-map-events-'));
afterEach(() => { silent.on = false; rmSync(root, { recursive: true, force: true }); });
it('recognizes a drive that reports changes, and leaves nothing behind', async () => {
    expect(await reportsFileChanges(root)).toBe(true);
    expect(readdirSync(join(root, '.editor-drafts'))).toEqual([]);
});
it('recognizes a drive that never reports changes', async () => {
    silent.on = true;
    expect(await reportsFileChanges(root, 200)).toBe(false);
    expect(readdirSync(join(root, '.editor-drafts'))).toEqual([]);
});
it('keeps the default watcher when it cannot run the test', async () => {
    writeFileSync(root, 'not a folder');
    expect(await reportsFileChanges(root)).toBe(true);
    expect(existsSync(join(root, '.editor-drafts'))).toBe(false);
});
