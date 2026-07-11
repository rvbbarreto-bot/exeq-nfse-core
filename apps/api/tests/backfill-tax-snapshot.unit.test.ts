import { describe, expect, it } from "vitest";
import { checklistFromApprovals } from "../src/modules/fiscal/catalog-approval.service.js";
import { DEFAULT_PUBLISH_CHECKLIST } from "@exeq/shared";

describe("backfill-tax-snapshot helpers", () => {
  it("checklistFromApprovals reflete gates para publish gate check", () => {
    const checklist = checklistFromApprovals(
      [
        { gate_id: "csv_validated" },
        { gate_id: "rules_reviewed" },
        { gate_id: "validado_contador" },
        { gate_id: "terms_accepted" },
      ],
      DEFAULT_PUBLISH_CHECKLIST,
    );
    expect(Object.values(checklist).every(Boolean)).toBe(true);
  });
});
