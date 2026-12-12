import { describe, expect, it } from "vitest";

import { classifyKeybotMessage } from "@/lib/keybot/service";

describe("keyword router: help and buying questions", () => {
  it.each([
    "help",
    "what can you do",
    "what else can you do?",
    "so what do you do",
    "how do I buy this?",
    "where can i get it lah",
    "can I order these from you",
  ])("%s → capability_help", (message) => {
    expect(classifyKeybotMessage(message)).toBe("capability_help");
  });

  it.each([
    ["how to get this cheaper", "cost_reduction"],
    ["make it cheaper", "cost_reduction"],
    ["hi", "small_talk"],
  ])("%s stays %s", (message, route) => {
    expect(classifyKeybotMessage(message)).toBe(route);
  });

  it("a question about buying a specific product is not a help question", () => {
    expect(classifyKeybotMessage("where can i buy a hall effect keyboard")).not.toBe("capability_help");
    expect(classifyKeybotMessage("can i buy a 65% under rm300")).not.toBe("capability_help");
  });
});
