import express from "express";
import {
  getModulesAccess,
  saveModulesAccess,
  listAccessRoles,
  listAccessMenus,
} from "./module-access.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const moduleAccessrouter = express.Router();
moduleAccessrouter.get(
  "/roles",
  requirePermission("access-control", "view"),
  listAccessRoles,
);
moduleAccessrouter.get(
  "/menus",
  requirePermission("access-control", "view"),
  listAccessMenus,
);
moduleAccessrouter.post(
  "/save/:id",
  requirePermission("access-control", "edit"),
  saveModulesAccess,
);
moduleAccessrouter.get(
  "/:id",
  requirePermission("access-control", "view"),
  getModulesAccess,
);
export default moduleAccessrouter;
