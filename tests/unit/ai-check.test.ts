import { describe, expect, it } from "vitest";
import { aiSuggestion } from "@/lib/assignments";

describe("aiSuggestion", () => {
  const check = { parts: [{ points: "2" }, { points: 0 }], comment: "Хорошо", confidence: "medium" };

  it("puts the draft into the form only when AI is reasonably sure", () => {
    expect(aiSuggestion(check)).toEqual({ points: [2, 0], comment: "Хорошо" });
    expect(aiSuggestion({ ...check, confidence: "low" })).toBeNull();
    expect(aiSuggestion(null)).toBeNull();
  });
});
