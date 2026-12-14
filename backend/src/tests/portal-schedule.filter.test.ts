import { describe, expect, it } from "vitest";
import {
  isPortalManualPreAllocation,
  isPortalOperationalCadastroVisible,
} from "../../src/application/utils/portal-schedule.filter.js";
import { PENDING_PREALLOC_NOTES } from "../../src/domain/schedule/pending-request.js";

describe("isPortalManualPreAllocation", () => {
  it("inclui cadastros manuais e solicitações pendentes", () => {
    expect(isPortalManualPreAllocation("SIMULADOR")).toBe(true);
    expect(isPortalManualPreAllocation("CURSO", `${PENDING_PREALLOC_NOTES} obs`)).toBe(true);
  });

  it("exclui labels gerados pelo motor", () => {
    expect(isPortalManualPreAllocation("FOLGA")).toBe(false);
    expect(isPortalManualPreAllocation("ND")).toBe(false);
    expect(isPortalManualPreAllocation("VOO")).toBe(false);
    expect(isPortalManualPreAllocation("FOLGA SOCIAL")).toBe(false);
  });

  it("exclui FP de preAllocations — portal usa RequestedDayOff", () => {
    expect(isPortalManualPreAllocation("FOLGA PEDIDA")).toBe(false);
    expect(isPortalManualPreAllocation("FP")).toBe(false);
  });
});

describe("isPortalOperationalCadastroVisible", () => {
  it("pendências só aparecem para o próprio colaborador", () => {
    const pending = {
      employeeId: "emp-2",
      label: "VOO",
      metadata: { requestStatus: "PENDING" },
    };
    expect(isPortalOperationalCadastroVisible(pending, "emp-1")).toBe(false);
    expect(isPortalOperationalCadastroVisible(pending, "emp-2")).toBe(true);
  });

  it("cadastros aprovados de colegas são visíveis", () => {
    expect(
      isPortalOperationalCadastroVisible(
        { employeeId: "emp-2", label: "FÉRIAS", metadata: { requestStatus: "APPROVED" } },
        "emp-1",
      ),
    ).toBe(true);
  });

  it("VOO aprovado fica oculto com escala despublicada", () => {
    const approvedVoo = {
      employeeId: "emp-1",
      label: "VOO",
      source: "flight" as const,
      metadata: { requestStatus: "APPROVED" },
    };
    expect(isPortalOperationalCadastroVisible(approvedVoo, "emp-1", { unpublished: true })).toBe(
      false,
    );
    expect(isPortalOperationalCadastroVisible(approvedVoo, "emp-2", { unpublished: true })).toBe(
      false,
    );
  });

  it("VOO pendente do próprio colaborador permanece visível com escala despublicada", () => {
    const pendingVoo = {
      employeeId: "emp-1",
      label: "VOO",
      source: "flight" as const,
      metadata: { requestStatus: "PENDING" },
    };
    expect(isPortalOperationalCadastroVisible(pendingVoo, "emp-1", { unpublished: true })).toBe(true);
    expect(isPortalOperationalCadastroVisible(pendingVoo, "emp-2", { unpublished: true })).toBe(
      false,
    );
  });

  it("VOO aprovado continua visível com escala publicada", () => {
    const approvedVoo = {
      employeeId: "emp-2",
      label: "VOO",
      source: "flight" as const,
      metadata: { requestStatus: "APPROVED" },
    };
    expect(isPortalOperationalCadastroVisible(approvedVoo, "emp-1")).toBe(true);
  });

  it("férias pendentes ficam visíveis para toda a equipe", () => {
    const pendingVacation = {
      employeeId: "emp-2",
      label: "FÉRIAS",
      source: "vacation" as const,
      metadata: { requestStatus: "PENDING" },
    };
    expect(isPortalOperationalCadastroVisible(pendingVacation, "emp-1")).toBe(true);
    expect(isPortalOperationalCadastroVisible(pendingVacation, "emp-2")).toBe(true);
    expect(
      isPortalOperationalCadastroVisible(pendingVacation, "emp-1", { unpublished: true }),
    ).toBe(true);
  });
});
