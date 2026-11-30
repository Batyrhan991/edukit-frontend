import { describe, expect, it } from "vitest";
import { DOCUMENT_KINDS, isDocumentKind, kindName, libraryImageSrc, parsePublicQuery } from "@/lib/public-library";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

describe("public library", () => {
  it("names every document kind in every language", () => {
    for (const dict of [ru, kk, en]) {
      for (const kind of DOCUMENT_KINDS) expect(kindName(kind, dict.documents.library)).toBeTruthy();
    }
    expect(kindName("presentation", ru.documents.library)).toBe("Презентация");
    expect(kindName("unknown", ru.documents.library)).toBe(ru.documents.library.kindText);
    expect(isDocumentKind("tickets")).toBe(true);
    expect(isDocumentKind("script")).toBe(false);
  });

  it("reads catalogue parameters safely", () => {
    expect(parsePublicQuery({ q: "  Абай ", kind: "lecture", page: "2" })).toEqual({ q: "Абай", kind: "lecture", page: 2 });
    expect(parsePublicQuery({ q: "x".repeat(300), kind: "evil", page: "-5" })).toEqual({ q: "x".repeat(200), kind: undefined, page: 1 });
    expect(parsePublicQuery({ q: ["a", "b"], page: "99999" })).toEqual({ q: "a", kind: undefined, page: 1 });
  });

  it("builds image addresses through the library item", () => {
    expect(libraryImageSrc("item-1")("img/../x")).toBe("/api/v1/library/item-1/images/img%2F..%2Fx");
  });

  it("has the same library, publish and moderation keys in every language", () => {
    for (const section of ["publicLibrary", "publish"] as const) {
      expect(Object.keys(kk[section]).sort()).toEqual(Object.keys(ru[section]).sort());
      expect(Object.keys(en[section]).sort()).toEqual(Object.keys(ru[section]).sort());
    }
    expect(Object.keys(kk.admin.library).sort()).toEqual(Object.keys(ru.admin.library).sort());
    expect(Object.keys(en.admin.library).sort()).toEqual(Object.keys(ru.admin.library).sort());
    expect(Object.keys(en.publicLibrary.errors).sort()).toEqual(Object.keys(ru.publicLibrary.errors).sort());
  });
});
