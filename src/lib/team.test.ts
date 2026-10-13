import { describe, expect, it } from "vitest";

import { ASSIGNABLE_ROLES, friendlyTeamError, invitationStatus } from "./team";

const NOW = Date.parse("2026-10-12T00:00:00.000Z");
const DAY = 86_400_000;

describe("assignable roles", () => {
  it("offers exactly the five business roles", () => {
    expect(ASSIGNABLE_ROLES.map((r) => r.label)).toEqual([
      "Business Owner/Admin",
      "Manager",
      "Sales Agent",
      "Support Staff",
      "Viewer",
    ]);
  });

  it("never offers Super Admin", () => {
    expect(ASSIGNABLE_ROLES.some((r) => /super/i.test(r.label))).toBe(false);
  });
});

describe("invitationStatus", () => {
  it("is pending before the expiry date", () => {
    expect(invitationStatus("pending", new Date(NOW + 6 * DAY).toISOString(), NOW)).toBe("pending");
  });
  it("is expired once the expiry date passes", () => {
    expect(invitationStatus("pending", new Date(NOW - 1000).toISOString(), NOW)).toBe("expired");
  });
  it("keeps accepted even after expiry", () => {
    expect(invitationStatus("accepted", new Date(NOW - DAY).toISOString(), NOW)).toBe("accepted");
  });
});

describe("friendlyTeamError", () => {
  it("hides raw errors", () => {
    expect(friendlyTeamError({ message: "permission_denied" })).toBe(
      "Your current role doesn't have permission to perform this action.",
    );
    expect(friendlyTeamError({ message: "pg error 42501 xyz" })).toBe(
      "Something went wrong. Please try again.",
    );
  });
});
