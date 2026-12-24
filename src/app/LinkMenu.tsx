import { useState } from "preact/hooks";
import { shareUrl, type RouteState } from "./router.js";
/** A link to the map as the reader has it now. It is all in the address, so nothing is saved anywhere. */
export function LinkMenu({ route }: { route: RouteState }) {
    const [status, setStatus] = useState("");
    const url = shareUrl(route);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setStatus("Link copied.");
        }
        catch {
            setStatus("Could not copy automatically. Select the link above and copy it.");
        }
    };
    return <details class="header-menu link-menu" onToggle={() => setStatus("")}>
      <summary class="btn" data-walkthrough="map-share">Link to this view <span aria-hidden="true">▾</span></summary>
      <div>
        <label>Link to this view<input readOnly value={url} onFocus={e => e.currentTarget.select()}/></label>
        <button class="btn" onClick={() => void copy()}>Copy to clipboard</button>
        {status && <p role="status">{status}</p>}
        <p>Anyone who opens this link sees the published map set up as you have it: your selection, filters, search and open groups. All of that is written into the link itself, so nothing is saved on the site, and anyone who has the link can read it.</p>
        <p>Edits you made to your own copy of the map are not in the link. To share those, use “Export map file”.</p>
      </div>
    </details>;
}
