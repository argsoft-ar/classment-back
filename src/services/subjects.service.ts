import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/error.middleware";
import {
  CreateSubjectInput,
  UpdateSubjectInput,
} from "../schemas/subject.validation";
import { careersService } from "./careers.service";

const defaultTeacherSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
} as const;

const subjectInclude = {
  studyPlan: {
    select: {
      id: true,
      code: true,
      career: { select: { id: true, name: true, durationYears: true } },
    },
  },
  defaultTeacher: { select: defaultTeacherSelect },
  correlatives: {
    include: { requiredSubject: { select: { id: true, name: true, yearLevel: true } } },
  },
  requiredBy: {
    include: { subject: { select: { id: true, name: true, yearLevel: true } } },
  },
} as const;

async function assertDefaultTeacher(teacherId: string | null | undefined): Promise<void> {
  if (!teacherId) return;
  const teacher = await prisma.user.findUnique({ where: { id: teacherId } });
  if (!teacher || teacher.role !== "Docente" || teacher.status === "INACTIVE") {
    throw new AppError(422, "defaultTeacherId must reference an active Docente");
  }
}

function assertYearLevel(yearLevel: number, durationYears: number): void {
  if (yearLevel > durationYears) {
    throw new AppError(
      422,
      `yearLevel must be between 1 and the career duration (${durationYears})`,
    );
  }
}

export const subjectsService = {
  async create(dto: CreateSubjectInput) {
    const plan = await careersService.getActiveStudyPlan(dto.careerId);
    const career = await careersService.findById(dto.careerId);
    assertYearLevel(dto.yearLevel, career.durationYears);
    await assertDefaultTeacher(dto.defaultTeacherId);

    return prisma.subject.create({
      data: {
        studyPlanId: plan.id,
        name: dto.name,
        yearLevel: dto.yearLevel,
        ...(dto.isPromotable !== undefined && { isPromotable: dto.isPromotable }),
        ...(dto.defaultTeacherId !== undefined && { defaultTeacherId: dto.defaultTeacherId }),
      },
      include: subjectInclude,
    });
  },

  async findByCareer(careerId: string) {
    const plan = await careersService.getActiveStudyPlan(careerId);
    return prisma.subject.findMany({
      where: { studyPlanId: plan.id, isActive: true },
      include: { defaultTeacher: { select: defaultTeacherSelect } },
      orderBy: [{ yearLevel: "asc" }, { name: "asc" }],
    });
  },

  async findById(id: string) {
    const subject = await prisma.subject.findUnique({ where: { id }, include: subjectInclude });
    if (!subject || !subject.isActive) throw new AppError(404, "Subject not found");
    return subject;
  },

  async update(id: string, dto: UpdateSubjectInput) {
    const subject = await prisma.subject.findUnique({ where: { id }, include: subjectInclude });
    if (!subject) throw new AppError(404, "Subject not found");
    if (dto.yearLevel !== undefined) {
      assertYearLevel(dto.yearLevel, subject.studyPlan.career.durationYears);
    }
    if (dto.defaultTeacherId !== undefined) {
      await assertDefaultTeacher(dto.defaultTeacherId);
    }
    return prisma.subject.update({ where: { id }, data: dto, include: subjectInclude });
  },

  async deactivate(id: string): Promise<void> {
    const subject = await prisma.subject.findUnique({ where: { id } });
    if (!subject) throw new AppError(404, "Subject not found");
    await prisma.subject.update({ where: { id }, data: { isActive: false } });
  },
};
