import { z } from "zod";

import { getComponentColours } from "@/lib/components";
import {
  componentColourSchema,
  type ComponentCategory,
  type KeyboardComponent,
} from "@/lib/types";

/**
 * Hard constraints (v2 WS1, finding #2).
 *
 * The intent is a set of PREFERENCES: they rank builds. A hard constraint is
 * something the person said must (or must not) be in the build, so it filters
 * the catalogue before assembly. When a constraint leaves nothing, the result
 * says which one (see `blocker` in schemas.ts) instead of quietly returning
 * builds that ignore it.
 *
 * Kept separate from the extracted intent on purpose: that schema drives the
 * OpenAI extraction's structured output, and changing it would change what the
 * search box sends to the model.
 *
 * None of this decides compatibility. It only removes candidates; every build
 * that comes out still passes the rule engine exactly as before.
 */
export const hardConstraintsSchema = z
  .object({
    connection: z.enum(["wireless", "wired"]).optional(),
    keycapColours: z.array(componentColourSchema).min(1).optional(),
    includePartIds: z.array(z.string().min(1)).min(1).optional(),
    excludePartIds: z.array(z.string().min(1)).min(1).optional(),
  })
  .strict();

export type HardConstraints = z.infer<typeof hardConstraintsSchema>;

export type HardConstraintKey = keyof HardConstraints;

/** Checked in this order when deciding which constraint blocks a request. */
export const hardConstraintKeys: readonly HardConstraintKey[] = [
  "includePartIds",
  "excludePartIds",
  "connection",
  "keycapColours",
];

export function hasHardConstraints(constraints: HardConstraints | undefined) {
  return (
    constraints !== undefined &&
    hardConstraintKeys.some((key) => constraints[key] !== undefined)
  );
}

export function withoutConstraint(
  constraints: HardConstraints,
  key: HardConstraintKey,
): HardConstraints {
  const next = { ...constraints };
  delete next[key];
  return next;
}

/** The catalogue with every part the constraints rule out removed. */
export function applyHardConstraints(
  catalog: readonly KeyboardComponent[],
  constraints: HardConstraints | undefined,
): KeyboardComponent[] {
  if (!hasHardConstraints(constraints) || !constraints) {
    return [...catalog];
  }

  const excluded = new Set(constraints.excludePartIds ?? []);
  const included = new Set(constraints.includePartIds ?? []);
  const includedCategories = new Set<ComponentCategory>(
    catalog
      .filter((component) => included.has(component.id))
      .map((component) => component.category),
  );

  return catalog.filter((component) => {
    if (excluded.has(component.id)) return false;

    // A named part becomes the only candidate in its category.
    if (includedCategories.has(component.category) && !included.has(component.id)) {
      return false;
    }

    if (component.category === "pcb" && constraints.connection) {
      const allowed =
        constraints.connection === "wireless"
          ? ["wireless", "both"]
          : ["wired", "both"];
      if (!allowed.includes(component.connection)) return false;
    }

    if (component.category === "keycap" && constraints.keycapColours) {
      const tags = getComponentColours(component);
      if (!constraints.keycapColours.some((colour) => tags.includes(colour))) {
        return false;
      }
    }

    return true;
  });
}

// ---------------------------------------------------------------------------
// Part names
// ---------------------------------------------------------------------------

// Words that describe a part's type, material or feel rather than naming it.
// Stripped so "Gateron Oil King Linear Switch" is matched by "oil king".
const genericWords = new Set([
  "switch", "switches", "linear", "tactile", "clicky", "lubricated", "unlubed",
  "keycap", "keycaps", "set", "profile", "case", "pcb", "plate", "stabilizer",
  "stabilizers", "stabs", "kit", "hotswap", "tri-mode", "wired", "cnc",
  "aluminum", "aluminium", "abs", "plastic", "polycarbonate", "fr4", "brass",
  "steel", "pom", "custom", "full-size", "tkl", "qmk/via", "mx", "pbt", "oem",
  "xda", "cherry", "plate-mounted", "pcb-mounted", "screw-in", "clip-in",
  "pcb-mount", "shine-through", "magnetic", "he", "&", "and", "on", "the",
]);

// Single words too common in requests to count as a part name on their own
// ("a silent keyboard" must not mean "the Silent Peach switch").
const commonSingleWords = new Set([
  "silent", "quiet", "pro", "red", "blue", "brown", "black", "white", "yellow",
  "pink", "purple", "green", "grey", "gray", "silver", "gold", "frosted",
  "two", "tone", "deep", "heavy", "ultra", "raw", "zero", "box", "jade",
  "crystal", "wine", "sea", "sky", "parametric", "pearlescent", "metallic", "ti",
]);

// A category word in a typed name narrows the match ("Lucky65 case").
const categoryWords: Record<string, ComponentCategory> = {
  case: "case",
  pcb: "pcb",
  plate: "plate",
  switch: "switch",
  switches: "switch",
  keycap: "keycap",
  keycaps: "keycap",
  stab: "stabilizer",
  stabs: "stabilizer",
  stabilizer: "stabilizer",
  stabilizers: "stabilizer",
};

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[()]/g, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^[^a-z0-9]+|[^a-z0-9%/&-]+$/g, ""))
    .filter(Boolean);
}

/** The words that actually name a part: brand, type and material removed. */
export function corePartName(component: KeyboardComponent): string[] {
  const brandTokens = new Set(tokenize(component.brand));

  return tokenize(component.name).filter(
    (token) =>
      !brandTokens.has(token) &&
      !genericWords.has(token) &&
      !/^\d+%$/.test(token) &&
      !/^\d+%\/tkl$/.test(token),
  );
}

function containsPhrase(haystack: string[], phrase: string[]) {
  if (phrase.length === 0 || phrase.length > haystack.length) return -1;

  for (let i = 0; i + phrase.length <= haystack.length; i += 1) {
    if (phrase.every((token, j) => haystack[i + j] === token)) return i;
  }

  return -1;
}

/**
 * The shortest leading part of a part's core name that is safe to match on
 * its own: two words, or one distinctive word ("boba", "gmk67", "lucky65").
 */
function matchablePrefixes(core: string[]) {
  const prefixes: string[][] = [];

  if (core.length >= 2) prefixes.push(core.slice(0, 2));

  const first = core[0];
  if (
    first &&
    first.length >= 4 &&
    !commonSingleWords.has(first) &&
    (/\d/.test(first) || core.length === 1 || /^[a-z]+$/.test(first))
  ) {
    prefixes.push([first]);
  }

  return prefixes;
}

/**
 * Parts a person could mean by a name they typed ("Oil King", "boba",
 * "Lucky65 case"). Returns every match, so "milky yellow" finds both Milky
 * Yellow variants. An empty array means the name is not in the catalogue.
 */
export function resolvePartName(
  name: string,
  catalog: readonly KeyboardComponent[],
): KeyboardComponent[] {
  const exactId = catalog.find((component) => component.id === name.trim());
  if (exactId) return [exactId];

  const typed = tokenize(name);
  const wanted = typed.filter((token) => !genericWords.has(token));
  const category = typed.map((token) => categoryWords[token]).find(Boolean);

  if (wanted.length === 0) return [];

  return catalog.filter((component) => {
    if (category && component.category !== category) return false;

    const core = corePartName(component);
    const full = tokenize(`${component.brand} ${component.name}`);

    // Every typed word appears in the part's name, and at least one of them
    // is a naming word rather than just the brand.
    return (
      wanted.every((token) => full.includes(token)) &&
      wanted.some((token) => core.includes(token))
    );
  });
}

const negationWords = new Set(["no", "not", "without", "except", "avoid", "dont", "don't", "hate"]);

/**
 * Named parts in a free-text request (the search box path). Conservative on
 * purpose: only cases/kits and switches, only two-word or distinctive names,
 * and "no / not / without / except" just before a name excludes it.
 */
export function findNamedParts(
  message: string,
  catalog: readonly KeyboardComponent[],
): { includePartIds: string[]; excludePartIds: string[] } {
  const words = tokenize(message);
  const include = new Set<string>();
  const exclude = new Set<string>();

  for (const component of catalog) {
    if (component.category !== "case" && component.category !== "switch") continue;

    for (const prefix of matchablePrefixes(corePartName(component))) {
      const at = containsPhrase(words, prefix);
      if (at < 0) continue;

      const before = words.slice(Math.max(0, at - 3), at);
      (before.some((word) => negationWords.has(word)) ? exclude : include).add(
        component.id,
      );
      break;
    }
  }

  for (const id of exclude) include.delete(id);

  return { includePartIds: [...include], excludePartIds: [...exclude] };
}

/**
 * Hard constraints a search-box message states outright. Colour is NOT taken
 * from the search box: there it keeps the UAT rule "colour reorders, never
 * removes" (HQ decision, 3 Dec). Only Meg passes colour as a hard constraint.
 */
export function deriveConstraintsFromMessage(
  message: string,
  catalog: readonly KeyboardComponent[],
): HardConstraints {
  const text = message.toLowerCase();
  const constraints: HardConstraints = {};

  // "wireless if possible" is a preference, not a requirement.
  const soft = /\b(if possible|preferably|ideally|nice to have|optional|maybe|bonus)\b/;
  if (/\b(wireless|bluetooth|tri-?mode|2\.4\s?g)\b/.test(text) && !soft.test(text)) {
    constraints.connection = "wireless";
  }

  const named = findNamedParts(message, catalog);
  if (named.includePartIds.length > 0) constraints.includePartIds = named.includePartIds;
  if (named.excludePartIds.length > 0) constraints.excludePartIds = named.excludePartIds;

  return constraints;
}
