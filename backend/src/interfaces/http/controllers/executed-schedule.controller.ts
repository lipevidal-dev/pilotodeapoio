import type { FastifyReply, FastifyRequest } from "fastify";
import { ScheduleMonthNotFoundError, ScheduleNotPublishedError } from "../../../application/errors/schedule.errors.js";
import { ManualEditBlockedError } from "../../../application/errors/manual-edit.errors.js";
import { EmployeeNotLinkedError } from "../../../application/use-cases/portal-request.use-case.js";
import {
  executedScheduleEditUseCase,
  executedScheduleUseCase,
} from "../../../application/use-cases/executed-schedule.use-case.js";
import { portalRequestUseCase } from "../../../application/use-cases/portal-request.use-case.js";
import {
  mapScheduleReadPayload,
} from "../../../infrastructure/mappers/schedule-api.mapper.js";
import { requireAuthUser } from "../middleware/require-auth.js";
import { InvalidAuthTokenError } from "../../../application/errors/auth.errors.js";
import {
  manualMoveBodySchema,
  manualRangeBodySchema,
} from "../dto/manual-schedule-edit.dto.js";

function mapExecutedResponse(
  data: Awaited<ReturnType<typeof executedScheduleUseCase.getMonth>>,
) {
  return mapScheduleReadPayload(data);
}

function handleExecutedReadError(err: unknown, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof ScheduleNotPublishedError) {
    return reply.status(409).send({
      error: "A escala realizada só fica disponível após a publicação da planejada.",
      code: err.code,
    });
  }
  if (err instanceof ScheduleMonthNotFoundError) {
    return reply.status(404).send({ error: err.message, code: err.code });
  }
  req.log.error(err);
  return reply.status(500).send({ error: "Erro ao carregar escala realizada" });
}

export async function getExecutedScheduleController(
  req: FastifyRequest<{ Params: { year: string; month: string } }>,
  reply: FastifyReply,
) {
  const year = Number(req.params.year);
  const month = Number(req.params.month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return reply.status(400).send({ error: "Ano/mês inválidos" });
  }

  try {
    const data = await executedScheduleUseCase.getMonth(year, month);
    return reply.send(mapExecutedResponse(data));
  } catch (err) {
    return handleExecutedReadError(err, req, reply);
  }
}

export async function getPortalExecutedScheduleController(
  req: FastifyRequest<{ Params: { year: string; month: string } }>,
  reply: FastifyReply,
) {
  let user;
  try {
    user = await requireAuthUser(req);
  } catch (err) {
    if (err instanceof InvalidAuthTokenError) {
      return reply.status(401).send({ error: err.message, code: err.code });
    }
    throw err;
  }

  const year = Number(req.params.year);
  const month = Number(req.params.month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return reply.status(400).send({ error: "Ano/mês inválidos" });
  }

  try {
    const employeeId = await portalRequestUseCase.resolveEmployeeId(user.id);
    const data = await executedScheduleUseCase.getPortalMonthForEmployee(employeeId, year, month);
    return reply.send({
      ...mapExecutedResponse(data),
      isPublished: data.isPublished,
    });
  } catch (err) {
    if (err instanceof EmployeeNotLinkedError) {
      return reply.status(403).send({ error: err.message, code: err.code });
    }
    return handleExecutedReadError(err, req, reply);
  }
}

function mapExecutedEditResult(
  result: Awaited<ReturnType<typeof executedScheduleEditUseCase.editRange>>,
) {
  return {
    success: true,
    applied: 1,
    conflicts: [],
    warnings: [],
    ...mapScheduleReadPayload({
      scheduleMonth: result.scheduleMonth,
      employees: result.employees,
      shifts: result.shifts,
      assignments: result.assignments,
      preAllocations: result.preAllocations,
      operationalCadastros: result.operationalCadastros,
      validation: null,
    }),
  };
}

export async function executedManualEditRangeController(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const parsed = manualRangeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: "Payload inválido", details: parsed.error.flatten() });
  }

  try {
    const result = await executedScheduleEditUseCase.editRange(req.params.id, parsed.data);
    return reply.send(mapExecutedEditResult(result));
  } catch (err) {
    if (err instanceof ManualEditBlockedError) {
      return reply.status(409).send({
        success: false,
        conflicts: err.conflicts,
        message: err.message,
        code: err.code,
      });
    }
    if (err instanceof ScheduleNotPublishedError) {
      return reply.status(409).send({
        error: "A escala realizada só fica disponível após a publicação da planejada.",
        code: err.code,
      });
    }
    if (err instanceof ScheduleMonthNotFoundError) {
      return reply.status(404).send({ error: err.message, code: err.code });
    }
    req.log.error(err);
    return reply.status(500).send({ error: "Erro na edição da escala realizada" });
  }
}

export async function executedManualEditMoveController(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const parsed = manualMoveBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: "Payload inválido", details: parsed.error.flatten() });
  }

  try {
    const result = await executedScheduleEditUseCase.moveCell(req.params.id, parsed.data);
    return reply.send(mapExecutedEditResult(result));
  } catch (err) {
    if (err instanceof ManualEditBlockedError) {
      return reply.status(409).send({
        success: false,
        conflicts: err.conflicts,
        message: err.message,
        code: err.code,
      });
    }
    if (err instanceof ScheduleNotPublishedError) {
      return reply.status(409).send({
        error: "A escala realizada só fica disponível após a publicação da planejada.",
        code: err.code,
      });
    }
    if (err instanceof ScheduleMonthNotFoundError) {
      return reply.status(404).send({ error: err.message, code: err.code });
    }
    req.log.error(err);
    return reply.status(500).send({ error: "Erro ao mover célula na escala realizada" });
  }
}
