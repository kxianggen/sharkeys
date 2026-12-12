import { zodResponsesFunction } from "openai/helpers/zod";
import { z } from "zod";

import { extractedKeyboardIntentSchema } from "@/lib/ai/intent-schema";
import {
  getComponentColours,
  validateBuildSelectionFromIds,
} from "@/lib/components";
import { resolvePartName } from "@/lib/recommendations/constraints";
import type { HardConstraints } from "@/lib/recommendations/constraints";
import type {
  RecommendationComponentIds,
  RecommendationResult,
  ValidatedRecommendationBuild,
} from "@/lib/recommendations/schemas";
import { generateRecommendationsFromIntent } from "@/lib/recommendations/service";
import {
  componentCategorySchema,
  requiredComponentCategories as componentCategories,
  componentColourSchema,
  keyboardLayoutSchema,
  soundProfileSchema,
  switchTechnologySchema,
  type ComponentCategory,
  type KeyboardComponent,
} from "@/lib/types";

import type { ScreenBuild } from "./prompt";

/**
 * v2 WS1 stage (b): the tools Meg can call.
 *
 * Every fact Meg states must come from a tool result, the builds on screen,
 * or the deterministic facts. Each tool records what it returned in the
 * per-turn ledger; the guard checks the final answer against it.
 *
 * Builds only ever come from the recommendation engine, which validates each
 * one with the rule engine. Compatibility answers only come from the rule
 * engine (`check_compatibility`). The model never approves anything.
 */

const maxPartResults = 8;
const maxBuildResults = 3;

export type LedgerBuild = {
  ref: string;
  searchId: number;
  result: RecommendationResult;
  index: number;
};

export type ToolCallRecord = {
  name: string;
  ok: boolean;
  // search_builds only: how many builds came back, and the blocker if none.
  builds?: number;
  blocker?: string;
  // Internal trace only (the API route strips it): why a call failed.
  error?: string;
  // swap_part only: whether the rule engine passed the new build.
  fits?: boolean;
};

// v2 WS1 stage (c): a change to the screen other than replacing all builds.
export type ScreenChange =
  | { type: "replace_selected"; index: number; build: ValidatedRecommendationBuild; note: string }
  | { type: "select_build"; index: number; note: string };

export type AgentLedger = {
  partIds: Set<string>;
  // Integer cents, so "RM 130" and "MYR130.00" compare equal.
  amounts: Set<string>;
  builds: Map<string, LedgerBuild>;
  searches: RecommendationResult[];
  compatibilityChecked: boolean;
  shown: { refs: string[]; note: string } | null;
  screenChange: ScreenChange | null;
  calls: ToolCallRecord[];
};

/** At most one change to the user's screen per reply. */
export function hasScreenChange(ledger: AgentLedger) {
  return Boolean(ledger.shown || ledger.screenChange);
}

export function createLedger(): AgentLedger {
  return {
    partIds: new Set(),
    amounts: new Set(),
    builds: new Map(),
    searches: [],
    compatibilityChecked: false,
    shown: null,
    screenChange: null,
    calls: [],
  };
}

export function toCents(value: number | null | undefined): string | null {
  return typeof value === "number" && Number.isFinite(value)
    ? String(Math.round(value * 100))
    : null;
}

function addAmount(ledger: AgentLedger, value: number | null | undefined) {
  const cents = toCents(value);
  if (cents) ledger.amounts.add(cents);
}

// ── Tool argument schemas (strict: every key present, null when unused) ─────

const categorySchema = componentCategorySchema;

const searchPartsArgs = z.object({
  query: z
    .string()
    .nullable()
    .describe("Part name or words to match, e.g. 'Oil King' or 'silent switch'. Null to list by filters."),
  category: categorySchema.nullable(),
  ids: z.array(z.string()).nullable().describe("Exact part ids to look up, e.g. from the builds on screen."),
  soundProfile: soundProfileSchema.nullable(),
  maxPriceRM: z.number().nullable(),
});

const searchBuildsArgs = z.object({
  layout: keyboardLayoutSchema.nullable(),
  budgetMaxRM: z.number().nullable().describe("The most the whole build may cost, in RM."),
  soundProfile: soundProfileSchema.nullable(),
  switchTechnology: switchTechnologySchema.nullable(),
  useCase: extractedKeyboardIntentSchema.shape.useCase.nullable(),
  connection: z.enum(["wireless", "wired"]).nullable().describe("Only when the user requires it."),
  keycapColours: z.array(componentColourSchema).nullable().describe("Only when the user asks for a keycap colour."),
  includeParts: z.array(z.string()).nullable().describe("Part names or ids every build must use."),
  excludeParts: z.array(z.string()).nullable().describe("Part names or ids no build may use."),
  kitId: z.string().nullable().describe("Keep the same kit as a build on screen (its case's kit id)."),
  ranking: z.enum(["default", "cheaper", "premium"]).nullable(),
  // Search-and-show in one step (DEV run 1: three model calls ran past 7 s).
  show: z
    .boolean()
    .nullable()
    .describe("True to put the builds found on the user's screen right away (only where canShowBuilds)."),
  note: z
    .string()
    .nullable()
    .describe("With show: one short line saying what changed, e.g. 'Cheaper builds under RM300'."),
});

const checkCompatibilityArgs = z.object({
  case: z.string().nullable(),
  pcb: z.string().nullable(),
  plate: z.string().nullable(),
  switch: z.string().nullable(),
  keycap: z.string().nullable(),
  stabilizer: z.string().nullable(),
});

const swapPartArgs = z.object({
  category: categorySchema.describe("Which part of the selected build to change."),
  part: z.string().describe("The new part's name or id, e.g. 'Oil King'."),
  note: z.string().nullable().describe("One short line for the user, e.g. 'Oil King switches instead'."),
});

const selectBuildArgs = z.object({
  build: z.number().int().min(1).max(6).describe("The build's number on screen (1 = Build 1)."),
});

const showBuildsArgs = z.object({
  refs: z.array(z.string()).min(1).max(maxBuildResults).describe("Build refs from search_builds in this turn, best first."),
  note: z.string().describe("One short line for the user saying what changed, e.g. 'Cheaper builds under RM300'."),
});

export function buildAgentTools(canShowBuilds: boolean, hasScreenBuilds = false) {
  const tools = [
    zodResponsesFunction({
      name: "search_parts",
      description:
        "Look up catalogue parts by name, id, category, sound or price. Returns the only part facts you may state.",
      parameters: searchPartsArgs,
    }),
    zodResponsesFunction({
      name: "search_builds",
      description:
        "Find complete builds with the recommendation engine. Every build returned is validated by the rule engine. If none fit, returns the requirement that blocks it and the closest build over budget. With show: true (where canShowBuilds), the builds found replace the ones on screen.",
      parameters: searchBuildsArgs,
    }),
    zodResponsesFunction({
      name: "check_compatibility",
      description:
        "Ask the rule engine whether parts fit together. Give part ids or part names, one per slot (e.g. the screen build's case id and the PCB the user named). The only source for any 'fits' or 'compatible' claim.",
      parameters: checkCompatibilityArgs,
    }),
  ];

  if (canShowBuilds) {
    tools.push(
      zodResponsesFunction({
        name: "show_builds",
        description:
          "Replace the builds on the user's screen with builds from search_builds in this turn. The only way to change their builds.",
        parameters: showBuildsArgs,
      }) as unknown as (typeof tools)[number],
    );
  }

  // Stage (c): change one card, or pick one, where builds are on screen.
  if (canShowBuilds && hasScreenBuilds) {
    tools.push(
      zodResponsesFunction({
        name: "swap_part",
        description:
          "Change one part of the selected build on screen and keep the rest (e.g. 'this build but with Oil Kings'). The rule engine checks the whole new build: if it fits, it replaces the selected card; if not, nothing changes and you get the problems.",
        parameters: swapPartArgs,
      }) as unknown as (typeof tools)[number],
      zodResponsesFunction({
        name: "select_build",
        description: "Select a build on screen by its number, when the user picks one (e.g. 'show me build 2', 'I'll take the third').",
        parameters: selectBuildArgs,
      }) as unknown as (typeof tools)[number],
    );
  }

  return tools;
}

// ── Compact facts ────────────────────────────────────────────────────────────

export function compactPart(component: KeyboardComponent) {
  const base = {
    id: component.id,
    category: component.category,
    name: component.name,
    brand: component.brand,
    priceRM: component.price ?? null,
    soundProfile: component.soundProfile ?? null,
    kitId: typeof component.metadata?.kitId === "string" ? component.metadata.kitId : null,
    kitLocked: component.metadata?.kitLock === true,
  };

  switch (component.category) {
    case "case":
      return { ...base, layouts: component.layouts, mounts: component.caseMountSupport };
    case "pcb":
      return {
        ...base,
        layouts: component.layouts,
        connection: component.connection,
        hotswap: component.hotswap,
        switchTechnologies: component.switchTechnologySupport,
        stabilizerTypes: component.stabilizerTypeSupport,
      };
    case "plate":
      return { ...base, layouts: component.layouts, switchTechnologies: component.switchTechnologySupport };
    case "switch":
      return { ...base, switchTechnology: component.switchTechnology, actuationForceG: component.actuationForceG ?? null };
    case "keycap":
      return { ...base, profile: component.keycapProfile, colours: getComponentColours(component) };
    case "stabilizer":
      return { ...base, stabilizerType: component.stabilizerType, layouts: component.supportedLayouts };
    default:
      return base;
  }
}

function notePart(ledger: AgentLedger, component: KeyboardComponent) {
  ledger.partIds.add(component.id);
  addAmount(ledger, component.price);
}

// ── Tool execution ───────────────────────────────────────────────────────────

export type ToolContext = {
  catalog: readonly KeyboardComponent[];
  ledger: AgentLedger;
  canShowBuilds: boolean;
  // The builds on the user's screen (stage c: swap_part, select_build).
  screenBuilds?: readonly ScreenBuild[];
};

export async function runAgentTool(
  name: string,
  rawArguments: string,
  context: ToolContext,
): Promise<unknown> {
  let output: unknown;

  try {
    const args = JSON.parse(rawArguments || "{}");

    switch (name) {
      case "search_parts":
        output = searchParts(searchPartsArgs.parse(args), context);
        break;
      case "search_builds":
        output = await searchBuilds(searchBuildsArgs.parse(args), context);
        break;
      case "check_compatibility":
        output = checkCompatibility(checkCompatibilityArgs.parse(args), context);
        break;
      case "show_builds":
        output = showBuilds(showBuildsArgs.parse(args), context);
        break;
      case "swap_part":
        output = await swapPart(swapPartArgs.parse(args), context);
        break;
      case "select_build":
        output = selectBuild(selectBuildArgs.parse(args), context);
        break;
      default:
        output = { error: `Unknown tool "${name}".` };
    }
  } catch (error) {
    output = { error: error instanceof Error ? error.message : "Tool arguments were not valid." };
  }

  const record = output as { error?: unknown; builds?: unknown[]; blocker?: { kind?: string }; fits?: unknown };
  const failed = typeof output === "object" && output !== null && "error" in output;

  context.ledger.calls.push({
    name,
    ok: !failed,
    ...(failed ? { error: String(record.error).slice(0, 200) } : {}),
    ...(name === "search_builds" && Array.isArray(record?.builds)
      ? { builds: record.builds.length, ...(record.blocker?.kind ? { blocker: record.blocker.kind } : {}) }
      : {}),
    ...(name === "swap_part" && typeof record?.fits === "boolean" ? { fits: record.fits } : {}),
  });

  return output;
}

function searchParts(
  args: z.infer<typeof searchPartsArgs>,
  { catalog, ledger }: ToolContext,
) {
  let matches: KeyboardComponent[];

  if (args.ids && args.ids.length > 0) {
    const wanted = new Set(args.ids);
    matches = catalog.filter((component) => wanted.has(component.id));
  } else {
    const named = args.query ? resolvePartName(args.query, catalog) : [];
    const words = (args.query ?? "")
      .toLowerCase()
      .split(/[^a-z0-9%]+/)
      .filter((word) => word.length > 2);

    matches = named.length > 0
      ? named
      : catalog.filter((component) => {
          if (words.length === 0) return true;
          const haystack = `${component.name} ${component.brand} ${component.description ?? ""} ${component.soundProfile ?? ""} ${component.category}`.toLowerCase();
          return words.some((word) => haystack.includes(word));
        });
  }

  matches = matches.filter(
    (component) =>
      (!args.category || component.category === args.category) &&
      (!args.soundProfile || component.soundProfile === args.soundProfile) &&
      (args.maxPriceRM === null || (component.price ?? Infinity) <= args.maxPriceRM),
  );

  const parts = matches.slice(0, maxPartResults);
  parts.forEach((component) => notePart(ledger, component));

  return parts.length > 0
    ? { parts: parts.map(compactPart), more: Math.max(0, matches.length - parts.length) }
    : { parts: [], note: "No part in our catalogue matches. Say so; do not suggest parts we do not stock." };
}

function resolveNames(names: string[] | null, catalog: readonly KeyboardComponent[]) {
  const ids: string[] = [];
  const unresolved: string[] = [];

  for (const name of names ?? []) {
    const exact = catalog.find((component) => component.id === name);
    const found = exact ? [exact] : resolvePartName(name, catalog);

    if (found.length === 0) {
      unresolved.push(name);
    } else {
      ids.push(...found.map((component) => component.id));
    }
  }

  return { ids: [...new Set(ids)], unresolved };
}

async function searchBuilds(
  args: z.infer<typeof searchBuildsArgs>,
  { catalog, ledger, canShowBuilds }: ToolContext,
) {
  const include = resolveNames(args.includeParts, catalog);
  const exclude = resolveNames(args.excludeParts, catalog);

  if (include.unresolved.length > 0) {
    return {
      builds: [],
      blocker: {
        kind: "named_part",
        message: `${include.unresolved.join(", ")} is not in our catalogue, so no build can include it.`,
      },
      unresolvedNames: include.unresolved,
    };
  }

  const constraints: HardConstraints = {
    ...(args.connection ? { connection: args.connection } : {}),
    ...(args.keycapColours && args.keycapColours.length > 0 ? { keycapColours: args.keycapColours } : {}),
    ...(include.ids.length > 0 ? { includePartIds: include.ids } : {}),
    ...(exclude.ids.length > 0 ? { excludePartIds: exclude.ids } : {}),
  };

  const intent = extractedKeyboardIntentSchema.parse({
    budget: args.budgetMaxRM !== null ? { amount: args.budgetMaxRM, currency: "MYR", label: null } : null,
    layout: args.layout,
    soundProfile: args.soundProfile,
    useCase: args.useCase ?? "unknown",
    beginnerFriendly: null,
    switchTechnology: args.switchTechnology,
    colour: args.keycapColours && args.keycapColours.length > 0 ? args.keycapColours : null,
    priorities: [
      ...(args.budgetMaxRM !== null || args.ranking === "cheaper" ? (["budget"] as const) : []),
      ...(args.connection === "wireless" ? (["wireless"] as const) : []),
    ],
    constraints: [],
    clarificationNeeded: false,
    clarificationQuestion: null,
  });

  const result = await generateRecommendationsFromIntent(
    {
      intent,
      source: "structured",
      ...(args.ranking === "cheaper" || args.ranking === "premium" ? { chip: args.ranking } : {}),
      ...(args.kitId ? { kitId: args.kitId } : {}),
    },
    { catalogComponents: catalog, constraints, maxRecommendations: maxBuildResults },
  );

  const searchId = ledger.searches.length;
  ledger.searches.push(result);

  const builds = result.recommendations.map((build, index) => {
    const ref = `s${searchId + 1}b${index + 1}`;
    ledger.builds.set(ref, { ref, searchId, result, index });
    addAmount(ledger, build.estimatedPrice);

    for (const category of componentCategories) {
      notePart(ledger, build.components[category]);
    }

    return {
      ref,
      totalRM: build.estimatedPrice,
      parts: Object.fromEntries(
        componentCategories.map((category) => [
          category,
          { id: build.componentIds[category], name: build.components[category].name },
        ]),
      ),
    };
  });

  if (result.closestOverBudget) {
    addAmount(ledger, result.closestOverBudget.estimatedPrice);
    addAmount(ledger, result.closestOverBudget.overBy);

    for (const id of Object.values(result.closestOverBudget.componentIds)) {
      const component = catalog.find((part) => part.id === id);
      if (component) notePart(ledger, component);
    }
  }

  const shown = Boolean(args.show && canShowBuilds && builds.length > 0 && !hasScreenChange(ledger));

  if (shown) {
    ledger.shown = {
      refs: builds.map((build) => build.ref),
      note: (args.note ?? "").trim().slice(0, 200) || "Updated by Meg",
    };
  }

  return {
    builds,
    ...(shown ? { shownOnScreen: true } : {}),
    ...(result.blocker ? { blocker: result.blocker } : {}),
    ...(result.closestOverBudget
      ? {
          closestOverBudget: {
            totalRM: result.closestOverBudget.estimatedPrice,
            overByRM: result.closestOverBudget.overBy,
            componentIds: result.closestOverBudget.componentIds,
          },
        }
      : {}),
    ...(exclude.unresolved.length > 0 ? { ignoredExclusions: exclude.unresolved } : {}),
  };
}

const slotWords = new Set(["case", "pcb", "plate", "switch", "switches", "keycap", "keycaps", "stab", "stabs", "stabilizer", "stabilizers", "stabiliser", "stabilisers", "the", "this", "my"]);

/**
 * Within one slot: every typed word appears in the name (hyphens and
 * underscores ignored). Failing that, the one part that matches clearly most
 * of the words (at least 2 and 60%), e.g. a made-up id like
 * "pcb_hall_effect_magnetic_60_percent_hotswap" (DEV 12 s run, m119).
 * A part found the second way is reported as a guess.
 */
function looseNameMatch(given: string, inSlot: readonly KeyboardComponent[]) {
  const words = given
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter((word) => word.length > 1 && !slotWords.has(word));

  if (words.length === 0) return undefined;

  const scored = inSlot
    .map((part) => {
      const name = `${part.brand} ${part.name}`.toLowerCase().replace(/[-_]/g, " ");
      return { part, hits: words.filter((word) => name.includes(word)).length };
    })
    .sort((a, b) => b.hits - a.hits);
  const [best, second] = scored;

  if (!best || best.hits === 0) return undefined;
  if (best.hits === words.length) return { part: best.part, guessed: false };
  if (best.hits >= 2 && best.hits / words.length >= 0.6 && best.hits > (second?.hits ?? 0)) {
    return { part: best.part, guessed: true };
  }
  return undefined;
}

/**
 * One part for one slot: an exact id, then the catalogue name matcher, then
 * the word match (a clear best guess is flagged). Shared by
 * check_compatibility and swap_part.
 */
export function resolveSlotPart(
  given: string,
  category: ComponentCategory,
  catalog: readonly KeyboardComponent[],
): { component: KeyboardComponent; guessed: boolean } | { component: null; wrongCategory?: string } {
  const byId = catalog.find((part) => part.id === given);

  if (byId) {
    return byId.category === category
      ? { component: byId, guessed: false }
      : { component: null, wrongCategory: byId.category };
  }

  const inSlot = catalog.filter((part) => part.category === category);
  const named = resolvePartName(given, inSlot)[0];
  if (named) return { component: named, guessed: false };

  const loose = looseNameMatch(given, inSlot);
  return loose ? { component: loose.part, guessed: loose.guessed } : { component: null };
}

function checkCompatibility(
  args: z.infer<typeof checkCompatibilityArgs>,
  { catalog, ledger }: ToolContext,
) {
  const componentIds: Partial<Record<ComponentCategory, string>> = {};
  const unknown: string[] = [];

  const checkedParts: Partial<Record<ComponentCategory, string>> = {};
  const guessed: string[] = [];

  for (const category of componentCategories) {
    const given = args[category];
    if (!given) continue;

    // An id, or a part name (DEV run 2, m119: a name made the check fail and
    // cost a round). Names are matched within the slot's category only.
    const found = resolveSlotPart(given, category, catalog);
    if (!found.component) {
      if (found.wrongCategory) {
        return { error: `${given} is a ${found.wrongCategory}, not a ${category}.` };
      }
      unknown.push(given);
      continue;
    }
    const component = found.component;
    if (found.guessed) guessed.push(`"${given}" was read as ${component.name}`);

    componentIds[category] = component.id;
    checkedParts[category] = component.name;
    notePart(ledger, component);
  }

  if (unknown.length > 0) {
    return { error: `Not in our catalogue: ${unknown.join(", ")}. Say we don't have it, or use search_parts for the closest part.` };
  }
  if (Object.keys(componentIds).length < 2) {
    return { error: "Give at least two parts to check." };
  }

  const verdict = validateBuildSelectionFromIds({ componentIds }, catalog);
  ledger.compatibilityChecked = true;

  // A partial set always "misses" the parts not given; only report the
  // problems between the parts that were asked about.
  const issues = verdict.issues.filter((issue) => !issue.code.startsWith("missing_"));

  return {
    checkedParts,
    ...(guessed.length > 0 ? { note: `${guessed.join("; ")}. Name the parts you checked.` } : {}),
    fits: issues.every((issue) => issue.severity !== "error"),
    problems: issues.filter((issue) => issue.severity === "error").map((issue) => issue.message),
    warnings: issues.filter((issue) => issue.severity === "warning").map((issue) => issue.message),
  };
}

function showBuilds(
  args: z.infer<typeof showBuildsArgs>,
  { ledger, canShowBuilds }: ToolContext,
) {
  if (!canShowBuilds) {
    return { error: "Builds cannot be changed on this page." };
  }

  const entries = args.refs.map((ref) => ledger.builds.get(ref));

  if (entries.some((entry) => !entry)) {
    return { error: "Only refs returned by search_builds in this turn can be shown." };
  }
  if (new Set(entries.map((entry) => entry!.searchId)).size > 1) {
    return { error: "All refs must come from the same search_builds call." };
  }

  ledger.shown = { refs: args.refs, note: args.note.trim().slice(0, 200) || "Updated by Meg" };

  return { shown: args.refs.length };
}

/**
 * swap_part: the selected build with one part changed. The new build is
 * assembled by the recommendation engine from exactly those six parts, so
 * the rule engine validates it like any other build; if it doesn't fit,
 * nothing on screen changes.
 */
async function swapPart(
  args: z.infer<typeof swapPartArgs>,
  { catalog, ledger, canShowBuilds, screenBuilds = [] }: ToolContext,
) {
  if (!canShowBuilds) return { error: "Builds cannot be changed on this page." };
  if (hasScreenChange(ledger)) return { error: "The screen was already changed in this reply; one change per reply." };

  const index = screenBuilds.findIndex((build) => build.selected);
  const selected = screenBuilds[index];

  if (!selected || selected.components.length !== componentCategories.length) {
    return { error: "No complete build is selected on screen." };
  }

  const found = resolveSlotPart(args.part, args.category, catalog);

  if (!found.component) {
    return {
      error: found.wrongCategory
        ? `${args.part} is a ${found.wrongCategory}, not a ${args.category}.`
        : `Not in our catalogue: ${args.part}. Say we don't have it, or use search_parts for the closest ${args.category}.`,
    };
  }

  const newPart = found.component;
  const oldPart = selected.components.find((part) => part.category === args.category)!;
  notePart(ledger, newPart);

  if (newPart.id === oldPart.id) {
    return { error: `${newPart.name} is already in the selected build.` };
  }

  const componentIds = Object.fromEntries(
    selected.components.map((part) => [part.category, part.category === args.category ? newPart.id : part.id]),
  ) as RecommendationComponentIds;

  // The engine's verdict on the whole new build. It is final.
  const verdict = validateBuildSelectionFromIds({ componentIds }, catalog);
  ledger.compatibilityChecked = true;
  const swapped = { category: args.category, from: oldPart.name, to: newPart.name };
  const guess = found.guessed ? { note: `"${args.part}" was read as ${newPart.name}. Name the part you used.` } : {};

  if (!verdict.isValid) {
    return {
      fits: false,
      swapped,
      problems: verdict.errors.map((issue) => issue.message),
      onScreen: "unchanged",
      ...guess,
    };
  }

  const intent = extractedKeyboardIntentSchema.parse({
    budget: null,
    layout: null,
    soundProfile: null,
    useCase: "unknown",
    beginnerFriendly: null,
    switchTechnology: null,
    colour: null,
    priorities: [],
    constraints: [],
    clarificationNeeded: false,
    clarificationQuestion: null,
  });
  const result = await generateRecommendationsFromIntent(
    { intent, source: "structured" },
    {
      catalogComponents: catalog,
      constraints: { includePartIds: Object.values(componentIds) },
      maxRecommendations: 1,
    },
  );
  const build = result.recommendations[0];

  // Kit rules can still refuse a set the pairwise checks allow.
  if (!build || componentCategories.some((category) => build.componentIds[category] !== componentIds[category])) {
    return {
      fits: false,
      swapped,
      problems: [result.blocker?.message ?? "Our build rules don't allow this combination."],
      onScreen: "unchanged",
      ...guess,
    };
  }

  addAmount(ledger, build.estimatedPrice);
  if (selected.totalRM !== null && build.estimatedPrice !== null) {
    addAmount(ledger, Math.abs(build.estimatedPrice - selected.totalRM));
  }
  componentCategories.forEach((category) => notePart(ledger, build.components[category]));

  ledger.screenChange = {
    type: "replace_selected",
    index,
    build,
    note: (args.note ?? "").trim().slice(0, 200) || `${newPart.name} instead of ${oldPart.name}`,
  };

  return {
    fits: true,
    swapped,
    shownOnScreen: true,
    totalRM: build.estimatedPrice,
    previousTotalRM: selected.totalRM,
    ...guess,
  };
}

/** select_build: pick a build that is already on screen. Nothing is searched. */
function selectBuild(
  args: z.infer<typeof selectBuildArgs>,
  { ledger, canShowBuilds, screenBuilds = [] }: ToolContext,
) {
  if (!canShowBuilds) return { error: "Builds cannot be changed on this page." };
  if (hasScreenChange(ledger)) return { error: "The screen was already changed in this reply; one change per reply." };

  const index = args.build - 1;
  const build = screenBuilds[index];

  if (!build) {
    return { error: `There are ${screenBuilds.length} builds on screen; build ${args.build} doesn't exist.` };
  }
  if (build.selected) {
    return { alreadySelected: true, label: build.label };
  }

  ledger.screenChange = { type: "select_build", index, note: `Build ${args.build} selected` };

  return { selected: `Build ${args.build}`, totalRM: build.totalRM, shownOnScreen: true };
}

/** The RecommendationResult the UI applies, built only from ledger builds. */
export function buildShownResult(ledger: AgentLedger): RecommendationResult | null {
  if (!ledger.shown) return null;

  const entries = ledger.shown.refs.map((ref) => ledger.builds.get(ref)!);
  const result = entries[0].result;

  return {
    ...result,
    recommendations: entries.map((entry) => result.recommendations[entry.index]),
  };
}
