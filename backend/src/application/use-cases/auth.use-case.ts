import type { UserRole } from "@prisma/client";
import {
  InvalidAuthTokenError,
  InvalidCredentialsError,
  WeakPasswordError,
  WrongCurrentPasswordError,
  InvalidMfaCodeError,
} from "../errors/auth.errors.js";
import { hashPassword, verifyPassword } from "../../infrastructure/auth/password.js";
import { createAuthToken, verifyAuthToken } from "../../infrastructure/auth/token.js";
import { userRepository } from "../../infrastructure/repositories/user.repository.js";
import { createMfaChallenge, createMfaQrCode, createMfaSecret, decryptMfaSecret, encryptMfaSecret, verifyMfaChallenge, verifyMfaCode } from "../../infrastructure/auth/mfa.js";

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  employeeId?: string | null;
}

export interface LoginResultDto {
  token: string;
  user: AuthUserDto;
}

export interface MfaChallengeDto { mfaRequired: true; challengeToken: string }
export interface MfaSetupChallengeDto {
  mfaSetupRequired: true;
  challengeToken: string;
  qrCodeDataUrl: string;
  manualKey: string;
}

function toAuthUser(row: {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  employeeId?: string | null;
}): AuthUserDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    employeeId: row.employeeId ?? null,
  };
}

export class AuthUseCase {
  async login(login: string, password: string): Promise<MfaChallengeDto | MfaSetupChallengeDto> {
    const user = await userRepository.findByEmail(login);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new InvalidCredentialsError();
    }
    if (user.mfaEnabled && user.mfaSecret) {
      return { mfaRequired: true, challengeToken: createMfaChallenge(user.id) };
    }
    const secret = createMfaSecret();
    await userRepository.update(user.id, { mfaSecret: encryptMfaSecret(secret), mfaEnabled: false });
    return {
      mfaSetupRequired: true,
      challengeToken: createMfaChallenge(user.id),
      qrCodeDataUrl: await createMfaQrCode(user.email, secret),
      manualKey: secret,
    };
  }

  async completeMfaLogin(challengeToken: string, code: string): Promise<LoginResultDto> {
    const userId = verifyMfaChallenge(challengeToken);
    const user = userId ? await userRepository.findById(userId) : null;
    if (!user?.mfaSecret || !(await verifyMfaCode(decryptMfaSecret(user.mfaSecret), code))) {
      throw new InvalidMfaCodeError();
    }
    if (!user.mfaEnabled) await userRepository.update(user.id, { mfaEnabled: true });
    return this.createSession(user);
  }

  async beginMfaSetup(userId: string): Promise<{ qrCodeDataUrl: string; manualKey: string }> {
    const user = await userRepository.findById(userId);
    if (!user) throw new InvalidAuthTokenError();

    // TOTP não é vinculado a um aparelho. Para adicionar outro celular ou
    // computador, reutilizamos a mesma chave já cadastrada; gerar outra chave
    // aqui invalidaria o Microsoft Authenticator que já está funcionando.
    if (user.mfaEnabled && user.mfaSecret) {
      const secret = decryptMfaSecret(user.mfaSecret);
      return { qrCodeDataUrl: await createMfaQrCode(user.email, secret), manualKey: secret };
    }

    const secret = createMfaSecret();
    await userRepository.update(userId, { mfaSecret: encryptMfaSecret(secret), mfaEnabled: false });
    return { qrCodeDataUrl: await createMfaQrCode(user.email, secret), manualKey: secret };
  }

  async enableMfa(userId: string, code: string): Promise<void> {
    const user = await userRepository.findById(userId);
    if (!user?.mfaSecret || !(await verifyMfaCode(decryptMfaSecret(user.mfaSecret), code))) throw new InvalidMfaCodeError();
    await userRepository.update(userId, { mfaEnabled: true });
  }

  async disableMfa(userId: string, code: string): Promise<void> {
    const user = await userRepository.findById(userId);
    if (!user?.mfaSecret || !(await verifyMfaCode(decryptMfaSecret(user.mfaSecret), code))) throw new InvalidMfaCodeError();
    await userRepository.update(userId, { mfaEnabled: false, mfaSecret: null });
  }

  async mfaStatus(userId: string): Promise<{ enabled: boolean }> {
    const user = await userRepository.findById(userId);
    if (!user) throw new InvalidAuthTokenError();
    return { enabled: user.mfaEnabled };
  }

  private createSession(user: { id: string; name: string; email: string; role: UserRole; employeeId?: string | null }): LoginResultDto {
    const token = createAuthToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    return { token, user: toAuthUser(user) };
  }

  async me(token: string): Promise<AuthUserDto> {
    const payload = verifyAuthToken(token);
    if (!payload) {
      throw new InvalidAuthTokenError();
    }
    const user = await userRepository.findById(payload.sub);
    if (!user) {
      throw new InvalidAuthTokenError();
    }
    return toAuthUser(user);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.trim().length < 6) {
      throw new WeakPasswordError();
    }
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new InvalidAuthTokenError();
    }
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw new WrongCurrentPasswordError();
    }
    await userRepository.update(userId, { passwordHash: hashPassword(newPassword) });
  }
}

export const authUseCase = new AuthUseCase();
