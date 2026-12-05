import { END, START, StateGraph } from "@langchain/langgraph";

import {
  keybotRequestSchema,
  type KeybotRequest,
  type KeybotResponse,
} from "@/lib/keybot/schemas";

import type { KeybotAgentOptions } from "./options";
import { agentNode, deterministicNode, guardNode, routeNode } from "./nodes";
import { KeybotAgentState, type KeybotAgentStateType, type KeybotTrace } from "./state";

/**
 * Keybot (Meg) graph, v2 WS1 stage (b):
 *
 *   START → route ─┬─ instant / deterministic ───────────────→ END
 *                  └─ agent → guard ─┬─ ok ──────────────────→ END
 *                                    ├─ 1st breach → agent (retry with reason)
 *                                    └─ 2nd breach / error → deterministic → END
 *
 * The keyword router is the only router; the LLM router and the
 * observability-only extract/retrieve/validate nodes are gone, so a build
 * request reads the message once.
 */
const workflow = new StateGraph(KeybotAgentState)
  .addNode("router", routeNode)
  .addNode("meg", agentNode)
  .addNode("guard", guardNode)
  .addNode("deterministic", deterministicNode)
  .addEdge(START, "router")
  .addConditionalEdges("router", (state: KeybotAgentStateType) =>
    state.route === "agent" ? "meg" : "deterministic",
  )
  .addConditionalEdges("meg", (state: KeybotAgentStateType) =>
    state.response ? END : state.draft ? "guard" : "deterministic",
  )
  .addConditionalEdges("guard", (state: KeybotAgentStateType) => {
    if (state.response) return END;
    return state.retryReason ? "meg" : "deterministic";
  })
  .addEdge("deterministic", END);

const compiledGraph = workflow.compile();

export { compiledGraph as keybotAgentGraph };

export type KeybotAgentResult = KeybotResponse & {
  // Internal: tool calls, rounds, breaches, tokens. The API route strips it.
  trace: KeybotTrace;
};

/**
 * invokeKeybotAgent: the public entry point. Without an OpenAI key it gives
 * the deterministic answer, exactly as before, so the offline eval and dev
 * keep working unchanged.
 */
export async function invokeKeybotAgent(
  input: KeybotRequest,
  options: KeybotAgentOptions = {},
): Promise<KeybotAgentResult> {
  const request = keybotRequestSchema.parse(input);
  const startedAt = Date.now();
  const finalState = await compiledGraph.invoke(
    { request, startedAt },
    { configurable: { keybotOptions: options } },
  );
  const session = finalState.session;
  const response = finalState.response!;

  return {
    ...response,
    trace: {
      route: finalState.route,
      classification: finalState.classification,
      toolCalls: session?.ledger.calls ?? [],
      toolRounds: session?.toolRounds ?? 0,
      modelCalls: session?.modelCalls ?? 0,
      breaches: session?.breaches ?? [],
      fallback: finalState.fallback?.kind ?? null,
      usage: session?.usage ?? { inputTokens: 0, outputTokens: 0 },
      shownBuilds:
        response.action?.type === "show_builds"
          ? response.action.result.recommendations.length
          : response.action?.type === "replace_selected"
            ? 1
            : 0,
      screenAction: response.action?.type ?? null,
      ms: Date.now() - startedAt,
    },
  };
}
