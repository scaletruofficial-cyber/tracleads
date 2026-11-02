import { describe, expect, it } from "vitest";

import { permissionsFor } from "./roles";

describe("role permissions", () => {
  it("shows Reports and Team to admin and manager only", () => {
    expect(permissionsFor("admin").has("reports.view")).toBe(true);
    expect(permissionsFor("manager").has("team.view")).toBe(true);
    expect(permissionsFor("sales_agent").has("reports.view")).toBe(false);
    expect(permissionsFor("viewer").has("team.view")).toBe(false);
  });
  it("shows Settings to admin only", () => {
    expect(permissionsFor("admin").has("settings.view")).toBe(true);
    expect(permissionsFor("manager").has("settings.view")).toBe(false);
  });
  it("lets sales agents edit but not delete leads", () => {
    const p = permissionsFor("sales_agent");
    expect(p.has("leads.edit")).toBe(true);
    expect(p.has("leads.delete")).toBe(false);
  });
  it("lets support staff manage tasks only", () => {
    const p = permissionsFor("support_staff");
    expect(p.has("tasks.delete")).toBe(true);
    expect(p.has("leads.edit")).toBe(false);
  });
  it("keeps viewers read-only", () => {
    expect([...permissionsFor("viewer")].every((k) => k.endsWith(".view"))).toBe(true);
  });
  it("gives super admins only the platform admin area", () => {
    expect([...permissionsFor("super_admin")]).toEqual(["admin.view"]);
  });
});
