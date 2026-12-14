import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { UserRole } from "@prisma/client";
import { AuthUseCase } from "../application/use-cases/auth.use-case.js";
import { InvalidCredentialsError, InvalidAuthTokenError, WrongCurrentPasswordError } from "../application/errors/auth.errors.js";
import { createAuthToken } from "../infrastructure/auth/token.js";
import { hashPassword } from "../infrastructure/auth/password.js";
import { encryptMfaSecret } from "../infrastructure/auth/mfa.js";
import * as userRepoModule from "../infrastructure/repositories/user.repository.js";

describe("AuthUseCase", () => {
  const adminUser = {
    id: "user-admin",
    name: "Admin",
    email: "admin@test.local",
    passwordHash: hashPassword("secret123"),
    role: UserRole.ADMIN,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("login com senha válida entra direto, sem Authenticator", async () => {
    vi.spyOn(userRepoModule.userRepository, "findByEmail").mockResolvedValue(adminUser);
    const uc = new AuthUseCase();
    const result = await uc.login("admin@test.local", "secret123");
    expect(result.token).toBeTruthy();
    expect(result.user.email).toBe(adminUser.email);
    expect("mfaRequired" in result).toBe(false);
    expect("mfaSetupRequired" in result).toBe(false);
  });

  it("login não exige MFA mesmo se a conta tiver authenticator cadastrado", async () => {
    const enabledMfaUser = {
      ...adminUser,
      mfaEnabled: true,
      mfaSecret: encryptMfaSecret("JBSWY3DPEHPK3PXP"),
    };
    vi.spyOn(userRepoModule.userRepository, "findByEmail").mockResolvedValue(enabledMfaUser);
    const result = await new AuthUseCase().login("admin@test.local", "secret123");
    expect(result.token).toBeTruthy();
    expect("mfaRequired" in result).toBe(false);
  });

  it("login falha com senha incorreta", async () => {
    vi.spyOn(userRepoModule.userRepository, "findByEmail").mockResolvedValue(adminUser);
    const uc = new AuthUseCase();
    await expect(uc.login("admin@test.local", "wrong")).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("me retorna usuário com token válido", async () => {
    const token = createAuthToken({
      sub: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      role: adminUser.role,
    });
    vi.spyOn(userRepoModule.userRepository, "findById").mockResolvedValue(adminUser);
    const uc = new AuthUseCase();
    const user = await uc.me(token);
    expect(user.id).toBe(adminUser.id);
  });

  it("login aceita login alfanumérico (sem formato e-mail)", async () => {
    const portalAdmin = { ...adminUser, email: "pcoordenadoradmin" };
    vi.spyOn(userRepoModule.userRepository, "findByEmail").mockResolvedValue(portalAdmin);
    vi.spyOn(userRepoModule.userRepository, "update").mockResolvedValue(portalAdmin);
    const uc = new AuthUseCase();
    const result = await uc.login("pcoordenadoradmin", "secret123");
    expect(result.token).toBeTruthy();
    expect(result.user.email).toBe("pcoordenadoradmin");
  });

  it("changePassword atualiza senha com credencial atual correta", async () => {
    vi.spyOn(userRepoModule.userRepository, "findById").mockResolvedValue(adminUser);
    const updateSpy = vi.spyOn(userRepoModule.userRepository, "update").mockResolvedValue(adminUser);
    const uc = new AuthUseCase();
    await uc.changePassword(adminUser.id, "secret123", "newpass99");
    expect(updateSpy).toHaveBeenCalledWith(adminUser.id, {
      passwordHash: hashPassword("newpass99"),
    });
  });

  it("changePassword falha com senha atual incorreta", async () => {
    vi.spyOn(userRepoModule.userRepository, "findById").mockResolvedValue(adminUser);
    const uc = new AuthUseCase();
    await expect(uc.changePassword(adminUser.id, "wrong", "newpass99")).rejects.toBeInstanceOf(
      WrongCurrentPasswordError,
    );
  });

  it("me falha com token inválido", async () => {
    const uc = new AuthUseCase();
    await expect(uc.me("invalid.token.here")).rejects.toBeInstanceOf(InvalidAuthTokenError);
  });
});
