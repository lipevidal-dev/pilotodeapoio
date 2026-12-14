import type { FastifyReply, FastifyRequest } from "fastify";
import { authUseCase } from "../../../application/use-cases/auth.use-case.js";
import {
  InvalidAuthTokenError,
  InvalidCredentialsError,
  WeakPasswordError,
  WrongCurrentPasswordError,
  InvalidMfaCodeError,
} from "../../../application/errors/auth.errors.js";
import { changePasswordSchema, loginSchema, mfaCodeSchema, mfaLoginSchema } from "../dto/auth.dto.js";
import { requireAuthUser } from "../middleware/require-auth.js";

export async function loginController(req: FastifyRequest, reply: FastifyReply) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: "Payload inválido", details: parsed.error.flatten() });
  }
  try {
    const result = await authUseCase.login(parsed.data.login, parsed.data.password);
    return reply.send(result);
  } catch (err) {
    if (err instanceof InvalidCredentialsError) {
      return reply.status(401).send({ error: err.message, code: err.code });
    }
    throw err;
  }
}

export async function mfaLoginController(req: FastifyRequest, reply: FastifyReply) {
  const parsed = mfaLoginSchema.safeParse(req.body);
  if (!parsed.success) return reply.status(400).send({ error: "Código inválido", details: parsed.error.flatten() });
  try {
    return reply.send(await authUseCase.completeMfaLogin(parsed.data.challengeToken, parsed.data.code));
  } catch (err) {
    if (err instanceof InvalidMfaCodeError) return reply.status(401).send({ error: err.message, code: err.code });
    throw err;
  }
}

export async function mfaStatusController(req: FastifyRequest, reply: FastifyReply) {
  const user = await requireAuthUser(req);
  return reply.send(await authUseCase.mfaStatus(user.id));
}

export async function mfaSetupController(req: FastifyRequest, reply: FastifyReply) {
  const user = await requireAuthUser(req);
  return reply.send(await authUseCase.beginMfaSetup(user.id));
}

async function parseMfaCode(req: FastifyRequest, reply: FastifyReply): Promise<string | null> {
  const parsed = mfaCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    await reply.status(400).send({ error: "Informe um código de 6 dígitos." });
    return null;
  }
  return parsed.data.code;
}

export async function mfaEnableController(req: FastifyRequest, reply: FastifyReply) {
  const code = await parseMfaCode(req, reply); if (!code) return;
  try { const user = await requireAuthUser(req); await authUseCase.enableMfa(user.id, code); return reply.send({ ok: true }); }
  catch (err) { if (err instanceof InvalidMfaCodeError) return reply.status(400).send({ error: err.message, code: err.code }); throw err; }
}

export async function mfaDisableController(req: FastifyRequest, reply: FastifyReply) {
  const code = await parseMfaCode(req, reply); if (!code) return;
  try { const user = await requireAuthUser(req); await authUseCase.disableMfa(user.id, code); return reply.send({ ok: true }); }
  catch (err) { if (err instanceof InvalidMfaCodeError) return reply.status(400).send({ error: err.message, code: err.code }); throw err; }
}

export async function meController(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return reply.status(401).send({ error: "Token ausente", code: "UNAUTHORIZED" });
  }
  try {
    const user = await authUseCase.me(token);
    return reply.send({ user });
  } catch (err) {
    if (err instanceof InvalidAuthTokenError) {
      return reply.status(401).send({ error: err.message, code: err.code });
    }
    throw err;
  }
}

export async function changePasswordController(req: FastifyRequest, reply: FastifyReply) {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: "Payload inválido", details: parsed.error.flatten() });
  }
  try {
    const user = await requireAuthUser(req);
    await authUseCase.changePassword(user.id, parsed.data.currentPassword, parsed.data.newPassword);
    return reply.send({ ok: true });
  } catch (err) {
    if (err instanceof InvalidAuthTokenError) {
      return reply.status(401).send({ error: err.message, code: err.code });
    }
    if (err instanceof WrongCurrentPasswordError) {
      return reply.status(400).send({ error: err.message, code: err.code });
    }
    if (err instanceof WeakPasswordError) {
      return reply.status(400).send({ error: err.message, code: err.code });
    }
    throw err;
  }
}
