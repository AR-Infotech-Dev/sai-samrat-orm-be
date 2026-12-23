import { env } from "#config/env.js";
import { successResponse, failureResponse } from "#shared/utils/apiResponse.js";
import { validateBody } from "#shared/utils/bodyValidator.js";
import { toMysqlDateTime } from "#shared/utils/dateTime.js";
import { prepareFilterData } from "#shared/utils/filter.builder.js";
import { buildTablePayload } from "#shared/utils/tablePayload.js";
import { MODULE_TABLE, TASK_SEARCH_COLUMNS, TASK_STATUS_TODO, TASK_STATUS_CLOSED } from "./task.constants.js";
import { customColumns, defaultColumns } from "./task.filter.js";
import {
  changeTaskStatus,
  countTasks,
  createTask,
  deleteTasks,
  getAdminName,
  getCategoryName,
  getTaskAssigneeStatusSnapshot,
  getTaskById,
  getTaskVisibilityRows,
  listTasks,
  updateTask,
  deleteTaskAttachment,
  getTaskAttachmentById,
} from "./task.model.js";
import {
  emitNotification,
  getAssigneeHistoryExistsSql,
  isAdmin,
  isSuperAdmin,
} from "./task.utils.js";
import { generateTaskNumber } from "./task-number.helper.js";
import { taskValidationRules } from "./task.validation.js";
import * as CommonModel from "#shared/models/common.model.js";
import fs from "fs";
import path from "path";
import { legacyConfig } from "#config/legacy.js";
import { sendNewTaskEmail, sendTaskCompletedEmail, sendTaskAttachmentEmail, } from "./task.email.js";

const TASK_ATTACHMENT_DIR = path.join(legacyConfig.uploadsDir, "tasks");

export const list = async (req, res) => {
  try {
    const { viewAll, page = 1, order_by = "task_id", order = "DESC", searchText = "", getAll = "N", task_status = null, filters = [] } = req.body;
    const limit = env.perPage || 10;
    const currentPage = Number(page) || 1;
    const start = (currentPage - 1) * limit;
    const userId = Number(req.user.adminID || 0);
    const effectiveFilters = task_status
      ? filters.filter((filter) => filter?.field !== "task_status")
      : filters;

    const filterData = prepareFilterData({
      filters: effectiveFilters,
      searchText,
      other: { orderBy: order_by, order: order, searchColumns: TASK_SEARCH_COLUMNS },
      default_columns: defaultColumns,
      custom_columns: customColumns,
    });

    const { select, where, values, join, other } = filterData;

    if (task_status) {
      where.push("t.task_status = ?");
      values.push(task_status);
    }

    if (!isSuperAdmin(req.user) && req.user.company_id) {
      where.push("t.company_id = ?");
      values.push(req.user.company_id);
    }

    const shouldFilterByAssignee = !isSuperAdmin(req.user) && !(isAdmin(req.user) && (viewAll === "Y" || getAll === "Y")) && userId;
    if (shouldFilterByAssignee) {
      where.push(`(t.assignee = ? OR t.created_by = ? OR ${getAssigneeHistoryExistsSql(userId, "(h.old_value = ? AND h.changed_by = ?)")})`);
      values.push(userId, userId, String(userId), userId);
    }

    const needsJoinedCount = Boolean(searchText) || effectiveFilters.some((filter) => ['task_priority', 'task_status', 'assignee', 'company_id', 'modified_by', 'created_by'].includes(filter?.field));
    const total = await countTasks({ where, values, join: needsJoinedCount ? join : [], other });
    const totalPages = Math.ceil(total / limit);
    const end = Math.min(start + limit, total);
    const rows = (getAll === "Y")
      ? await listTasks({ select, where, values, join, other })
      : await listTasks({ select, where, values, join, other, limit, start });

    if (shouldFilterByAssignee && rows.length) {
      const historyRows = await getTaskVisibilityRows(rows.map((row) => row.task_id), userId);
      const historyByTask = new Map();
      historyRows.forEach((history) => {
        const list = historyByTask.get(history.task_id) || [];
        list.push(history);
        historyByTask.set(history.task_id, list);
      });
      rows.forEach((row) => {
        const taskHistory = historyByTask.get(row.task_id) || [];
        const delegated = taskHistory.some(
          (history) =>
            Number(history.old_value || 0) === userId &&
            Number(history.changed_by || 0) === userId
        );
        row.delegation_flag = delegated ? "delegated" : "";
        row.is_delegated = delegated ? "Y" : "N";
        row.is_reassigned = "N";

        row.visibility_reason = Number(row.created_by || 0) === userId ? "created" : Number(row.assignee || 0) === userId ? "assigned" : delegated ? "delegated" : "company";
      });
    }

    return successResponse(res, {
      code: 1004,
      httpStatus: 200,
      data: {
        data: rows,
        pagination: {
          total,
          page: currentPage,
          limit,
          totalPages,
          start: total === 0 ? 0 : start + 1,
          end,
        },
      },
    });
  } catch (error) {
    console.error('error :', error);
    return failureResponse(res, { code: 2008, httpStatus: 500, message: error.message });
  }
};

export const getTaskDetails = async (req, res) => {
  try {
    const method = req.method.toUpperCase();
    const { id: task_id = null } = req.params;

    switch (method) {
      case "PUT":
        return await createTaskDetails(req, res);
      case "POST":
        return await updateTaskDetails(req, res, task_id);
      case "GET":
        return await readTaskDetails(res, task_id);
      default:
        return failureResponse(res, { code: 2000, httpStatus: 405 });
    }
  } catch (error) {
    return failureResponse(res, { code: 2008, httpStatus: 500, message: error.message });
  }
};

export const changeStatus = async (req, res) => {
  try {
    const { action = "", ids = [], status = "Y" } = req.body;

    switch (action.trim().toLowerCase()) {
      case "delete":
        await deleteTasks(ids);
        return successResponse(res, { code: 1003, httpStatus: 200, data: [] });
      case "deleteattachment": {
        const attachmentId = ids[0];
        const modified_by = req.user.adminID;

        const attachments = await getTaskAttachmentById(attachmentId);
        const attachment = attachments?.[0];

        if (!attachment) {
          return failureResponse(res, {
            code: 2004,
            httpStatus: 404,
            message: "Attachment not found",
          });
        }

        const fileName = path.basename(attachment.file_name);
        const filePath = path.resolve(TASK_ATTACHMENT_DIR, fileName);
        const uploadDir = path.resolve(TASK_ATTACHMENT_DIR);

        if (!filePath.startsWith(uploadDir + path.sep)) {
          throw new Error("Invalid attachment file path");
        }

        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }

        await deleteTaskAttachment(attachmentId, modified_by);

        return successResponse(res, {
          code: 1003,
          httpStatus: 200,
          data: [],
          message: "Attachment deleted successfully",
        });
      }
      case "changestatus":
        await changeTaskStatus(ids, status);
        return successResponse(res, { code: 1002, httpStatus: 200, data: [] });
      default:
        return failureResponse(res, { code: 2000, httpStatus: 400 });
    }
  } catch (error) {
    return failureResponse(res, { code: 2008, httpStatus: 500, message: error.message });
  }
};

export const updateStatus = async (req, res) => {
  try {
    const { id: task_id = null } = req.params;
    if (!task_id) return failureResponse(res, { code: 2004, httpStatus: 404 });
    const [oldDetails = {}] = await getTaskAssigneeStatusSnapshot(task_id);

    const data = await buildTablePayload(MODULE_TABLE, {
      task_status: Number(req.body.task_status),
      modified_by: req.user.adminID,
      modified_date: toMysqlDateTime(),
    });

    await updateTask(task_id, data);
    await notifyTaskUpdates(task_id, data, oldDetails);

    return successResponse(res, { code: 1002, httpStatus: 200, data: [] });
  } catch (error) {
    return failureResponse(res, { code: 2008, httpStatus: 500, message: error.message });
  }
};

const createTaskDetails = async (req, res) => {
  const validation = validateBody(req.body, taskValidationRules);
  if (!validation.isValid) {
    return failureResponse(res, { code: 2001, httpStatus: 400, message: validation.message });
  }

  const companyId = req.user.company_id || req.body.company_id || null;
  const taskNo = await generateTaskNumber({ companyId });
  const data = await buildTablePayload(MODULE_TABLE, {
    ...req.body,
    created_by: req.user.adminID,
    created_date: toMysqlDateTime(),
    task_no: taskNo,
    task_status: TASK_STATUS_TODO,
    company_id: companyId,
  });

  const result = await createTask(data);

  const initialComment = String(req.body.initial_comment || "").trim();
  if (initialComment) {
    const commentData = await buildTablePayload("tasks_comments", {
      task_id: result.insertId,
      record_type: "task",
      user_id: req.user.adminID,
      comment_text: initialComment,
      created_date: toMysqlDateTime(),
    });
    await CommonModel.saveMasterDetails({ table: "tasks_comments", data: commentData });
  }

  if (data.assignee && Number(data.assignee) !== Number(data.created_by)) {
    emitNotification(data.assignee, {
      title: "New Task Assigned",
      body: `Task #${data.task_no} has been assigned to you.`,
    });

    if (env.SEND_EMAIL_NOTIFICATION) {
      await sendNewTaskEmail(data);
    }
  }

  return successResponse(res, {
    code: 1001,
    httpStatus: 201,
    data: { insertId: result.insertId, initial_comment_saved: Boolean(initialComment) },
  });
};

const updateTaskDetails = async (req, res, task_id = null) => {
  if (!task_id) return failureResponse(res, { code: 2004, httpStatus: 404 });

  const validation = validateBody(req.body, taskValidationRules);
  if (!validation.isValid) {
    return failureResponse(res, { code: 2001, httpStatus: 400, message: validation.message });
  }

  const data = await buildTablePayload(MODULE_TABLE, {
    ...req.body,
    modified_by: req.user.adminID,
    modified_date: toMysqlDateTime(),
  });

  const [oldDetails = {}] = await getTaskAssigneeStatusSnapshot(task_id);

  await updateTask(task_id, data);

  await notifyTaskUpdates(task_id, data, oldDetails);

  return successResponse(res, { code: 1002, httpStatus: 200, data: [] });
};

const readTaskDetails = async (res, task_id = null) => {
  if (!task_id) return failureResponse(res, { code: 2004, httpStatus: 404 });

  const details = await getTaskById(task_id, []);

  const attachments = await CommonModel.getMasterDetails(
    "task_attachments",
    "*",
    {
      task_id,
      status: "active",
    }
  );

  if (!details.length) return failureResponse(res, { code: 2004, httpStatus: 404 });

  return successResponse(res, { code: 1004, httpStatus: 200, data: { data: { ...details[0], attachments, } } });
};

export const uploadTaskAttachments = async (req, res) => {
  try {
    const { id: task_id } = req.params;

    if (!task_id) {
      return failureResponse(res, {
        code: 2004,
        httpStatus: 404,
        message: "Task ID is required",
      });
    }

    if (!req.files?.length) {
      return failureResponse(res, {
        code: 2001,
        httpStatus: 400,
        message: "Please select files to upload",
      });
    }

    const task = await getTaskById(task_id);

    if (!task?.length) {
      return failureResponse(res, {
        code: 2004,
        httpStatus: 404,
        message: "Task not found",
      });
    }

    fs.mkdirSync(TASK_ATTACHMENT_DIR, { recursive: true });

    const uploadedFiles = [];

    for (const file of req.files) {
      const extension = path.extname(file.originalname);
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}${extension}`;

      const absolutePath = path.join(TASK_ATTACHMENT_DIR, fileName);

      fs.writeFileSync(absolutePath, file.buffer);

      const attachmentData = await buildTablePayload("task_attachments", {
        task_id,
        original_name: file.originalname,
        file_name: fileName,
        file_path: `/uploads/tasks/${fileName}`,
        file_size: file.size,
        mime_type: file.mimetype,
        status: "active",
        created_by: req.user.adminID,
        created_date: toMysqlDateTime(),
      });

      await CommonModel.saveMasterDetails({
        table: "task_attachments",
        data: attachmentData,
      });

      setImmediate(async () => {
        try {
          await sendTaskAttachmentEmail(
            task[0],
            req.user.adminID,
            file.originalname,
            absolutePath
          );
        } catch (error) {
          console.error("Task Attachment Email Error:", error);
        }
      });


      uploadedFiles.push({
        file_name: fileName,
        file_path: `/uploads/tasks/${fileName}`,
        file_size: file.size,
        original_name: file.originalname,
        mime_type: file.mimetype,
      });
    }
    
    return successResponse(res, {
      code: 1002,
      httpStatus: 200,
      message: "Task attachments uploaded successfully",
      data: {
        data: uploadedFiles,
      },
    });
  } catch (error) {
    console.error("Task attachment upload error:", error);

    return failureResponse(res, {
      code: 2008,
      httpStatus: 500,
      message: error.message,
    });
  }
};

export const notifyTaskUpdates = async (task_id, data = {}, oldDetails = {}) => {
  const modifiedBy = await getAdminName(data.modified_by);
  const assignee = data.assignee ? await getAdminName(data.assignee) : null;

  const taskNo = data.task_no || oldDetails.task_no || task_id;
  const createdBy = Number(data.created_by || oldDetails.created_by || 0);

  if (data?.assignee && Number(oldDetails.old_assignee) !== Number(data.assignee)) {
    emitNotification(data.assignee, {
      title: "New Task Assigned",
      body: `Task #${data.task_no} has been assigned to you by ${modifiedBy?.name || "-"}.`,
    });

    if (createdBy && createdBy !== Number(data.assignee)) {
      emitNotification(createdBy, {
        title: "Task Assignment Updated",
        body: `Task #${taskNo} has been assigned to ${assignee?.name || "-"} by ${modifiedBy?.name || "-"}.`,
      });
    }
    if (env.SEND_EMAIL_NOTIFICATION) {
      const [taskDetails = {}] = await getTaskById(task_id);

      await sendNewTaskEmail(taskDetails, data.modified_by);
    }
  }

  if (data?.task_status && oldDetails.old_task_status !== data.task_status) {
    const taskStatusCategory = await getCategoryName(data.task_status);

    if (createdBy) {
      emitNotification(createdBy, {
        title: "Task Status Changed",
        body: `Task #${taskNo} status has been changed to ${taskStatusCategory?.name || data.task_status} by ${modifiedBy?.name || "-"}.`,
      });
    }

    if (
      Number(data.task_status) === Number(TASK_STATUS_CLOSED) &&
      Number(oldDetails.old_task_status) !== Number(TASK_STATUS_CLOSED)
    ) {
      if (env.SEND_EMAIL_NOTIFICATION) {
        const [taskDetails = {}] = await getTaskById(task_id);

        await sendTaskCompletedEmail(
          taskDetails,
          data.modified_by
        );
      }
    }
  }

  if (data?.due_date && oldDetails.old_due_date !== data.due_date) {
    if (createdBy) {
      emitNotification(createdBy, {
        title: "Task Due Date Updated",
        body: `Task #${taskNo} due date has been updated to ${data.due_date}.`,
      });
    }
  }
};
