/**
 * Freeze of the v2 measurement setup (HQ decisions, 27 Nov and 2 Dec 2026).
 *
 * The judge is frozen at rubric-v3; the simulator at simulator-4
 * (simulator-3 + WS4's refine-chip action, HQ-approved 2 Dec). "Before"
 * runs (run-3 and the 2 repeat baselines) use simulator-3 from commit
 * 8bbd020; "after" runs (WS1, WS4) use simulator-4 from v2's head. All are
 * compared with the canonical baseline
 * (eval/v2/results/2026-11-27-v2-ws0-foundation-2.md).
 * This test fails if the judge, the simulator, the invented-parts check or
 * the personas change in any way, comments included.
 *
 * If it fails: do not update the hashes to make it pass. A change here needs
 * HQ approval and a new rubric/simulator version (as simulator-4 had).
 *
 * Not frozen on purpose: the catalogue (src/data). The judge's catalogue facts
 * come from it, so WS2's catalogue growth reaches the judge automatically.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { RUBRIC_VERSION } from "../../scripts/v2/lib/judge";
import { FROZEN_RUBRIC_VERSION, SIM_VERSION } from "../../scripts/v2/lib/versions";

const FROZEN_FILES: Record<string, string> = {
  "scripts/v2/lib/judge.ts": "fe848b637ac9a09300bb651efbfddc2a714e759da03964af206246a26aa9e044",
  "scripts/v2/lib/persona.ts": "e626e533fa2ff5e30228e3ad145a25cff48be20f70d9e7f8b83321e816f0de62",
  "scripts/v2/lib/app-client.ts": "578c504b1c40bd0e2327f055daf37f2f02447db07232676f622decd9403c4415",
  "scripts/v2/lib/invented-parts.ts": "bd1f61d90227be77e6f511fdada049bfbdc40ce2eb503fce714b361008ad723f",
  "scripts/v2/lib/versions.ts": "6002e04c3ae80d4e9beb9aecb69519de4655f590d14eef26efbc96326e0bd970",
  "scripts/v2/simulate.ts": "d16c13ddc2fcf202be81694fa46cb3807c24107a9ddc6721622bf5e04ea7d791",
  "eval/v2/personas.json": "37a504b5d8d4cac263961ff536e36d873fae718b649b70ea3d7a4de5a297a0a1",
};

// Line endings are normalised so Windows checkouts (CRLF) and CI (LF) agree.
function fingerprint(path: string): string {
  const text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  return createHash("sha256").update(text).digest("hex");
}

describe("frozen v2 measurement setup (simulator-4 + rubric-v3)", () => {
  it("uses simulator-4 and rubric-v3", () => {
    expect(SIM_VERSION).toBe("simulator-4");
    expect(RUBRIC_VERSION).toBe("rubric-v3");
    expect(FROZEN_RUBRIC_VERSION).toBe(RUBRIC_VERSION);
  });

  it.each(Object.entries(FROZEN_FILES))("%s is unchanged", (path, hash) => {
    expect(
      fingerprint(path),
      `${path} changed. The v2 judge/simulator are frozen (HQ, 27 Nov; simulator-4 on 2 Dec); changes need HQ approval and a new baseline.`,
    ).toBe(hash);
  });
});
