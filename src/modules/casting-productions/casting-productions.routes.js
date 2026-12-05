import * as readingController from './casting-readings.controller.js';
import * as closingController from './casting-closing.controller.js';
import express from 'express';
import * as castingProductionController from './casting-productions.controller.js';
import { requirePermission } from '#middlewares/permissions.middleware.js';
const accessibleModules = [
  'casting-productions',
  'grid-casting',
  'grid-casting'
];
const castingProductionRoutes = express.Router();
castingProductionRoutes.get('/:id/closing', closingController.context);
// Service checks edit access to the actual batch type (or Inspection for QC).
castingProductionRoutes.post('/:id/closing', closingController.close);
castingProductionRoutes.post('/:id/qc-decision', closingController.decide);
// Authentication is applied by the root router; these handlers check the batch's menu and role.
castingProductionRoutes.get('/:id/readings', readingController.getReadings);
castingProductionRoutes.post('/:id/readings', readingController.addReading);
castingProductionRoutes.post(
  '/',
  requirePermission(accessibleModules, 'view'),
  castingProductionController.list
);
castingProductionRoutes.post(
  '/delete',
  requirePermission(accessibleModules, 'delete'),
  castingProductionController.changeStatus
);
castingProductionRoutes.put(
  '/create',
  requirePermission(accessibleModules, 'create'),
  castingProductionController.getCastingProductionDetails
);
castingProductionRoutes.get(
  '/:id',
  requirePermission(accessibleModules, 'view'),
  castingProductionController.getCastingProductionDetails
);
castingProductionRoutes.post(
  '/:id',
  requirePermission(accessibleModules, 'edit'),
  castingProductionController.getCastingProductionDetails
);
export default castingProductionRoutes;
