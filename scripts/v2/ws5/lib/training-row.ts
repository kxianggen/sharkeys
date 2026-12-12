/**
 * WS5 training rows: the compact form Claude authored by hand, and the
 * deterministic expansion into the production intent schema.
 *
 * Authoring rules (same as the WS0 label rules in eval/v2/review-sample.md):
 * a field is set only when the message states it or clearly implies it.
 * useCase is "unknown" unless gaming / typing / office (any "work") /
 * programming / travel is named, or "mixed" when several are named.
 *
 * The 6 scored fields (l, b, s, c, u, n) are labelled by hand. The rest of the
 * production schema (budget currency and label, priorities, constraints,
 * clarification) is derived by code, following the conventions of the app's
 * own keyword fallback (src/lib/ai/intent-extraction.ts), so every target is
 * consistent and passes the production zod schema.
 */
import { z } from "zod";

import {
  extractedKeyboardIntentSchema,
  type ExtractedKeyboardIntent,
} from "@/lib/ai/intent-schema";

/** Persona short codes used in the authored file. */
export const PERSONA_IDS: Record<string, string> = {
  p01: "p01-budget-student",
  p02: "p02-quiet-office",
  p03: "p03-gamer",
  p04: "p04-sound-enthusiast",
  p05: "p05-vague-beginner",
  p06: "p06-gift-buyer",
  p07: "p07-colour-focused",
  p08: "p08-wireless-mac",
  p09: "p09-small-desk",
  p10: "p10-code-mixer",
  p11: "p11-out-of-catalogue",
  p12: "p12-mind-changer",
  p13: "p13-haggler",
  p14: "p14-photo-reference",
  p15: "p15-expert-compat",
};

const colour = z.enum(["black", "white", "grey", "silver", "purple", "blue", "pink", "green", "red", "beige", "pastel", "multi"]);

/** One hand-authored row. Missing keys mean "not stated". */
export const authoredRowSchema = z
  .object({
    p: z.enum(Object.keys(PERSONA_IDS) as [string, ...string[]]),
    t: z.string().min(1).max(500),
    l: z.enum(["60", "65", "75", "tkl", "full"]).optional(),
    /** Budget amount (the maximum, for a range). */
    b: z.number().positive().optional(),
    /** Budget currency; default MYR (Malaysian shop). */
    cur: z.enum(["MYR", "USD"]).optional(),
    /** Asks for cheap without a number. */
    cheap: z.literal(true).optional(),
    s: z.enum(["thocky", "creamy", "clacky", "silent", "neutral"]).optional(),
    c: z.array(colour).min(1).optional(),
    u: z.enum(["gaming", "typing", "office", "programming", "travel", "mixed"]).optional(),
    n: z.enum(["wired", "wireless"]).optional(),
    bf: z.boolean().optional(),
    sw: z.enum(["mechanical", "optical", "hall_effect", "topre"]).optional(),
  })
  .strict();

export type AuthoredRow = z.infer<typeof authoredRowSchema>;

/** The 6 scored fields, in the same shape as MessyRow["expectedIntent"]. */
export type ScoredLabel = {
  layout: AuthoredRow["l"] | null;
  budgetRM: number | null;
  soundProfile: AuthoredRow["s"] | null;
  colour: string[] | null;
  useCase: NonNullable<AuthoredRow["u"]> | "unknown";
  connection: AuthoredRow["n"] | null;
};

export function scoredLabel(r: AuthoredRow): ScoredLabel {
  return {
    layout: r.l ?? null,
    budgetRM: r.b ?? null,
    soundProfile: r.s ?? null,
    colour: r.c ? [...new Set(r.c)].sort() : null,
    useCase: r.u ?? "unknown",
    connection: r.n ?? null,
  };
}

function budgetLabel(amount: number, currency: "MYR" | "USD") {
  // Same thresholds as classifyBudget() in src/lib/ai/intent-extraction.ts.
  const low = currency === "MYR" ? 300 : 150;
  const mid = currency === "MYR" ? 700 : 300;
  return amount <= low ? "budget" : amount <= mid ? "mid_range" : "premium";
}

/** Expands a hand label into a full production intent. Throws if zod rejects it. */
export function expandToIntent(r: AuthoredRow): ExtractedKeyboardIntent {
  const currency = r.cur ?? "MYR";
  const budget = r.b
    ? { amount: r.b, currency, label: budgetLabel(r.b, currency) }
    : r.cheap
      ? { amount: null, currency: null, label: "budget" as const }
      : null;
  const useCase = r.u ?? "unknown";
  const colours = r.c ? [...new Set(r.c)].sort() : null;
  const priorities = [
    budget ? "budget" : null,
    r.s ? "sound" : null,
    r.sw ? "feel" : null,
    r.bf ? "beginner_friendly" : null,
    useCase === "gaming" ? "performance" : null,
    r.n === "wireless" ? "wireless" : null,
    colours ? "aesthetics" : null,
  ].filter((p): p is string => p !== null);
  // Nothing actionable stated: ask one short question (the prompt's rule 7).
  const vague = !r.l && !budget && !r.s && !colours && useCase === "unknown" && !r.n && !r.sw;
  return extractedKeyboardIntentSchema.parse({
    budget,
    layout: r.l ?? null,
    soundProfile: r.s ?? null,
    useCase,
    beginnerFriendly: r.bf ?? null,
    switchTechnology: r.sw ?? null,
    colour: colours,
    priorities,
    constraints: r.n ? [r.n] : [],
    clarificationNeeded: vague,
    clarificationQuestion: vague ? "What budget, size and sound are you looking for?" : null,
  });
}
