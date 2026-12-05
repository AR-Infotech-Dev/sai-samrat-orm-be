import express from "express";
import multer from "multer";
import * as taskController from "./task.controller.js";
import * as taskHistoryController from "./task-history.controller.js";
import { requirePermission } from "#middlewares/permissions.middleware.js";
const taskRoutes = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
});

taskRoutes.post("/", requirePermission("tasks", "view"), taskController.list);
taskRoutes.post("/history", requirePermission("tasks", "view"), taskHistoryController.history);
taskRoutes.post( "/:id/attachments", requirePermission("tasks", "edit"), upload.array("files", 10), taskController.uploadTaskAttachments );
taskRoutes.post("/delete", requirePermission("tasks", "delete"), taskController.changeStatus);
taskRoutes.put("/create", requirePermission("tasks", "create"), taskController.getTaskDetails);
taskRoutes.post("/update-status/:id", requirePermission("tasks", "edit"), taskController.updateStatus);
taskRoutes.get("/:id", requirePermission("tasks", "view"), taskController.getTaskDetails);
taskRoutes.post("/:id", requirePermission("tasks", "edit"), taskController.getTaskDetails);


export default taskRoutes;
