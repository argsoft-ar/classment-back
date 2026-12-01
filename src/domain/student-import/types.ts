export type StudentImportRowStatus =
  | "VALID"
  | "INVALID"
  | "DUPLICATE_IN_FILE"
  | "DUPLICATE_IN_DB";

export interface StudentImportRowInput {
  rowNumber: number;
  dni: string;
  firstName: string;
  lastName: string;
  email: string;
  cohortYear?: number | null;
}

export interface NormalizedStudentImportRow {
  rowNumber: number;
  dni: string;
  firstName: string;
  lastName: string;
  email: string;
  cohortYear: number;
}

export interface StudentImportRowResult {
  rowNumber: number;
  dni: string;
  firstName: string;
  lastName: string;
  email: string;
  cohortYear: number;
  status: StudentImportRowStatus;
  errors: string[];
}

export interface StudentImportSummary {
  total: number;
  valid: number;
  invalid: number;
  duplicateInFile: number;
  duplicateInDb: number;
}

export interface StudentImportEvaluation {
  rows: StudentImportRowResult[];
  validRows: NormalizedStudentImportRow[];
  summary: StudentImportSummary;
}
