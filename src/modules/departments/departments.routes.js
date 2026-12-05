import express from "express";
import * as departmentController from "./departments.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const departmentRoutes = express.Router();
departmentRoutes.post(
  "/",
  requirePermission(["departments"], "view"),
  departmentController.list,
);
departmentRoutes.post(
  "/delete",
  requirePermission(["departments"], "delete"),
  departmentController.changeStatus,
);
departmentRoutes.put(
  "/create",
  requirePermission(["departments"], "create"),
  departmentController.getDepartmentDetails,
);
departmentRoutes.get(
  "/:id",
  requirePermission(["departments"], "view"),
  departmentController.getDepartmentDetails,
);
departmentRoutes.post(
  "/:id",
  requirePermission(["departments"], "edit"),
  departmentController.getDepartmentDetails,
);
export default departmentRoutes;
