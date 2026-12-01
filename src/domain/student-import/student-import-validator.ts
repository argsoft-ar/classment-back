import {
  NormalizedStudentImportRow,
  StudentImportEvaluation,
  StudentImportRowInput,
  StudentImportRowResult,
  StudentImportRowStatus,
} from "./types";

const DNI_REGEX = /^\d{7,10}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_COHORT_YEAR = 1990;
const MAX_COHORT_YEAR = 2100;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;

export function normalizeImportDni(dni: string): string {
  return dni.trim();
}

export function normalizeImportEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Evaluates a batch of student import rows against format rules, intra-file uniqueness,
 * and existing DNI/email sets from the database. Pure function with no I/O.
 */
export function evaluateStudentImportRows(
  rows: readonly StudentImportRowInput[],
  defaultCohortYear: number,
  existingDnis: ReadonlySet<string>,
  existingEmails: ReadonlySet<string>,
): StudentImportEvaluation {
  const seenDnis = new Set<string>();
  const seenEmails = new Set<string>();

  const results: StudentImportRowResult[] = [];
  const validRows: NormalizedStudentImportRow[] = [];

  let invalid = 0;
  let duplicateInFile = 0;
  let duplicateInDb = 0;

  for (const raw of rows) {
    const dni = normalizeImportDni(raw.dni);
    const firstName = raw.firstName.trim();
    const lastName = raw.lastName.trim();
    const email = normalizeImportEmail(raw.email);
    const cohortYear =
      raw.cohortYear !== null && raw.cohortYear !== undefined
        ? raw.cohortYear
        : defaultCohortYear;

    const formatErrors: string[] = [];
    if (!DNI_REGEX.test(dni)) {
      formatErrors.push("DNI inválido (debe tener entre 7 y 10 dígitos)");
    }
    if (!firstName || firstName.length > MAX_NAME_LENGTH) {
      formatErrors.push("Nombre requerido (máx. 120 caracteres)");
    }
    if (!lastName || lastName.length > MAX_NAME_LENGTH) {
      formatErrors.push("Apellido requerido (máx. 120 caracteres)");
    }
    if (!EMAIL_REGEX.test(email) || email.length > MAX_EMAIL_LENGTH) {
      formatErrors.push("Email inválido");
    }
    if (!Number.isInteger(cohortYear) || cohortYear < MIN_COHORT_YEAR || cohortYear > MAX_COHORT_YEAR) {
      formatErrors.push(`Cohorte inválida (${MIN_COHORT_YEAR}–${MAX_COHORT_YEAR})`);
    }

    let status: StudentImportRowStatus = "VALID";
    const errors: string[] = [...formatErrors];

    if (formatErrors.length > 0) {
      status = "INVALID";
      invalid += 1;
    } else {
      const dbErrors: string[] = [];
      if (existingDnis.has(dni)) dbErrors.push("DNI ya registrado en el sistema");
      if (existingEmails.has(email)) dbErrors.push("Email ya registrado en el sistema");

      if (dbErrors.length > 0) {
        status = "DUPLICATE_IN_DB";
        errors.push(...dbErrors);
        duplicateInDb += 1;
      } else {
        const fileErrors: string[] = [];
        if (seenDnis.has(dni)) fileErrors.push("DNI repetido en el archivo");
        if (seenEmails.has(email)) fileErrors.push("Email repetido en el archivo");

        if (fileErrors.length > 0) {
          status = "DUPLICATE_IN_FILE";
          errors.push(...fileErrors);
          duplicateInFile += 1;
        } else {
          seenDnis.add(dni);
          seenEmails.add(email);
          validRows.push({
            rowNumber: raw.rowNumber,
            dni,
            firstName,
            lastName,
            email,
            cohortYear,
          });
        }
      }
    }

    results.push({
      rowNumber: raw.rowNumber,
      dni,
      firstName,
      lastName,
      email,
      cohortYear,
      status,
      errors,
    });
  }

  return {
    rows: results,
    validRows,
    summary: {
      total: rows.length,
      valid: validRows.length,
      invalid,
      duplicateInFile,
      duplicateInDb,
    },
  };
}
