import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { AnalysisDocument, ReaderState } from "./reader-state.js";
import type { CaseAction } from "./case-edit.js";
import { downloadCase, prepareCase, saveCase } from "./case-store.js";
import type { GraphIndex, ProseBundle } from '../types.js';
import { bundleCase } from './portable-map.js';
import { parseCase } from './case-codec.js';
import { draftDocument } from './case-edit.js';
import type { DevTools } from './devtools.js';
interface Props {
    localCases?:DevTools['localCases'];
    /** The map has local edits, so a shared case must carry the map data it uses. */
    embedMap?: boolean;
    index?: GraphIndex;
    prose?: ProseBundle | null;
    reader: ReaderState;
    dispatch: (a: CaseAction) => void;
    onSaved: (d: AnalysisDocument) => void;
}
export function CaseActions({ localCases, embedMap = false, index, prose, reader, dispatch, onSaved }: Props) {
    const [localStatus,setLocalStatus]=useState('');
    const draftWrites=useRef(Promise.resolve());
    const draftId=useRef(crypto.randomUUID());
    useEffect(()=>{
        if(!localCases)return;
        setLocalStatus('Saving a backup on this computer…');
        const snapshot=reader;
        const timer=setTimeout(()=>{
            const doc=draftDocument(snapshot);
            doc.identity={analysisId:snapshot.baseline?.identity.analysisId??draftId.current,revisionId:crypto.randomUUID()};
            if(snapshot.baseline)doc.parent=snapshot.baseline.identity;
            draftWrites.current=draftWrites.current.then(async()=>{
                try{const source=await localCases.draft(doc);if(currentReader.current===snapshot)setLocalStatus(`A backup of your work is saved on this computer in ${source}. Backups are not published.`);}
                catch(e){if(currentReader.current===snapshot)setLocalStatus(`Backup could not be saved: ${e instanceof Error?e.message:String(e)}`);}
            });
        },600);
        return ()=>clearTimeout(timer);
    },[reader.draft,localCases]);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState("");
    const currentReader = useRef(reader);
    currentReader.current = reader;
    const mounted = useRef(true);
    useEffect(() => () => { mounted.current = false; }, []);
    const prepared = useMemo(() => reader ? prepareCase(reader) : null, [reader]);
    /** The case with the map data it uses, so it can be read without this map. */
    const withMapData = () => {
        if (!prepared || !index || !prose)
            throw Error("Wait for the map descriptions to finish loading.");
        return parseCase(bundleCase(prepared, index, prose));
    };
    /** A local map edit is invisible to other people's copies, so a plain file or link must carry it. */
    const shareable = () => embedMap ? withMapData() : prepared!;
    const attempt = async (work: () => unknown) => {
        if (!prepared || exporting)
            return;
        setExporting(true);
        setError("");
        try {
            await work();
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
        finally {
            if (mounted.current)
                setExporting(false);
        }
    };
    const exportHtml = async () => {
        const doc = withMapData();
        const { exportInteractiveHtml, downloadPublication } = await import('./case-publication.js');
        downloadPublication(exportInteractiveHtml(doc), doc.content.title, 'html', 'text/html;charset=utf-8');
    };
    const exportPdf = async () => {
        const doc = withMapData();
        const { createCasePdf } = await import('./case-pdf.js');
        const pdf = await createCasePdf(doc);
        pdf.save(`${doc.content.title.replace(/[^a-z0-9]+/gi,'-').toLowerCase() || 'case-study'}.pdf`);
    };
    const save = async (separate = false, checkpoint?: AnalysisDocument) => {
        if (!reader)
            return null;
        try {
            if(localCases){
                const document=checkpoint??prepareCase(reader,separate);
                const source=await localCases.save(document);
                try{saveCase(reader,separate,document);}catch{/* The durable dataset file is authoritative. */}
                if(currentReader.current===reader){
                    dispatch({type:'open',state:{...reader,baseline:document,savePolicy:'continue'}});
                    onSaved(document);
                }
                setError(`Saved to ${source}. It will be on the website after the site is next built and published.`);
                return document;
            }
            const result = saveCase(reader, separate, checkpoint);
            dispatch({ type: "open", state: result.state });
            if (result.state !== reader)
                onSaved(result.document);
            setError(result.state === reader ? "Nothing has changed since the last saved revision." : "Saved in this browser. You can reopen it from “Case studies”.");
            return result.document;
        }
        catch(e) {
            setError(localCases?`Not saved to case-studies/: ${e instanceof Error?e.message:String(e)}`:"Not saved in this browser. Use “Share this case study” to save a file.");
            return null;
        }
    };
    return <div class="case-document-actions">
    <div class="case-actions">
      <button onClick={() => save()}>Save revision</button>
      <button onClick={() => save(true)}>Save as separate case study</button>
    </div>
    <details class="case-share-menu" onKeyDown={e => {
            if (e.key === "Escape") {
                e.stopPropagation();
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
            }
        }}>
      <summary data-walkthrough="case-share">Share this case study <span aria-hidden="true">▾</span></summary>
      <div class="case-share-options">
        <ul>
          <li><button disabled={exporting} onClick={() => void attempt(() => downloadCase(shareable()))}>Case file (JSON)</button>
            <p>{embedMap ? "The case, including its notes and sources, plus the parts of your edited map that it uses." : "The case, including its notes and sources."} Others open it with “Import case study”.</p></li>
          {!embedMap && <li><button disabled={exporting} onClick={() => void attempt(() => downloadCase(withMapData()))}>Case file with map data (JSON)</button>
            <p>The case plus the parts of the map it uses, so it also opens in a copy of this tool with a different map.</p></li>}
          <li><button disabled={exporting} onClick={() => void attempt(exportHtml)}>Web page (HTML)</button>
            <p>One file that opens in any browser, with the case, its notes and the map data it uses.</p></li>
          <li><button disabled={exporting} onClick={() => void attempt(exportPdf)}>PDF</button>
            <p>A document with an overview, the steps, your notes, node descriptions and sources.</p></li>
        </ul>
        <p>Check your notes for private material before sending a file. Files are made in your browser and nothing is uploaded. <a href="#/page/data-retention">Data retention policy</a></p>
      </div>
    </details>
    {error && <p role="status">{error}</p>}
    {localCases&&<p role="status">Local editor only (website visitors don’t see this message). {localStatus} “Save revision” writes a file to case-studies/, which is included the next time the site is built and published. Each file there is listed as its own case study, so keep only the revisions you want shown.</p>}
  </div>;
}
