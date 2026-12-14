import { ScheduleRepository } from "../../infrastructure/repositories/schedule.repository.js";
import {
  ScheduleCannotPublishError,
  ScheduleMonthNotFoundError,
} from "../errors/schedule.errors.js";
import { executedScheduleUseCase } from "./executed-schedule.use-case.js";

export interface PublishScheduleResult {
  scheduleMonthId: string;
  year: number;
  month: number;
  status: "PUBLISHED";
}

export class PublishScheduleUseCase {
  constructor(
    private readonly scheduleRepo = new ScheduleRepository(),
    private readonly executedUseCase = executedScheduleUseCase,
  ) {}

  async execute(scheduleMonthId: string): Promise<PublishScheduleResult> {
    const record = await this.scheduleRepo.findMonthById(scheduleMonthId);
    if (!record) {
      throw new ScheduleMonthNotFoundError(scheduleMonthId);
    }

    if (record.status === "PUBLISHED") {
      return {
        scheduleMonthId: record.id,
        year: record.year,
        month: record.month,
        status: "PUBLISHED",
      };
    }

    if (record.status === "ARCHIVED") {
      throw new ScheduleCannotPublishError(
        `Status ${record.status} não permite publicação.`,
      );
    }

    const published = await this.scheduleRepo.publishMonth(record.id);

    // Continuidade no mês seguinte: T8/T8 → ND dia 1; 6 dias seguidos → FOLGA dia 1.
    await this.scheduleRepo.syncCrossMonthContinuationsFromMonth(
      published.year,
      published.month,
    );

    // A realizada inicia como cópia integral da publicada; trocas aprovadas são reaplicadas.
    await this.executedUseCase.remirrorFromPublished(
      published.year,
      published.month,
    );

    return {
      scheduleMonthId: published.id,
      year: published.year,
      month: published.month,
      status: "PUBLISHED",
    };
  }
}

export const publishScheduleUseCase = new PublishScheduleUseCase();
