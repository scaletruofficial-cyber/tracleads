import { describe, expect, it } from "vitest";

import { getInitials, planLabel, roleLabel } from "./workspace-display";

const NOW = Date.parse("2026-10-10T00:00:00.000Z");
const DAY = 86_400_000;

describe("roleLabel", () => {
  it("names every workspace role the backend allows", () => {
    expect(roleLabel("owner")).toBe("Business Owner/Admin");
    expect(roleLabel("manager")).toBe("Manager");
    expect(roleLabel("sales_agent")).toBe("Sales Agent");
    expect(roleLabel("support_staff")).toBe("Support Staff");
    expect(roleLabel("viewer")).toBe("Viewer");
  });

  it("falls back to Viewer for an unknown role", () => {
    expect(roleLabel("superadmin" as never)).toBe("Viewer");
  });
});

describe("planLabel", () => {
  it("counts down whole days while the trial is running", () => {
    expect(planLabel({ plan: "business", trialEndsAt: new Date(NOW + 23 * DAY).toISOString() }, NOW)).toBe(
      "Business trial · 23 days left",
    );
    expect(planLabel({ plan: "business", trialEndsAt: new Date(NOW + DAY).toISOString() }, NOW)).toBe(
      "Business trial · 1 day left",
    );
  });

  it("says ends today inside the final 24 hours", () => {
    expect(planLabel({ plan: "business", trialEndsAt: new Date(NOW + 3_600_000).toISOString() }, NOW)).toBe(
      "Business trial · ends today",
    );
  });

  it("says ended once the trial date has passed", () => {
    expect(planLabel({ plan: "business", trialEndsAt: new Date(NOW - DAY).toISOString() }, NOW)).toBe(
      "Business trial · ended",
    );
  });

  it("shows a plain plan name when there is no trial date", () => {
    expect(planLabel({ plan: "business", trialEndsAt: null }, NOW)).toBe("Business plan");
  });
});

describe("getInitials", () => {
  it("takes the first two words", () => {
    expect(getInitials("CVC Real Estate")).toBe("CR");
    expect(getInitials("Ada Lovelace")).toBe("AL");
  });

  it("falls back when there is no name to read", () => {
    expect(getInitials("   ")).toBe("TW");
  });
});
