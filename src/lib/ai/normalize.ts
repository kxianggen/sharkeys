/**
 * v2 WS1 stage (b): clean up messy wording before intent extraction.
 *
 * Runs at the top of `extractKeyboardIntent`, so both the keyword path and
 * the LLM path see the same cleaned text. Every rule here rewrites wording
 * into a form the existing parser already understands; none of them guesses
 * a value the user did not state.
 *
 * Tuned on the DEV split of the messy set only (WS0 rule), plus the wording
 * named in `docs/v2/ws0-baseline-findings.md` and the WS1 brief.
 */

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

// Words in front of a bare "1k" that make it money, not "1k polling rate".
const MONEY_CUES = "rm|myr|budget|bajet|under|below|max|maximum|around|about|within|bawah|sekitar|dalam";

// Malaysian particles carry tone, not meaning.
const PARTICLES = /(?<![\w'])(?:lah|leh|lor|meh|hor|la)(?![\w'])/gi;

// A small Malay word list: only words with one clear meaning in this domain.
const MALAY_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bbajet\b/gi, "budget"],
  [/\bmurah\b/gi, "cheap"],
  [/\bsenyap\b/gi, "silent"],
];

function formatAmount(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

export function normalizeMessyWording(message: string): string {
  let text = message;

  // "rm2xx" / "RM 3xx" → the top of that hundred: rm299 / rm399.
  text = text.replace(/\b(?:(rm|myr)\s*)?(\d)xx\b/gi, (_match, currency: string | undefined, digit: string) =>
    `${currency ?? "rm"}${digit}99`,
  );

  // "rm1k" / "RM1.2k" → rm1000 / rm1200. A bare "1k" counts only after a
  // money word ("budget 1k"); "8k polling" is not a budget.
  text = text.replace(
    new RegExp(`\\b(${MONEY_CUES})(\\s*)(\\d+(?:\\.\\d+)?)k\\b`, "gi"),
    (_match, cue: string, space: string, amount: string) =>
      `${cue}${space}${formatAmount(Number(amount) * 1000)}`,
  );

  // "3 hundred" / "three hundred" → 300; same for thousand.
  text = text.replace(
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(hundred|thousand)\b/gi,
    (_match, amount: string, scale: string) => {
      const base = NUMBER_WORDS[amount.toLowerCase()] ?? Number(amount);
      return formatAmount(base * (scale.toLowerCase() === "hundred" ? 100 : 1000));
    },
  );

  for (const [pattern, replacement] of MALAY_WORDS) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(PARTICLES, "");

  // "full keyboard" / "full set" means a complete set (finding p01), not a
  // full-size layout. Only "full size", "full-size", "fullsize" or "100%"
  // still mean the layout.
  text = text.replace(/\bfull(\s+)(keyboard|set|build|kit)\b/gi, "complete$1$2");

  // A board name with the layout in it ("gh60", "Lucky65") states the layout.
  // Currency tokens (rm60) and the 67-key GMK67 are left alone.
  text = text.replace(/\b(?!(?:rm|myr|usd)\d)([a-z]{2,})(60|65|75)\b(?!\s*%)/gi, "$1$2 ($2%)");

  return text.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
}
