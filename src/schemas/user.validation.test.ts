import { describe, expect, it } from "vitest";
import {
  changeOwnPasswordSchema,
  createUserSchema,
  updateUserSchema,
} from "./user.validation";

describe("changeOwnPasswordSchema", () => {
  it("accepts a valid current and new password", () => {
    const parsed = changeOwnPasswordSchema.safeParse({
      currentPassword: "OldPassword1!",
      newPassword: "NewPassword2!",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects when newPassword matches currentPassword", () => {
    const parsed = changeOwnPasswordSchema.safeParse({
      currentPassword: "SamePassword1!",
      newPassword: "SamePassword1!",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.flatten().fieldErrors.newPassword?.[0]).toMatch(/different/i);
    }
  });

  it("rejects newPassword shorter than 8 characters or unknown keys", () => {
    expect(
      changeOwnPasswordSchema.safeParse({ currentPassword: "OldPassword1!", newPassword: "short" })
        .success,
    ).toBe(false);
    expect(
      changeOwnPasswordSchema.safeParse({
        currentPassword: "OldPassword1!",
        newPassword: "NewPassword2!",
        extra: true,
      }).success,
    ).toBe(false);
  });
});

describe("createUserSchema & updateUserSchema", () => {
  it("allows creating Docente and Directivo without careerId", () => {
    expect(
      createUserSchema.safeParse({
        email: "docente@test.demo",
        dni: "30111222",
        firstName: "Ana",
        lastName: "Pérez",
        role: "Docente",
      }).success,
    ).toBe(true);
    expect(
      createUserSchema.safeParse({
        email: "dir@test.demo",
        dni: "25111222",
        firstName: "Luis",
        lastName: "Gómez",
        role: "Directivo",
      }).success,
    ).toBe(true);
  });

  it("requires careerId for Alumno", () => {
    expect(
      createUserSchema.safeParse({
        email: "alu@test.demo",
        dni: "40111222",
        firstName: "Juan",
        lastName: "López",
        role: "Alumno",
      }).success,
    ).toBe(false);
  });

  it("rejects empty update payloads and accepts partial updates", () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
    expect(updateUserSchema.safeParse({ status: "INACTIVE" }).success).toBe(true);
    expect(updateUserSchema.safeParse({ password: "NewPassword1!" }).success).toBe(true);
  });
});
