import { mkdirSync, mkdtempSync, rmSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";
/**
 * Whether the system reports changes to files under `root`. Some drives never do, such as Windows
 * drives opened from WSL and many network shares, and a watcher that waits for events there sees nothing.
 */
export async function reportsFileChanges(root: string, timeout = 1000): Promise<boolean> {
    let dir: string | undefined;
    try {
        const parent = join(root, ".editor-drafts");
        mkdirSync(parent, { recursive: true });
        const probe = dir = mkdtempSync(join(parent, "watch-probe-"));
        return await new Promise<boolean>((resolve, reject) => {
            const finish = (settle: () => void) => { clearInterval(writes); clearTimeout(limit); watcher.close(); settle(); };
            const watcher = watch(probe, () => finish(() => resolve(true)));
            watcher.on("error", error => finish(() => reject(error)));
            // Written more than once, in case the watcher is not ready for the first.
            let n = 0;
            const writes = setInterval(() => { try { writeFileSync(join(probe, "probe"), String(n++)); } catch (error) { finish(() => reject(error)); } }, 50);
            const limit = setTimeout(() => finish(() => resolve(false)), timeout);
        });
    }
    catch {
        // Could not test it, for example in a read-only checkout: keep the default watcher.
        return true;
    }
    finally {
        if (dir)
            rmSync(dir, { recursive: true, force: true });
    }
}
