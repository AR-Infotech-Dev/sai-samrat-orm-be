import express from "express";
import * as parametersController from "./parameters.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";

const parametersRoutes = express.Router();
parametersRoutes.post(
  "/",
  requirePermission(["parameters"], "view"),
  parametersController.list,
);
parametersRoutes.post(
  "/delete",
  requirePermission(["parameters"], "delete"),
  parametersController.changeStatus,
);
parametersRoutes.put(
  "/create",
  requirePermission(["parameters"], "create"),
  parametersController.getParametersDetails,
);
parametersRoutes.get(
  "/:id",
  requirePermission(["parameters"], "view"),
  parametersController.getParametersDetails,
);
parametersRoutes.post(
  "/:id",
  requirePermission(["parameters"], "edit"),
  parametersController.getParametersDetails,
);
export default parametersRoutes;
