/**
 * WS5: the LoRA training data must not contain any frozen messy-set message
 * (TEST or DEV), exactly or nearly. Re-checks the committed train/val files on
 * every CI run, so the overlap proof stays true if anyone edits them.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { extractedKeyboardIntentSchema } from "@/lib/ai/intent-schema";

import { loadMessySet } from "../../scripts/v2/lib/messy-set";
import { closestFrozen, normaliseMessage } from "../../scripts/v2/ws5/lib/overlap";

type TrainRow = { id: string; text: string; target: unknown };

const read = (path: string): TrainRow[] =>
  readFileSync(path, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as TrainRow);

const train = read("eval/v2/ws5/train.jsonl");
const val = read("eval/v2/ws5/val.jsonl");
const all = [...train, ...val];
const frozen = loadMessySet();

describe("WS5 training data", () => {
  it("has the planned size and no id in both train and val", () => {
    expect(all.length).toBeGreaterThanOrEqual(600);
    expect(all.length).toBeLessThanOrEqual(1000);
    const valIds = new Set(val.map((r) => r.id));
    expect(train.filter((r) => valIds.has(r.id))).toEqual([]);
  });

  it("contains no frozen TEST or DEV message, exactly or nearly", () => {
    const exact = new Set(frozen.map((r) => normaliseMessage(r.text)));
    expect(all.filter((r) => exact.has(normaliseMessage(r.text))).map((r) => r.id)).toEqual([]);
    const near = closestFrozen(all.map((r) => r.text), frozen).filter((p) => p.flagged);
    expect(near.map((p) => `${p.trainText} ~ ${p.frozenId}`)).toEqual([]);
  });

  it("every target passes the production intent schema", () => {
    for (const r of all) expect(extractedKeyboardIntentSchema.safeParse(r.target).success, r.id).toBe(true);
  });
});
