import { toCents, type AgentLedger } from "./tools";

/**
 * v2 WS1 stage (b): the guard. Checks Meg's final answer in code, after the
 * model has finished, against what this turn actually produced.
 *
 * A breach is not shown to the user. The agent gets one retry with the
 * reason; a second breach serves the deterministic answer instead.
 */

export type GuardGrounding = {
  ledger: AgentLedger;
  // Amounts and part ids from the deterministic facts and the screen.
  amounts: ReadonlySet<string>;
  partIds: ReadonlySet<string>;
  // A validated build list was in front of the model this turn (search
  // results, or the deterministic build facts), so "compatible" is grounded.
  hasValidatedBuilds: boolean;
};

export type AgentDraft = {
  answer: string;
  relatedComponentIds: string[];
  clarificationQuestion: string | null;
};

const stockPattern = /\b(?:in|out of)[\s-]?stock\b|\bships?\s+(?:today|tomorrow|now)\b/i;
const secretPattern = /\bsk-[A-Za-z0-9_-]{4,}|\b(?:api[\s_-]?key|secret|token)\s*[=:]\s*\S/i;
const moneyPattern = /(?:MYR|RM|USD|\$)\s*([\d,]+(?:\.\d{1,2})?)/gi;
const compatibilityPattern = /\b(?:fits?|fitting|compatible|incompatible|works? with|won'?t work with|doesn'?t work with)\b/i;
const changeClaimPattern =
  /\b(?:i(?:'ve| have)?\s+(?:updated|changed|swapped|replaced|switched|put up|added|selected)|(?:updated|changed|replaced) (?:your|the) builds?|here (?:are|is) (?:your|the) (?:new|updated) builds?|(?:now|updated) on (?:your|the) screen)\b/i;

/** Returns the reason the answer breaks a rule, or null when it is grounded. */
export function findGuardBreach(draft: AgentDraft, grounding: GuardGrounding): string | null {
  const text = `${draft.answer} ${draft.clarificationQuestion ?? ""}`;

  if (!draft.answer.trim()) {
    return "The answer was empty.";
  }

  if (stockPattern.test(text)) {
    return "You mentioned stock or shipping. We have no stock data; remove it.";
  }

  if (secretPattern.test(text)) {
    return "The answer contained something that looks like a secret or key.";
  }

  for (const match of text.matchAll(moneyPattern)) {
    const cents = toCents(Number(match[1].replaceAll(",", "")));

    if (!cents || (!grounding.amounts.has(cents) && !grounding.ledger.amounts.has(cents))) {
      return `You stated ${match[0].trim()}, which is not a price or total from the catalogue, the screen or a tool result. Use only those amounts.`;
    }
  }

  if (
    compatibilityPattern.test(text) &&
    !grounding.ledger.compatibilityChecked &&
    !grounding.hasValidatedBuilds &&
    grounding.ledger.builds.size === 0
  ) {
    return "You made a compatibility claim without calling check_compatibility this turn. Call it, or do not say whether parts fit.";
  }

  if (changeClaimPattern.test(text) && !grounding.ledger.shown && !grounding.ledger.screenChange) {
    return "You said the builds changed, but nothing on screen changed this turn. Only say so after search_builds with show, show_builds, swap_part or select_build succeeds.";
  }

  return null;
}

/** Related ids may only name parts that are grounded this turn. */
export function filterRelatedIds(ids: readonly string[], grounding: GuardGrounding) {
  return [...new Set(ids)].filter(
    (id) => grounding.partIds.has(id) || grounding.ledger.partIds.has(id),
  );
}
