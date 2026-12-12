import type { LangGraphRunnableConfig } from "@langchain/langgraph";

import { keybotResponseSchema } from "@/lib/keybot/schemas";
import { createFallbackResponse, prepareKeybotFacts } from "@/lib/keybot/service";

import type { KeybotAgentStateType } from "../state";
import { hasAgentModel, readAgentOptions } from "./route";

/**
 * deterministic node: today's keyword-router answer, computed once.
 *
 * Serves the no-key path (unchanged), the instant replies, and the fallback
 * when the agent errors, times out, or breaks a guard rule twice. It never
 * makes an AI call: build requests read the message with the keyword parser.
 */
export async function deterministicNode(
  state: KeybotAgentStateType,
  config?: LangGraphRunnableConfig,
): Promise<Partial<KeybotAgentStateType>> {
  const options = readAgentOptions(config);
  const session = state.session;
  const facts =
    session && state.classification !== "build_request"
      ? session.facts
      : await prepareKeybotFacts(
          state.request,
          state.classification,
          session ? { ...options, catalogComponents: session.catalog } : options,
          "offline",
        );

  if (state.fallback?.kind === "guard") {
    // The agent ran but its answer broke a rule twice: serve the safe draft.
    // Same source as the pre-v2 guard, which also served the draft as "openai".
    const fallback = createFallbackResponse(facts, "openai");
    return { response: keybotResponseSchema.parse(fallback) };
  }

  if (state.fallback?.kind === "error") {
    return {
      response: createFallbackResponse(facts, "fallback_error", { error: state.fallback.error }),
    };
  }

  if (state.route === "instant" && hasAgentModel(options)) {
    return { response: createFallbackResponse(facts, "instant") };
  }

  return {
    response: createFallbackResponse(facts, "fallback_missing_api_key", {
      error: "The OpenAI key is not configured, so Meg used deterministic local help.",
    }),
  };
}
