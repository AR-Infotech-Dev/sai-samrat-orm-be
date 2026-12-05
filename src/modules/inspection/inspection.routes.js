import express from "express";
import { requirePermission } from "#middlewares/permissions.middleware.js";
import { listBatches, listOptions } from "./inspection.controller.js";
const router = express.Router();
router.post("/batches", requirePermission("inspection", "view"), listBatches);
router.post("/options", requirePermission("inspection", "view"), listOptions);
export default router;
                