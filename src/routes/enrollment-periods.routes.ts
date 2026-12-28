import { Router } from "express";
import { enrollmentPeriodsController } from "../controllers/enrollment-periods.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { rbacMiddleware } from "../middlewares/rbac.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middlewares/validation.middleware";
import {
  createPeriodSchema,
  listPeriodsQuerySchema,
  updatePeriodSchema,
} from "../schemas/enrollment-period.validation";
import { idParamSchema } from "../schemas/common.validation";
import { ALL_ROLES, STAFF_ROLES } from "../types/rbac.types";

const router = Router();

router.use(authMiddleware);

router.get("/open", rbacMiddleware(...ALL_ROLES), enrollmentPeriodsController.findOpen);

router.get(
  "/",
  rbacMiddleware(...STAFF_ROLES),
  validateQuery(listPeriodsQuerySchema),
  enrollmentPeriodsController.findAll,
);

router.post(
  "/",
  rbacMiddleware(...STAFF_ROLES),
  validateBody(createPeriodSchema),
  enrollmentPeriodsController.create,
);

router.get(
  "/:id",
  rbacMiddleware(...STAFF_ROLES),
  validateParams(idParamSchema),
  enrollmentPeriodsController.findById,
);

router.patch(
  "/:id",
  rbacMiddleware(...STAFF_ROLES),
  validateParams(idParamSchema),
  validateBody(updatePeriodSchema),
  enrollmentPeriodsController.update,
);

router.delete(
  "/:id",
  rbacMiddleware(...STAFF_ROLES),
  validateParams(idParamSchema),
  enrollmentPeriodsController.delete,
);

export default router;
