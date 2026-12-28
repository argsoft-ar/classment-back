import { z } from "zod";
import { cuid, emailString, LIMITS, nameString, passwordString } from "./common.validation";

export const userRoleValues = ["SuperAdmin", "Directivo", "Preceptor", "Docente", "Alumno"] as const;
export const creatableRoleValues = ["Directivo", "Preceptor", "Docente", "Alumno"] as const;
export const userStatusValues = ["INVITED", "ACTIVE", "INACTIVE"] as const;

const dniString = z
  .string()
  .max(LIMITS.CODE)
  .regex(/^\d{7,10}$/, "DNI must contain 7 to 10 digits");

/** Base object (no refinements) so it can be extended by the register schema. */
export const createUserBaseSchema = z
  .object({
    email: emailString,
    dni: dniString,
    firstName: nameString,
    lastName: nameString,
    role: z.enum(creatableRoleValues),
    /** Optional in Fase 0: without password the user stays INVITED (activation email in Fase 1). */
    password: passwordString.optional(),
    careerId: cuid.optional(),
    cohortYear: z.number().int().min(1990).max(2100).optional(),
  })
  .strict();

type CreateUserShape = z.infer<typeof createUserBaseSchema>;

export const studentNeedsCareer = (data: Pick<CreateUserShape, "role" | "careerId">) =>
  data.role !== "Alumno" || !!data.careerId;

export const createUserSchema = createUserBaseSchema.refine(studentNeedsCareer, {
  message: "careerId is required for students",
  path: ["careerId"],
});

export const updateUserSchema = z
  .object({
    email: emailString,
    dni: dniString,
    firstName: nameString,
    lastName: nameString,
    password: passwordString,
    status: z.enum(userStatusValues),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const listUsersQuerySchema = z.object({
  role: z.enum(userRoleValues).optional(),
  status: z.enum(userStatusValues).optional(),
  careerId: cuid.optional(),
});

export const changeOwnPasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(LIMITS.PASSWORD),
    newPassword: passwordString,
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"],
  });

export const studentImportRowSchema = z
  .object({
    rowNumber: z.number().int().min(1).max(10_000),
    dni: z.string().max(LIMITS.CODE),
    firstName: z.string().max(LIMITS.NAME),
    lastName: z.string().max(LIMITS.NAME),
    email: z.string().max(LIMITS.EMAIL),
    cohortYear: z.number().int().nullable().optional(),
  })
  .strict();

export const importStudentsSchema = z
  .object({
    careerId: cuid,
    defaultCohortYear: z.number().int().min(1990).max(2100),
    initialPassword: passwordString.nullable().optional(),
    dryRun: z.boolean().default(false),
    rows: z.array(studentImportRowSchema).min(1).max(500),
  })
  .strict();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ChangeOwnPasswordInput = z.infer<typeof changeOwnPasswordSchema>;
export type ImportStudentsInput = z.infer<typeof importStudentsSchema>;
