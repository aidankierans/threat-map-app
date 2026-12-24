import { afterEach, expect, it } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localPath } from './local-data.js';
const roots: string[] = [];
const temporary = () => { const path = mkdtempSync(join(tmpdir(), 'threat-map-local-')); roots.push(path); return path; };
afterEach(() => { for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true }); });
it('refuses to write outside the project, directly or through a link', () => {
    const root = temporary(), other = temporary();
    mkdirSync(join(root, 'content'));
    // Windows needs no special permission for a junction, unlike a symbolic link. Other systems ignore the type.
    symlinkSync(other, join(root, 'content', 'linked'), 'junction');
    expect(() => localPath(root, '../escape')).toThrow();
    expect(() => localPath(root, 'content/linked/escape.md')).toThrow();
});
