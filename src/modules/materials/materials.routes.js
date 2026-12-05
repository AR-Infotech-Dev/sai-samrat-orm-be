import express from "express";
import * as materialController from "./materials.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const materialRoutes = express.Router();
materialRoutes.post(
  "/",
  requirePermission(["materials"], "view"),
  materialController.list,
);
materialRoutes.post(
  "/delete",
  requirePermission(["materials"], "delete"),
  materialController.changeStatus,
);
materialRoutes.put(
  "/create",
  requirePermission(["materials"], "create"),
  materialController.getMaterialDetails,
);
materialRoutes.get(
  "/:id",
  requirePermission(["materials"], "view"),
  materialController.getMaterialDetails,
);
materialRoutes.post(
  "/:id",
  requirePermission(["materials"], "edit"),
  materialController.getMaterialDetails,
);
export default materialRoutes;
