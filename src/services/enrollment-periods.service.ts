import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/error.middleware";
import {
  CreatePeriodInput,
  ListPeriodsQuery,
  UpdatePeriodInput,
} from "../schemas/enrollment-period.validation";

const periodInclude = { _count: { select: { offerings: true } } } as const;

export const enrollmentPeriodsService = {
  async findAll(query: ListPeriodsQuery) {
    return prisma.enrollmentPeriod.findMany({
      where: { type: query.type, academicYear: query.academicYear },
      include: periodInclude,
      orderBy: [{ startsAt: "desc" }],
    });
  },

  async findOpen(now: Date = new Date()) {
    return prisma.enrollmentPeriod.findMany({
      where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
      include: periodInclude,
      orderBy: [{ type: "asc" }, { startsAt: "asc" }],
    });
  },

  async findById(id: string) {
    const period = await prisma.enrollmentPeriod.findUnique({
      where: { id },
      include: periodInclude,
    });
    if (!period) throw new AppError(404, "Enrollment period not found");
    return period;
  },

  async create(dto: CreatePeriodInput) {
    const { careerIds, ...periodData } = dto;

    return prisma.$transaction(async (tx) => {
      const period = await tx.enrollmentPeriod.create({
        data: { ...periodData, callNumber: periodData.callNumber ?? null },
      });

      let targetCareerIds: string[];
      if (careerIds !== undefined) {
        const uniqueCareerIds = [...new Set(careerIds)];
        const careers = await tx.career.findMany({
          where: { id: { in: uniqueCareerIds }, isActive: true },
          select: { id: true },
        });
        if (careers.length !== uniqueCareerIds.length) {
          throw new AppError(404, "Some careers were not found or are inactive");
        }
        targetCareerIds = uniqueCareerIds;
      } else {
        const careers = await tx.career.findMany({
          where: { isActive: true },
          select: { id: true },
        });
        targetCareerIds = careers.map((c) => c.id);
      }

      if (targetCareerIds.length > 0) {
        const activePlans = await tx.studyPlan.findMany({
          where: { careerId: { in: targetCareerIds }, isActive: true },
          orderBy: { year: "desc" },
          select: { id: true, careerId: true },
        });

        const latestPlanByCareer = new Map<string, string>();
        for (const plan of activePlans) {
          if (!latestPlanByCareer.has(plan.careerId)) {
            latestPlanByCareer.set(plan.careerId, plan.id);
          }
        }

        const planIds = [...latestPlanByCareer.values()];
        if (planIds.length > 0) {
          const subjects = await tx.subject.findMany({
            where: { studyPlanId: { in: planIds }, isActive: true },
            select: {
              id: true,
              defaultTeacher: { select: { id: true, role: true, status: true } },
            },
          });

          if (subjects.length > 0) {
            await tx.offering.createMany({
              data: subjects.map((s) => ({
                periodId: period.id,
                subjectId: s.id,
                teacherId:
                  s.defaultTeacher &&
                  s.defaultTeacher.role === "Docente" &&
                  s.defaultTeacher.status !== "INACTIVE"
                    ? s.defaultTeacher.id
                    : null,
              })),
              skipDuplicates: true,
            });
          }
        }
      }

      return tx.enrollmentPeriod.findUniqueOrThrow({
        where: { id: period.id },
        include: periodInclude,
      });
    });
  },

  async update(id: string, dto: UpdatePeriodInput) {
    const current = await enrollmentPeriodsService.findById(id);

    const startsAt = dto.startsAt ?? current.startsAt;
    const endsAt = dto.endsAt ?? current.endsAt;
    if (endsAt <= startsAt) throw new AppError(422, "endsAt must be after startsAt");

    if (dto.callNumber !== undefined) {
      const valid = current.type === "FINAL" ? dto.callNumber != null : dto.callNumber == null;
      if (!valid) {
        throw new AppError(
          422,
          "callNumber (1 or 2) is required for FINAL periods and must be empty for CURSADA",
        );
      }
    }

    return prisma.enrollmentPeriod.update({ where: { id }, data: dto, include: periodInclude });
  },

  async delete(id: string): Promise<void> {
    await enrollmentPeriodsService.findById(id);
    const enrollments = await prisma.enrollment.count({ where: { offering: { periodId: id } } });
    if (enrollments > 0) {
      throw new AppError(409, "Period has enrollments; deactivate it instead");
    }
    await prisma.$transaction([
      prisma.offering.deleteMany({ where: { periodId: id } }),
      prisma.enrollmentPeriod.delete({ where: { id } }),
    ]);
  },
};
