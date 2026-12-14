import { z } from "zod";

export const loginSchema = z.object({
  login: z.string().trim().min(3).max(20).regex(/^[a-zA-Z0-9._@-]+$/, "Login contém caracteres inválidos"),
  // Compatibilidade: credenciais legadas podem ultrapassar o novo limite de cadastro.
  password: z.string().min(1).max(120).refine((value) => !/[\u0000-\u001F\u007F]/.test(value), "Senha contém caracteres inválidos"),
});

export const mfaLoginSchema = z.object({ challengeToken: z.string().min(20).max(1000), code: z.string().regex(/^\d{6}$/) });
export const mfaCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/) });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(20),
  newPassword: z.string().min(6).max(20),
});
