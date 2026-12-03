import { describe, expect, it } from "vitest";

import { frozenCatalog, fullCatalog } from "@/data";
import { extractedKeyboardIntentSchema } from "@/lib/ai";
import { getComponentColours, validateBuildSelectionFromIds } from "@/lib/components";
import {
  applyHardConstraints,
  deriveConstraintsFromMessage,
  findNamedParts,
  generateRecommendationsFromIntent,
  generateRecommendationsFromMessage,
  resolvePartName,
  type HardConstraints,
} from "@/lib/recommendations";
import type { KeyboardComponent } from "@/lib/types";

/**
 * v2 WS1 stage (b), finding #2-#4: hard constraints filter the catalogue, and
 * an empty result names the requirement that emptied it.
 */

const intent = (overrides: Record<string, unknown> = {}) =>
  extractedKeyboardIntentSchema.parse({
    budget: null,
    layout: null,
    soundProfile: null,
    useCase: "unknown",
    switchTechnology: null,
    beginnerFriendly: null,
    priorities: [],
    constraints: [],
    colour: null,
    clarificationNeeded: false,
    clarificationQuestion: null,
    ...overrides,
  });

const myr = (amount: number) => ({ amount, currency: "MYR", label: null });

async function search(
  catalog: readonly KeyboardComponent[],
  overrides: Record<string, unknown>,
  constraints?: HardConstraints,
) {
  return generateRecommendationsFromIntent(
    { intent: intent(overrides), source: "structured" },
    { catalogComponents: catalog, constraints },
  );
}

const byId = new Map(fullCatalog.map((component) => [component.id, component]));

describe("applyHardConstraints", () => {
  it("wireless keeps only wireless or tri-mode PCBs", () => {
    const pcbs = applyHardConstraints(fullCatalog, { connection: "wireless" }).filter(
      (component) => component.category === "pcb",
    );

    expect(pcbs.length).toBeGreaterThan(0);
    for (const pcb of pcbs) {
      expect(pcb.category === "pcb" && pcb.connection).not.toBe("wired");
    }
  });

  it("keycap colour keeps only keycaps tagged with that colour", () => {
    const keycaps = applyHardConstraints(fullCatalog, { keycapColours: ["purple"] }).filter(
      (component) => component.category === "keycap",
    );

    expect(keycaps.length).toBeGreaterThan(0);
    for (const keycap of keycaps) {
      expect(getComponentColours(keycap)).toContain("purple");
    }
  });

  it("a named part becomes the only candidate in its category; an excluded part is gone", () => {
    const constrained = applyHardConstraints(fullCatalog, {
      includePartIds: ["switch_gateron_oil_king"],
      excludePartIds: ["case_gmk67_65_plastic"],
    });

    expect(
      constrained.filter((component) => component.category === "switch").map((c) => c.id),
    ).toEqual(["switch_gateron_oil_king"]);
    expect(constrained.some((component) => component.id === "case_gmk67_65_plastic")).toBe(false);
    expect(constrained.some((component) => component.category === "keycap")).toBe(true);
  });

  it("no constraints is a no-op", () => {
    expect(applyHardConstraints(fullCatalog, {})).toEqual(fullCatalog);
    expect(applyHardConstraints(fullCatalog, undefined)).toEqual(fullCatalog);
  });
});

describe("search with hard constraints", () => {
  it("wireless 75% never returns a wired PCB", async () => {
    const result = await search(fullCatalog, { layout: "75" }, { connection: "wireless" });

    expect(result.recommendations.length).toBeGreaterThan(0);
    for (const build of result.recommendations) {
      expect(build.components.pcb.connection).not.toBe("wired");
    }
  });

  it("wireless 75% on the frozen catalogue says the connection is what blocks it", async () => {
    const result = await search(frozenCatalog, { layout: "75" }, { connection: "wireless" });

    expect(result.recommendations).toHaveLength(0);
    expect(result.blocker?.kind).toBe("connection");
    expect(result.explanations.join(" ")).toContain("wireless");
  });

  it("a named switch is in every build; an excluded switch is in none", async () => {
    const included = await search(fullCatalog, { layout: "65" }, {
      includePartIds: ["switch_gateron_oil_king"],
    });
    const excluded = await search(fullCatalog, { layout: "65" }, {
      excludePartIds: ["switch_gateron_milky_yellow_pro"],
    });

    expect(included.recommendations.length).toBeGreaterThan(0);
    for (const build of included.recommendations) {
      expect(build.componentIds.switch).toBe("switch_gateron_oil_king");
    }
    expect(excluded.recommendations.length).toBeGreaterThan(0);
    for (const build of excluded.recommendations) {
      expect(build.componentIds.switch).not.toBe("switch_gateron_milky_yellow_pro");
    }
  });

  it("a colour no keycap has names colour as the blocker", async () => {
    const result = await search(frozenCatalog, { layout: "65" }, { keycapColours: ["pink"] });

    expect(result.recommendations).toHaveLength(0);
    expect(result.blocker?.kind).toBe("colour");
  });

  it("a named part that cannot fit the other requirements names that part", async () => {
    const result = await search(frozenCatalog, { layout: "65" }, {
      includePartIds: ["case_gmk61_60_abs"],
    });

    expect(result.recommendations).toHaveLength(0);
    expect(result.blocker?.kind).toBe("named_part");
    expect(result.blocker?.message).toContain("GMK61");
  });

  it("too small a budget gives a budget blocker and a real, valid closest build", async () => {
    const result = await search(frozenCatalog, { layout: "65", budget: myr(200) });

    expect(result.recommendations).toHaveLength(0);
    expect(result.blocker?.kind).toBe("budget");

    const closest = result.closestOverBudget;
    expect(closest).toBeDefined();
    expect(closest!.overBy).toBeCloseTo(closest!.estimatedPrice - 200, 2);
    expect(
      validateBuildSelectionFromIds({ componentIds: closest!.componentIds }, frozenCatalog).isValid,
    ).toBe(true);
  });

  it("results with builds carry no blocker", async () => {
    const result = await search(frozenCatalog, { layout: "65", budget: myr(400) });

    expect(result.recommendations.length).toBeGreaterThan(0);
    expect(result.blocker).toBeUndefined();
    expect(result.closestOverBudget).toBeUndefined();
  });
});

describe("part names", () => {
  it("finds named switches and cases, and 'no' before a name excludes it", () => {
    expect(
      findNamedParts("I want Oil King or Boba switches, no milky yellow", fullCatalog),
    ).toEqual({
      includePartIds: ["switch_gateron_oil_king", "switch_gazzew_boba_u4t"],
      excludePartIds: ["switch_gateron_milky_yellow_pro"],
    });
    expect(findNamedParts("Lucky65 aluminium build", fullCatalog).includePartIds).toEqual([
      "case_lucky65_v3_65_aluminum",
    ]);
    expect(findNamedParts("Akko Penguin please", fullCatalog).includePartIds).toEqual([
      "switch_akko_penguin_silent",
    ]);
  });

  it("ordinary words are not part names", () => {
    for (const message of [
      "a silent keyboard for office",
      "quiet red keyboard under rm300",
      "pastel purple 65% keyboard",
      "something like a Q1",
    ]) {
      expect(findNamedParts(message, fullCatalog), message).toEqual({
        includePartIds: [],
        excludePartIds: [],
      });
    }
  });

  it("resolves typed names, narrows by a category word, and finds nothing for parts we don't stock", () => {
    expect(resolvePartName("Oil King", fullCatalog).map((c) => c.id)).toEqual([
      "switch_gateron_oil_king",
    ]);
    expect(resolvePartName("Lucky65 case", fullCatalog).map((c) => c.id)).toEqual([
      "case_lucky65_v3_65_aluminum",
    ]);
    expect(resolvePartName("Keychron Q1", fullCatalog)).toEqual([]);
    expect(resolvePartName("GMK Olivia", fullCatalog)).toEqual([]);
  });
});

describe("constraints from a search-box message", () => {
  it("takes wireless as a requirement, but not 'if possible', and never takes colour", () => {
    expect(deriveConstraintsFromMessage("wireless 75% keyboard", fullCatalog).connection).toBe(
      "wireless",
    );
    expect(
      deriveConstraintsFromMessage("75% layout, wireless if possible", fullCatalog).connection,
    ).toBeUndefined();
    expect(
      deriveConstraintsFromMessage("purple keycaps please", fullCatalog).keycapColours,
    ).toBeUndefined();
  });

  it("the message path applies them: wireless 75% returns no wired PCB", async () => {
    const result = await generateRecommendationsFromMessage(
      { message: "wireless 75% keyboard" },
      { catalogComponents: fullCatalog },
    );

    for (const build of result.recommendations) {
      expect(byId.get(build.componentIds.pcb)?.category === "pcb" && build.components.pcb.connection).not.toBe("wired");
    }
  });
});
