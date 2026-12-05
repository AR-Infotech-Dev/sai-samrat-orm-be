import express from "express";
import * as vendorController from "./vendors.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const vendorRoutes = express.Router();
vendorRoutes.post(
  "/",
  requirePermission(["vendors"], "view"),
  vendorController.list,
);
vendorRoutes.post(
  "/delete",
  requirePermission(["vendors"], "delete"),
  vendorController.changeStatus,
);
vendorRoutes.put(
  "/create",
  requirePermission(["vendors"], "create"),
  vendorController.getVendorDetails,
);
vendorRoutes.get(
  "/:id",
  requirePermission(["vendors"], "view"),
  vendorController.getVendorDetails,
);
vendorRoutes.post(
  "/:id",
  requirePermission(["vendors"], "edit"),
  vendorController.getVendorDetails,
);
export default vendorRoutes;
