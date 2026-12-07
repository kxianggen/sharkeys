/**
 * WS5 intent scorer: the WS0 scorecard's intent scoring, as pure functions.
 *
 * The field mapping and the metrics are copied from scripts/v2/scorecard.ts
 * (section A, "Intent (search rows)"), which belongs to WS0 and is not edited.
 * tests/v2/ws5-scorer-parity.test.ts checks this file gives the same numbers
 * as that code on the TEST split, so the two cannot drift apart unnoticed.
 *
 * What WS5 adds: a model's raw text may not be valid JSON, or may be JSON that
 * doesn't fit the production schema. Those rows count as wrong on EVERY field
 * (stated and unstated), because the app could not use the answer at all.
 */
import {
  extractedKeyboardIntentSchema,
  type ExtractedKeyboardIntent,
} from "@/lib/ai/intent-schema";

import type { MessyRow } from "../../lib/messy-set";
import { ratio } from "../../lib/stats";

export type IntentField = "layout" | "budgetRM" | "soundProfile" | "colour" | "useCase" | "connection";
export const FIELDS: IntentField[] = ["layout", "budgetRM", "soundProfile", "colour", "useCase", "connection"];

type Scored = Record<IntentField, unknown>;

/** What the app's intent says, in the 6 scored fields (scorecard.ts mapping). */
export function actualFields(intent: ExtractedKeyboardIntent): Scored {
  return {
    layout: intent.layout,
    budgetRM: intent.budget?.amount ?? null,
    soundProfile: intent.soundProfile,
    colour: intent.colour && intent.colour.length ? [...intent.colour].sort() : null,
    useCase: intent.useCase,
    // The intent schema has no connection field; "wireless" in priorities is
    // the closest signal the app has.
    connection: intent.priorities.includes("wireless") ? "wireless" : null,
  };
}

/** The label, in the same 6 fields (scorecard.ts mapping). */
export function expectedFields(e: NonNullable<MessyRow["expectedIntent"]>): Scored {
  return {
    ...e,
    colour: e.colour && e.colour.length ? [...e.colour].sort() : null,
    // A wired request is not representable either; score it as "no signal".
    connection: e.connection === "wireless" ? "wireless" : null,
  };
}

/** How a model's raw reply was read. */
export type ParsedReply =
  | { kind: "ok"; intent: ExtractedKeyboardIntent; strictJson: boolean }
  | { kind: "bad_json"; strictJson: false }
  | { kind: "bad_schema"; strictJson: boolean; error: string };

/**
 * Reads a model's raw text.
 * - strictJson: the whole reply is one JSON value, nothing around it.
 * - otherwise we try the first {...} block (models often wrap JSON in ``` fences
 *   or add a sentence); that still counts as usable, but not as strict JSON.
 * - then the production zod schema must accept it.
 */
export function parseReply(raw: string): ParsedReply {
  let value: unknown;
  let strictJson = false;
  try {
    value = JSON.parse(raw.trim());
    strictJson = true;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end <= start) return { kind: "bad_json", strictJson: false };
    try {
      value = JSON.parse(raw.slice(start, end + 1));
    } catch {
      return { kind: "bad_json", strictJson: false };
    }
  }
  const parsed = extractedKeyboardIntentSchema.safeParse(value);
  if (!parsed.success) {
    return { kind: "bad_schema", strictJson, error: parsed.error.issues[0]?.message ?? "schema" };
  }
  return { kind: "ok", intent: parsed.data, strictJson };
}

type FieldTally = Record<
  IntentField,
  { ok: number; n: number; statedOk: number; statedN: number; falseAdd: number; unstatedN: number }
>;

export type IntentScore = {
  rows: number;
  tally: FieldTally;
  overall: number | null;
  stated: number | null;
  statedN: number;
  falseAdd: number | null;
  unstatedN: number;
  rowsAllOk: number;
  /** null when every row came from a function, not a raw model reply. */
  strictJsonRate: number | null;
  usableJsonRate: number | null;
  schemaValidRate: number | null;
};

/**
 * Scores search rows. `answers` gives, per row, either an intent (from code,
 * like the keyword extractor) or a ParsedReply (from a model's raw text).
 */
export function scoreIntent(
  rows: readonly MessyRow[],
  answers: ReadonlyMap<string, ExtractedKeyboardIntent | ParsedReply>,
): IntentScore {
  const tally = Object.fromEntries(
    FIELDS.map((f) => [f, { ok: 0, n: 0, statedOk: 0, statedN: 0, falseAdd: 0, unstatedN: 0 }]),
  ) as FieldTally;
  let rowsAllOk = 0;
  let replies = 0, strict = 0, usable = 0, valid = 0;

  for (const r of rows) {
    if (r.entryPoint !== "search" || !r.expectedIntent) continue;
    const answer = answers.get(r.id);
    if (answer === undefined) throw new Error(`no answer for ${r.id}`);

    let intent: ExtractedKeyboardIntent | null;
    if ("kind" in answer) {
      replies++;
      if (answer.strictJson) strict++;
      if (answer.kind !== "bad_json") usable++;
      if (answer.kind === "ok") valid++;
      intent = answer.kind === "ok" ? answer.intent : null;
    } else {
      intent = answer;
    }

    const actual = intent ? actualFields(intent) : null;
    const expected = expectedFields(r.expectedIntent);
    let allOk = true;
    for (const f of FIELDS) {
      const t = tally[f];
      // An unusable reply is wrong on every field, even unstated ones.
      const same = actual !== null && JSON.stringify(actual[f]) === JSON.stringify(expected[f]);
      const stated = expected[f] !== null && expected[f] !== "unknown";
      const actualEmpty = actual !== null && (actual[f] === null || actual[f] === "unknown");
      t.n++;
      if (same) t.ok++;
      else allOk = false;
      if (stated) {
        t.statedN++;
        if (same) t.statedOk++;
      } else {
        t.unstatedN++;
        if (!actualEmpty) t.falseAdd++;
      }
    }
    if (allOk) rowsAllOk++;
  }

  const sum = (k: keyof FieldTally[IntentField]) => FIELDS.reduce((s, f) => s + tally[f][k], 0);
  return {
    rows: rows.filter((r) => r.entryPoint === "search" && r.expectedIntent).length,
    tally,
    overall: ratio(sum("ok"), sum("n")),
    stated: ratio(sum("statedOk"), sum("statedN")),
    statedN: sum("statedN"),
    falseAdd: ratio(sum("falseAdd"), sum("unstatedN")),
    unstatedN: sum("unstatedN"),
    rowsAllOk,
    strictJsonRate: replies ? ratio(strict, replies) : null,
    usableJsonRate: replies ? ratio(usable, replies) : null,
    schemaValidRate: replies ? ratio(valid, replies) : null,
  };
}
