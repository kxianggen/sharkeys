import type { LangGraphRunnableConfig } from "@langchain/langgraph";

import { getCatalogComponents } from "@/lib/components";
import { readOptionalOpenAIConfig } from "@/lib/env";
import { classifyKeybotMessage, prepareKeybotFacts } from "@/lib/keybot/service";

import type { KeybotAgentOptions } from "../options";
import { resolveScreenBuilds } from "../prompt";
import type { KeybotAgentStateType } from "../state";
import { createLedger } from "../tools";

// One deadline for the whole agent turn (all model calls and tools).
// HQ, 4 Dec 2026: raised from 7 s (DEV run 3: 6 of 12 rows hit 7 s).
export const AGENT_DEADLINE_MS = 12_000;

// Messages the keyword router answers instantly, with no AI call.
const instantClassifications = new Set(["small_talk", "capability_help"]);

export function readAgentOptions(config?: LangGraphRunnableConfig) {
  return (config?.configurable?.keybotOptions ?? {}) as KeybotAgentOptions;
}

export function hasAgentModel(options: KeybotAgentOptions) {
  return Boolean(options.client ?? options.apiKey ?? readOptionalOpenAIConfig().OPENAI_API_KEY);
}

/**
 * route node: the keyword router is the only router. It picks the canned
 * instant reply, the deterministic answer (no key), or the agent.
 */
export async function routeNode(
  state: KeybotAgentStateType,
  config?: LangGraphRunnableConfig,
): Promise<Partial<KeybotAgentStateType>> {
  const options = readAgentOptions(config);
  const classification = classifyKeybotMessage(state.request.message);

  if (instantClassifications.has(classification)) {
    return { classification, route: "instant" };
  }

  if (!hasAgentModel(options)) {
    return { classification, route: "deterministic" };
  }

  const catalog = options.catalogComponents ?? (await getCatalogComponents());
  const facts = await prepareKeybotFacts(
    state.request,
    classification,
    { ...options, catalogComponents: catalog },
    "agent",
  );
  const context = state.request.context;

  return {
    classification,
    route: "agent",
    session: {
      catalog,
      facts,
      screenBuilds: resolveScreenBuilds(context?.currentBuilds, catalog),
      canShowBuilds: context?.canShowBuilds === true,
      ledger: createLedger(),
      input: [],
      deadlineAt: state.startedAt + (options.deadlineMs ?? AGENT_DEADLINE_MS),
      toolRounds: 0,
      modelCalls: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
      breaches: [],
      streamedChars: 0,
    },
  };
}
