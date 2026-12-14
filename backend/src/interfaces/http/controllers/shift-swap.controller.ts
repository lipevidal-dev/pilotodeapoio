import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { InvalidAuthTokenError } from "../../../application/errors/auth.errors.js";
import { EmployeeNotLinkedError } from "../../../application/use-cases/portal-request.use-case.js";
import {
  ShiftSwapForbiddenError,
  ShiftSwapNotAllowedError,
  ShiftSwapNotFoundError,
  shiftSwapUseCase,
} from "../../../application/use-cases/shift-swap.use-case.js";
import { requireAuthUser } from "../middleware/require-auth.js";
import { ForbiddenError, requireAdminUser } from "../middleware/require-admin.js";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const offerSchema = z.object({
  targetEmployeeId: z.string().uuid(),
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  /** Dia do solicitante (própria escala) — ou 1º da lista. */
  date: dateSchema,
  /** Dia do colega — ou 1º da lista. */
  targetDate: dateSchema,
  dates: z.array(dateSchema).min(1).max(31).optional(),
  targetDates: z.array(dateSchema).min(1).max(31).optional(),
  pairLength: z.number().int().min(1).max(31).optional(),
  requesterShiftCode: z.string().max(200).optional(),
  targetShiftCode: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

const offerSelfSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  sourceDate: dateSchema,
  targetDate: dateSchema,
  dates: z.array(dateSchema).min(1).max(31).optional(),
  targetDates: z.array(dateSchema).min(1).max(31).optional(),
  pairLength: z.number().int().min(1).max(31).optional(),
  requesterShiftCode: z.string().max(200).optional(),
  targetShiftCode: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

const idBodySchema = z.object({
  id: z.string().uuid(),
});

function mapSwapError(err: unknown, reply: FastifyReply) {
  if (err instanceof InvalidAuthTokenError) {
    return reply.status(401).send({ error: err.message, code: err.code });
  }
  if (err instanceof EmployeeNotLinkedError) {
    return reply.status(403).send({ error: err.message, code: err.code });
  }
  if (err instanceof ForbiddenError) {
    return reply.status(403).send({ error: err.message, code: err.code });
  }
  if (err instanceof ShiftSwapForbiddenError) {
    return reply.status(403).send({ error: err.message, code: err.code });
  }
  if (err instanceof ShiftSwapNotFoundError) {
    return reply.status(404).send({ error: err.message, code: err.code });
  }
  if (err instanceof ShiftSwapNotAllowedError) {
    return reply.status(400).send({ error: err.message, code: err.code });
  }
  throw err;
}

export async function listMyShiftSwapsController(req: FastifyRequest, reply: FastifyReply) {
  try {
    const user = await requireAuthUser(req);
    const employeeId = await shiftSwapUseCase.resolveEmployeeId(user.id);
    const rows = await shiftSwapUseCase.listForPortalEmployee(employeeId);
    return reply.send(rows);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function listAdminShiftSwapsController(req: FastifyRequest, reply: FastifyReply) {
  try {
    await requireAdminUser(req);
    const rows = await shiftSwapUseCase.listAwaitingAdmin();
    return reply.send(rows);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function listAdminApprovedShiftSwapsController(
  req: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    await requireAdminUser(req);
    const rows = await shiftSwapUseCase.listApprovedAdmin();
    return reply.send(rows);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function offerShiftSwapController(req: FastifyRequest, reply: FastifyReply) {
  try {
    const user = await requireAuthUser(req);
    const employeeId = await shiftSwapUseCase.resolveEmployeeId(user.id);
    const parsed = offerSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.offer({
      requesterEmployeeId: employeeId,
      ...parsed.data,
    });
    return reply.status(201).send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function offerSelfShiftSwapController(req: FastifyRequest, reply: FastifyReply) {
  try {
    const user = await requireAuthUser(req);
    const employeeId = await shiftSwapUseCase.resolveEmployeeId(user.id);
    const parsed = offerSelfSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.offerSelf({
      employeeId,
      ...parsed.data,
    });
    return reply.status(201).send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function acceptShiftSwapController(req: FastifyRequest, reply: FastifyReply) {
  try {
    const user = await requireAuthUser(req);
    const employeeId = await shiftSwapUseCase.resolveEmployeeId(user.id);
    const parsed = idBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.acceptByTarget(parsed.data.id, employeeId);
    return reply.send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function rejectShiftSwapByTargetController(req: FastifyRequest, reply: FastifyReply) {
  try {
    const user = await requireAuthUser(req);
    const employeeId = await shiftSwapUseCase.resolveEmployeeId(user.id);
    const parsed = idBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.rejectByTarget(parsed.data.id, employeeId);
    return reply.send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function cancelShiftSwapController(req: FastifyRequest, reply: FastifyReply) {
  try {
    const user = await requireAuthUser(req);
    const employeeId = await shiftSwapUseCase.resolveEmployeeId(user.id);
    const parsed = idBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.cancelByRequester(parsed.data.id, employeeId);
    return reply.send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function approveShiftSwapController(req: FastifyRequest, reply: FastifyReply) {
  try {
    await requireAdminUser(req);
    const parsed = idBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.approveByAdmin(parsed.data.id);
    return reply.send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function reapplyShiftSwapController(req: FastifyRequest, reply: FastifyReply) {
  try {
    await requireAdminUser(req);
    const parsed = idBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.reapplyApprovedById(parsed.data.id);
    return reply.send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}

export async function rejectShiftSwapByAdminController(req: FastifyRequest, reply: FastifyReply) {
  try {
    await requireAdminUser(req);
    const parsed = idBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Dados inválidos", details: parsed.error.flatten() });
    }
    const row = await shiftSwapUseCase.rejectByAdmin(parsed.data.id);
    return reply.send(row);
  } catch (err) {
    return mapSwapError(err, reply);
  }
}
