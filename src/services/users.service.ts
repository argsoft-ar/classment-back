import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { comparePasswordConstantTime, hashPassword } from "../utils/hash.utils";
import { signToken } from "../utils/jwt.utils";
import { AppError } from "../middlewares/error.middleware";
import {
  IChangePasswordResult,
  IStudentImportResult,
  IUserPublic,
} from "../interfaces/user.interface";
import { JwtPayload } from "../types/common.types";
import { RoleLevel } from "../types/rbac.types";
import {
  ChangeOwnPasswordInput,
  CreateUserInput,
  ImportStudentsInput,
  ListUsersQuery,
  UpdateUserInput,
} from "../schemas/user.validation";
import {
  evaluateStudentImportRows,
  normalizeImportDni,
  normalizeImportEmail,
} from "../domain/student-import";
import { careersService } from "./careers.service";

const userSelect = {
  id: true,
  email: true,
  dni: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  createdAt: true,
  _count: {
    select: { taughtOfferings: true },
  },
  studentCareers: {
    select: {
      cohortYear: true,
      studyPlan: {
        select: {
          id: true,
          code: true,
          career: { select: { id: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

type UserWithCareers = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toPublic(user: UserWithCareers): IUserPublic {
  return {
    id: user.id,
    email: user.email,
    dni: user.dni,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    taughtOfferingsCount: user._count.taughtOfferings,
    careers: user.studentCareers.map((sc) => ({
      studyPlanId: sc.studyPlan.id,
      studyPlanCode: sc.studyPlan.code,
      careerId: sc.studyPlan.career.id,
      careerName: sc.studyPlan.career.name,
      cohortYear: sc.cohortYear,
    })),
  };
}

/** Role hierarchy: SuperAdmin > Directivo > Preceptor > Alumno. */
function assertCanManageRole(actor: JwtPayload, targetRole: string): void {
  if (actor.role === RoleLevel.SUPER_ADMIN) return;

  if (actor.role === RoleLevel.DIRECTIVO) {
    if (
      targetRole === RoleLevel.PRECEPTOR ||
      targetRole === RoleLevel.DOCENTE ||
      targetRole === RoleLevel.ALUMNO
    ) {
      return;
    }
    throw new AppError(403, "Forbidden: only SuperAdmin can manage Directivo accounts");
  }

  if (actor.role === RoleLevel.PRECEPTOR) {
    if (targetRole === RoleLevel.ALUMNO) return;
    throw new AppError(403, "Forbidden: Preceptor can only manage Alumno accounts");
  }

  throw new AppError(403, "Forbidden: insufficient permissions to manage users");
}

export const usersService = {
  async findAll(query: ListUsersQuery, actor: JwtPayload): Promise<IUserPublic[]> {
    let roleFilter: Prisma.UserWhereInput["role"] = query.role;

    if (actor.role === RoleLevel.PRECEPTOR) {
      if (query.role && query.role !== RoleLevel.ALUMNO && query.role !== RoleLevel.DOCENTE) {
        return [];
      }
      roleFilter = query.role ?? { in: [RoleLevel.ALUMNO, RoleLevel.DOCENTE] };
    }

    const users = await prisma.user.findMany({
      where: {
        role: roleFilter,
        status: query.status,
        ...(query.careerId && {
          studentCareers: { some: { studyPlan: { careerId: query.careerId } } },
        }),
      },
      select: userSelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
    return users.map(toPublic);
  },

  async findById(id: string, actor?: JwtPayload): Promise<IUserPublic> {
    const user = await prisma.user.findUnique({ where: { id }, select: userSelect });
    if (!user) throw new AppError(404, "User not found");
    if (
      actor?.role === RoleLevel.PRECEPTOR &&
      user.id !== actor.userId &&
      user.role !== RoleLevel.ALUMNO &&
      user.role !== RoleLevel.DOCENTE
    ) {
      throw new AppError(403, "Forbidden: Preceptor can only access Alumno and Docente records");
    }
    return toPublic(user);
  },

  async create(dto: CreateUserInput, actor: JwtPayload): Promise<IUserPublic> {
    assertCanManageRole(actor, dto.role);

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: { equals: dto.email, mode: "insensitive" } }, { dni: dto.dni }],
      },
    });
    if (existing) throw new AppError(409, "A user with this email or DNI already exists");

    let studyPlanId: string | null = null;
    if (dto.role === "Alumno") {
      if (!dto.careerId) throw new AppError(422, "careerId is required for students");
      const plan = await careersService.getActiveStudyPlan(dto.careerId);
      studyPlanId = plan.id;
    }

    const password = dto.password ? await hashPassword(dto.password) : null;

    const user = await prisma.user.create({
      data: {
        email: dto.email,
        dni: dto.dni,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: dto.role,
        password,
        status: password ? "ACTIVE" : "INVITED",
        ...(studyPlanId && {
          studentCareers: {
            create: {
              studyPlanId,
              cohortYear: dto.cohortYear ?? new Date().getFullYear(),
            },
          },
        }),
      },
      select: userSelect,
    });

    return toPublic(user);
  },

  async update(id: string, dto: UpdateUserInput, actor: JwtPayload): Promise<IUserPublic> {
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new AppError(404, "User not found");
    assertCanManageRole(actor, target.role);

    if (dto.status && dto.status !== "ACTIVE" && target.id === actor.userId) {
      throw new AppError(422, "You cannot deactivate your own account");
    }

    const uniquenessChecks: Prisma.UserWhereInput[] = [];
    if (dto.email && dto.email.toLowerCase() !== target.email.toLowerCase()) {
      uniquenessChecks.push({ email: { equals: dto.email, mode: "insensitive" } });
    }
    if (dto.dni && dto.dni !== target.dni) uniquenessChecks.push({ dni: dto.dni });
    if (uniquenessChecks.length > 0) {
      const conflict = await prisma.user.findFirst({
        where: { id: { not: id }, OR: uniquenessChecks },
        select: { id: true },
      });
      if (conflict) throw new AppError(409, "A user with this email or DNI already exists");
    }

    const { password, ...rest } = dto;
    const data: Prisma.UserUpdateInput = { ...rest };
    if (password) {
      data.password = await hashPassword(password);
      // Defining a password activates an invited account unless a status is given explicitly.
      if (!dto.status && target.status === "INVITED") data.status = "ACTIVE";
    }
    if (dto.status === "ACTIVE" && !target.password && !password) {
      throw new AppError(422, "Cannot activate a user without a password");
    }

    // Revoke every outstanding token when credentials or account status change.
    const statusChanged = dto.status !== undefined && dto.status !== target.status;
    if (password || statusChanged) data.tokenVersion = { increment: 1 };

    const user = await prisma.user.update({ where: { id }, data, select: userSelect });
    return toPublic(user);
  },

  async changeOwnPassword(
    actor: JwtPayload,
    dto: ChangeOwnPasswordInput,
  ): Promise<IChangePasswordResult> {
    const user = await prisma.user.findUnique({ where: { id: actor.userId } });
    if (!user || user.status !== "ACTIVE") {
      throw new AppError(401, "Invalid or expired token");
    }

    const passwordOk = await comparePasswordConstantTime(dto.currentPassword, user.password);
    if (!passwordOk) {
      throw new AppError(400, "Current password is incorrect");
    }

    const nextPassword = await hashPassword(dto.newPassword);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        password: nextPassword,
        tokenVersion: { increment: 1 },
      },
      select: { id: true, role: true, email: true, tokenVersion: true },
    });

    const token = signToken({
      userId: updated.id,
      role: updated.role,
      email: updated.email,
      tv: updated.tokenVersion,
    });

    return { token };
  },

  async deactivate(id: string, actor: JwtPayload): Promise<void> {
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new AppError(404, "User not found");
    assertCanManageRole(actor, target.role);
    if (target.id === actor.userId) {
      throw new AppError(422, "You cannot deactivate your own account");
    }
    await prisma.user.update({
      where: { id },
      data: { status: "INACTIVE", tokenVersion: { increment: 1 } },
    });
  },

  /** Validates (dryRun) or imports a batch of students for a career in a single transaction. */
  async importStudents(dto: ImportStudentsInput): Promise<IStudentImportResult> {
    const plan = await careersService.getActiveStudyPlan(dto.careerId);

    const candidateDnis = [...new Set(dto.rows.map((r) => normalizeImportDni(r.dni)).filter(Boolean))];
    const candidateEmails = [
      ...new Set(dto.rows.map((r) => normalizeImportEmail(r.email)).filter(Boolean)),
    ];

    const whereClauses: Prisma.UserWhereInput[] = [];
    if (candidateDnis.length > 0) whereClauses.push({ dni: { in: candidateDnis } });
    if (candidateEmails.length > 0) {
      whereClauses.push({ email: { in: candidateEmails, mode: "insensitive" } });
    }

    const existingUsers =
      whereClauses.length > 0
        ? await prisma.user.findMany({
            where: { OR: whereClauses },
            select: { dni: true, email: true },
          })
        : [];

    const existingDnis = new Set(existingUsers.map((u) => u.dni));
    const existingEmails = new Set(existingUsers.map((u) => u.email.toLowerCase()));

    const evaluation = evaluateStudentImportRows(
      dto.rows,
      dto.defaultCohortYear,
      existingDnis,
      existingEmails,
    );

    if (dto.dryRun || evaluation.validRows.length === 0) {
      return {
        dryRun: dto.dryRun,
        careerId: dto.careerId,
        studyPlanCode: plan.code,
        createdCount: 0,
        skippedCount: evaluation.rows.length,
        summary: evaluation.summary,
        rows: evaluation.rows,
      };
    }

    const hashedPassword = dto.initialPassword ? await hashPassword(dto.initialPassword) : null;
    const initialStatus = hashedPassword ? "ACTIVE" : "INVITED";
    const cohortByDni = new Map(evaluation.validRows.map((r) => [r.dni, r.cohortYear]));

    await prisma.$transaction(async (tx) => {
      await tx.user.createMany({
        data: evaluation.validRows.map((r) => ({
          dni: r.dni,
          firstName: r.firstName,
          lastName: r.lastName,
          email: r.email,
          role: "Alumno",
          password: hashedPassword,
          status: initialStatus,
        })),
      });

      const createdUsers = await tx.user.findMany({
        where: { dni: { in: evaluation.validRows.map((r) => r.dni) } },
        select: { id: true, dni: true },
      });

      await tx.studentCareer.createMany({
        data: createdUsers.map((u) => ({
          studentId: u.id,
          studyPlanId: plan.id,
          cohortYear: cohortByDni.get(u.dni) ?? dto.defaultCohortYear,
        })),
      });
    });

    return {
      dryRun: false,
      careerId: dto.careerId,
      studyPlanCode: plan.code,
      createdCount: evaluation.validRows.length,
      skippedCount: evaluation.rows.length - evaluation.validRows.length,
      summary: evaluation.summary,
      rows: evaluation.rows,
    };
  },
};
