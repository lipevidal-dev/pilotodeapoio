import { describe, expect, it } from "vitest";
import { UnpublishScheduleUseCase } from "../application/use-cases/unpublish-schedule.use-case.js";

describe("UnpublishScheduleUseCase", () => {
  it("despublica escala PUBLISHED para GENERATED quando há turnos", async () => {
    let unpublished = false;
    const mockSchedule = {
      findMonthById: async () => ({
        id: "m1",
        year: 2026,
        month: 6,
        status: "PUBLISHED",
        assignments: [{ id: "a1" }],
        preAllocations: [],
        ruleViolations: [],
      }),
      unpublishMonth: async () => {
        unpublished = true;
        return { id: "m1", year: 2026, month: 6, status: "GENERATED" };
      },
    };
    const uc = new UnpublishScheduleUseCase(mockSchedule as never);
    const result = await uc.execute("m1");
    expect(unpublished).toBe(true);
    expect(result.status).toBe("GENERATED");
  });

  it("despublica escala manual DRAFT publicada de volta para DRAFT", async () => {
    const mockSchedule = {
      findMonthById: async () => ({
        id: "m-draft",
        year: 2026,
        month: 7,
        status: "PUBLISHED",
        assignments: [],
        preAllocations: [],
        ruleViolations: [],
      }),
      unpublishMonth: async () => ({
        id: "m-draft",
        year: 2026,
        month: 7,
        status: "DRAFT",
      }),
    };
    const uc = new UnpublishScheduleUseCase(mockSchedule as never);
    const result = await uc.execute("m-draft");
    expect(result.status).toBe("DRAFT");
  });

  it("rejeita despublicar escala arquivada", async () => {
    const mockSchedule = {
      findMonthById: async () => ({
        id: "m-arch",
        year: 2026,
        month: 5,
        status: "ARCHIVED",
        assignments: [],
        preAllocations: [],
        ruleViolations: [],
      }),
    };
    const uc = new UnpublishScheduleUseCase(mockSchedule as never);
    await expect(uc.execute("m-arch")).rejects.toMatchObject({ code: "CANNOT_UNPUBLISH" });
  });
});
