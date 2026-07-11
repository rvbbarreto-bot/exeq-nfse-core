import { describe, expect, it } from "vitest";
import {
  checklistFromApprovals,
  computeApprovalSignatureRef,
} from "../src/modules/fiscal/catalog-approval.service.js";
import { DEFAULT_PUBLISH_CHECKLIST } from "@exeq/shared";

describe("catalog-approval.service", () => {
  it("checklistFromApprovals mescla gates aprovados", () => {
    const checklist = checklistFromApprovals(
      [{ gate_id: "csv_validated" }, { gate_id: "validado_contador" }],
      DEFAULT_PUBLISH_CHECKLIST,
    );
    expect(checklist.csv_validated).toBe(true);
    expect(checklist.validado_contador).toBe(true);
    expect(checklist.rules_reviewed).toBe(false);
  });

  it("computeApprovalSignatureRef é determinístico", () => {
    const input = {
      tenantId: "t1",
      catalogId: "c1",
      gateId: "validado_contador" as const,
      approverUserId: "u1",
      approvedAtIso: "2027-01-01T00:00:00.000Z",
      checklist: {
        ...DEFAULT_PUBLISH_CHECKLIST,
        csv_validated: true,
        rules_reviewed: true,
        validado_contador: true,
      },
    };
    const a = computeApprovalSignatureRef(input);
    const b = computeApprovalSignatureRef(input);
    expect(a).toHaveLength(64);
    expect(a).toBe(b);
  });
});
