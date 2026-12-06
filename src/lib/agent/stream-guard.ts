import type { KeybotProgressEvent } from "@/lib/keybot/stream";

/**
 * v2 WS1 stage (d): the guard, applied while the answer streams.
 *
 * Meg's answer arrives as structured output (`{"answer":"…", …}`), a few
 * characters at a time. The text is held until a sentence ends, and each
 * sentence goes through the same check as the full answer (findGuardBreach)
 * before the user sees it. A sentence that breaks a rule is never released;
 * the full-answer guard then sends Meg back (or falls back) exactly as before.
 */

const answerKeyPattern = /"answer"\s*:\s*"/;

const simpleEscapes: Record<string, string> = {
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};

/**
 * The `answer` string so far, decoded, from a partial JSON object. Stops
 * before an escape that hasn't fully arrived yet.
 */
export function answerTextFromPartialJson(json: string): string {
  const key = answerKeyPattern.exec(json);
  if (!key) return "";

  let out = "";
  let i = key.index + key[0].length;

  while (i < json.length) {
    const char = json[i];

    if (char === '"') return out;

    if (char !== "\\") {
      out += char;
      i += 1;
      continue;
    }

    const next = json[i + 1];
    if (next === undefined) return out;

    if (next === "u") {
      const hex = json.slice(i + 2, i + 6);
      if (hex.length < 4) return out;
      out += String.fromCharCode(Number.parseInt(hex, 16));
      i += 6;
      continue;
    }

    out += simpleEscapes[next] ?? next;
    i += 2;
  }

  return out;
}

// A sentence ends at . ! ? followed by whitespace, or at a line break. A
// trailing "." with nothing after it is held: it may be a decimal point.
const sentenceEnd = /[.!?]+["')\]]*\s+|\n+/g;

export type StreamGuard = {
  /** Give the whole answer text so far; releases any newly finished sentences. */
  push(answerSoFar: string): void;
  /** The answer is complete: check and release whatever is left. */
  finish(finalAnswer: string): void;
  /** Text released to the user so far. */
  readonly releasedText: string;
  /** The first sentence's breach reason, if one broke a rule (nothing after it is released). */
  readonly breach: string | null;
};

export function createStreamGuard(
  check: (sentence: string) => string | null,
  emit: (text: string) => void,
): StreamGuard {
  let releasedText = "";
  let breach: string | null = null;

  // Check and release text.slice(released, end), one sentence.
  const release = (text: string, end: number) => {
    const chunk = text.slice(releasedText.length, end);
    if (!chunk) return;

    if (chunk.trim()) {
      const reason = check(chunk);
      if (reason) {
        breach = reason;
        return;
      }
    }

    emit(chunk);
    releasedText += chunk;
  };

  const push = (answerSoFar: string) => {
    // The text must continue what was released; otherwise release nothing more.
    if (breach || !answerSoFar.startsWith(releasedText)) return;

    const start = releasedText.length;
    const ends = [...answerSoFar.slice(start).matchAll(sentenceEnd)].map(
      (match) => start + (match.index ?? 0) + match[0].length,
    );

    for (const end of ends) {
      release(answerSoFar, end);
      if (breach) return;
    }
  };

  return {
    push,
    finish(finalAnswer) {
      push(finalAnswer);
      if (!breach && finalAnswer.startsWith(releasedText)) {
        release(finalAnswer, finalAnswer.length);
      }
    },
    get releasedText() {
      return releasedText;
    },
    get breach() {
      return breach;
    },
  };
}

/** Tell the client to drop answer text it was shown (a retry or fallback follows). */
export function resetStreamedText(
  session: { streamedChars: number },
  emit?: (event: KeybotProgressEvent) => void,
) {
  if (emit && session.streamedChars > 0) {
    emit({ type: "reset" });
    session.streamedChars = 0;
  }
}
