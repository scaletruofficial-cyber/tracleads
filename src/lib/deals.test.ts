import { describe, expect, it } from "vitest";

import {
  CLOSED_DEAL_STAGES,
  DEAL_STAGES,
  EMPTY_DEAL,
  OPEN_DEAL_STAGES,
  changedDealFields,
  dealFieldsSchema,
  dealTotalsByCurrency,
  dealToFields,
  toDealBody,
  type Deal,
} from "./deals";

const validFields = { ...EMPTY_DEAL, title: "Website redesign", value: "1250.50" };

describe("Sprint 6 deal rules", () => {
  it("uses the documented six stages and keeps closed outcomes out of the active pipeline", () => {
    expect(DEAL_STAGES).toEqual(["new", "qualified", "proposal", "negotiation", "won", "lost"]);
    expect(OPEN_DEAL_STAGES).toEqual(["new", "qualified", "proposal", "negotiation"]);
    expect(CLOSED_DEAL_STAGES).toEqual(["won", "lost"]);
  });

  it("requires a title and monetary value", () => {
    expect(dealFieldsSchema.safeParse({ ...validFields, title: " " }).success).toBe(false);
    expect(dealFieldsSchema.safeParse({ ...validFields, value: "" }).success).toBe(false);
    expect(dealFieldsSchema.safeParse(validFields).success).toBe(true);
  });

  it("rejects negative values, invalid currency codes, and unknown stages", () => {
    expect(dealFieldsSchema.safeParse({ ...validFields, value: "-0.01" }).success).toBe(false);
    expect(dealFieldsSchema.safeParse({ ...validFields, currency: "US" }).success).toBe(false);
    expect(dealFieldsSchema.safeParse({ ...validFields, stage: "discovery" }).success).toBe(false);
    expect(dealFieldsSchema.safeParse({ ...validFields, expectedCloseDate: "2027-02-30" }).success).toBe(false);
  });

  it("normalizes deal input, uses NGN by default, and preserves optional relationships", () => {
    const parsed = dealFieldsSchema.parse(validFields);
    const body = toDealBody(parsed);
    expect(body).toEqual({
      title: "Website redesign",
      value: 1250.5,
      currency: "NGN",
      stage: "new",
      expectedCloseDate: null,
      notes: null,
      contactId: null,
      companyId: null,
      assignedTo: null,
    });
    expect(body).not.toHaveProperty("workspaceId");
  });

  it("serializes dates and allows unprivileged users to assign only through the backend default", () => {
    const parsed = dealFieldsSchema.parse({ ...validFields, expectedCloseDate: "2027-01-05", assignedTo: "other-user" });
    const body = toDealBody(parsed, false);
    expect(body.expectedCloseDate).toBe("2027-01-05T00:00:00.000Z");
    expect(body).not.toHaveProperty("assignedTo");
  });

  it("supports partial updates without resending unrelated fields", () => {
    const before = { title: "Website redesign", stage: "new", value: 100 };
    const after = { title: "Website redesign", stage: "qualified", value: 100 };
    expect(changedDealFields(before, after)).toEqual({ stage: "qualified" });
  });

  it("converts an API deal to editable date-only form values", () => {
    const deal: Deal = {
      id: "deal-1",
      title: "Website redesign",
      value: 1250,
      currency: "NGN",
      stage: "proposal",
      expectedCloseDate: "2027-01-05T00:00:00.000Z",
      notes: null,
      contactId: null,
      companyId: null,
      assignedTo: null,
      closedAt: null,
      createdAt: "2026-12-01T12:00:00.000Z",
    };
    expect(dealToFields(deal).expectedCloseDate).toBe("2027-01-05");
  });

  it("keeps pipeline totals separate when deals use different currencies", () => {
    expect(dealTotalsByCurrency([
      { currency: "NGN", value: 1200 },
      { currency: "USD", value: 45 },
      { currency: "NGN", value: 300 },
    ])).toEqual({ NGN: 1500, USD: 45 });
  });
});