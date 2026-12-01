import { describe, expect, it } from "vitest";
import { evaluateStudentImportRows } from "./student-import-validator";

describe("evaluateStudentImportRows", () => {
  it("normalizes and accepts valid rows using default and overridden cohortYear", () => {
    const result = evaluateStudentImportRows(
      [
        {
          rowNumber: 2,
          dni: " 42111222 ",
          firstName: " Sofía ",
          lastName: " Morales ",
          email: " SOFIA@Demo.AR ",
        },
        {
          rowNumber: 3,
          dni: "43111222",
          firstName: "Tomás",
          lastName: "Acuña",
          email: "tomas@demo.ar",
          cohortYear: 2024,
        },
      ],
      2026,
      new Set(),
      new Set(),
    );

    expect(result.summary).toEqual({
      total: 2,
      valid: 2,
      invalid: 0,
      duplicateInFile: 0,
      duplicateInDb: 0,
    });
    expect(result.validRows[0]).toEqual({
      rowNumber: 2,
      dni: "42111222",
      firstName: "Sofía",
      lastName: "Morales",
      email: "sofia@demo.ar",
      cohortYear: 2026,
    });
    expect(result.validRows[1].cohortYear).toBe(2024);
  });

  it("flags format errors with clear messages per row", () => {
    const result = evaluateStudentImportRows(
      [
        {
          rowNumber: 2,
          dni: "123",
          firstName: "",
          lastName: "Pérez",
          email: "not-an-email",
          cohortYear: 1800,
        },
      ],
      2026,
      new Set(),
      new Set(),
    );

    expect(result.summary.invalid).toBe(1);
    expect(result.rows[0].status).toBe("INVALID");
    expect(result.rows[0].errors.length).toBe(4);
  });

  it("detects duplicates against database and within the same file (case-insensitive email)", () => {
    const result = evaluateStudentImportRows(
      [
        {
          rowNumber: 2,
          dni: "40111222",
          firstName: "Lucía",
          lastName: "Existente",
          email: "nueva@demo.ar",
        },
        {
          rowNumber: 3,
          dni: "44111222",
          firstName: "Pedro",
          lastName: "Primero",
          email: "pedro@demo.ar",
        },
        {
          rowNumber: 4,
          dni: "44111222",
          firstName: "Pedro",
          lastName: "Repetido",
          email: "PEDRO@demo.ar",
        },
      ],
      2026,
      new Set(["40111222"]),
      new Set(["otra@demo.ar"]),
    );

    expect(result.summary).toEqual({
      total: 3,
      valid: 1,
      invalid: 0,
      duplicateInFile: 1,
      duplicateInDb: 1,
    });
    expect(result.rows[0].status).toBe("DUPLICATE_IN_DB");
    expect(result.rows[1].status).toBe("VALID");
    expect(result.rows[2].status).toBe("DUPLICATE_IN_FILE");
    expect(result.rows[2].errors).toHaveLength(2);
  });
});
