import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { zodTextFormat } from "openai/helpers/zod";

import { defaultVisionModel } from "@/lib/ai";
import { readOptionalOpenAIConfig } from "@/lib/env";
import {
  agentOutputSchema,
  formatOpenAIError,
  imageHonestyRules,
} from "@/lib/keybot/service";
import { createOpenAIClient } from "@/lib/openai";

import { findGuardBreach, type AgentDraft } from "../guard";
import { buildAgentPayload, composeAgentSystemPrompt } from "../prompt";
import type { AgentSession, KeybotAgentStateType } from "../state";
import { answerTextFromPartialJson, createStreamGuard, resetStreamedText } from "../stream-guard";
import { buildAgentTools, hasScreenChange, runAgentTool } from "../tools";
import { buildAgentResponse, buildGrounding } from "./guard";
import { readAgentOptions } from "./route";

// At most this many rounds of tool calls per agent run; then it must answer.
export const MAX_TOOL_ROUNDS = 3;

// Shorter replies (DEV run 2, 4 Dec: one model call took 3.3-4.5 s, mostly
// writing). Each call is capped at 450 output tokens (tool-call arguments
// included); the answer itself at 600 characters (agentOutputSchema).
export const AGENT_MAX_OUTPUT_TOKENS = 450;

type ResponseItem = {
  type?: string;
  name?: string;
  arguments?: string;
  call_id?: string;
};

type ParsedResponse = {
  output?: ResponseItem[];
  output_parsed?: AgentDraft | null;
  usage?: { input_tokens?: number; output_tokens?: number } | null;
};

class AgentDeadlineError extends Error {
  constructor() {
    super(`Meg did not finish within the turn deadline.`);
  }
}

async function withDeadline<T>(promise: Promise<T>, session: AgentSession, abort: AbortController) {
  const remaining = session.deadlineAt - Date.now();

  if (remaining <= 0) {
    abort.abort();
    throw new AgentDeadlineError();
  }

  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          abort.abort();
          reject(new AgentDeadlineError());
        }, remaining);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Stage (d): what the user sees while a tool runs (status, not answer text).
const toolStatus: Record<string, string> = {
  search_parts: "Looking up parts…",
  search_builds: "Finding builds that fit…",
  check_compatibility: "Checking the parts fit…",
  show_builds: "Updating your builds…",
  swap_part: "Swapping the part…",
  select_build: "Selecting the build…",
};

type StreamingClient = {
  responses: {
    stream(
      body: unknown,
      options: unknown,
    ): AsyncIterable<{ type: string; delta?: string }> & {
      finalResponse(): Promise<unknown>;
    };
  };
};

/**
 * One streamed model call. Answer text is read out of the structured-output
 * JSON as it arrives and handed to onAnswerText; tool calls stream no text.
 */
async function streamModelCall(
  client: StreamingClient,
  body: unknown,
  requestOptions: unknown,
  onAnswerText: (answerSoFar: string) => void,
) {
  const stream = client.responses.stream(body, requestOptions);
  let raw = "";

  for await (const event of stream) {
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      raw += event.delta;
      onAnswerText(answerTextFromPartialJson(raw));
    }
  }

  return (await stream.finalResponse()) as ParsedResponse;
}

/**
 * agent node: Meg as a tool-using agent (OpenAI Responses API).
 *
 * Loops: the model either calls tools (search_parts, search_builds,
 * check_compatibility, show_builds) or returns the final structured answer.
 * After MAX_TOOL_ROUNDS it must answer. One deadline covers the whole turn
 * and the SDK does not retry inside it. Any error or timeout falls back to
 * the deterministic answer.
 */
export async function agentNode(
  state: KeybotAgentStateType,
  config?: LangGraphRunnableConfig,
): Promise<Partial<KeybotAgentStateType>> {
  const session = state.session!;
  const options = readAgentOptions(config);
  const openAIConfig = readOptionalOpenAIConfig();
  const hasImage = typeof options.postImageDataUrl === "string" && options.postImageDataUrl.length > 0;
  const model = hasImage
    ? options.model ?? defaultVisionModel
    : options.model ?? openAIConfig.OPENAI_MODEL;
  const abort = new AbortController();
  const emit = options.onEvent;

  if (session.input.length === 0) {
    emit?.({ type: "status", text: "Reading your message…" });
    const payload = JSON.stringify(
      buildAgentPayload(session.facts, session.screenBuilds, session.canShowBuilds),
    );

    session.input.push(
      { role: "system", content: composeAgentSystemPrompt({ hasImage, imageRules: imageHonestyRules }) },
      {
        role: "user",
        content: hasImage
          ? [
              { type: "input_text", text: payload },
              { type: "input_image", image_url: options.postImageDataUrl, detail: "auto" },
            ]
          : payload,
      },
    );
  }

  if (state.retryReason) {
    session.input.push({
      role: "system",
      content: `Your last answer was not shown to the user because it broke a rule: ${state.retryReason} Write a new answer that follows the rules. You may call tools.`,
    });
  }

  try {
    const client = options.client ?? createOpenAIClient(options.apiKey ?? openAIConfig.OPENAI_API_KEY);
    const tools = buildAgentTools(session.canShowBuilds, session.screenBuilds.length > 0);
    let rounds = 0;

    for (;;) {
      const mustAnswer = rounds >= MAX_TOOL_ROUNDS;
      session.modelCalls += 1;

      const body = {
        model,
        max_output_tokens:
          options.maxOutputTokens ??
          Math.min(openAIConfig.OPENAI_MAX_OUTPUT_TOKENS, AGENT_MAX_OUTPUT_TOKENS),
        input: session.input as never,
        tools,
        tool_choice: mustAnswer ? ("none" as const) : ("auto" as const),
        // Several independent tools in one round = one model call fewer.
        parallel_tool_calls: true,
        ...(options.reasoningEffort ? { reasoning: { effort: options.reasoningEffort } } : {}),
        text: { format: zodTextFormat(agentOutputSchema, "keybot_answer") },
      };
      const requestOptions = {
        signal: abort.signal,
        maxRetries: 0,
        timeout: Math.max(1, session.deadlineAt - Date.now()),
      };

      // Stage (d): when streaming, each finished sentence passes the same
      // guard check as the full answer before it is released.
      const streamGuard = emit
        ? createStreamGuard(
            (sentence) =>
              findGuardBreach(
                { answer: sentence, relatedComponentIds: [], clarificationQuestion: null },
                buildGrounding(session),
              ),
            (text) => {
              session.streamedChars += text.length;
              emit({ type: "delta", text });
            },
          )
        : null;

      const response = (await withDeadline(
        streamGuard
          ? streamModelCall(client as unknown as StreamingClient, body, requestOptions, streamGuard.push)
          : (client.responses.parse(body, requestOptions) as Promise<ParsedResponse>),
        session,
        abort,
      )) as ParsedResponse;

      session.usage.inputTokens += response.usage?.input_tokens ?? 0;
      session.usage.outputTokens += response.usage?.output_tokens ?? 0;

      const calls = (response.output ?? []).filter((item) => item.type === "function_call");

      if (calls.length === 0 || mustAnswer) {
        const draft = response.output_parsed;

        if (!draft) {
          resetStreamedText(session, emit);
          return { fallback: { kind: "error", error: "OpenAI returned no parsed Keybot answer." } };
        }

        // Release the last sentence (checked). The guard node still checks
        // the whole answer, as before streaming.
        streamGuard?.finish(draft.answer);

        // Kept in the conversation so a retry can see what was rejected.
        session.input.push({ role: "assistant", content: draft.answer });
        return { draft, retryReason: null };
      }

      // Text before tool calls is not the answer: take it back.
      resetStreamedText(session, emit);
      rounds += 1;
      session.toolRounds += 1;

      for (const call of calls) {
        const status = toolStatus[call.name ?? ""];
        if (status) emit?.({ type: "status", text: status });

        const callId = call.call_id ?? `call_${session.toolRounds}`;
        const output = await runAgentTool(call.name ?? "", call.arguments ?? "{}", {
          catalog: session.catalog,
          ledger: session.ledger,
          canShowBuilds: session.canShowBuilds,
          screenBuilds: session.screenBuilds,
        });

        session.input.push(
          { type: "function_call", call_id: callId, name: call.name, arguments: call.arguments ?? "{}" },
          { type: "function_call_output", call_id: callId, output: JSON.stringify(output) },
        );
      }
    }
  } catch (error) {
    const message = error instanceof AgentDeadlineError ? error.message : formatOpenAIError(error);
    resetStreamedText(session, emit);

    // Builds were already found and shown (validated by the engine), but Meg
    // ran out of time before writing her reply (DEV run 1, m080). Keep the
    // builds and say so with fixed wording: no model text, nothing to guard.
    if (hasScreenChange(session.ledger)) {
      return {
        fallback: { kind: "error", error: message },
        response: buildAgentResponse(
          session,
          {
            answer: "I've updated the builds on your screen. Have a look at the cards, and ask me about any part.",
            relatedComponentIds: [],
            clarificationQuestion: null,
          },
          undefined,
          "fallback_error",
          message,
        ),
      };
    }

    return { fallback: { kind: "error", error: message } };
  }
}
