/**
 * Token prices for cost estimates (USD per 1M tokens).
 * gpt-4.1-mini list price: $0.40 input, $0.10 cached input, $1.60 output.
 * gpt-4.1-nano list price: $0.10 input, $0.025 cached input, $0.40 output
 *   (the API now rejects it as deprecated, 4 Dec 2026).
 * gpt-5.4-mini: $0.75 input, $4.50 output; gpt-5.4-nano: $0.20 input, $1.25
 *   output (OpenAI's GPT-5.4 mini/nano announcement). Cached input
 *   ($0.075 / $0.02) is from third-party trackers, not confirmed by OpenAI.
 * Check https://openai.com/api/pricing before trusting these for a big run.
 */
export const PRICES_PER_MTOK = {
  "gpt-4.1-mini": { input: 0.4, cachedInput: 0.1, output: 1.6 },
  "gpt-4.1-nano": { input: 0.1, cachedInput: 0.025, output: 0.4 },
  "gpt-5.4-mini": { input: 0.75, cachedInput: 0.075, output: 4.5 },
  "gpt-5.4-nano": { input: 0.2, cachedInput: 0.02, output: 1.25 },
} as const;

export type PricedModel = keyof typeof PRICES_PER_MTOK;

export type TokenUsage = { inputTokens: number; cachedInputTokens: number; outputTokens: number };

export const zeroUsage = (): TokenUsage => ({
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
});

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    cachedInputTokens: a.cachedInputTokens + b.cachedInputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
  };
}

export function costUSD(usage: TokenUsage, model: PricedModel = "gpt-4.1-mini"): number {
  const p = PRICES_PER_MTOK[model];
  const uncached = Math.max(0, usage.inputTokens - usage.cachedInputTokens);
  return (
    (uncached * p.input + usage.cachedInputTokens * p.cachedInput + usage.outputTokens * p.output) /
    1_000_000
  );
}

/** Reads the usage block of an OpenAI Responses API result. */
export function usageFromResponse(response: {
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
  } | null;
}): TokenUsage {
  return {
    inputTokens: response.usage?.input_tokens ?? 0,
    cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? 0,
    outputTokens: response.usage?.output_tokens ?? 0,
  };
}
