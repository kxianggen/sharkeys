#!/usr/bin/env tsx
/**
 * Writes eval/v2/ws5/system-prompt.txt: the one system prompt every Qwen
 * contender gets, in training and at inference. Re-run if prompts.ts changes.
 *
 * Usage: npx tsx --tsconfig tsconfig.json scripts/v2/ws5/export-prompt.ts
 */
import { writeFileSync } from "node:fs";

import { ws5SystemPrompt } from "./lib/prompt";

writeFileSync("eval/v2/ws5/system-prompt.txt", ws5SystemPrompt() + "\n");
console.log("Wrote eval/v2/ws5/system-prompt.txt");
