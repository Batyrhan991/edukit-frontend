import { describe, expect, it } from "vitest";
import { displayCode } from "@/lib/assignments";
import { lockedItems } from "@/lib/character";

const look = { skin: "skin-1", hair: "hair-bun", hairColor: "color-black", outfit: "outfit-hero", accessory: "accessory-none", background: "background-sky" };
const item = (id: string, slot: string, owned: boolean) => ({ id, slot, price: 40, owned });

describe("character", () => {
  it("finds tried-on items that are not unlocked", () => {
    const items = [item("hair-bun", "hair", true), item("outfit-hero", "outfit", false), item("outfit-chapan", "outfit", false)];
    expect(lockedItems(look, items).map((i) => i.id)).toEqual(["outfit-hero"]);
  });
});

describe("assignment code", () => {
  it("is shown in two groups", () => {
    expect(displayCode("ABCDEFGH")).toBe("ABCD-EFGH");
    expect(displayCode("ABC")).toBe("ABC");
  });
});
