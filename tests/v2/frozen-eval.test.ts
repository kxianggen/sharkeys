/**
 * Freeze of the v2 measurement setup (HQ decisions, 27 Nov and 2 Dec 2026).
 *
 * The judge is frozen at rubric-v3; the simulator at simulator-5
 * (simulator-4 = simulator-3 + WS4's refine-chip action; simulator-5 =
 * simulator-4 + applying Meg's chat actions, WS1; both HQ-approved 2 Dec).
 * "Before" runs (run-3 and the 2 repeat baselines) use simulator-3 from
 * commit 8bbd020; WS1 "after" runs use simulator-5 from v2's head. All are
 * compared with the canonical baseline
 * (eval/v2/results/2026-11-27-v2-ws0-foundation-2.md).
 * This test fails if the judge, the simulator, the invented-parts check or
 * the personas change in any way, comments included.
 *
 * If it fails: do not update the hashes to make it pass. A change here needs
 * HQ approval and a new rubric/simulator version (as simulator-5 and -6 had).
 * simulator-6 (5 Dec) = simulator-5 + WS1 stage (c)'s swap/select actions.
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
  "scripts/v2/lib/app-client.ts": "588df82cbc38d97ba5766f96286a5245226b270ed57e90afe06e89b6f2d08d3b",
  "scripts/v2/lib/invented-parts.ts": "bd1f61d90227be77e6f511fdada049bfbdc40ce2eb503fce714b361008ad723f",
  "scripts/v2/lib/versions.ts": "96ad861b9832be77f8f6b48d1653b7289fb629c1198ff7f70399f8269890e210",
  "scripts/v2/simulate.ts": "5c475183b678dc1e1e9398a5c4cf2b210fdee4a8a9d06c0c8d1521bef214dc53",
  "eval/v2/personas.json": "37a504b5d8d4cac263961ff536e36d873fae718b649b70ea3d7a4de5a297a0a1",
};

// Line endings are normalised so Windows checkouts (CRLF) and CI (LF) agree.
function fingerprint(path: string): string {
  const text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  return createHash("sha256").update(text).digest("hex");
}

describe("frozen v2 measurement setup (simulator-6 + rubric-v3)", () => {
  it("uses simulator-6 and rubric-v3", () => {
    expect(SIM_VERSION).toBe("simulator-6");
    expect(RUBRIC_VERSION).toBe("rubric-v3");
    expect(FROZEN_RUBRIC_VERSION).toBe(RUBRIC_VERSION);
  });

  it.each(Object.entries(FROZEN_FILES))("%s is unchanged", (path, hash) => {
    expect(
      fingerprint(path),
      `${path} changed. The v2 judge/simulator are frozen (HQ, 27 Nov; simulator-5 on 2 Dec; simulator-6 on 5 Dec); changes need HQ approval and a new baseline.`,
    ).toBe(hash);
  });
});
