import { describe, expect, it } from "vitest";

import { canEditLead, canFollowUpLead, leadFieldsSchema, leadsSearchSchema, sanitizeSearch } from "./leads";

const perms = (list: string[]) => (p: string) => list.includes(p);
const OWNER = perms(["leads.view", "leads.edit", "leads.assign", "leads.followup"]);
const AGENT = perms(["leads.view", "leads.edit", "leads.followup"]);
const SUPPORT = perms(["leads.view", "leads.followup"]);
const VIEWER = perms(["leads.view"]);
const other = { assigned_to: "x", created_by: "y" };

const base = { name: "Ada Lovelace", status: "new", source: "manual" } as const;

describe("lead validation", () => {
  it("requires a name of at least 2 characters", () => {
    expect(leadFieldsSchema.safeParse({ ...base, name: "A", email: "a@b.co" }).success).toBe(false);
  });
  it("requires an email, phone or inquiry", () => {
    expect(leadFieldsSchema.safeParse(base).success).toBe(false);
    expect(leadFieldsSchema.safeParse({ ...base, phone: "+234 801 000 0000" }).success).toBe(true);
  });
  it("rejects unknown statuses", () => {
    expect(leadFieldsSchema.safeParse({ ...base, email: "a@b.co", status: "won" }).success).toBe(false);
  });
});

describe("lead permissions", () => {
  it("owner can edit any lead", () => expect(canEditLead(other, "me", OWNER)).toBe(true));
  it("sales agent edits only assigned or created leads", () => {
    expect(canEditLead(other, "me", AGENT)).toBe(false);
    expect(canEditLead({ assigned_to: "me", created_by: "y" }, "me", AGENT)).toBe(true);
    expect(canEditLead({ assigned_to: null, created_by: "me" }, "me", AGENT)).toBe(true);
  });
  it("support staff can follow up but not edit", () => {
    expect(canEditLead(other, "me", SUPPORT)).toBe(false);
    expect(canFollowUpLead(other, "me", SUPPORT)).toBe(true);
  });
  it("viewer can neither edit nor follow up", () => {
    expect(canEditLead(other, "me", VIEWER)).toBe(false);
    expect(canFollowUpLead(other, "me", VIEWER)).toBe(false);
  });
});

describe("search params", () => {
  it("drops invalid values instead of failing", () => {
    expect(leadsSearchSchema.parse({ status: "won", page: "2" })).toEqual({ page: 2 });
  });
  it("strips filter metacharacters", () => expect(sanitizeSearch("a,b(c)*")).toBe("a b c"));
});
