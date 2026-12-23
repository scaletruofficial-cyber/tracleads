import { describe, expect, it } from "vitest";

import { apiSort, leadFieldsSchema, leadsSearchSchema, toLeadBody } from "./leads";

const base = { name: "Ada Lovelace", status: "new" } as const;

describe("lead validation", () => {
  it("requires a name", () => {
    expect(leadFieldsSchema.safeParse({ ...base, name: " " }).success).toBe(false);
  });
  it("accepts only the five API statuses", () => {
    expect(leadFieldsSchema.safeParse({ ...base, status: "won" }).success).toBe(false);
    expect(leadFieldsSchema.safeParse({ ...base, status: "converted" }).success).toBe(true);
  });
  it("requires value to be a number", () => {
    expect(leadFieldsSchema.safeParse({ ...base, value: "abc" }).success).toBe(false);
  });
});

describe("api body", () => {
  it("sends blanks as null and value as a number", () => {
    expect(toLeadBody({ ...base, email: "", value: "2500" })).toMatchObject({ email: null, value: 2500 });
  });
});

describe("sorting", () => {
  it("defaults to newest first", () => expect(apiSort()).toBe("-createdAt"));
  it("sorts names A to Z by default", () => expect(apiSort("name")).toBe("name"));
});

describe("search params", () => {
  it("drops invalid values instead of failing", () => {
    expect(leadsSearchSchema.parse({ status: "won", page: "2" })).toEqual({ page: 2 });
  });
});
