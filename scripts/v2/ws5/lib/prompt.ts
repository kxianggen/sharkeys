/**
 * WS5 system prompt for every Qwen contender (base, LoRA, larger base).
 *
 * = the production "structured" intent prompt (src/lib/ai/prompts.ts), plus a
 * plain description of the JSON keys. gpt gets the keys through OpenAI's
 * structured output; a local model has no such channel, so they are spelled
 * out here instead. The values come from the production zod enums, so the
 * description cannot drift from the schema.
 *
 * Training (ml/ws5) and inference (run-ollama.ts) both read the text written
 * by export-prompt.ts, so the model sees the same prompt in both.
 */
import { intentPromptVariants } from "@/lib/ai/prompts";
import { intentPrioritySchema, keyboardUseCaseSchema } from "@/lib/ai/intent-schema";
import {
  componentColourSchema,
  keyboardLayoutSchema,
  soundProfileSchema,
  switchTechnologySchema,
} from "@/lib/types";

const q = (values: readonly string[]) => values.map((v) => `"${v}"`).join(" | ");

export function ws5SystemPrompt(): string {
  const keys = [
    `budget: {"amount": number | null, "currency": "MYR" | "USD" | null, "label": "budget" | "mid_range" | "premium" | "unknown" | null} or null`,
    `layout: ${q(keyboardLayoutSchema.options)} | null`,
    `soundProfile: ${q(soundProfileSchema.options)} | null`,
    `useCase: ${q(keyboardUseCaseSchema.options)}`,
    `beginnerFriendly: true | false | null`,
    `switchTechnology: ${q(switchTechnologySchema.options)} | null`,
    `colour: array of ${q(componentColourSchema.options)}, or null`,
    `priorities: array of ${q(intentPrioritySchema.options)}`,
    `constraints: array of short strings`,
    `clarificationNeeded: true | false`,
    `clarificationQuestion: string | null`,
  ];
  return [
    intentPromptVariants.structured,
    "",
    "Reply with exactly one JSON object and nothing else (no code fence, no explanation). It must have exactly these keys:",
    ...keys.map((k) => `- ${k}`),
  ].join("\n");
}
