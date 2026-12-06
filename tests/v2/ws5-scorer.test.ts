/**
 * WS5 scorer: how a model's raw reply is read and scored. The field mapping
 * itself is checked against scripts/v2/scorecard.ts by running
 * scripts/v2/ws5/keyword-score.ts next to it (same commit, same numbers).
 */
import { describe, expect, it } from "vitest";

import type { MessyRow } from "../../scripts/v2/lib/messy-set";
import { parseReply, scoreIntent } from "../../scripts/v2/ws5/lib/intent-score";

const intent = {
  budget: { amount: 300, currency: "MYR", label: "budget" },
  layout: "65",
  soundProfile: "thocky",
  useCase: "unknown",
  beginnerFriendly: null,
  switchTechnology: null,
  colour: null,
  priorities: ["budget", "sound"],
  constraints: [],
  clarificationNeeded: false,
  clarificationQuestion: null,
};

const row: MessyRow = {
  id: "m999",
  personaId: "x",
  split: "test",
  entryPoint: "search",
  context: null,
  text: "synthetic",
  expectedRoute: null,
  expectedIntent: { layout: "65", budgetRM: 300, soundProfile: "thocky", colour: null, useCase: "unknown", connection: null },
  buildShouldExist: true,
  isTrap: false,
  trapKind: null,
  notes: "",
};

describe("parseReply", () => {
  it("accepts plain JSON as strict", () => {
    expect(parseReply(JSON.stringify(intent))).toMatchObject({ kind: "ok", strictJson: true });
  });
  it("accepts JSON inside a code fence, but not as strict", () => {
    expect(parseReply("```json\n" + JSON.stringify(intent) + "\n```")).toMatchObject({ kind: "ok", strictJson: false });
  });
  it("rejects broken JSON and schema misses", () => {
    expect(parseReply('{"layout": "65"').kind).toBe("bad_json");
    expect(parseReply(JSON.stringify({ ...intent, layout: "40" })).kind).toBe("bad_schema");
  });
});

describe("scoreIntent", () => {
  it("scores a correct reply as fully right", () => {
    const s = scoreIntent([row], new Map([["m999", parseReply(JSON.stringify(intent))]]));
    expect(s.stated).toBe(1);
    expect(s.overall).toBe(1);
    expect(s.schemaValidRate).toBe(1);
  });
  it("counts an unusable reply as wrong on every field, stated and unstated", () => {
    const s = scoreIntent([row], new Map([["m999", parseReply("sorry, I can't")]]));
    expect(s.stated).toBe(0);
    expect(s.overall).toBe(0);
    expect(s.falseAdd).toBe(1);
    expect(s.usableJsonRate).toBe(0);
  });
});
