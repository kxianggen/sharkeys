import { describe, expect, it } from "vitest";

import { frozenCatalog, fullCatalog } from "@/data";
import { extractedKeyboardIntentSchema, prepareIntentMatches } from "@/lib/ai";
import { searchComponents } from "@/lib/components";
import { generateRecommendationsFromIntent } from "@/lib/recommendations";
import type { KeyboardComponent } from "@/lib/types";

/**
 * v2 WS1 stage (a). The live site reads the catalogue from Supabase, whose row
 * order is not the seed order. Recommendations used to depend on that order:
 * "65% under RM350" on the reversed full catalogue returned NO build, while the
 * seed order returned three (WS0 finding #1). Same parts in, same builds out.
 */

type IntentOverrides = Partial<{
  layout: "65" | "75";
  budget: { amount: number; currency: "MYR"; label: null };
  soundProfile: "creamy" | "silent" | "clacky";
  useCase: "gaming" | "office";
}>;

const intent = (overrides: IntentOverrides) =>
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

const myr = (amount: number) => ({ amount, currency: "MYR" as const, label: null });

const cases = [
  { label: "65% under RM350", intent: intent({ layout: "65", budget: myr(350) }) },
  { label: "creamy 65% gaming", intent: intent({ layout: "65", soundProfile: "creamy", useCase: "gaming" }) },
  { label: "silent office", intent: intent({ soundProfile: "silent", useCase: "office" }) },
  { label: "75%, no budget", intent: intent({ layout: "75" }) },
  { label: "GMK67 kit under RM400", intent: intent({ budget: myr(400) }), kitId: "gmk67" },
];

function shuffle<T>(items: readonly T[], seed: number): T[] {
  let state = seed;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

const orders = (catalog: readonly KeyboardComponent[]) => [
  { name: "reversed", parts: [...catalog].reverse() },
  ...[1, 2, 3, 4, 5].map((seed) => ({ name: `shuffle${seed}`, parts: shuffle(catalog, seed) })),
];

async function buildIds(
  testCase: (typeof cases)[number],
  catalog: readonly KeyboardComponent[],
) {
  const result = await generateRecommendationsFromIntent(
    { intent: testCase.intent, source: "fallback_error", kitId: testCase.kitId },
    { catalogComponents: catalog },
  );

  return result.recommendations.map((build) => build.componentIds);
}

async function prices(
  testCase: (typeof cases)[number],
  catalog: readonly KeyboardComponent[],
) {
  const result = await generateRecommendationsFromIntent(
    { intent: testCase.intent, source: "fallback_error", kitId: testCase.kitId },
    { catalogComponents: catalog },
  );

  return result.recommendations.map((build) => build.estimatedPrice);
}

describe.each([
  ["frozen", frozenCatalog],
  ["full", fullCatalog],
] as const)("catalogue row order does not change results (%s catalogue)", (_name, catalog) => {
  it.each(cases)("$label: same candidates and builds for every row order", async (testCase) => {
    const seedCandidates = prepareIntentMatches(testCase.intent, catalog).candidateComponentIds;
    const seedBuilds = await buildIds(testCase, catalog);

    expect(seedBuilds.length).toBeGreaterThan(0);

    for (const order of orders(catalog)) {
      expect(
        prepareIntentMatches(testCase.intent, order.parts).candidateComponentIds,
        order.name,
      ).toEqual(seedCandidates);
      expect(await buildIds(testCase, order.parts), order.name).toEqual(seedBuilds);
    }
    // Several full assemblies per case: ~2.4 s alone for "silent office" on
    // the full catalogue, over the 5 s default when the whole suite runs.
  }, 20_000);

  it("65% under RM350 still finds builds within budget in reversed order", async () => {
    const found = await prices(cases[0]!, [...catalog].reverse());

    expect(found.length).toBeGreaterThan(0);
    for (const price of found) {
      expect(price).not.toBeNull();
      expect(price!).toBeLessThanOrEqual(350);
    }
  });

  it("the RM281 GMK67 build is found in reversed order", async () => {
    expect(await prices(cases[4]!, [...catalog].reverse())).toContain(281);
  });
});

describe("unknown sound does not count as a sound match", () => {
  it("a creamy request on the full catalogue only gets creamy switch candidates", () => {
    const byId = new Map(fullCatalog.map((component) => [component.id, component]));
    const switches = prepareIntentMatches(cases[1]!.intent, fullCatalog)
      .candidateComponentIds.switch;

    expect(switches.length).toBeGreaterThan(0);
    for (const id of switches) {
      expect(byId.get(id)?.soundProfile, id).toBe("creamy");
    }
  });

  it("when no switch has the requested profile, unknown-sound switches still fill the window", () => {
    const noClackySwitches = fullCatalog.filter(
      (component) => !(component.category === "switch" && component.soundProfile === "clacky"),
    );
    const switches = prepareIntentMatches(
      intent({ soundProfile: "clacky" }),
      noClackySwitches,
    ).candidateComponentIds.switch;

    expect(switches.length).toBeGreaterThan(0);
  });
});

describe("budget rescue", () => {
  it("puts the two cheapest matching switches in the window when there is a budget", () => {
    const budgetIntent = intent({ budget: myr(400) });
    const window = prepareIntentMatches(budgetIntent, fullCatalog).candidateComponentIds.switch;
    const cheapest = searchComponents(
      { category: "switch", maxPrice: 400, currency: "MYR" },
      fullCatalog,
    )
      .filter((component) => component.price !== undefined)
      // Equal prices are common (one vendor's switch family); ties go by id.
      .sort(
        (left, right) =>
          left.price! - right.price! || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
      )
      .slice(0, 2)
      .map((component) => component.id);

    expect(cheapest).toHaveLength(2);
    expect(window).toEqual(expect.arrayContaining(cheapest));
  });

  it("is a no-op without a budget: the window is the first six matches in catalogue order", () => {
    const window = prepareIntentMatches(intent({ layout: "75" }), frozenCatalog)
      .candidateComponentIds.keycap;
    const firstSix = searchComponents({ category: "keycap", layout: "75" }, frozenCatalog)
      .slice(0, 6)
      .map((component) => component.id);

    expect(window).toEqual(firstSix);
  });
});
