import { prisma } from "../database/prisma-client.js";
import type { UserRole } from "@prisma/client";

export const userRepository = {
  findByEmail(email: string) {
    return prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  },

  findById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  },

  findByEmployeeId(employeeId: string) {
    return prisma.user.findFirst({ where: { employeeId } });
  },

  create(data: {
    name: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    employeeId: string;
  }) {
    return prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        role: data.role,
        employeeId: data.employeeId,
      },
    });
  },

  update(
    id: string,
    data: {
      name?: string;
      email?: string;
      passwordHash?: string;
      employeeId?: string | null;
      mfaEnabled?: boolean;
      mfaSecret?: string | null;
    },
  ) {
    return prisma.user.update({
      where: { id },
      data: {
        name: data.name,
        email: data.email ? data.email.toLowerCase().trim() : undefined,
        passwordHash: data.passwordHash,
        employeeId: data.employeeId,
        mfaEnabled: data.mfaEnabled,
        mfaSecret: data.mfaSecret,
      },
    });
  },

  delete(id: string) {
    return prisma.user.delete({ where: { id } });
  },
};
