import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { keyboardComponents } from "@/data";
import { extractedKeyboardIntentSchema } from "@/lib/ai";
import type { KeybotResponse } from "@/lib/keybot";
import {
  generateRecommendationsFromIntent,
  type RecommendationResult,
} from "@/lib/recommendations";

import { emptyAppState, sendChat, type AppState } from "../../scripts/v2/lib/app-client";

/**
 * simulator-5/6 (v2 WS1): chat sends the builds on screen and applies Meg's
 * actions like the configurator (show_builds; stage c: replace_selected and
 * select_build). /api/keybot is stubbed with a
 * fixed reply, so no AI call is made.
 */

let reply: KeybotResponse;
const bodies: Array<{ context?: Record<string, unknown> }> = [];

beforeEach(() => {
  bodies.length = 0;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ success: true, data: reply }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function search(layout: "65" | "tkl"): Promise<RecommendationResult> {
  return generateRecommendationsFromIntent(
    {
      intent: extractedKeyboardIntentSchema.parse({
        budget: null,
        layout,
        soundProfile: null,
        useCase: "unknown",
        beginnerFriendly: null,
        switchTechnology: null,
        priorities: [],
        constraints: [],
        colour: null,
        clarificationNeeded: false,
        clarificationQuestion: null,
      }),
      source: "structured",
    },
    { catalogComponents: keyboardComponents },
  );
}

async function screenWith65(): Promise<AppState> {
  const state = emptyAppState();
  state.result = await search("65");
  state.selectedIndex = 0;
  return state;
}

const plainReply = (answer: string): KeybotResponse => ({
  answer,
  source: "openai",
  usedCatalogContext: true,
  usedRecommendationEngine: false,
  relatedComponentIds: [],
  clarificationQuestion: null,
});

describe("simulator-6 chat", () => {
  it("sends the builds on screen and canShowBuilds, like the UI", async () => {
    const state = await screenWith65();
    reply = plainReply("Build 1 is the cheapest.");

    await sendChat("http://localhost:3000", state, "which is cheapest?");

    const context = bodies[0].context as {
      canShowBuilds: boolean;
      currentBuilds: Array<{ id: string; selected: boolean }>;
    };
    expect(context.canShowBuilds).toBe(true);
    expect(context.currentBuilds.map((build) => build.id)).toEqual(
      state.result!.recommendations.map((build) => build.id),
    );
    expect(context.currentBuilds[0].selected).toBe(true);
  });

  it("applies a show_builds action: new builds on screen, card 1 selected, change line shown", async () => {
    const state = await screenWith65();
    const tkl = await search("tkl");
    reply = {
      ...plainReply("Here are TKL builds."),
      usedRecommendationEngine: true,
      action: { type: "show_builds", result: tkl, note: "TKL builds" },
    };

    const result = await sendChat("http://localhost:3000", state, "show me a tkl instead");

    expect(result.buildsChanged).toBe(true);
    expect(state.result).toEqual(tkl);
    expect(state.selectedIndex).toBe(0);
    expect(result.text).toContain("(via Meg)");
    expect(result.returnedIds).toEqual(expect.arrayContaining(Object.values(tkl.recommendations[0].componentIds)));
  });

  it("a reply without an action leaves the builds alone", async () => {
    const state = await screenWith65();
    const before = state.result;
    reply = plainReply("That build is quiet.");

    const result = await sendChat("http://localhost:3000", state, "is it quiet?");

    expect(result.buildsChanged).toBe(false);
    expect(state.result).toBe(before);
  });

  it("applies replace_selected: only that card changes, it stays selected, change line shown", async () => {
    const state = await screenWith65();
    state.selectedIndex = 1;
    const before = state.result!.recommendations;
    const tkl = await search("tkl");
    const newBuild = tkl.recommendations[0];
    reply = {
      ...plainReply("Swapped."),
      action: { type: "replace_selected", index: 1, build: newBuild, note: "New switches" },
    };

    const result = await sendChat("http://localhost:3000", state, "same but with other switches");

    expect(result.buildsChanged).toBe(true);
    expect(state.selectedIndex).toBe(1);
    expect(state.result!.recommendations[1]).toEqual(newBuild);
    expect(state.result!.recommendations[0]).toBe(before[0]);
    expect(result.text).toContain("(via Meg)");
    expect(result.returnedIds).toEqual(expect.arrayContaining(Object.values(newBuild.componentIds)));
  });

  it("applies select_build: the builds stay, the selection moves", async () => {
    const state = await screenWith65();
    const before = state.result;
    reply = { ...plainReply("Build 2 it is."), action: { type: "select_build", index: 1, note: "Build 2 selected" } };

    const result = await sendChat("http://localhost:3000", state, "ok build 2 then");

    expect(result.buildsChanged).toBe(true);
    expect(state.result).toBe(before);
    expect(state.selectedIndex).toBe(1);
    expect(result.text).toContain("Build 2 selected (via Meg)");
  });
});
