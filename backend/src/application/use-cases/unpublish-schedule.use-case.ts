import type { ScheduleMonthStatus } from "@prisma/client";
import { ScheduleRepository } from "../../infrastructure/repositories/schedule.repository.js";
import {
  ScheduleCannotUnpublishError,
  ScheduleMonthNotFoundError,
} from "../errors/schedule.errors.js";

export interface UnpublishScheduleResult {
  scheduleMonthId: string;
  year: number;
  month: number;
  status: ScheduleMonthStatus;
}

export class UnpublishScheduleUseCase {
  constructor(private readonly scheduleRepo = new ScheduleRepository()) {}

  async execute(scheduleMonthId: string): Promise<UnpublishScheduleResult> {
    const record = await this.scheduleRepo.findMonthById(scheduleMonthId);
    if (!record) {
      throw new ScheduleMonthNotFoundError(scheduleMonthId);
    }

    if (record.status === "ARCHIVED") {
      throw new ScheduleCannotUnpublishError(
        "Escala arquivada não pode ser despublicada.",
      );
    }

    if (record.status !== "PUBLISHED") {
      return {
        scheduleMonthId: record.id,
        year: record.year,
        month: record.month,
        status: record.status,
      };
    }

    const updated = await this.scheduleRepo.unpublishMonth(record.id);
    return {
      scheduleMonthId: updated.id,
      year: updated.year,
      month: updated.month,
      status: updated.status,
    };
  }
}

export const unpublishScheduleUseCase = new UnpublishScheduleUseCase();
