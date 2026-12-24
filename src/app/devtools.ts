import type { JSX } from "preact";
import type { Edge, GraphIndex, IndexNode } from "../types.js";
import type { EditableProse } from "./ProseBody.js";
import type { AnalysisDocument } from './reader-state.js';
export interface DevTools {
    localCases?: { drafts:()=>Promise<AnalysisDocument[]>; save:(doc:AnalysisDocument)=>Promise<string>; draft:(doc:AnalysisDocument)=>Promise<string> };
    DatasetTools?: () => JSX.Element;
    setIndex?: (index: GraphIndex) => void;
    prose: EditableProse;
    RelationAdder: (props: {
        node: IndexNode;
    }) => JSX.Element;
    EdgeRemover: (props: {
        edge: Edge;
        id: string;
        documented: boolean;
    }) => JSX.Element;
    QuestionLinker: (props: {
        node: IndexNode;
    }) => JSX.Element;
}
