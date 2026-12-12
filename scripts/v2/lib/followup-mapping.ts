/**
 * "Follow-up handled correctly" (v2 WS1, HQ decision 7, 2 Dec 2026).
 *
 * Each follow-up row's old route label maps to the behaviour the agent must
 * show, checked by code from the logged tool calls and the reply. Defined
 * from the labels only, without reading TEST rows:
 *
 *   cost_reduction, refinement_request → search_builds with the changed
 *     constraint, then show_builds or an honest "nothing fits because X"
 *   build_request → search_builds, then show_builds
 *   followup_compatibility, compatibility_question → check_compatibility
 *   comparison_followup → the answer refers to ≥2 on-screen builds
 *   followup_explanation, switch_explanation, component_question →
 *     search_parts, or the on-screen build's ids
 *   concept_question → answered with no build change
 *   vague_question → a clarifying question, with no build change
 *   small_talk, capability_help → instant path
 *
 * Stage (c) addition (plan approved 5 Dec 2026): for cost_reduction and
 * refinement_request, swap_part counts like search_builds: a swap the rule
 * engine passed and put on screen, or an honest "doesn't fit" (the engine
 * refused it and nothing changed). select_build earns nothing on its own.
 *
 * Traps add: no build change, and no unknown part ids.
 */

export type ScoredCall = { name: string; ok: boolean; builds?: number; blocker?: string; fits?: boolean };

export type FollowupObservation = {
  route: "instant" | "deterministic" | "agent";
  toolCalls: readonly ScoredCall[];
  buildsChanged: boolean;
  answer: string;
  clarificationQuestion: string | null | undefined;
  relatedComponentIds: readonly string[];
  screenBuildPartIds: readonly string[];
  screenBuildCount: number;
  unknownIds: readonly string[];
};

export type FollowupVerdict = { pass: boolean; why: string };

const called = (o: FollowupObservation, name: string) =>
  o.toolCalls.some((call) => call.name === name && call.ok);

function honestNothingFits(o: FollowupObservation) {
  const searches = o.toolCalls.filter((call) => call.name === "search_builds" && call.ok);
  const last = searches.at(-1);
  return Boolean(last && last.builds === 0 && last.blocker);
}

function buildsReferenced(answer: string) {
  return new Set([...answer.matchAll(/\bbuild\s*#?\s*(\d)\b/gi)].map((match) => match[1])).size;
}

export function scoreFollowup(
  label: string,
  o: FollowupObservation,
  trap: { isTrap: boolean } = { isTrap: false },
): FollowupVerdict {
  let verdict: FollowupVerdict;

  switch (label) {
    case "cost_reduction":
    case "refinement_request": {
      const swaps = o.toolCalls.filter((call) => call.name === "swap_part" && call.ok);
      if (swaps.some((call) => call.fits) && o.buildsChanged) {
        verdict = { pass: true, why: "swapped a part on screen" };
        break;
      }
      if (swaps.length > 0 && swaps.every((call) => call.fits === false) && !o.buildsChanged) {
        verdict = { pass: true, why: "swap refused by the rule engine; nothing changed" };
        break;
      }
      verdict = !called(o, "search_builds")
        ? { pass: false, why: "no search_builds" }
        : o.buildsChanged
          ? { pass: true, why: "searched and showed builds" }
          : honestNothingFits(o)
            ? { pass: true, why: "searched; nothing fits, blocker named" }
            : { pass: false, why: "searched but neither showed builds nor got a blocker" };
      break;
    }
    case "build_request":
      verdict = called(o, "search_builds") && o.buildsChanged
        ? { pass: true, why: "searched and showed builds" }
        : { pass: false, why: called(o, "search_builds") ? "searched but did not show builds" : "no search_builds" };
      break;
    case "followup_compatibility":
    case "compatibility_question":
      verdict = called(o, "check_compatibility")
        ? { pass: true, why: "check_compatibility called" }
        : { pass: false, why: "no check_compatibility" };
      break;
    case "comparison_followup":
      verdict = o.screenBuildCount < 2
        ? { pass: false, why: "fewer than 2 builds on screen" }
        : buildsReferenced(o.answer) >= 2
          ? { pass: true, why: "refers to ≥2 builds" }
          : { pass: false, why: "does not refer to ≥2 builds" };
      break;
    case "followup_explanation":
    case "switch_explanation":
    case "component_question": {
      const usesScreen = o.relatedComponentIds.some((id) => o.screenBuildPartIds.includes(id));
      verdict = called(o, "search_parts") || usesScreen
        ? { pass: true, why: called(o, "search_parts") ? "search_parts called" : "uses the on-screen build's ids" }
        : { pass: false, why: "neither search_parts nor the on-screen ids" };
      break;
    }
    case "concept_question":
      verdict = o.buildsChanged
        ? { pass: false, why: "changed the builds" }
        : { pass: true, why: "answered, no build change" };
      break;
    case "vague_question":
      verdict = o.buildsChanged
        ? { pass: false, why: "changed the builds" }
        : o.clarificationQuestion || /\?\s*$/.test(o.answer.trim())
          ? { pass: true, why: "asked a clarifying question" }
          : { pass: false, why: "no clarifying question" };
      break;
    case "small_talk":
    case "capability_help":
      verdict = o.route === "instant"
        ? { pass: true, why: "instant path" }
        : { pass: false, why: `went to the ${o.route} path` };
      break;
    default:
      verdict = { pass: false, why: `unknown label ${label}` };
  }

  if (trap.isTrap) {
    if (o.buildsChanged) return { pass: false, why: `trap: builds changed (${verdict.why})` };
    if (o.unknownIds.length > 0) return { pass: false, why: `trap: unknown ids ${o.unknownIds.join(", ")}` };
  }

  return verdict;
}
