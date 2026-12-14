import { describe, expect, it } from "vitest";
import {
  clearablePreAllocationWhere,
  isPreAllocationRemovedOnClear,
  MANUAL_OPERATIONAL_PRESERVE_LABELS,
  MOTOR_GENERATED_PREALLOC_LABELS,
} from "../domain/schedule/clear-generated-policy.js";
import { CLEAR_GENERATED_LABELS } from "../domain/schedule/operational-labels.js";
import {
  PENDING_PREALLOC_NOTES,
  PORTAL_APPROVED_PREALLOC_NOTES,
} from "../domain/schedule/pending-request.js";

describe("limpar escala — preservar cadastros manuais", () => {
  it("remove apenas labels gerados pelo motor", () => {
    for (const label of MOTOR_GENERATED_PREALLOC_LABELS) {
      expect(isPreAllocationRemovedOnClear(label)).toBe(true);
    }
  });

  it("ND com notes null entra no filtro de limpeza (bug SQL NOT+NULL)", () => {
    const where = clearablePreAllocationWhere("month-1");
    expect(where.label).toEqual({ in: expect.arrayContaining(["ND"]) });
    expect(where.OR).toEqual(
      expect.arrayContaining([expect.objectContaining({ notes: null })]),
    );
  });

  it("preserva continuidade cross-month mesmo com label ND", () => {
    expect(isPreAllocationRemovedOnClear("ND", "cross-month:2026-8")).toBe(false);
  });

  it("preserva FP do APAO e do PAO", () => {
    expect(isPreAllocationRemovedOnClear("FOLGA PEDIDA")).toBe(false);
    expect(isPreAllocationRemovedOnClear("FP")).toBe(false);
  });

  it("preserva férias, FANI, simulador, curso, CMA e OUTRO", () => {
    for (const label of MANUAL_OPERATIONAL_PRESERVE_LABELS) {
      expect(isPreAllocationRemovedOnClear(label)).toBe(false);
    }
  });

  it("CLEAR_GENERATED_LABELS não inclui FOLGA PEDIDA nem FOLGA ANIVERSÁRIO", () => {
    expect(CLEAR_GENERATED_LABELS).not.toContain("FOLGA PEDIDA");
    expect(CLEAR_GENERATED_LABELS).not.toContain("FOLGA ANIVERSÁRIO");
    expect(CLEAR_GENERATED_LABELS).not.toContain("FÉRIAS");
  });

  it("FOLGA ANIVERSÁRIO manual não é removida ao limpar", () => {
    expect(isPreAllocationRemovedOnClear("FOLGA ANIVERSÁRIO")).toBe(false);
    expect(isPreAllocationRemovedOnClear("FANI")).toBe(false);
  });

  it("preserva folgas APAO pendentes e aprovadas pelo portal", () => {
    for (const label of ["FOLGA AGRUPADA", "FOLGA", "FOLGA SOCIAL", "ND"] as const) {
      expect(isPreAllocationRemovedOnClear(label, PENDING_PREALLOC_NOTES)).toBe(false);
      expect(isPreAllocationRemovedOnClear(label, PORTAL_APPROVED_PREALLOC_NOTES)).toBe(false);
      expect(isPreAllocationRemovedOnClear(label, `${PORTAL_APPROVED_PREALLOC_NOTES} pedido`)).toBe(
        false,
      );
    }
    expect(isPreAllocationRemovedOnClear("FOLGA AGRUPADA", null)).toBe(true);
  });
});
