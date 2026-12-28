import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/error.middleware";
import { JwtPayload } from "../types/common.types";
import { RoleLevel } from "../types/rbac.types";
import {
  BatchUpdateOfferingsInput,
  CreateOfferingInput,
  ListOfferingsQuery,
  RecordOfferingGradesInput,
  UpdateOfferingInput,
} from "../schemas/offering.validation";
import { IAvailableOffering } from "../interfaces/offering.interface";
import { EnrollmentModality, EnrollmentValidationResult } from "../domain/correlatives";
import {
  computeAcademicRecordTransition,
  evaluateCourseworkEntry,
  EvaluatedCourseworkResult,
  GradeValidationError,
  validateCourseworkDraftEntries,
  validateGradeEntries,
} from "../domain/grading";
import { institutionService } from "./institution.service";
import { academicRecordsService } from "./academic-records.service";
import { enrollmentValidationService } from "./enrollment-validation.service";

const offeringInclude = {
  period: true,
  subject: {
    select: {
      id: true,
      name: true,
      yearLevel: true,
      isPromotable: true,
      studyPlanId: true,
      studyPlan: {
        select: {
          code: true,
          year: true,
          career: { select: { id: true, name: true } },
        },
      },
    },
  },
  teacher: { select: { id: true, firstName: true, lastName: true, email: true } },
  _count: { select: { enrollments: { where: { status: { in: ["ACTIVA", "CERRADA"] } } } } },
} satisfies Prisma.OfferingInclude;

async function assertTeacher(teacherId: string | null | undefined): Promise<void> {
  if (!teacherId) return;
  const teacher = await prisma.user.findUnique({ where: { id: teacherId } });
  if (!teacher || teacher.role !== "Docente" || teacher.status === "INACTIVE") {
    throw new AppError(422, "teacherId must reference an active Docente");
  }
}

function assertExamDate(periodType: "CURSADA" | "FINAL", examDate: Date | null | undefined): void {
  if (periodType === "CURSADA" && examDate) {
    throw new AppError(422, "examDate is only allowed for FINAL periods");
  }
}

export const offeringsService = {
  /** Docentes only see the offerings assigned to them. */
  async findAll(query: ListOfferingsQuery, actor: JwtPayload) {
    const offerings = await prisma.offering.findMany({
      where: {
        periodId: query.periodId,
        subjectId: query.subjectId,
        ...(actor.role === RoleLevel.DOCENTE && { teacherId: actor.userId }),
      },
      include: offeringInclude,
      orderBy: [{ period: { startsAt: "desc" } }, { subject: { yearLevel: "asc" } }],
    });
    if (offerings.length === 0) return [];

    const closedGroups = await prisma.enrollment.groupBy({
      by: ["offeringId"],
      where: { offeringId: { in: offerings.map((o) => o.id) }, status: "CERRADA" },
      _count: { _all: true },
    });
    const closedByOffering = new Map(closedGroups.map((g) => [g.offeringId, g._count._all]));

    return offerings.map((o) => ({
      ...o,
      closedEnrollmentsCount: closedByOffering.get(o.id) ?? 0,
    }));
  },

  async findById(id: string, actor: JwtPayload) {
    const offering = await prisma.offering.findUnique({ where: { id }, include: offeringInclude });
    if (!offering) throw new AppError(404, "Offering not found");
    if (actor.role === RoleLevel.DOCENTE && offering.teacherId !== actor.userId) {
      throw new AppError(403, "Forbidden: offering is not assigned to you");
    }
    const closedEnrollmentsCount = await prisma.enrollment.count({
      where: { offeringId: id, status: "CERRADA" },
    });
    return { ...offering, closedEnrollmentsCount };
  },

  async findEnrollments(id: string, actor: JwtPayload) {
    await offeringsService.findById(id, actor);
    return prisma.enrollment.findMany({
      where: { offeringId: id, status: { in: ["ACTIVA", "CERRADA"] } },
      include: {
        student: { select: { id: true, dni: true, firstName: true, lastName: true, email: true } },
      },
      orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
    });
  },

  /** Saves partial coursework drafts or closes enrollments and syncs AcademicRecord atomically. */
  async recordGrades(offeringId: string, dto: RecordOfferingGradesInput, actor: JwtPayload) {
    const offering = await offeringsService.findById(offeringId, actor);
    const entryIds = dto.entries.map((e) => e.enrollmentId);
    const action = dto.action ?? "CLOSE";

    const [config, enrollments] = await Promise.all([
      institutionService.getConfig(),
      prisma.enrollment.findMany({
        where: { id: { in: entryIds }, offeringId },
      }),
    ]);

    if (enrollments.length !== entryIds.length) {
      throw new AppError(404, "Some enrollments do not belong to this offering");
    }
    if (enrollments.some((e) => e.status === "BAJA")) {
      throw new AppError(409, "Cannot grade a dropped enrollment");
    }

    const enrollmentById = new Map(enrollments.map((e) => [e.id, e]));

    // Two-step save: partial coursework draft (CURSADA only, keeps ACTIVA, leaves AcademicRecord untouched)
    if (action === "SAVE_DRAFT") {
      if (offering.period.type !== "CURSADA") {
        throw new AppError(422, "Draft saving is only available for CURSADA periods");
      }
      if (enrollments.some((e) => e.status === "CERRADA")) {
        throw new AppError(409, "Cannot save partial draft on a closed enrollment");
      }

      const normalizedDrafts = dto.entries.map((e) => {
        const existing = enrollmentById.get(e.enrollmentId)!;
        return {
          enrollmentId: e.enrollmentId,
          firstTermGrade:
            e.firstTermGrade !== undefined
              ? e.firstTermGrade
              : existing.firstTermGrade !== null
                ? existing.firstTermGrade.toNumber()
                : null,
          secondTermGrade:
            e.secondTermGrade !== undefined
              ? e.secondTermGrade
              : existing.secondTermGrade !== null
                ? existing.secondTermGrade.toNumber()
                : null,
          attendancePercent:
            e.attendancePercent !== undefined ? e.attendancePercent : existing.attendancePercent,
        };
      });

      const draftErrors = validateCourseworkDraftEntries(normalizedDrafts);
      if (draftErrors.length > 0) {
        throw new AppError(422, "Validation error in draft grade entries", draftErrors);
      }

      await prisma.$transaction(async (tx) => {
        for (const draft of normalizedDrafts) {
          await tx.enrollment.update({
            where: { id: draft.enrollmentId },
            data: {
              firstTermGrade: draft.firstTermGrade,
              secondTermGrade: draft.secondTermGrade,
              attendancePercent: draft.attendancePercent,
            },
          });
        }
      });

      return offeringsService.findEnrollments(offeringId, actor);
    }

    // CLOSE action
    if (actor.role === RoleLevel.DOCENTE && enrollments.some((e) => e.status === "CERRADA")) {
      throw new AppError(403, "Closed enrollments can only be rectified by Directivo or SuperAdmin");
    }

    const institutionRules = {
      allowsPromotion: config.allowsPromotion,
      passingGrade: config.passingGrade,
      promotionGrade: config.promotionGrade,
      minAttendancePercent: config.minAttendancePercent,
    };

    const studentIds = [...new Set(enrollments.map((e) => e.studentId))];
    const now = new Date();
    const evaluatedAt = offering.period.type === "FINAL" ? (offering.examDate ?? now) : now;

    if (offering.period.type === "CURSADA") {
      const evaluatedEntries: EvaluatedCourseworkResult[] = [];
      const validationErrors: GradeValidationError[] = [];

      for (const e of dto.entries) {
        const outcome = evaluateCourseworkEntry(
          {
            enrollmentId: e.enrollmentId,
            firstTermGrade: e.firstTermGrade ?? null,
            secondTermGrade: e.secondTermGrade ?? null,
            attendancePercent: e.attendancePercent ?? null,
            absent: e.absent,
          },
          institutionRules,
          { isPromotable: offering.subject.isPromotable },
        );
        if ("error" in outcome) {
          validationErrors.push(outcome.error);
        } else {
          evaluatedEntries.push(outcome.value);
        }
      }

      if (validationErrors.length > 0) {
        throw new AppError(422, "Validation error in grade entries", validationErrors);
      }

      await prisma.$transaction(async (tx) => {
        const existingRecords = await tx.academicRecord.findMany({
          where: { studentId: { in: studentIds }, subjectId: offering.subjectId },
        });
        const recordByStudent = new Map(existingRecords.map((r) => [r.studentId, r]));

        for (const entry of evaluatedEntries) {
          const enrollment = enrollmentById.get(entry.enrollmentId);
          if (!enrollment) continue;

          const existing = recordByStudent.get(enrollment.studentId);
          await tx.enrollment.update({
            where: { id: enrollment.id },
            data: {
              status: "CERRADA",
              firstTermGrade: entry.firstTermGrade,
              secondTermGrade: entry.secondTermGrade,
              attendancePercent: entry.attendancePercent,
              result: entry.result,
              grade: entry.grade,
            },
          });

          const mutation = computeAcademicRecordTransition({
            periodType: "CURSADA",
            modality: enrollment.modality,
            previousResult: enrollment.status === "CERRADA" ? enrollment.result : null,
            newResult: entry.result,
            newGrade: entry.grade,
            existingRecord: existing
              ? {
                  status: existing.status,
                  origin: existing.origin,
                  finalGrade: existing.finalGrade ? existing.finalGrade.toNumber() : null,
                  regularizedAt: existing.regularizedAt,
                  approvedAt: existing.approvedAt,
                }
              : null,
            evaluatedAt,
          });

          if (mutation.kind === "UPSERT") {
            await tx.academicRecord.upsert({
              where: {
                studentId_subjectId: {
                  studentId: enrollment.studentId,
                  subjectId: offering.subjectId,
                },
              },
              create: {
                studentId: enrollment.studentId,
                subjectId: offering.subjectId,
                ...mutation.data,
              },
              update: mutation.data,
            });
          }
        }
      });

      return offeringsService.findEnrollments(offeringId, actor);
    }

    // FINAL close flow
    const missingResultErrors: GradeValidationError[] = dto.entries
      .filter((e) => !e.result)
      .map((e) => ({
        enrollmentId: e.enrollmentId,
        code: "RESULT_REQUIRED",
        message: "El resultado es obligatorio para cerrar un acta de examen final",
      }));
    if (missingResultErrors.length > 0) {
      throw new AppError(422, "Validation error in grade entries", missingResultErrors);
    }

    const normalizedEntries = dto.entries.map((e) => ({
      enrollmentId: e.enrollmentId,
      result: e.result!,
      grade: e.grade ?? null,
    }));

    const validationErrors = validateGradeEntries(
      normalizedEntries,
      offering.period.type,
      institutionRules,
    );
    if (validationErrors.length > 0) {
      throw new AppError(422, "Validation error in grade entries", validationErrors);
    }

    await prisma.$transaction(async (tx) => {
      const existingRecords = await tx.academicRecord.findMany({
        where: { studentId: { in: studentIds }, subjectId: offering.subjectId },
      });
      const recordByStudent = new Map(existingRecords.map((r) => [r.studentId, r]));

      for (const entry of normalizedEntries) {
        const enrollment = enrollmentById.get(entry.enrollmentId);
        if (!enrollment) continue;

        const existing = recordByStudent.get(enrollment.studentId);
        await tx.enrollment.update({
          where: { id: enrollment.id },
          data: {
            status: "CERRADA",
            result: entry.result,
            grade: entry.grade,
          },
        });

        const mutation = computeAcademicRecordTransition({
          periodType: offering.period.type,
          modality: enrollment.modality,
          previousResult: enrollment.status === "CERRADA" ? enrollment.result : null,
          newResult: entry.result,
          newGrade: entry.grade,
          existingRecord: existing
            ? {
                status: existing.status,
                origin: existing.origin,
                finalGrade: existing.finalGrade ? existing.finalGrade.toNumber() : null,
                regularizedAt: existing.regularizedAt,
                approvedAt: existing.approvedAt,
              }
            : null,
          evaluatedAt,
        });

        if (mutation.kind === "UPSERT") {
          await tx.academicRecord.upsert({
            where: {
              studentId_subjectId: {
                studentId: enrollment.studentId,
                subjectId: offering.subjectId,
              },
            },
            create: {
              studentId: enrollment.studentId,
              subjectId: offering.subjectId,
              ...mutation.data,
            },
            update: mutation.data,
          });
        }
      }
    });

    return offeringsService.findEnrollments(offeringId, actor);
  },

  async create(dto: CreateOfferingInput) {
    const period = await prisma.enrollmentPeriod.findUnique({ where: { id: dto.periodId } });
    if (!period) throw new AppError(404, "Enrollment period not found");
    const subject = await prisma.subject.findUnique({ where: { id: dto.subjectId } });
    if (!subject || !subject.isActive) throw new AppError(404, "Subject not found");

    assertExamDate(period.type, dto.examDate);
    await assertTeacher(dto.teacherId);

    const duplicate = await prisma.offering.findUnique({
      where: { periodId_subjectId: { periodId: dto.periodId, subjectId: dto.subjectId } },
    });
    if (duplicate) throw new AppError(409, "Subject is already offered in this period");

    return prisma.offering.create({
      data: {
        periodId: dto.periodId,
        subjectId: dto.subjectId,
        teacherId: dto.teacherId ?? null,
        examDate: dto.examDate ?? null,
        maxCapacity: dto.maxCapacity ?? null,
      },
      include: offeringInclude,
    });
  },

  async update(id: string, dto: UpdateOfferingInput) {
    const offering = await prisma.offering.findUnique({ where: { id }, include: { period: true } });
    if (!offering) throw new AppError(404, "Offering not found");

    assertExamDate(offering.period.type, dto.examDate);
    await assertTeacher(dto.teacherId);

    return prisma.offering.update({ where: { id }, data: dto, include: offeringInclude });
  },

  async batchUpdate(dto: BatchUpdateOfferingsInput) {
    const ids = dto.items.map((item) => item.id);
    const offerings = await prisma.offering.findMany({
      where: { id: { in: ids } },
      include: { period: true },
    });
    if (offerings.length !== ids.length) {
      throw new AppError(404, "Some offerings were not found");
    }

    const offeringById = new Map(offerings.map((o) => [o.id, o]));
    for (const item of dto.items) {
      const offering = offeringById.get(item.id)!;
      assertExamDate(offering.period.type, item.examDate);
    }

    const distinctTeacherIds = [
      ...new Set(dto.items.map((item) => item.teacherId).filter((t): t is string => !!t)),
    ];
    await Promise.all(distinctTeacherIds.map((teacherId) => assertTeacher(teacherId)));

    await prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        const data: Prisma.OfferingUncheckedUpdateInput = {};
        if (item.teacherId !== undefined) data.teacherId = item.teacherId;
        if (item.examDate !== undefined) data.examDate = item.examDate;
        if (item.maxCapacity !== undefined) data.maxCapacity = item.maxCapacity;

        await tx.offering.update({ where: { id: item.id }, data });
      }
    });

    const [updatedOfferings, closedGroups] = await Promise.all([
      prisma.offering.findMany({
        where: { id: { in: ids } },
        include: offeringInclude,
        orderBy: [{ period: { startsAt: "desc" } }, { subject: { yearLevel: "asc" } }],
      }),
      prisma.enrollment.groupBy({
        by: ["offeringId"],
        where: { offeringId: { in: ids }, status: "CERRADA" },
        _count: { _all: true },
      }),
    ]);

    const closedByOffering = new Map(closedGroups.map((g) => [g.offeringId, g._count._all]));
    return updatedOfferings.map((o) => ({
      ...o,
      closedEnrollmentsCount: closedByOffering.get(o.id) ?? 0,
    }));
  },

  async delete(id: string): Promise<void> {
    const offering = await prisma.offering.findUnique({ where: { id } });
    if (!offering) throw new AppError(404, "Offering not found");
    const enrollments = await prisma.enrollment.count({ where: { offeringId: id } });
    if (enrollments > 0) throw new AppError(409, "Offering has enrollments and cannot be deleted");
    await prisma.offering.delete({ where: { id } });
  },

  /** Open offerings of the student's study plan(s), each validated by the correlatives engine. */
  async findAvailable(actor: JwtPayload): Promise<IAvailableOffering[]> {
    const now = new Date();
    const careers = await prisma.studentCareer.findMany({
      where: { studentId: actor.userId },
      select: { studyPlanId: true },
    });
    const studyPlanIds = careers.map((c) => c.studyPlanId);
    if (studyPlanIds.length === 0) return [];

    const offerings = await prisma.offering.findMany({
      where: {
        period: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
        subject: { studyPlanId: { in: studyPlanIds }, isActive: true },
      },
      include: offeringInclude,
      orderBy: [
        { period: { type: "asc" } },
        { subject: { yearLevel: "asc" } },
        { subject: { name: "asc" } },
      ],
    });
    if (offerings.length === 0) return [];

    const [config, statuses, correlatives, userEnrollments] = await Promise.all([
      institutionService.getConfig(),
      academicRecordsService.getStudentStatuses(actor.userId),
      enrollmentValidationService.loadCorrelatives(offerings.map((o) => o.subjectId)),
      prisma.enrollment.findMany({
        where: {
          studentId: actor.userId,
          status: { in: ["ACTIVA", "CERRADA"] },
          offeringId: { in: offerings.map((o) => o.id) },
        },
        select: { id: true, offeringId: true, status: true },
      }),
    ]);
    const activeByOffering = new Map<string, string>();
    const closedOfferings = new Set<string>();
    for (const e of userEnrollments) {
      if (e.status === "ACTIVA") activeByOffering.set(e.offeringId, e.id);
      else if (e.status === "CERRADA") closedOfferings.add(e.offeringId);
    }
    const ctx = { now, statuses, validateFinalCorrelatives: config.validateFinalCorrelatives };

    return offerings.map((o) => {
      const rules = correlatives.get(o.subjectId) ?? [];
      const activeEnrollmentId = activeByOffering.get(o.id) ?? null;
      const isClosed = closedOfferings.has(o.id);
      const run = (modality: EnrollmentModality): EnrollmentValidationResult =>
        enrollmentValidationService.validate(
          ctx, o.period, o.subject, modality, rules, activeEnrollmentId !== null, isClosed,
        );

      let modality: EnrollmentModality = "REGULAR";
      const validationByModality: IAvailableOffering["validationByModality"] = {};
      if (o.period.type === "CURSADA") {
        validationByModality.REGULAR = run("REGULAR");
      } else {
        validationByModality.REGULAR = run("REGULAR");
        validationByModality.LIBRE = run("LIBRE");
        modality = statuses[o.subjectId] === "REGULARIZADA" ? "REGULAR" : "LIBRE";
      }

      return {
        id: o.id,
        examDate: o.examDate,
        maxCapacity: o.maxCapacity,
        period: {
          id: o.period.id,
          type: o.period.type,
          name: o.period.name,
          academicYear: o.period.academicYear,
          callNumber: o.period.callNumber,
          startsAt: o.period.startsAt,
          endsAt: o.period.endsAt,
        },
        subject: {
          id: o.subject.id,
          name: o.subject.name,
          yearLevel: o.subject.yearLevel,
          isPromotable: o.subject.isPromotable,
        },
        teacher: o.teacher
          ? { id: o.teacher.id, firstName: o.teacher.firstName, lastName: o.teacher.lastName }
          : null,
        modality,
        validation: validationByModality[modality] ?? { allowed: false, reasons: [] },
        validationByModality,
        activeEnrollmentId,
      };
    });
  },
};
