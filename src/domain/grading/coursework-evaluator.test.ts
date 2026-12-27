import { describe, expect, it } from "vitest";
import {
  computeTermAverage,
  evaluateCourseworkEntry,
  validateCourseworkDraftEntries,
  validateCourseworkDraftEntry,
} from "./coursework-evaluator";
import { GradingInstitutionRules } from "./types";

const INSTITUTION_RULES: GradingInstitutionRules = {
  allowsPromotion: true,
  passingGrade: 4,
  promotionGrade: 7,
  minAttendancePercent: 80,
};

describe("computeTermAverage", () => {
  it("computes arithmetic average rounded to 2 decimal places", () => {
    expect(computeTermAverage(7, 8)).toBe(7.5);
    expect(computeTermAverage(8, 8)).toBe(8);
    expect(computeTermAverage(5, 6)).toBe(5.5);
  });
});

describe("evaluateCourseworkEntry", () => {
  it("promotes to APROBADA with decimal average when subject is promotable and both terms >= promotionGrade", () => {
    const res = evaluateCourseworkEntry(
      {
        enrollmentId: "e1",
        firstTermGrade: 7,
        secondTermGrade: 8,
        attendancePercent: 85,
      },
      INSTITUTION_RULES,
      { isPromotable: true },
    );

    expect(res).toEqual({
      value: {
        enrollmentId: "e1",
        result: "APROBADA",
        grade: 7.5,
        firstTermGrade: 7,
        secondTermGrade: 8,
        attendancePercent: 85,
      },
    });
  });

  it("regularizes (not promotes) when subject is NOT promotable even with 9 and 10", () => {
    const res = evaluateCourseworkEntry(
      {
        enrollmentId: "e2",
        firstTermGrade: 9,
        secondTermGrade: 10,
        attendancePercent: 95,
      },
      INSTITUTION_RULES,
      { isPromotable: false },
    );

    expect(res).toEqual({
      value: {
        enrollmentId: "e2",
        result: "REGULARIZADA",
        grade: 9.5,
        firstTermGrade: 9,
        secondTermGrade: 10,
        attendancePercent: 95,
      },
    });
  });

  it("regularizes when one term is >= promotionGrade and the other is between passing and promotionGrade", () => {
    const res = evaluateCourseworkEntry(
      {
        enrollmentId: "e3",
        firstTermGrade: 8,
        secondTermGrade: 5,
        attendancePercent: 80,
      },
      INSTITUTION_RULES,
      { isPromotable: true },
    );

    expect(res).toEqual({
      value: {
        enrollmentId: "e3",
        result: "REGULARIZADA",
        grade: 6.5,
        firstTermGrade: 8,
        secondTermGrade: 5,
        attendancePercent: 80,
      },
    });
  });

  it("fails with DESAPROBADA and null grade when attendance is 79% (< minAttendancePercent)", () => {
    const res = evaluateCourseworkEntry(
      {
        enrollmentId: "e4",
        firstTermGrade: 9,
        secondTermGrade: 9,
        attendancePercent: 79,
      },
      INSTITUTION_RULES,
      { isPromotable: true },
    );

    expect(res).toEqual({
      value: {
        enrollmentId: "e4",
        result: "DESAPROBADA",
        grade: null,
        firstTermGrade: 9,
        secondTermGrade: 9,
        attendancePercent: 79,
      },
    });
  });

  it("passes when attendance is exactly 80% (== minAttendancePercent)", () => {
    const res = evaluateCourseworkEntry(
      {
        enrollmentId: "e5",
        firstTermGrade: 7,
        secondTermGrade: 7,
        attendancePercent: 80,
      },
      INSTITUTION_RULES,
      { isPromotable: true },
    );

    expect("value" in res && res.value.result).toBe("APROBADA");
  });

  it("fails with DESAPROBADA when either term grade is below passingGrade (4)", () => {
    const res1 = evaluateCourseworkEntry(
      {
        enrollmentId: "e6",
        firstTermGrade: 3,
        secondTermGrade: 8,
        attendancePercent: 90,
      },
      INSTITUTION_RULES,
      { isPromotable: true },
    );
    expect("value" in res1 && res1.value.result).toBe("DESAPROBADA");
    expect("value" in res1 && res1.value.grade).toBeNull();

    const res2 = evaluateCourseworkEntry(
      {
        enrollmentId: "e7",
        firstTermGrade: 8,
        secondTermGrade: 2,
        attendancePercent: 90,
      },
      INSTITUTION_RULES,
      { isPromotable: false },
    );
    expect("value" in res2 && res2.value.result).toBe("DESAPROBADA");
    expect("value" in res2 && res2.value.grade).toBeNull();
  });

  it("returns AUSENTE with all nulls when absent is true", () => {
    const res = evaluateCourseworkEntry(
      {
        enrollmentId: "e8",
        firstTermGrade: 9,
        secondTermGrade: 8,
        attendancePercent: 90,
        absent: true,
      },
      INSTITUTION_RULES,
      { isPromotable: true },
    );

    expect(res).toEqual({
      value: {
        enrollmentId: "e8",
        result: "AUSENTE",
        grade: null,
        firstTermGrade: null,
        secondTermGrade: null,
        attendancePercent: null,
      },
    });
  });

  it("returns validation error when required fields are missing or out of range", () => {
    const missingFirst = evaluateCourseworkEntry(
      { enrollmentId: "e9", firstTermGrade: null, secondTermGrade: 7, attendancePercent: 85 },
      INSTITUTION_RULES,
      { isPromotable: true },
    );
    expect("error" in missingFirst && missingFirst.error.code).toBe("FIRST_TERM_GRADE_REQUIRED");

    const missingSecond = evaluateCourseworkEntry(
      { enrollmentId: "e10", firstTermGrade: 7, secondTermGrade: null, attendancePercent: 85 },
      INSTITUTION_RULES,
      { isPromotable: true },
    );
    expect("error" in missingSecond && missingSecond.error.code).toBe("SECOND_TERM_GRADE_REQUIRED");

    const missingAtt = evaluateCourseworkEntry(
      { enrollmentId: "e11", firstTermGrade: 7, secondTermGrade: 7, attendancePercent: null },
      INSTITUTION_RULES,
      { isPromotable: true },
    );
    expect("error" in missingAtt && missingAtt.error.code).toBe("ATTENDANCE_REQUIRED");

    const invalidGrade = evaluateCourseworkEntry(
      { enrollmentId: "e12", firstTermGrade: 7.5, secondTermGrade: 7, attendancePercent: 85 },
      INSTITUTION_RULES,
      { isPromotable: true },
    );
    expect("error" in invalidGrade && invalidGrade.error.code).toBe("INVALID_GRADE_SCALE");

    const invalidAtt = evaluateCourseworkEntry(
      { enrollmentId: "e13", firstTermGrade: 7, secondTermGrade: 7, attendancePercent: 101 },
      INSTITUTION_RULES,
      { isPromotable: true },
    );
    expect("error" in invalidAtt && invalidAtt.error.code).toBe("INVALID_ATTENDANCE_PERCENT");
  });

  it("regularizes when institution promotionGrade is null even if subject is promotable", () => {
    const res = evaluateCourseworkEntry(
      { enrollmentId: "e14", firstTermGrade: 9, secondTermGrade: 9, attendancePercent: 90 },
      { ...INSTITUTION_RULES, allowsPromotion: false, promotionGrade: null },
      { isPromotable: true },
    );

    expect("value" in res && res.value.result).toBe("REGULARIZADA");
    expect("value" in res && res.value.grade).toBe(9);
  });
});

describe("validateCourseworkDraftEntry / validateCourseworkDraftEntries", () => {
  it("allows partial nulls during draft save", () => {
    expect(
      validateCourseworkDraftEntry({
        enrollmentId: "d1",
        firstTermGrade: 8,
        secondTermGrade: null,
        attendancePercent: null,
      }),
    ).toBeNull();
  });

  it("rejects out-of-range or non-integer values in drafts", () => {
    expect(
      validateCourseworkDraftEntry({
        enrollmentId: "d2",
        firstTermGrade: 0,
        secondTermGrade: null,
        attendancePercent: 80,
      })?.code,
    ).toBe("INVALID_GRADE_SCALE");

    expect(
      validateCourseworkDraftEntry({
        enrollmentId: "d3",
        firstTermGrade: 7,
        secondTermGrade: 11,
        attendancePercent: 80,
      })?.code,
    ).toBe("INVALID_GRADE_SCALE");

    expect(
      validateCourseworkDraftEntry({
        enrollmentId: "d4",
        firstTermGrade: 7,
        secondTermGrade: null,
        attendancePercent: -1,
      })?.code,
    ).toBe("INVALID_ATTENDANCE_PERCENT");
  });

  it("collects errors across multiple draft entries", () => {
    const errors = validateCourseworkDraftEntries([
      { enrollmentId: "d1", firstTermGrade: 7, secondTermGrade: null, attendancePercent: 80 },
      { enrollmentId: "d2", firstTermGrade: 12, secondTermGrade: null, attendancePercent: 80 },
      { enrollmentId: "d3", firstTermGrade: null, secondTermGrade: 6, attendancePercent: 105 },
    ]);
    expect(errors.map((e) => e.enrollmentId)).toEqual(["d2", "d3"]);
  });
});
