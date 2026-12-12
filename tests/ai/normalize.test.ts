import { describe, expect, it } from "vitest";

import { extractKeyboardIntent } from "@/lib/ai";
import { normalizeMessyWording } from "@/lib/ai/normalize";

/**
 * v2 WS1 stage (b): messy wording is cleaned before intent extraction.
 * Phrasings here are made up for the test; none come from the TEST split.
 */

async function keywordIntent(message: string) {
  // No client and no key: the keyword path.
  const { intent } = await extractKeyboardIntent({ message }, { apiKey: "" });
  return intent;
}

describe("normalizeMessyWording", () => {
  it("rewrites shorthand amounts", () => {
    expect(normalizeMessyWording("budget rm2xx")).toBe("budget rm299");
    expect(normalizeMessyWording("around RM1.2k")).toBe("around RM1200");
    expect(normalizeMessyWording("below 3 hundred")).toBe("below 300");
    expect(normalizeMessyWording("under three hundred ringgit")).toBe("under 300 ringgit");
  });

  it("leaves a bare 'k' alone when it is not money", () => {
    expect(normalizeMessyWording("8k polling rate")).toBe("8k polling rate");
  });

  it("drops particles and maps a few Malay words", () => {
    expect(normalizeMessyWording("nak yang senyap lah, murah sikit")).toBe(
      "nak yang silent, cheap sikit",
    );
    expect(normalizeMessyWording("a layout I like")).toBe("a layout I like");
  });

  it("'full keyboard' means a complete set, not a layout", () => {
    expect(normalizeMessyWording("want a full keyboard")).toBe("want a complete keyboard");
    expect(normalizeMessyWording("full size please")).toBe("full size please");
  });

  it("a board name with a size states the layout, but currency does not", () => {
    expect(normalizeMessyWording("gh60 build")).toBe("gh60 (60%) build");
    expect(normalizeMessyWording("rm60 is too little")).toBe("rm60 is too little");
  });
});

describe("keyword intent after clean-up", () => {
  it("reads the cleaned amounts as budgets", async () => {
    expect((await keywordIntent("65% thocky, rm3xx can"))?.budget?.amount).toBe(399);
    expect((await keywordIntent("something below 3 hundred"))?.budget?.amount).toBe(300);
    expect((await keywordIntent("budget 1k, creamy tkl"))?.budget?.amount).toBe(1000);
  });

  it("does not read 'full keyboard' as full-size", async () => {
    expect((await keywordIntent("I need a full keyboard for typing"))?.layout).toBeNull();
    expect((await keywordIntent("full size wired board"))?.layout).toBe("full");
  });

  it("reads senyap as silent and a board name as its layout", async () => {
    expect((await keywordIntent("keyboard senyap untuk office"))?.soundProfile).toBe("silent");
    expect((await keywordIntent("lucky65 with linear switches"))?.layout).toBe("65");
  });
});
