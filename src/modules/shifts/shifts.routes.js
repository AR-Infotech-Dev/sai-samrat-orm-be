import express from "express";
import * as shiftController from "./shifts.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const shiftRoutes = express.Router();
shiftRoutes.post(
  "/",
  requirePermission(["shifts"], "view"),
  shiftController.list,
);
shiftRoutes.post(
  "/delete",
  requirePermission(["shifts"], "delete"),
  shiftController.changeStatus,
);
shiftRoutes.put(
  "/create",
  requirePermission(["shifts"], "create"),
  shiftController.getShiftDetails,
);
shiftRoutes.get(
  "/:id",
  requirePermission(["shifts"], "view"),
  shiftController.getShiftDetails,
);
shiftRoutes.post(
  "/:id",
  requirePermission(["shifts"], "edit"),
  shiftController.getShiftDetails,
);
export default shiftRoutes;
