import { authErrors, bearer, err, jsonBody, ok, pathParam, queryParam } from "./common";

const staff = ["SuperAdmin", "Directivo", "Preceptor"];
const all = ["SuperAdmin", "Directivo", "Preceptor", "Docente", "Alumno"];

export const usersPaths = {
  "/users/me": {
    get: {
      tags: ["Users"],
      summary: "Obtener el usuario autenticado",
      security: bearer,
      "x-roles": all,
      responses: { 200: ok("Usuario actual", "User"), 401: err("Unauthorized") },
    },
  },
  "/users/me/password": {
    patch: {
      tags: ["Users"],
      summary: "Cambiar la contraseña propia",
      description:
        "Valida la contraseña actual, actualiza la clave, incrementa tokenVersion (revocando otras sesiones abiertas) y devuelve un nuevo JWT renovado para la sesión actual. Rate limit: 10 intentos / 15 min por IP + usuario.",
      security: bearer,
      "x-roles": all,
      requestBody: jsonBody("ChangeOwnPasswordBody"),
      responses: {
        200: ok("Contraseña actualizada", "ChangeOwnPasswordData"),
        400: err("ValidationError"),
        401: err("Unauthorized"),
        429: err("TooManyRequests"),
      },
    },
  },
  "/users": {
    get: {
      tags: ["Users"],
      summary: "Listar usuarios (Preceptor: solo Alumno y Docente)",
      security: bearer,
      "x-roles": staff,
      parameters: [
        queryParam("role", { type: "string", enum: all }),
        queryParam("status", { type: "string", enum: ["INVITED", "ACTIVE", "INACTIVE"] }),
        queryParam("careerId", { type: "string" }, "Filtra alumnos inscriptos en la carrera"),
      ],
      responses: { 200: ok("Usuarios", "User", true), ...authErrors },
    },
    post: {
      tags: ["Users"],
      summary: "Crear usuario (alumno: DNI + nombre + email + carrera)",
      description:
        "Si se omite password, el usuario queda INVITED (no puede ingresar). Para Alumno, careerId es obligatorio y se crea el vínculo StudentCareer con el plan activo. Solo SuperAdmin puede crear Directivos; Preceptor solo puede crear Alumnos.",
      security: bearer,
      "x-roles": staff,
      requestBody: jsonBody("CreateUserBody"),
      responses: {
        201: ok("Usuario creado", "User"),
        400: err("ValidationError"),
        ...authErrors,
        404: err("NotFound"),
        409: err("Conflict"),
      },
    },
  },
  "/users/students/import": {
    post: {
      tags: ["Users"],
      summary: "Validar o importar alumnos masivamente (CSV)",
      description:
        "Evalúa formato, duplicados en el lote y duplicados en base de datos. Con `dryRun: true` devuelve la previsualización sin insertar; con `dryRun: false` inserta las filas válidas en una transacción y omite las inválidas/duplicadas.",
      security: bearer,
      "x-roles": staff,
      requestBody: jsonBody("ImportStudentsBody"),
      responses: {
        200: ok("Resultado de validación / importación", "ImportStudentsResult"),
        201: ok("Alumnos importados", "ImportStudentsResult"),
        400: err("ValidationError"),
        ...authErrors,
        404: err("NotFound"),
      },
    },
  },
  "/users/{id}": {
    get: {
      tags: ["Users"],
      summary: "Obtener usuario por ID (Preceptor: solo Alumno y Docente)",
      security: bearer,
      "x-roles": staff,
      parameters: [pathParam("id")],
      responses: { 200: ok("Usuario", "User"), ...authErrors, 404: err("NotFound") },
    },
    patch: {
      tags: ["Users"],
      summary: "Actualizar usuario",
      description: "Modificar Directivos/SuperAdmins requiere SuperAdmin. Preceptor solo puede modificar Alumnos.",
      security: bearer,
      "x-roles": staff,
      parameters: [pathParam("id")],
      requestBody: jsonBody("UpdateUserBody"),
      responses: {
        200: ok("Usuario actualizado", "User"),
        400: err("ValidationError"),
        ...authErrors,
        404: err("NotFound"),
        409: err("Conflict"),
        422: err("BusinessRule"),
      },
    },
    delete: {
      tags: ["Users"],
      summary: "Desactivar usuario (status INACTIVE)",
      description: "Revoca inmediatamente todos los tokens emitidos del usuario (tokenVersion++).",
      security: bearer,
      "x-roles": staff,
      parameters: [pathParam("id")],
      responses: { 200: ok("Usuario desactivado"), ...authErrors, 404: err("NotFound") },
    },
  },
};
