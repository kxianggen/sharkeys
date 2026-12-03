import { keybotResponseSchema } from "@/lib/keybot/schemas";
import { collectGroundedAmounts } from "@/lib/keybot/service";
import { requiredComponentCategories } from "@/lib/types";

import { filterRelatedIds, findGuardBreach, type GuardGrounding } from "../guard";
import type { AgentSession, KeybotAgentStateType } from "../state";
import { buildShownResult, toCents } from "../tools";

export function buildGrounding(session: AgentSession): GuardGrounding {
  const amounts = new Set(collectGroundedAmounts(session.facts));
  const partIds = new Set<string>();

  for (const component of [...session.facts.relevantComponents, ...session.facts.selectedComponents]) {
    partIds.add(component.id);
  }

  for (const build of session.screenBuilds) {
    const total = toCents(build.totalRM);
    if (total) amounts.add(total);

    for (const component of build.components) {
      partIds.add(component.id);
      const price = toCents(component.price);
      if (price) amounts.add(price);
    }
  }

  return {
    ledger: session.ledger,
    amounts,
    partIds,
    hasValidatedBuilds: (session.facts.recommendationResult?.recommendations.length ?? 0) > 0,
  };
}

/**
 * guard node: checks the agent's answer in code. A first breach sends the
 * agent back with the reason; a second one falls back to the safe draft.
 */
export async function guardNode(state: KeybotAgentStateType): Promise<Partial<KeybotAgentStateType>> {
  const session = state.session!;
  const draft = state.draft!;
  const grounding = buildGrounding(session);
  const breach = findGuardBreach(draft, grounding);

  if (breach) {
    session.breaches.push(breach);

    return session.breaches.length === 1
      ? { retryReason: breach, draft: null }
      : { fallback: { kind: "guard" }, draft: null };
  }

  const shown = buildShownResult(session.ledger);
  const related = filterRelatedIds(draft.relatedComponentIds, grounding);
  const fallbackRelated = shown
    ? requiredComponentCategories.map((category) => shown.recommendations[0].componentIds[category])
    : [...grounding.partIds];

  return {
    response: keybotResponseSchema.parse({
      answer: draft.answer.trim(),
      source: "openai",
      usedCatalogContext: grounding.partIds.size > 0 || session.ledger.partIds.size > 0,
      usedRecommendationEngine: session.ledger.searches.length > 0,
      relatedComponentIds: (related.length > 0 ? related : fallbackRelated).slice(0, 8),
      clarificationQuestion: draft.clarificationQuestion,
      ...(shown && session.ledger.shown
        ? { action: { type: "show_builds", result: shown, note: session.ledger.shown.note } }
        : {}),
    }),
  };
}
