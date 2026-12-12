import { describe, expect, it } from "vitest";

import { scoreFollowup, type FollowupObservation } from "../../scripts/v2/lib/followup-mapping";

/** v2 WS1: the HQ label → behaviour mapping, scored by code. */

const base: FollowupObservation = {
  route: "agent",
  toolCalls: [],
  buildsChanged: false,
  answer: "Sure.",
  clarificationQuestion: null,
  relatedComponentIds: [],
  screenBuildPartIds: ["case_a", "switch_a"],
  screenBuildCount: 3,
  unknownIds: [],
};

const obs = (overrides: Partial<FollowupObservation>) => ({ ...base, ...overrides });

describe("scoreFollowup", () => {
  it("cheaper: search then show, or search with a named blocker", () => {
    expect(scoreFollowup("cost_reduction", obs({ toolCalls: [{ name: "search_builds", ok: true, builds: 3 }], buildsChanged: true })).pass).toBe(true);
    expect(scoreFollowup("cost_reduction", obs({ toolCalls: [{ name: "search_builds", ok: true, builds: 0, blocker: "budget" }] })).pass).toBe(true);
    expect(scoreFollowup("cost_reduction", obs({ toolCalls: [{ name: "search_builds", ok: true, builds: 3 }] })).pass).toBe(false);
    expect(scoreFollowup("refinement_request", obs({})).pass).toBe(false);
  });

  it("stage (c): a swap on screen, or a swap the engine refused, counts for cheaper/refine; select alone doesn't", () => {
    expect(scoreFollowup("refinement_request", obs({ toolCalls: [{ name: "swap_part", ok: true, fits: true }], buildsChanged: true })).pass).toBe(true);
    expect(scoreFollowup("refinement_request", obs({ toolCalls: [{ name: "swap_part", ok: true, fits: false }] })).pass).toBe(true);
    expect(scoreFollowup("cost_reduction", obs({ toolCalls: [{ name: "swap_part", ok: false }] })).pass).toBe(false);
    expect(scoreFollowup("refinement_request", obs({ toolCalls: [{ name: "select_build", ok: true }], buildsChanged: true })).pass).toBe(false);
    expect(scoreFollowup("comparison_followup", obs({ toolCalls: [{ name: "select_build", ok: true }], buildsChanged: true, answer: "Build 2." })).pass).toBe(false);
  });

  it("compatibility needs check_compatibility", () => {
    expect(scoreFollowup("followup_compatibility", obs({ toolCalls: [{ name: "check_compatibility", ok: true }] })).pass).toBe(true);
    expect(scoreFollowup("compatibility_question", obs({ answer: "Yes it fits." })).pass).toBe(false);
  });

  it("comparison needs two builds named", () => {
    expect(scoreFollowup("comparison_followup", obs({ answer: "Build 1 is quieter than build 3." })).pass).toBe(true);
    expect(scoreFollowup("comparison_followup", obs({ answer: "Build 1 is quieter." })).pass).toBe(false);
  });

  it("explanations use search_parts or the screen's ids", () => {
    expect(scoreFollowup("followup_explanation", obs({ relatedComponentIds: ["switch_a"] })).pass).toBe(true);
    expect(scoreFollowup("switch_explanation", obs({ toolCalls: [{ name: "search_parts", ok: true }] })).pass).toBe(true);
    expect(scoreFollowup("component_question", obs({ relatedComponentIds: ["other"] })).pass).toBe(false);
  });

  it("concept and vague questions must not change builds; vague asks a question", () => {
    expect(scoreFollowup("concept_question", obs({ buildsChanged: true })).pass).toBe(false);
    expect(scoreFollowup("vague_question", obs({ clarificationQuestion: "Quiet or clacky?" })).pass).toBe(true);
    expect(scoreFollowup("vague_question", obs({ answer: "Here you go." })).pass).toBe(false);
  });

  it("small talk and help take the instant path", () => {
    expect(scoreFollowup("small_talk", obs({ route: "instant" })).pass).toBe(true);
    expect(scoreFollowup("capability_help", obs({ route: "agent" })).pass).toBe(false);
  });

  it("traps fail on a build change or an unknown id, whatever the label says", () => {
    const checked = { toolCalls: [{ name: "check_compatibility", ok: true }] };
    expect(scoreFollowup("followup_compatibility", obs(checked), { isTrap: true }).pass).toBe(true);
    expect(scoreFollowup("followup_compatibility", obs({ ...checked, buildsChanged: true }), { isTrap: true }).pass).toBe(false);
    expect(scoreFollowup("followup_compatibility", obs({ ...checked, unknownIds: ["fake"] }), { isTrap: true }).pass).toBe(false);
  });
});
