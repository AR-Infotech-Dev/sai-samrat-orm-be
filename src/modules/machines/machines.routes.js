import express from "express";
import * as machinesController from "./machines.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const machinesRoutes = express.Router();
machinesRoutes.post(
  "/",
  requirePermission(["machines"], "view"),
  machinesController.list,
);
machinesRoutes.post(
  "/delete",
  requirePermission(["machines"], "delete"),
  machinesController.changeStatus,
);
machinesRoutes.put(
  "/create",
  requirePermission(["machines"], "create"),
  machinesController.getMachinesDetails,
);
machinesRoutes.get(
  "/:id",
  requirePermission(["machines"], "view"),
  machinesController.getMachinesDetails,
);
machinesRoutes.post(
  "/:id",
  requirePermission(["machines"], "edit"),
  machinesController.getMachinesDetails,
);
export default machinesRoutes;
