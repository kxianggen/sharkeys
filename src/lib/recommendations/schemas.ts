import { z } from "zod";

import { compatibilityResultSchema } from "@/lib/api/schemas";
import {
  caseComponentSchema,
  compatibilityIssueSchema,
  currencyCodeSchema,
  keycapComponentSchema,
  pcbComponentSchema,
  plateComponentSchema,
  stabilizerComponentSchema,
  switchComponentSchema,
} from "@/lib/types";
import {
  componentCandidateIdsByCategorySchema,
  extractedKeyboardIntentSchema,
  intentExtractionSourceSchema,
  intentMatchingCriteriaSchema,
  userIntentRequestSchema,
} from "@/lib/ai/intent-schema";

import { refineChips } from "./refine";

export const recommendationComponentIdsSchema = z
  .object({
    case: z.string().min(1),
    pcb: z.string().min(1),
    plate: z.string().min(1),
    switch: z.string().min(1),
    keycap: z.string().min(1),
    stabilizer: z.string().min(1),
  })
  .strict();

const recommendationComponentsSchema = z
  .object({
    case: caseComponentSchema,
    pcb: pcbComponentSchema,
    plate: plateComponentSchema,
    switch: switchComponentSchema,
    keycap: keycapComponentSchema,
    stabilizer: stabilizerComponentSchema,
  })
  .strict();

export const validatedRecommendationBuildSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    componentIds: recommendationComponentIdsSchema,
    components: recommendationComponentsSchema,
    estimatedPrice: z.number().nonnegative().nullable(),
    estimatedPriceCurrency: currencyCodeSchema.nullable(),
    validation: compatibilityResultSchema.refine((result) => result.isValid, {
      message: "Recommendation builds must pass deterministic validation.",
    }),
    warnings: z.array(compatibilityIssueSchema),
    explanations: z.array(z.string().min(1)),
  })
  .strict();

// Why nothing came back, named (v2 WS1, findings #1-#3). Only set when the
// result has no builds. `kind` says which requirement blocked it, so neither
// the search box nor Meg has to guess from engine diagnostics.
export const recommendationBlockerKinds = [
  "budget",
  "layout",
  "connection",
  "colour",
  "named_part",
  "excluded_part",
  "switch_technology",
  "no_candidates",
] as const;

export const recommendationBlockerSchema = z
  .object({
    kind: z.enum(recommendationBlockerKinds),
    message: z.string().min(1),
  })
  .strict();

// The cheapest build that passed every compatibility rule and failed ONLY on
// budget (finding #4): a real build, so "over your budget by RMx" can point at
// actual parts instead of a bare price.
export const closestOverBudgetSchema = z
  .object({
    componentIds: recommendationComponentIdsSchema,
    estimatedPrice: z.number().nonnegative(),
    currency: currencyCodeSchema,
    overBy: z.number().nonnegative(),
  })
  .strict();

export const recommendationResultSchema = z
  .object({
    intent: extractedKeyboardIntentSchema,
    source: intentExtractionSourceSchema,
    criteria: intentMatchingCriteriaSchema,
    candidateComponentIds: componentCandidateIdsByCategorySchema,
    recommendations: z.array(validatedRecommendationBuildSchema),
    warnings: z.array(compatibilityIssueSchema),
    explanations: z.array(z.string().min(1)),
    clarificationPrompt: z.string().min(1).nullable(),
    blocker: recommendationBlockerSchema.optional(),
    closestOverBudget: closestOverBudgetSchema.optional(),
    error: z.string().optional(),
  })
  .strict();

export type RecommendationBlocker = z.infer<typeof recommendationBlockerSchema>;
export type ClosestOverBudget = z.infer<typeof closestOverBudgetSchema>;

// `kitId` is an optional anchor: when present, recommendation assembly limits
// case candidates to that kit so every returned build starts from it. All
// builds still pass through the same deterministic rule-engine validation.
export const recommendationsRequestSchema = userIntentRequestSchema
  .extend({
    kitId: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

// Refine chips (v2 WS4): the client sends an already-structured intent, edited
// deterministically by a chip, plus the source of the intent it started from.
// No free text, so there is nothing for an AI model to interpret.
export const refineRecommendationsRequestSchema = z
  .object({
    intent: extractedKeyboardIntentSchema,
    source: intentExtractionSourceSchema,
    // Which chip produced the intent. Only "premium" changes ranking (it
    // favours builds that use more of the raised ceiling).
    chip: z.enum(refineChips).optional(),
    // Clone ("Use this build"): keep assembly on the shared build's kit.
    // Same anchor as the message path's kitId; validation is unchanged.
    kitId: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type RefineRecommendationsRequest = z.infer<
  typeof refineRecommendationsRequestSchema
>;

export const recommendationsApiResponseSchema = z.object({
  success: z.literal(true),
  data: recommendationResultSchema,
});

export type RecommendationComponentIds = z.infer<
  typeof recommendationComponentIdsSchema
>;
export type RecommendationComponents = z.infer<
  typeof recommendationComponentsSchema
>;
export type ValidatedRecommendationBuild = z.infer<
  typeof validatedRecommendationBuildSchema
>;
export type RecommendationResult = z.infer<typeof recommendationResultSchema>;
export type RecommendationsRequest = z.infer<
  typeof recommendationsRequestSchema
>;
export type RecommendationsApiResponse = z.infer<
  typeof recommendationsApiResponseSchema
>;
