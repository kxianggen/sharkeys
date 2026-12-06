import { Annotation } from "@langchain/langgraph";

import type {
  KeybotClassification,
  KeybotFacts,
} from "@/lib/keybot/service";
import type { KeybotRequest, KeybotResponse } from "@/lib/keybot/schemas";
import type { KeyboardComponent } from "@/lib/types";

import type { AgentDraft } from "./guard";
import type { ScreenBuild } from "./prompt";
import type { AgentLedger, ToolCallRecord } from "./tools";

/**
 * KeybotAgentState (v2 WS1 stage b).
 *
 *   route ─┬─ instant / deterministic ───────────────→ END
 *          └─ agent → guard ─┬─ ok ──────────────────→ END
 *                            ├─ 1st breach → agent (retry with the reason)
 *                            └─ 2nd breach / error → deterministic → END
 *
 * `session` holds the per-turn working objects (ledger, conversation items,
 * deadline). It lives only for one invocation; there is no checkpointer, and
 * cross-turn context arrives in request.context.
 */

export type KeybotRoute = "instant" | "deterministic" | "agent";

export type AgentUsage = { inputTokens: number; outputTokens: number };

export type AgentSession = {
  catalog: readonly KeyboardComponent[];
  facts: KeybotFacts;
  screenBuilds: ScreenBuild[];
  canShowBuilds: boolean;
  ledger: AgentLedger;
  input: unknown[];
  deadlineAt: number;
  toolRounds: number;
  modelCalls: number;
  usage: AgentUsage;
  breaches: string[];
  // Stage (d): answer characters already streamed to the user this turn.
  streamedChars: number;
};

export type KeybotTrace = {
  route: KeybotRoute;
  classification: KeybotClassification;
  toolCalls: ToolCallRecord[];
  toolRounds: number;
  modelCalls: number;
  breaches: string[];
  fallback: "guard" | "error" | null;
  usage: AgentUsage;
  shownBuilds: number;
  // Stage (c): which change Meg made to the screen, if any.
  screenAction: "show_builds" | "replace_selected" | "select_build" | null;
  ms: number;
};

const lastValue = <T>(initial: () => T) =>
  Annotation<T>({ reducer: (_previous, next) => next, default: initial });

export const KeybotAgentState = Annotation.Root({
  request: Annotation<KeybotRequest>,
  startedAt: lastValue<number>(() => Date.now()),
  classification: lastValue<KeybotClassification>(() => "vague_question"),
  route: lastValue<KeybotRoute>(() => "deterministic"),
  session: lastValue<AgentSession | null>(() => null),
  draft: lastValue<AgentDraft | null>(() => null),
  retryReason: lastValue<string | null>(() => null),
  // Why the deterministic node is answering after the agent ran.
  fallback: lastValue<{ kind: "guard" | "error"; error?: string } | null>(() => null),
  response: lastValue<KeybotResponse | null>(() => null),
});

export type KeybotAgentStateType = typeof KeybotAgentState.State;
