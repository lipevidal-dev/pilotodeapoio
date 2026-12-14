import { describe, expect, it } from "vitest";
import {
  PORTAL_APPROVED_PREALLOC_NOTES,
  buildPortalApprovedPreAllocationNotes,
  isPortalApprovedPreAllocationNotes,
  stripPortalApprovedPreAllocationNotes,
} from "../domain/schedule/pending-request.js";
import { isPortalManualPreAllocation } from "../application/utils/portal-schedule.filter.js";

describe("portal approved APAO folga markers", () => {
  it("marca aprovação do portal em preAllocation", () => {
    expect(buildPortalApprovedPreAllocationNotes("__PENDING__")).toBe(PORTAL_APPROVED_PREALLOC_NOTES);
    expect(buildPortalApprovedPreAllocationNotes("__PENDING__ pedido APAO")).toBe(
      `${PORTAL_APPROVED_PREALLOC_NOTES} pedido APAO`,
    );
  });

  it("expõe folga APAO aprovada no portal antes da publicação", () => {
    expect(
      isPortalManualPreAllocation("FOLGA AGRUPADA", PORTAL_APPROVED_PREALLOC_NOTES),
    ).toBe(true);
    expect(isPortalManualPreAllocation("FOLGA AGRUPADA", null)).toBe(false);
  });

  it("remove prefixo interno das notas exibidas", () => {
    expect(stripPortalApprovedPreAllocationNotes(`${PORTAL_APPROVED_PREALLOC_NOTES} obs`)).toBe("obs");
    expect(isPortalApprovedPreAllocationNotes(PORTAL_APPROVED_PREALLOC_NOTES)).toBe(true);
  });
});
