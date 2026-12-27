import {
  CourseworkEntryInput,
  EvaluatedCourseworkResult,
  GradeValidationError,
  GradingInstitutionRules,
  GradingSubjectRules,
} from "./types";

const MIN_GRADE = 1;
const MAX_GRADE = 10;
const MIN_ATTENDANCE = 0;
const MAX_ATTENDANCE = 100;

function makeError(
  enrollmentId: string,
  code: string,
  message: string,
): GradeValidationError {
  return { enrollmentId, code, message };
}

function isValidGrade(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_GRADE && value <= MAX_GRADE;
}

function isValidAttendance(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_ATTENDANCE && value <= MAX_ATTENDANCE;
}

/** Rounds the arithmetic mean of both term grades to 2 decimal places. */
export function computeTermAverage(first: number, second: number): number {
  return Math.round(((first + second) / 2) * 100) / 100;
}

/** Validates partial coursework fields for draft saving (null values are allowed). */
export function validateCourseworkDraftEntry(
  entry: CourseworkEntryInput,
): GradeValidationError | null {
  const { enrollmentId, firstTermGrade, secondTermGrade, attendancePercent } = entry;

  if (firstTermGrade !== null && !isValidGrade(firstTermGrade)) {
    return makeError(
      enrollmentId,
      "INVALID_GRADE_SCALE",
      `La nota del 1° cuatrimestre debe ser un entero entre ${MIN_GRADE} y ${MAX_GRADE}`,
    );
  }

  if (secondTermGrade !== null && !isValidGrade(secondTermGrade)) {
    return makeError(
      enrollmentId,
      "INVALID_GRADE_SCALE",
      `La nota del 2° cuatrimestre debe ser un entero entre ${MIN_GRADE} y ${MAX_GRADE}`,
    );
  }

  if (attendancePercent !== null && !isValidAttendance(attendancePercent)) {
    return makeError(
      enrollmentId,
      "INVALID_ATTENDANCE_PERCENT",
      `La asistencia debe ser un entero entre ${MIN_ATTENDANCE} y ${MAX_ATTENDANCE}`,
    );
  }

  return null;
}

/** Evaluates all draft entries exhaustively and returns every validation error found. */
export function validateCourseworkDraftEntries(
  entries: readonly CourseworkEntryInput[],
): GradeValidationError[] {
  const errors: GradeValidationError[] = [];
  for (const entry of entries) {
    const err = validateCourseworkDraftEntry(entry);
    if (err) errors.push(err);
  }
  return errors;
}

/** Evaluates and closes a single annual coursework entry (1°C, 2°C, attendance). */
export function evaluateCourseworkEntry(
  entry: CourseworkEntryInput,
  institutionRules: GradingInstitutionRules,
  subjectRules: GradingSubjectRules,
): { value: EvaluatedCourseworkResult } | { error: GradeValidationError } {
  const { enrollmentId, firstTermGrade, secondTermGrade, attendancePercent, absent } = entry;

  if (absent === true) {
    return {
      value: {
        enrollmentId,
        result: "AUSENTE",
        grade: null,
        firstTermGrade: null,
        secondTermGrade: null,
        attendancePercent: null,
      },
    };
  }

  if (firstTermGrade === null || !isValidGrade(firstTermGrade)) {
    return {
      error: makeError(
        enrollmentId,
        firstTermGrade === null ? "FIRST_TERM_GRADE_REQUIRED" : "INVALID_GRADE_SCALE",
        `La nota del 1° cuatrimestre es obligatoria y debe ser un entero entre ${MIN_GRADE} y ${MAX_GRADE}`,
      ),
    };
  }

  if (secondTermGrade === null || !isValidGrade(secondTermGrade)) {
    return {
      error: makeError(
        enrollmentId,
        secondTermGrade === null ? "SECOND_TERM_GRADE_REQUIRED" : "INVALID_GRADE_SCALE",
        `La nota del 2° cuatrimestre es obligatoria y debe ser un entero entre ${MIN_GRADE} y ${MAX_GRADE}`,
      ),
    };
  }

  if (attendancePercent === null || !isValidAttendance(attendancePercent)) {
    return {
      error: makeError(
        enrollmentId,
        attendancePercent === null ? "ATTENDANCE_REQUIRED" : "INVALID_ATTENDANCE_PERCENT",
        `La asistencia es obligatoria y debe ser un entero entre ${MIN_ATTENDANCE} y ${MAX_ATTENDANCE}`,
      ),
    };
  }

  const avg = computeTermAverage(firstTermGrade, secondTermGrade);

  if (
    attendancePercent < institutionRules.minAttendancePercent ||
    firstTermGrade < institutionRules.passingGrade ||
    secondTermGrade < institutionRules.passingGrade
  ) {
    return {
      value: {
        enrollmentId,
        result: "DESAPROBADA",
        grade: null,
        firstTermGrade,
        secondTermGrade,
        attendancePercent,
      },
    };
  }

  if (
    subjectRules.isPromotable &&
    institutionRules.promotionGrade !== null &&
    firstTermGrade >= institutionRules.promotionGrade &&
    secondTermGrade >= institutionRules.promotionGrade
  ) {
    return {
      value: {
        enrollmentId,
        result: "APROBADA",
        grade: avg,
        firstTermGrade,
        secondTermGrade,
        attendancePercent,
      },
    };
  }

  return {
    value: {
      enrollmentId,
      result: "REGULARIZADA",
      grade: avg,
      firstTermGrade,
      secondTermGrade,
      attendancePercent,
    },
  };
}
