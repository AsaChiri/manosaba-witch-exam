/**
 * Structural origin-v2 compiler.
 *
 * Question/choice prose is intentionally not read here. The compiler extracts
 * only the locked KEY, MOST_ONLY and ORDER from score_v2.py to build
 * blocks.origin.json. Committed `content/quiz/strings.*.json` files own all
 * display text.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { OriginBlocks } from "@manosaba/witch-exam-engine";

export const ESCAPE_OID = "E";

const LOCKED_REGISTERS: Record<string, string> = {
  N01: "scenes",
  N02: "scenes",
  N03: "sentences",
  N04: "sentences",
  N05: "hums",
  N06: "hums",
  N07: "rules",
  N08: "rules",
  N09: "weather",
  N10: "weather",
  N11: "needed",
  N12: "needed",
  N13: "stings",
  N14: "stings",
  // 2026-10-21: most-only loss screen (DEF-5 survivor guilt restored; see score_v2.py MOST_ONLY)
  N15: "loss",
};

/** Rows `"N##": {"A": "FAM", ...}` inside the dict literal assigned to `name`. */
function parseKeyDict(
  text: string,
  name: string,
): Record<string, Record<string, string>> | null {
  const start = new RegExp(`^${name}\\s*=\\s*\\{`, "m").exec(text);
  if (!start) return null;
  // The dict literal ends at the first line that starts with "}".
  const rest = text.slice(start.index + start[0].length);
  const end = /^\}/m.exec(rest);
  const body = end ? rest.slice(0, end.index) : rest;
  const out: Record<string, Record<string, string>> = {};
  for (const match of body.matchAll(/"(N\d{2})":\s*\{([^}]*)\}/g)) {
    const cells: Record<string, string> = {};
    for (const cell of match[2]!.matchAll(/"([A-D])":\s*"([A-Z]+)"/g)) {
      cells[cell[1]!] = cell[2]!;
    }
    out[match[1]!] = cells;
  }
  return out;
}

export function parseScoreV2(path: string): {
  order: string[];
  key: Record<string, Record<string, string>>;
  /** most-only blocks (2026-10-21): only `<id>M`, no least step. */
  mostOnly: Record<string, Record<string, string>>;
} {
  const text = readFileSync(path, "utf8");
  const orderMatch = /ORDER\s*=\s*\[([^\]]*)\]/.exec(text);
  if (!orderMatch) {
    throw new Error(`origin-v2: ORDER list not found in ${path}`);
  }
  const order = [...orderMatch[1]!.matchAll(/"([A-Z]+)"/g)].map(
    (match) => match[1]!,
  );

  const key = parseKeyDict(text, "KEY");
  if (!key) throw new Error(`origin-v2: KEY dict not found in ${path}`);
  const mostOnly = parseKeyDict(text, "MOST_ONLY") ?? {};

  if (Object.keys(key).length !== 14) {
    throw new Error(
      `origin-v2: expected 14 KEY rows in ${path}, got ${Object.keys(key).length}`,
    );
  }
  for (const id of Object.keys(mostOnly)) {
    if (id in key) {
      throw new Error(`origin-v2: MOST_ONLY ${id} duplicates a KEY block`);
    }
    if (!(id in LOCKED_REGISTERS)) {
      throw new Error(`origin-v2: MOST_ONLY ${id} has no register`);
    }
  }
  for (const [block, cells] of [
    ...Object.entries(key),
    ...Object.entries(mostOnly),
  ]) {
    const letters = Object.keys(cells).sort().join(",");
    if (letters !== "A,B,C,D") {
      throw new Error(
        `origin-v2: KEY ${block} letters ${letters} != A,B,C,D`,
      );
    }
    for (const family of Object.values(cells)) {
      if (!order.includes(family)) {
        throw new Error(
          `origin-v2: KEY ${block} family ${family} not in ORDER`,
        );
      }
    }
  }
  return { order, key, mostOnly };
}

export function loadOriginBlocks(originV2Dir: string): OriginBlocks {
  const { order, key, mostOnly } = parseScoreV2(
    join(originV2Dir, "score_v2.py"),
  );
  const block = (
    id: string,
    cells: Record<string, string>,
    isMostOnly: boolean,
  ): OriginBlocks["blocks"][number] => ({
    id,
    register: LOCKED_REGISTERS[id]!,
    key: { A: cells["A"]!, B: cells["B"]!, C: cells["C"]!, D: cells["D"]! },
    ...(isMostOnly ? { mostOnly: true } : {}),
  });
  return {
    version: "origin-v2",
    escape: ESCAPE_OID,
    families: order,
    // ask order: the 14 BIBD blocks, then the most-only blocks
    blocks: [
      ...Object.keys(key).sort().map((id) => block(id, key[id]!, false)),
      ...Object.keys(mostOnly).sort().map((id) => block(id, mostOnly[id]!, true)),
    ],
  };
}
