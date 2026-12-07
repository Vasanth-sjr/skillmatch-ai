import { describe, it, expect } from "vitest";
import { normalizeStatus } from "@/components/ds/StatusPill";
import { errorText } from "@/components/ds/States";

describe("normalizeStatus", () => {
  it("accepts the spellings the database actually holds", () => {
    // Status strings are inconsistent across the app's history.
    expect(normalizeStatus("in_review")).toBe("reviewing");
    expect(normalizeStatus("In Review")).toBe("reviewing");
    expect(normalizeStatus("reviewing")).toBe("reviewing");
    expect(normalizeStatus("UNDER-REVIEW")).toBe("reviewing");
  });

  it("maps synonyms onto one status each", () => {
    expect(normalizeStatus("submitted")).toBe("applied");
    expect(normalizeStatus("interviewing")).toBe("shortlisted");
    expect(normalizeStatus("accepted")).toBe("hired");
    expect(normalizeStatus("declined")).toBe("rejected");
  });

  it("returns null for a status it does not know", () => {
    // The pill then renders the raw text instead of relabelling it as
    // something it is not. Silently calling an unknown status "Applied"
    // would misreport where a candidate stands.
    expect(normalizeStatus("escalated")).toBeNull();
    expect(normalizeStatus("")).toBeNull();
    expect(normalizeStatus(null)).toBeNull();
    expect(normalizeStatus(undefined)).toBeNull();
  });
});

describe("errorText", () => {
  it("never produces [object Object]", () => {
    // Supabase errors are plain objects with a message, not Error
    // instances, so String(err) alone is not enough.
    expect(errorText({ message: "Row level security denied this" }))
      .toBe("Row level security denied this");
    expect(errorText({ code: "42501" })).toBe("Something went wrong.");
    expect(errorText({})).toBe("Something went wrong.");
  });

  it("reads Error instances and strings", () => {
    expect(errorText(new Error("Network request failed"))).toBe("Network request failed");
    expect(errorText("Plain string failure")).toBe("Plain string failure");
  });

  it("falls back rather than rendering nothing", () => {
    expect(errorText(null)).toBe("Something went wrong.");
    expect(errorText(undefined)).toBe("Something went wrong.");
    expect(errorText({ message: "   " })).toBe("Something went wrong.");
  });
});
