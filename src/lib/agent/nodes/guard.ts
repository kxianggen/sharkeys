import type { LangGraphRunnableConfig } from "@langchain/langgraph";

import { keybotResponseSchema } from "@/lib/keybot/schemas";
import { collectGroundedAmounts } from "@/lib/keybot/service";
import { requiredComponentCategories } from "@/lib/types";

import { filterRelatedIds, findGuardBreach, type AgentDraft, type GuardGrounding } from "../guard";
import type { AgentSession, KeybotAgentStateType } from "../state";
import { resetStreamedText } from "../stream-guard";
import { buildShownResult, toCents } from "../tools";
import { readAgentOptions } from "./route";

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
export async function guardNode(
  state: KeybotAgentStateType,
  config?: LangGraphRunnableConfig,
): Promise<Partial<KeybotAgentStateType>> {
  const session = state.session!;
  const draft = state.draft!;
  const grounding = buildGrounding(session);
  const breach = findGuardBreach(draft, grounding);

  if (breach) {
    session.breaches.push(breach);
    // Stage (d): the user may have seen the sentences before the breach.
    // Take them back; the retry or the safe answer replaces them.
    resetStreamedText(session, readAgentOptions(config).onEvent);

    return session.breaches.length === 1
      ? { retryReason: breach, draft: null }
      : { fallback: { kind: "guard" }, draft: null };
  }

  return { response: buildAgentResponse(session, draft, grounding) };
}

/** The final response for a grounded draft, with the shown builds if any. */
export function buildAgentResponse(
  session: AgentSession,
  draft: AgentDraft,
  grounding: GuardGrounding = buildGrounding(session),
  source: "openai" | "fallback_error" = "openai",
  error?: string,
) {
  const shown = buildShownResult(session.ledger);
  const change = session.ledger.screenChange;
  const related = filterRelatedIds(draft.relatedComponentIds, grounding);
  const firstBuild =
    shown?.recommendations[0] ?? (change?.type === "replace_selected" ? change.build : undefined);
  const fallbackRelated = firstBuild
    ? requiredComponentCategories.map((category) => firstBuild.componentIds[category])
    : [...grounding.partIds];

  return keybotResponseSchema.parse({
    answer: draft.answer.trim(),
    source,
    usedCatalogContext: grounding.partIds.size > 0 || session.ledger.partIds.size > 0,
    usedRecommendationEngine: session.ledger.searches.length > 0,
    relatedComponentIds: (related.length > 0 ? related : fallbackRelated).slice(0, 8),
    clarificationQuestion: draft.clarificationQuestion,
    ...(error ? { error } : {}),
    ...(shown && session.ledger.shown
      ? { action: { type: "show_builds", result: shown, note: session.ledger.shown.note } }
      : change
        ? { action: change }
        : {}),
  });
}
