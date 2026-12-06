import type { GenerateKeybotResponseOptions } from "@/lib/keybot/service";
import type { KeybotProgressEvent } from "@/lib/keybot/stream";

/**
 * Options threaded through the agent via LangGraph's `configurable`. Extends
 * the grounding options (apiKey/client/catalogComponents/model/...) so tests
 * and scripts can inject a stub client or a fixed catalogue.
 */
export type KeybotAgentOptions = GenerateKeybotResponseOptions & {
  // Kept for callers that pass one; the graph has no checkpointer (v2 WS1).
  threadId?: string;
  // Whole-turn deadline for the agent, in ms (default AGENT_DEADLINE_MS).
  deadlineMs?: number;
  // Reasoning models only (e.g. gpt-5.4-mini). Unset for gpt-4.1-mini, the
  // shipped model. Used by the model-comparison runs (HQ, 5 Dec).
  reasoningEffort?: "minimal" | "low" | "medium" | "high";
  // Stage (d): when set, model calls stream and Meg's progress and
  // guard-checked answer text are sent here as they happen. Unset = no
  // streaming, exactly as before.
  onEvent?: (event: KeybotProgressEvent) => void;
};
