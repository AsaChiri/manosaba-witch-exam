import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadJson } from "./_load.js";
import { prepareTrees, resolveHardAxes, type AnswerMap } from "../src/resolver.js";
import { createExam } from "../src/session.js";
import { canonicalString } from "../src/hash.js";
import type {
  ContentPackage,
  CopingTree,
  HashSpec,
  OriginBlocks,
  PicksetsFile,
  NeighborFile,
} from "../src/schemas.js";

/**
 * 2026-10-21 owner-approved additions, tested against the LIVE compiled content
 * (the fixtures stay the certified snapshot):
 *  - K.P22: WITHDRAW-exit function guard (Wall-of-Anger / Avoider / Self-Reliant)
 *    fired on resolved Avoider or Self-Reliant.
 *  - N15: most-only origin block (loss screen) asked after N14, no least step.
 *  - Both slots are asked but unhashed: the canonical string is unchanged.
 */
const here = dirname(fileURLToPath(import.meta.url));
const QUIZ = join(here, "..", "..", "..", "content", "quiz");
const live = <T,>(name: string): T =>
  JSON.parse(readFileSync(join(QUIZ, name), "utf8")) as T;

const coping = live<CopingTree>("tree.coping.json");
const origin = live<OriginBlocks>("blocks.origin.json");
const hashSpec = live<HashSpec>("hash.spec.json");
const prepared = prepareTrees(coping, origin);

interface ReferenceCell {
  personaId: string;
  originAnswers: Record<string, string>;
  copingAnswers: AnswerMap;
}
const cells = loadJson<ReferenceCell[]>("reference_cells.json");
const answersOf = (c: ReferenceCell): AnswerMap => ({ ...c.copingAnswers, ...c.originAnswers });

describe("2026-10-21 additions: structure", () => {
  it("N15 is the last origin block, most-only, keyed ABN/VC/DEF/ED", () => {
    const last = origin.blocks[origin.blocks.length - 1]!;
    expect(origin.blocks.length).toBe(15);
    expect(last).toMatchObject({ id: "N15", mostOnly: true, key: { A: "ABN", B: "VC", C: "DEF", D: "ED" } });
  });
  it("K.P22 guards resolved Avoider and Self-Reliant", () => {
    expect(coping.function_guards["Avoider"]).toBe("K.P22");
    expect(coping.function_guards["Self-Reliant"]).toBe("K.P22");
  });
  it("K.P22 and N15M are asked but not hashed", () => {
    expect(hashSpec.unhashed).toEqual(["K.P22", "N15M"]);
    expect(hashSpec.slots).not.toContain("K.P22");
    expect(hashSpec.slots).not.toContain("N15M");
    expect(hashSpec.slots.length).toBe(85);
  });
});

describe("2026-10-21 additions: full-mode resolution", () => {
  it("a missing N15M scores as escape and is flagged; an N15M pick adds +1", () => {
    const c = cells[0]!;
    const base = resolveHardAxes(prepared, c.personaId, answersOf(c)).record;
    expect(base.flags).toContain("missing_new_slot:N15M");
    const withC = resolveHardAxes(prepared, c.personaId, { ...answersOf(c), N15M: "C" }).record;
    expect(withC.originSums["DEF"]).toBe((base.originSums["DEF"] ?? 0) + 1);
    expect(withC.originMostCounts["DEF"]).toBe((base.originMostCounts["DEF"] ?? 0) + 1);
    const withE = resolveHardAxes(prepared, c.personaId, { ...answersOf(c), N15M: "E" }).record;
    expect(withE.originSums).toEqual(base.originSums);
    expect(withE.flags).not.toContain("missing_new_slot:N15M");
  });

  it("K.P22 confirms or flips a resolved Avoider / Self-Reliant", () => {
    const target = cells.find((c) => {
      const r = resolveHardAxes(prepared, c.personaId, answersOf(c)).record;
      return (r.copingStyle === "Avoider" || r.copingStyle === "Self-Reliant") && r.guard === null;
    });
    expect(target, "a reference persona resolving Avoider/Self-Reliant").toBeDefined();
    const a = answersOf(target!);
    const before = resolveHardAxes(prepared, target!.personaId, a).record;
    expect(before.flags).toContain("missing_new_slot:K.P22");

    const flip = resolveHardAxes(prepared, target!.personaId, { ...a, "K.P22": "a" }).record;
    expect(flip.copingStyle).toBe("Wall-of-Anger");
    expect(flip.guard).toMatchObject({ qid: "K.P22", oid: "a", outcome: "flip", from: before.copingStyle, to: "Wall-of-Anger" });
    expect(flip.copingRunnerUp).toBe(before.copingStyle);

    const own = before.copingStyle === "Avoider" ? "b" : "c";
    const confirm = resolveHardAxes(prepared, target!.personaId, { ...a, "K.P22": own }).record;
    expect(confirm.copingStyle).toBe(before.copingStyle);
    expect(confirm.guard).toMatchObject({ qid: "K.P22", outcome: "confirm" });
  });
});

describe("2026-10-21 additions: session order and hash invariance", () => {
  // the session.test DEF × Performer worked example, on the live trees
  const picksets: PicksetsFile = {
    redirect: {},
    cells: { "DEF|Performer": { origin: { options: ["DEF-1"] }, coping: { options: ["P-2"] } } },
  };
  const neighbor: NeighborFile = {
    "DEF|Performer": { table: { "DEF-1|P-2": "DEF-1xP-2" }, tiers: { "DEF-1|P-2": 0 } },
  };
  const content: ContentPackage = {
    copingTree: coping,
    originBlocks: origin,
    hashSpec: { ...hashSpec, variantCounts: { "DEF-1xP-2": 2 } },
    picksets,
    neighbor,
  };
  const answerMap: Record<string, string> = {
    "K.R1": "d", "K.R2": "d", "K.R3": "f",
    "K.A1": "b", "K.A2": "e", "K.A3": "b",
    "K.P10": "b",
    "N01M": "E", "N01L": "B", "N02M": "B", "N02L": "D", "N03M": "C", "N03L": "A",
    "N04M": "C", "N04L": "B", "N05M": "A", "N05L": "C", "N06M": "D", "N06L": "B",
    "N07M": "D", "N07L": "A", "N08M": "E", "N08L": "A", "N09M": "C", "N09L": "D",
    "N10M": "B", "N10L": "C", "N11M": "D", "N11L": "A", "N12M": "D", "N12L": "C",
    "N13M": "C", "N13L": "D", "N14M": "C", "N14L": "A",
    "N15M": "C",
  };

  it("asks N15M right after N14L, before the coping routers; hash ignores it", () => {
    const exam = createExam(content);
    const asked: string[] = [];
    let n = 0;
    while (!exam.isDone()) {
      if (n++ > 70) throw new Error("did not terminate");
      const q = exam.current()!;
      const oid = answerMap[q.qid] ?? (q.part === "V" ? q.options[0]!.oid : undefined);
      expect(oid, `no scripted answer for ${q.qid}`).toBeDefined();
      asked.push(q.qid);
      exam.answer(oid!);
    }
    const i14 = asked.indexOf("N14L");
    expect(asked[i14 + 1]).toBe("N15M");
    expect(asked[i14 + 2]).toBe("K.R1");
    expect(asked).not.toContain("N15L");

    const r = exam.result();
    const tokens: Record<string, string> = {};
    for (const [qid, oid] of Object.entries(answerMap)) if (asked.includes(qid)) tokens[qid] = oid;
    for (const v of ["V.OPICK", "V.CPICK"]) if (asked.includes(v)) tokens[v] = r.picks[v === "V.OPICK" ? "o" : "c"];
    const withoutNew = { ...tokens };
    delete withoutNew["N15M"];
    delete withoutNew["K.P22"];
    // the canonical string is the same whether or not the unhashed slots were answered
    expect(r.canonicalString).toBe(canonicalString(withoutNew, hashSpec.slots, "X"));
    expect(r.canonicalString).not.toContain("N15M");
  });
});
