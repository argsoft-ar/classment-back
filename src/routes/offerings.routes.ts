import { Router } from "express";
import { offeringsController } from "../controllers/offerings.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { rbacMiddleware } from "../middlewares/rbac.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middlewares/validation.middleware";
import {
  batchUpdateOfferingsSchema,
  createOfferingSchema,
  listOfferingsQuerySchema,
  recordOfferingGradesSchema,
  updateOfferingSchema,
} from "../schemas/offering.validation";
import { idParamSchema } from "../schemas/common.validation";
import { ADMIN_ROLES, RoleLevel, STAFF_ROLES } from "../types/rbac.types";

const router = Router();

router.use(authMiddleware);

router.get("/available", rbacMiddleware(RoleLevel.ALUMNO), offeringsController.findAvailable);

// Docentes only receive their assigned offerings (enforced in the service).
router.get(
  "/",
  rbacMiddleware(...STAFF_ROLES, RoleLevel.DOCENTE),
  validateQuery(listOfferingsQuerySchema),
  offeringsController.findAll,
);

router.post(
  "/",
  rbacMiddleware(...STAFF_ROLES),
  validateBody(createOfferingSchema),
  offeringsController.create,
);

router.patch(
  "/batch",
  rbacMiddleware(...STAFF_ROLES),
  validateBody(batchUpdateOfferingsSchema),
  offeringsController.batchUpdate,
);

router.get(
  "/:id/enrollments",
  rbacMiddleware(...STAFF_ROLES, RoleLevel.DOCENTE),
  validateParams(idParamSchema),
  offeringsController.findEnrollments,
);

router.put(
  "/:id/grades",
  rbacMiddleware(...ADMIN_ROLES, RoleLevel.DOCENTE),
  validateParams(idParamSchema),
  validateBody(recordOfferingGradesSchema),
  offeringsController.recordGrades,
);

router.get(
  "/:id",
  rbacMiddleware(...STAFF_ROLES, RoleLevel.DOCENTE),
  validateParams(idParamSchema),
  offeringsController.findById,
);

router.patch(
  "/:id",
  rbacMiddleware(...STAFF_ROLES),
  validateParams(idParamSchema),
  validateBody(updateOfferingSchema),
  offeringsController.update,
);

router.delete(
  "/:id",
  rbacMiddleware(...STAFF_ROLES),
  validateParams(idParamSchema),
  offeringsController.delete,
);

export default router;
