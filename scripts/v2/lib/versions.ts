/**
 * Frozen measurement versions for the rest of v2 (HQ decisions, 27 Nov and
 * 2 Dec 2026).
 *
 * The judge is frozen at rubric-v3. The simulator is frozen at simulator-6
 * (HQ-approved: WS4's refine chips, then WS1's chat actions, then WS1 stage
 * (c)'s swap and select actions). tests/v2/frozen-eval.test.ts fails if these, or
 * the files that implement them, change. Changing them needs HQ approval and
 * a new baseline.
 *
 * Which run uses which simulator:
 *  - "before": the canonical baseline (run-3) and the 2 repeat baseline runs
 *    use simulator-3 + rubric-v3, run from commit 8bbd020 (v2 before WS4).
 *  - "after" runs use rubric-v3 from v2's head: simulator-4 for WS4,
 *    simulator-5 for WS1 stage (b) (the first runs after Meg can change
 *    builds), simulator-6 for WS1 stage (c) onwards.
 *
 * Simulator history:
 *  simulator-1: smoke test and pilot.
 *  simulator-2: search reply mirrors the UI (build cards only, or the
 *    empty-state text), Meg's part chips are shown, accept needs an
 *    on-screen build. The persona is deliberately NOT told that chat can't
 *    change the builds panel: a real user isn't told either.
 *  simulator-3: the screen lists all six parts of each build, like the card.
 *  simulator-4: simulator-3 plus the refine-chip action (WS4): the persona can
 *    click Quieter / Cheaper / More premium / Different colour / Wireless /
 *    Smaller under the selected build. Clicks only work when a build is on
 *    screen, but the persona's instructions describe the buttons from turn 1.
 *  simulator-5: simulator-4 plus applying Meg's chat actions (WS1, HQ-approved
 *    2 Dec): chat sends the builds on screen, and a "show_builds" action
 *    replaces them exactly as the configurator does, with the same
 *    "(via Meg)" change line. Persona, judge and rubric are unchanged.
 *  simulator-6: simulator-5 plus Meg's stage (c) actions (WS1, HQ-approved
 *    5 Dec): "replace_selected" changes one part of the selected card in
 *    place (it stays selected), and "select_build" selects a card, exactly
 *    as the configurator does, each with the same "(via Meg)" change line.
 *    Persona, judge and rubric are unchanged.
 * (The first runs recorded simulator-2/3 as "sim-v2"/"sim-v3"; see
 * eval/v2/runs/README.md.)
 */
export const SIM_VERSION = "simulator-6";

/** Must equal RUBRIC_VERSION in ./judge.ts (checked by the freeze test). */
export const FROZEN_RUBRIC_VERSION = "rubric-v3";
