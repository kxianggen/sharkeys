/**
 * WS5 leakage check: is a training message the same as, or very close to, a
 * frozen messy-set message (TEST or DEV)?
 *
 * Three tests, any one flags the pair:
 *  - exact: identical after normalising (lowercase, punctuation and emoji
 *    removed, spaces collapsed);
 *  - word overlap: Jaccard similarity of the word sets >= 0.5
 *    (shared words / all distinct words of the two messages);
 *  - character 3-grams: Jaccard similarity of 3-letter chunks >= 0.6, which
 *    catches typos and small rewordings that change words but not letters.
 */
export const WORD_JACCARD_LIMIT = 0.5;
export const TRIGRAM_JACCARD_LIMIT = 0.6;

export function normaliseMessage(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function words(text: string): Set<string> {
  return new Set(normaliseMessage(text).split(" ").filter(Boolean));
}

function trigrams(text: string): Set<string> {
  const s = ` ${normaliseMessage(text)} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= s.length; i++) out.add(s.slice(i, i + 3));
  return out;
}

export function jaccard<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let shared = 0;
  for (const x of a) if (b.has(x)) shared++;
  return shared / (a.size + b.size - shared);
}

export type OverlapPair = {
  trainText: string;
  frozenId: string;
  frozenSplit: string;
  exact: boolean;
  word: number;
  trigram: number;
  flagged: boolean;
};

/** For each training text, its closest frozen row (by the larger of the two scores). */
export function closestFrozen(
  trainTexts: readonly string[],
  frozen: ReadonlyArray<{ id: string; split: string; text: string }>,
): OverlapPair[] {
  const prepared = frozen.map((f) => ({
    ...f,
    norm: normaliseMessage(f.text),
    words: words(f.text),
    tri: trigrams(f.text),
  }));
  return trainTexts.map((t) => {
    const norm = normaliseMessage(t);
    const w = words(t);
    const tri = trigrams(t);
    let best: OverlapPair | null = null;
    for (const f of prepared) {
      const pair: OverlapPair = {
        trainText: t,
        frozenId: f.id,
        frozenSplit: f.split,
        exact: norm === f.norm,
        word: jaccard(w, f.words),
        trigram: jaccard(tri, f.tri),
        flagged: false,
      };
      pair.flagged = pair.exact || pair.word >= WORD_JACCARD_LIMIT || pair.trigram >= TRIGRAM_JACCARD_LIMIT;
      const score = (p: OverlapPair) => (p.exact ? 2 : Math.max(p.word, p.trigram));
      if (!best || score(pair) > score(best) || (pair.flagged && !best.flagged)) best = pair;
    }
    return best!;
  });
}
