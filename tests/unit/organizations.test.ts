import { describe, expect, it } from "vitest";
import { canInviteTeachers, canSeeStaff, inviteLink, isInviteCode, isValidBin, normalizeInviteCode } from "@/lib/organizations";

describe("organizations", () => {
  it("checks the BIN control digit like the server", () => {
    expect(isValidBin("291417776310")).toBe(true);
    expect(isValidBin("377835337400")).toBe(true); // контрольная по вторым весам
    expect(isValidBin("291417776311")).toBe(false);
    expect(isValidBin("068709861190")).toBe(false); // обе суммы — 10
    expect(isValidBin("29141777631")).toBe(false);
    expect(isValidBin("29141777631a")).toBe(false);
  });

  it("normalizes invite codes as people type them", () => {
    expect(normalizeInviteCode(" abcde fghjk ")).toBe("ABCDE-FGHJK");
    expect(isInviteCode("abcdefghjk")).toBe(true);
    expect(isInviteCode("ABCDE-FGHJ0")).toBe(false); // 0 в коде не бывает
    expect(isInviteCode("ABCD")).toBe(false);
  });

  it("shows staff tools only to the director and an allowed deputy", () => {
    expect(canSeeStaff({ role: "teacher", permissions: [] })).toBe(false);
    expect(canSeeStaff({ role: "deputy", permissions: [] })).toBe(true);
    expect(canInviteTeachers({ role: "deputy", permissions: [] })).toBe(false);
    expect(canInviteTeachers({ role: "deputy", permissions: ["invite_staff"] })).toBe(true);
    expect(canInviteTeachers({ role: "teacher", permissions: ["invite_staff"] })).toBe(false);
    expect(canInviteTeachers({ role: "director", permissions: [] })).toBe(true);
  });

  it("builds the invite link to the school page", () => {
    expect(inviteLink("https://x.test", "kk", "ABCDE-FGHJK")).toBe("https://x.test/kk/teacher/school?code=ABCDE-FGHJK");
  });
});
