import { expect, it } from "vitest";
import rawIndex from "@threat-map/data/reader-index.json";
import type { GraphIndex } from "../types.js";
import { buildGraph } from "./selectors.js";
import { tracePaths } from "./story.js";
const index = rawIndex as unknown as GraphIndex;

it("offers one path where the map has one way through", () => {
    const result = tracePaths(buildGraph(index), ["AF-packages", "E-collectiveattack"]);
    expect(result.stories).toHaveLength(1);
    expect(result.problems).toEqual([]);
});

it("offers each alternative set of prerequisites as its own path", () => {
    const gates = { ...index.gates, "E-collectiveattack": [...index.gates["E-collectiveattack"]!, { all: ["CD-network-pivot"] }] };
    const result = tracePaths(buildGraph({ ...index, gates }), ["E-collectiveattack"]);
    const used = result.stories.map(story => story.byId.get("E-collectiveattack")!.group);
    expect(used.sort()).toEqual([0, 1]);
});
