import { describe, expect, it, vi } from "vitest";
import { PublishScheduleUseCase } from "../application/use-cases/publish-schedule.use-case.js";

describe("PublishScheduleUseCase — espelho integral da realizada", () => {
  it("ao publicar, recria a realizada a partir da escala publicada", async () => {
    const publishMonth = vi.fn(async () => ({
      id: "m1",
      year: 2026,
      month: 7,
      status: "PUBLISHED",
    }));
    const syncCrossMonthContinuationsFromMonth = vi.fn(async () => undefined);
    const remirrorFromPublished = vi.fn(async () => undefined);
    const uc = new PublishScheduleUseCase(
      {
        findMonthById: async () => ({
          id: "m1",
          year: 2026,
          month: 7,
          status: "GENERATED",
        }),
        publishMonth,
        syncCrossMonthContinuationsFromMonth,
      } as never,
      { remirrorFromPublished } as never,
    );

    const result = await uc.execute("m1");

    expect(result.status).toBe("PUBLISHED");
    expect(publishMonth).toHaveBeenCalledOnce();
    expect(syncCrossMonthContinuationsFromMonth).toHaveBeenCalledWith(2026, 7);
    expect(remirrorFromPublished).toHaveBeenCalledWith(2026, 7);
  });

  it("se já publicada, não publica nem sincroniza novamente", async () => {
    const publishMonth = vi.fn();
    const syncCrossMonthContinuationsFromMonth = vi.fn();
    const remirrorFromPublished = vi.fn();
    const uc = new PublishScheduleUseCase(
      {
        findMonthById: async () => ({
          id: "m1",
          year: 2026,
          month: 7,
          status: "PUBLISHED",
        }),
        publishMonth,
        syncCrossMonthContinuationsFromMonth,
      } as never,
      { remirrorFromPublished } as never,
    );

    await uc.execute("m1");
    expect(publishMonth).not.toHaveBeenCalled();
    expect(syncCrossMonthContinuationsFromMonth).not.toHaveBeenCalled();
    expect(remirrorFromPublished).not.toHaveBeenCalled();
  });
});
