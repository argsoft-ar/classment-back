import { describe, expect, it } from "vitest";
import {
  ADMIN_ROLES,
  ALL_ROLES,
  isAdminRole,
  isStaffRole,
  ROLE_PERMISSIONS,
  RoleLevel,
  STAFF_ROLES,
} from "./rbac.types";

describe("rbac.types", () => {
  it("includes Preceptor in ALL_ROLES and STAFF_ROLES, but NOT in ADMIN_ROLES", () => {
    expect(ALL_ROLES).toContain(RoleLevel.PRECEPTOR);
    expect(STAFF_ROLES).toEqual([
      RoleLevel.SUPER_ADMIN,
      RoleLevel.DIRECTIVO,
      RoleLevel.PRECEPTOR,
    ]);
    expect(ADMIN_ROLES).toEqual([RoleLevel.SUPER_ADMIN, RoleLevel.DIRECTIVO]);
    expect(ADMIN_ROLES).not.toContain(RoleLevel.PRECEPTOR);
  });

  it("classifies roles correctly with isAdminRole and isStaffRole", () => {
    expect(isAdminRole(RoleLevel.SUPER_ADMIN)).toBe(true);
    expect(isAdminRole(RoleLevel.DIRECTIVO)).toBe(true);
    expect(isAdminRole(RoleLevel.PRECEPTOR)).toBe(false);
    expect(isAdminRole(RoleLevel.DOCENTE)).toBe(false);
    expect(isAdminRole(RoleLevel.ALUMNO)).toBe(false);

    expect(isStaffRole(RoleLevel.SUPER_ADMIN)).toBe(true);
    expect(isStaffRole(RoleLevel.DIRECTIVO)).toBe(true);
    expect(isStaffRole(RoleLevel.PRECEPTOR)).toBe(true);
    expect(isStaffRole(RoleLevel.DOCENTE)).toBe(false);
    expect(isStaffRole(RoleLevel.ALUMNO)).toBe(false);
  });

  it("grants Preceptor operational permissions without admin-only write permissions", () => {
    const perms = ROLE_PERMISSIONS[RoleLevel.PRECEPTOR];
    expect(perms).toEqual(
      expect.arrayContaining([
        "institution:read",
        "careers:read",
        "subjects:read",
        "correlatives:read",
        "users:read",
        "users:write",
        "academic-records:read",
        "academic-records:write",
        "periods:read",
        "periods:write",
        "offerings:read",
        "offerings:write",
        "enrollments:read",
      ]),
    );
    expect(perms).not.toContain("institution:write");
    expect(perms).not.toContain("users:write-directivo");
    expect(perms).not.toContain("careers:write");
    expect(perms).not.toContain("subjects:write");
    expect(perms).not.toContain("correlatives:write");
  });

  it("keeps Docente and Alumno boundaries intact", () => {
    expect(ROLE_PERMISSIONS[RoleLevel.DOCENTE]).toContain("offerings:read-assigned");
    expect(ROLE_PERMISSIONS[RoleLevel.DOCENTE]).not.toContain("users:write");
    expect(ROLE_PERMISSIONS[RoleLevel.ALUMNO]).toContain("enrollments:write-own");
    expect(ROLE_PERMISSIONS[RoleLevel.ALUMNO]).not.toContain("offerings:write");
  });
});
