#!/usr/bin/env tsx
/**
 * WS5: sends every TEST search row to one local Ollama model and saves the raw
 * reply, the time it took and the token counts. Free (local GPU), no API key.
 *
 * - Same system prompt as training (eval/v2/ws5/system-prompt.txt).
 * - The RAW message, with no WS1 clean-up: that is what gpt-4o-mini got in the
 *   WS0 measurement this is compared with.
 * - Temperature 0, thinking off, one warm-up call first (not timed, and not a
 *   TEST message) so model loading isn't counted as reply time.
 * - No forced-JSON mode by default, so the valid-JSON rate means something.
 *   --schema turns on Ollama's schema-forced output, as a separate run.
 *
 * Usage:
 *   npx tsx --tsconfig tsconfig.json scripts/v2/ws5/run-ollama.ts --model ws5-qwen-base --label qwen2b-base
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { z } from "zod";

import { extractedKeyboardIntentSchema } from "@/lib/ai/intent-schema";

import { loadMessySet } from "../lib/messy-set";

const { values: args } = parseArgs({
  options: {
    model: { type: "string" },
    label: { type: "string" },
    schema: { type: "boolean", default: false },
    host: { type: "string", default: "http://127.0.0.1:11434" },
    split: { type: "string", default: "test" },
  },
});

type OllamaChat = {
  message: { content: string };
  prompt_eval_count?: number;
  eval_count?: number;
  total_duration?: number;
};

async function chat(system: string, user: string): Promise<{ reply: OllamaChat; ms: number }> {
  const started = performance.now();
  const res = await fetch(`${args.host}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: args.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      stream: false,
      think: false,
      ...(args.schema ? { format: z.toJSONSchema(extractedKeyboardIntentSchema) } : {}),
      options: { temperature: 0, seed: 1, num_predict: 512 },
      keep_alive: "10m",
    }),
  });
  if (!res.ok) throw new Error(`ollama ${res.status}: ${await res.text()}`);
  const reply = (await res.json()) as OllamaChat;
  return { reply, ms: performance.now() - started };
}

async function main() {
  if (!args.model || !args.label) throw new Error("--model and --label are required");
  const system = readFileSync("eval/v2/ws5/system-prompt.txt", "utf8").trimEnd();
  const rows = loadMessySet().filter((r) => r.split === args.split && r.entryPoint === "search");

  await chat(system, "keyboard"); // warm-up: loads the model into GPU memory

  const out: string[] = [];
  for (const r of rows) {
    const { reply, ms } = await chat(system, r.text);
    out.push(
      JSON.stringify({
        id: r.id,
        raw: reply.message.content,
        ms: Math.round(ms),
        promptTokens: reply.prompt_eval_count ?? null,
        outputTokens: reply.eval_count ?? null,
      }),
    );
    process.stdout.write(".");
  }
  const dir = "eval/v2/ws5/predictions";
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${args.label}${args.schema ? "-schema" : ""}-${args.split}.jsonl`);
  writeFileSync(file, out.join("\n") + "\n");
  console.log(`\nWrote ${file} (${rows.length} rows, model ${args.model})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
