import { z } from "zod";

import { extractedKeyboardIntentSchema } from "@/lib/ai";
import {
  recommendationComponentIdsSchema,
  recommendationResultSchema,
  validatedRecommendationBuildSchema,
} from "@/lib/recommendations/schemas";
import { componentIdSelectionSchema } from "@/lib/types";

export const keybotChatRoleSchema = z.enum(["user", "assistant"]);

export const keybotConversationTurnSchema = z
  .object({
    role: keybotChatRoleSchema,
    content: z.string().trim().min(1).max(1200),
  })
  .strict();

export const keybotContextSchema = z
  .object({
    currentRecommendationIds: z.array(z.string().min(1)).max(6).optional(),
    currentIntent: extractedKeyboardIntentSchema.optional(),
    selectedComponentIds: componentIdSelectionSchema.optional(),
    recentMessages: z.array(keybotConversationTurnSchema).max(6).optional(),
    conversationHistory: z.array(keybotConversationTurnSchema).max(6).optional(),
    // v2 WS1: the builds on screen, so Meg can see them ("build 1 vs 3").
    // Ids only; the server resolves names and prices from its own catalogue.
    currentBuilds: z
      .array(
        z
          .object({
            id: z.string().min(1).max(120),
            componentIds: recommendationComponentIdsSchema,
            // The build the user has selected in the carousel.
            selected: z.boolean().optional(),
          })
          .strict(),
      )
      .max(6)
      .optional(),
    // True only where the page can apply a "show_builds" action (configurator).
    canShowBuilds: z.boolean().optional(),
  })
  .strict();

export const keybotRequestSchema = z
  .object({
    message: z.string().trim().min(1).max(2000),
    context: keybotContextSchema.optional(),
  })
  .strict();

export const keybotSourceSchema = z.enum([
  "openai",
  "fallback_missing_api_key",
  "fallback_error",
  // v2 WS1: a canned reply (small talk, "what can you do") served without an
  // AI call even though a key is configured. Not a degraded answer.
  "instant",
]);

export const keybotResponseSchema = z
  .object({
    answer: z.string().min(1),
    source: keybotSourceSchema,
    usedCatalogContext: z.boolean(),
    usedRecommendationEngine: z.boolean(),
    relatedComponentIds: z.array(z.string().min(1)).optional(),
    clarificationQuestion: z.string().min(1).nullable().optional(),
    error: z.string().optional(),
    // v2 WS1: Meg changed the builds on screen. Every build here came from
    // the recommendation engine and passed the rule engine this turn.
    //   show_builds: replace all cards (stage b)
    //   replace_selected: one part of the selected card changed (stage c)
    //   select_build: a card on screen was selected (stage c)
    action: z
      .discriminatedUnion("type", [
        z
          .object({
            type: z.literal("show_builds"),
            result: recommendationResultSchema,
            note: z.string().min(1).max(200),
          })
          .strict(),
        z
          .object({
            type: z.literal("replace_selected"),
            index: z.number().int().min(0).max(5),
            build: validatedRecommendationBuildSchema,
            note: z.string().min(1).max(200),
          })
          .strict(),
        z
          .object({
            type: z.literal("select_build"),
            index: z.number().int().min(0).max(5),
            note: z.string().min(1).max(200),
          })
          .strict(),
      ])
      .optional(),
  })
  .strict();

export const keybotApiResponseSchema = z.object({
  success: z.literal(true),
  data: keybotResponseSchema,
});

export type KeybotConversationTurn = z.infer<
  typeof keybotConversationTurnSchema
>;
export type KeybotContext = z.infer<typeof keybotContextSchema>;
export type KeybotRequest = z.infer<typeof keybotRequestSchema>;
export type KeybotSource = z.infer<typeof keybotSourceSchema>;
export type KeybotResponse = z.infer<typeof keybotResponseSchema>;
export type KeybotAction = NonNullable<KeybotResponse["action"]>;
export type KeybotCurrentBuild = NonNullable<KeybotContext["currentBuilds"]>[number];
export type KeybotApiResponse = z.infer<typeof keybotApiResponseSchema>;
