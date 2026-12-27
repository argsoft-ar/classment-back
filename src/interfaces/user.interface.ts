import { StudentImportRowResult, StudentImportSummary } from "../domain/student-import";

export type UserRoleValue = "SuperAdmin" | "Directivo" | "Preceptor" | "Docente" | "Alumno";
export type UserStatusValue = "INVITED" | "ACTIVE" | "INACTIVE";

export interface IUserCareer {
  studyPlanId: string;
  studyPlanCode: string;
  careerId: string;
  careerName: string;
  cohortYear: number;
}

export interface IUserPublic {
  id: string;
  email: string;
  dni: string;
  firstName: string;
  lastName: string;
  role: UserRoleValue;
  status: UserStatusValue;
  careers: IUserCareer[];
  taughtOfferingsCount: number;
  createdAt: Date;
}

export interface IChangePasswordResult {
  token: string;
}

export interface IStudentImportResult {
  dryRun: boolean;
  careerId: string;
  studyPlanCode: string;
  createdCount: number;
  skippedCount: number;
  summary: StudentImportSummary;
  rows: StudentImportRowResult[];
}

export interface ILoginResult {
  token: string;
  user: Pick<IUserPublic, "id" | "email" | "firstName" | "lastName" | "role">;
}
