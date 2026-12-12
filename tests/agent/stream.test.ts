import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/keybot/route";
import { keyboardComponents } from "@/data";
import { invokeKeybotAgent, type KeybotAgentOptions } from "@/lib/agent";
import { answerTextFromPartialJson, createStreamGuard } from "@/lib/agent/stream-guard";
import { keybotResponseSchema } from "@/lib/keybot";
import type { KeybotProgressEvent, KeybotStreamEvent } from "@/lib/keybot/stream";

/**
 * v2 WS1 stage (d): streamed replies. A scripted streaming client stands in
 * for OpenAI (no network, no key): each model call streams the next step.
 */

type Draft = { answer: string; relatedComponentIds: string[]; clarificationQuestion: string | null };
type Step = { tools: Array<{ name: string; args: Record<string, unknown> }> } | { answer: Draft };

const lookUpSwitches = {
  tools: [{ name: "search_parts", args: { query: "switch", category: null, ids: null, soundProfile: null, maxPriceRM: null } }],
};

function answer(text: string): Step {
  return { answer: { answer: text, relatedComponentIds: [], clarificationQuestion: null } };
}

/** Streams each answer's JSON a few characters at a time, like the API. */
function streamingClient(steps: Step[]) {
  let index = 0;

  const client = {
    responses: {
      stream: () => {
        const step = steps[Math.min(index, steps.length - 1)];
        index += 1;
        const usage = { input_tokens: 100, output_tokens: 20 };

        const final =
          "answer" in step
            ? { output: [], output_parsed: step.answer, usage }
            : {
                output: step.tools.map((tool, n) => ({
                  type: "function_call",
                  name: tool.name,
                  call_id: `call_${index}_${n}`,
                  arguments: JSON.stringify(tool.args),
                })),
                output_parsed: null,
                usage,
              };

        async function* events() {
          if ("answer" in step) {
            const json = JSON.stringify(step.answer);
            for (let i = 0; i < json.length; i += 7) {
              yield { type: "response.output_text.delta", delta: json.slice(i, i + 7) };
            }
          }
        }

        return Object.assign(events(), { finalResponse: async () => final });
      },
    },
  };

  return client as unknown as KeybotAgentOptions["client"];
}

async function runStreamed(steps: Step[]) {
  const events: KeybotProgressEvent[] = [];
  const result = await invokeKeybotAgent(
    { message: "what do you think of tactile switches for typing?" },
    { client: streamingClient(steps), catalogComponents: keyboardComponents, onEvent: (e) => events.push(e) },
  );
  return { result, events };
}

/** The text a client would show: deltas, cleared by each reset. */
function shownText(events: KeybotProgressEvent[]) {
  let text = "";
  for (const event of events) {
    if (event.type === "delta") text += event.text;
    if (event.type === "reset") text = "";
  }
  return text;
}

describe("answerTextFromPartialJson", () => {
  it("reads the answer string as it grows, and stops at its closing quote", () => {
    expect(answerTextFromPartialJson("")).toBe("");
    expect(answerTextFromPartialJson('{"answ')).toBe("");
    expect(answerTextFromPartialJson('{"answer":"Hel')).toBe("Hel");
    expect(answerTextFromPartialJson('{"answer":"Hello.","relatedComponentIds":[]}')).toBe("Hello.");
  });

  it("decodes escapes, and waits for an escape that hasn't fully arrived", () => {
    expect(answerTextFromPartialJson('{"answer":"a \\"quiet\\" one\\nnext')).toBe('a "quiet" one\nnext');
    expect(answerTextFromPartialJson('{"answer":"cost \\')).toBe("cost ");
    expect(answerTextFromPartialJson('{"answer":"caf\\u00e')).toBe("caf");
    expect(answerTextFromPartialJson('{"answer":"caf\\u00e9"')).toBe("café");
  });
});

describe("createStreamGuard", () => {
  it("releases finished sentences only, then the rest at the end", () => {
    const out: string[] = [];
    const guard = createStreamGuard(() => null, (text) => out.push(text));

    guard.push("Linear switches are smooth");
    expect(out).toEqual([]);
    guard.push("Linear switches are smooth. Tactile ones have a bump");
    expect(out).toEqual(["Linear switches are smooth. "]);
    guard.finish("Linear switches are smooth. Tactile ones have a bump.");
    expect(out.join("")).toBe("Linear switches are smooth. Tactile ones have a bump.");
  });

  it("holds a trailing full stop, which may be a decimal point", () => {
    const out: string[] = [];
    const guard = createStreamGuard(() => null, (text) => out.push(text));

    guard.push("It costs RM 1");
    guard.push("It costs RM 1.");
    expect(out).toEqual([]);
    guard.push("It costs RM 1.50 in total. ");
    expect(out.join("")).toBe("It costs RM 1.50 in total. ");
  });

  it("never releases a sentence that breaks a rule, or anything after it", () => {
    const out: string[] = [];
    const guard = createStreamGuard(
      (sentence) => (sentence.includes("RM 999") ? "ungrounded amount" : null),
      (text) => out.push(text),
    );

    guard.push("Good choice. It costs RM 999. Enjoy it. ");
    guard.finish("Good choice. It costs RM 999. Enjoy it.");
    expect(out.join("")).toBe("Good choice. ");
    expect(guard.breach).toBe("ungrounded amount");
  });
});

describe("Meg agent: streamed replies (stage d)", () => {
  it("sends status while tools run, then the guard-checked answer text", async () => {
    const reply = "Tactile switches have a bump you can feel. They suit typing well.";
    const { result, events } = await runStreamed([lookUpSwitches, answer(reply)]);

    expect(result.source).toBe("openai");
    expect(result.answer).toBe(reply);
    expect(events[0]).toEqual({ type: "status", text: "Reading your message…" });
    expect(events).toContainEqual({ type: "status", text: "Looking up parts…" });

    const firstDelta = events.findIndex((event) => event.type === "delta");
    const lastStatus = events.map((event) => event.type).lastIndexOf("status");
    expect(firstDelta).toBeGreaterThan(lastStatus);
    expect(shownText(events)).toBe(reply);
    expect(events.some((event) => event.type === "reset")).toBe(false);
  });

  it("never shows a sentence the guard blocks; the retry replaces what was shown", async () => {
    const { result, events } = await runStreamed([
      answer("Good question. That kit costs RM 98765.43 today. Ask me more."),
      answer("Tactile switches have a bump you can feel."),
    ]);

    const allDeltas = events.filter((event) => event.type === "delta").map((event) => event.text).join("");
    expect(allDeltas).not.toContain("98765");
    expect(events).toContainEqual({ type: "reset" });
    expect(result.answer).toBe("Tactile switches have a bump you can feel.");
    expect(result.trace.breaches).toHaveLength(1);
    expect(shownText(events)).toBe(result.answer);
  });

  it("a second breach falls back to the safe answer and clears the streamed text", async () => {
    const bad = answer("Sure. It is in stock and ships today.");
    const { result, events } = await runStreamed([bad, bad]);

    expect(result.trace.fallback).toBe("guard");
    expect(shownText(events)).toBe("");
  });
});

describe("Keybot API route: streaming", () => {
  it("returns NDJSON events ending in done when asked; validation errors stay JSON", async () => {
    const keyEnv = "OPENAI" + "_API_KEY";
    const previous = process.env[keyEnv];
    delete process.env[keyEnv];

    try {
      const response = await POST(
        new Request("http://localhost/api/keybot", {
          method: "POST",
          headers: { accept: "application/x-ndjson, application/json" },
          body: JSON.stringify({ message: "which switches are quiet?" }),
        }),
      );

      expect(response.headers.get("content-type")).toContain("application/x-ndjson");
      const lines = (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as KeybotStreamEvent);
      const last = lines.at(-1)!;
      expect(last.type).toBe("done");
      if (last.type === "done") {
        expect(keybotResponseSchema.parse(last.data).source).toBe("fallback_missing_api_key");
      }

      const invalid = await POST(
        new Request("http://localhost/api/keybot", {
          method: "POST",
          headers: { accept: "application/x-ndjson" },
          body: JSON.stringify({ message: "" }),
        }),
      );
      expect(invalid.status).toBe(400);
      expect(invalid.headers.get("content-type")).toContain("application/json");
    } finally {
      if (previous === undefined) delete process.env[keyEnv];
      else process.env[keyEnv] = previous;
    }
  });
});
