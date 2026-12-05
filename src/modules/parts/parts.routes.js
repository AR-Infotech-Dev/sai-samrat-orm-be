import express from "express";
import * as manufacturingPartsController from "./parts.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const manufacturingPartsRoutes = express.Router();
manufacturingPartsRoutes.post(
  "/",
  requirePermission(["parts"], "view"),
  manufacturingPartsController.list,
);
manufacturingPartsRoutes.post(
  "/delete",
  requirePermission(["parts"], "delete"),
  manufacturingPartsController.changeStatus,
);
manufacturingPartsRoutes.put(
  "/create",
  requirePermission(["parts"], "create"),
  manufacturingPartsController.getManufacturingPartsDetails,
);
manufacturingPartsRoutes.get(
  "/:id",
  requirePermission(["parts"], "view"),
  manufacturingPartsController.getManufacturingPartsDetails,
);
manufacturingPartsRoutes.post(
  "/:id",
  requirePermission(["parts"], "edit"),
  manufacturingPartsController.getManufacturingPartsDetails,
);
export default manufacturingPartsRoutes;
