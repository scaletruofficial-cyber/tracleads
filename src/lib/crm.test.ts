import { describe, expect, it } from "vitest";
import { assertCompanyRemovable, changedFields, companyFieldsSchema, contactFieldsSchema, findDuplicates, normalizeWebsite, toContactBody, type Contact } from "./crm";

const contact: Contact = { id: "person-1", name: "Alex Chen", email: "alex@example.com", phone: "+44 7700 900123", title: null, notes: null, companyId: "company-1", assignedTo: null, createdAt: "2026-11-05T00:00:00Z" };

describe("Sprint 5 record rules", () => {
  it("requires a contact name", () => {
    expect(contactFieldsSchema.safeParse({ name: " " }).success).toBe(false);
  });
  it("does not require email or phone", () => {
    expect(contactFieldsSchema.parse({ name: "Alex Chen", email: "", phone: "" }).name).toBe("Alex Chen");
  });
  it("allows a contact without a company", () => {
    expect(toContactBody({ name: "Alex Chen", companyId: "" }).companyId).toBeNull();
  });
  it("uses one primary company reference", () => {
    expect(toContactBody({ name: "Alex Chen", companyId: "company-1" }).companyId).toBe("company-1");
    expect(contactFieldsSchema.safeParse({ name: "Alex Chen", companyId: ["company-1", "company-2"] }).success).toBe(false);
  });
  it("never sends browser workspace or audit identity", () => {
    const parsed = contactFieldsSchema.parse({ name: "Alex Chen", workspaceId: "other-business", createdBy: "other-user" });
    expect(toContactBody(parsed)).not.toHaveProperty("workspaceId");
    expect(toContactBody(parsed)).not.toHaveProperty("createdBy");
  });
  it("requires the company name but not other business fields", () => {
    expect(companyFieldsSchema.safeParse({ name: "" }).success).toBe(false);
    expect(companyFieldsSchema.parse({ name: "Acme Ltd" }).name).toBe("Acme Ltd");
  });
  it("validates supplied email and phone", () => {
    expect(contactFieldsSchema.safeParse({ name: "Alex", email: "not-an-email" }).success).toBe(false);
    expect(contactFieldsSchema.safeParse({ name: "Alex", phone: "call me" }).success).toBe(false);
  });
  it("normalizes website addresses without permitting executable URLs", () => {
    expect(normalizeWebsite("acme.com")).toBe("https://acme.com/");
    expect(normalizeWebsite("javascript:alert(1)")).toBeNull();
    expect(companyFieldsSchema.safeParse({ name: "Acme", website: "not a site" }).success).toBe(false);
  });
  it("sends only changed fields and explicitly clears associations", () => {
    const prev = toContactBody({ name: "Alex Chen", companyId: "company-1", notes: "Keep this note" });
    const next = toContactBody({ name: "Alex Chen", companyId: "", notes: "Keep this note" });
    expect(changedFields(prev, next)).toEqual({ companyId: null });
  });
  it("warns about likely duplicates instead of merging records", () => {
    expect(findDuplicates({ name: "Other Alex", email: "ALEX@example.com", phone: null }, [contact]).map((c) => c.id)).toEqual(["person-1"]);
    expect(findDuplicates(contact, [contact], contact.id)).toEqual([]);
  });
  it("blocks deleting a company while any contact references it", () => {
    expect(() => assertCompanyRemovable(1)).toThrow("Unlink or move");
    expect(() => assertCompanyRemovable(0)).not.toThrow();
  });
  it("blocks deletion when the relationship count is unknown", () => {
    expect(() => assertCompanyRemovable(undefined)).toThrow("Unlink or move");
  });
});