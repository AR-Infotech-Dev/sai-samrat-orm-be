import { DB_PREFIX, query } from "#config/database.js";
import * as CommonModel from "#shared/models/common.model.js";
import { prepareFilterData } from "#shared/utils/filter.builder.js";
import { MODULE_TABLE } from "./task.constants.js";
import { customColumns, defaultColumns } from "./task.filter.js";
import { toMysqlDateTime } from "#shared/utils/dateTime.js";

export const getTaskById = (taskId, join) => CommonModel.getMasterDetails( MODULE_TABLE, "*", { "task_id": taskId }, join );

export const createTask = (data) => CommonModel.saveMasterDetails({ table: MODULE_TABLE, data });

export const updateTask = (taskId, data) => CommonModel.updateMasterDetails({ table: MODULE_TABLE, data, where: { task_id: taskId } });

export const deleteTasks = (ids = []) => CommonModel.deleteMasterDetails({ table: MODULE_TABLE, where: { task_id: ids } });

export const changeTaskStatus = (ids = [], status = "Y") => CommonModel.changeMasterStatus(MODULE_TABLE, status, ids);

export const getNextTaskId = () => CommonModel.getNextID(MODULE_TABLE, "task_id");

export const getTaskAssigneeStatusSnapshot = (taskId) => CommonModel.getMasterDetails(MODULE_TABLE, "assignee AS old_assignee, task_status AS old_task_status, due_date AS old_due_date, created_by, modified_by, task_no", { task_id: taskId });

export const getTaskRecord = (taskId, select = "*") => CommonModel.getSpecificDetails(MODULE_TABLE, select, { task_id: taskId });

export const getAdminName = (adminID) => CommonModel.getSpecificDetails("admin", "name, email", { adminID });

export const getCategoryName = (categoryID) => CommonModel.getSpecificDetails("categories", "categoryName as name, slug", { category_id: categoryID });

export const countTasks = ({ where, values, join, other }) => CommonModel.getCountsByParameter({ table: MODULE_TABLE, where, values, join, other });

export const listTasks = ({ select, where, values, join, other, limit, start }) => CommonModel.GetMasterListDetails({ select, table: MODULE_TABLE, where, values, limit, start, join, other });

export const getTaskAttachmentById = async (attachmentId) => { return await CommonModel.getMasterDetails( "task_attachments", "*", { attachment_id: attachmentId, status: "active", } ); };

export const deleteTaskAttachment = async (attachmentId, modified_by) => { return await CommonModel.updateMasterDetails({ table: "task_attachments", data: { status: "inactive", modified_by, modified_date: toMysqlDateTime(), }, where: { attachment_id: attachmentId, }, }); };

export const getTaskVisibilityRows = async (taskIds = [], userId = 0) => {
  const ids = taskIds.map((id) => Number(id || 0)).filter(Boolean);
  const safeUserId = Number(userId || 0);

  if (!ids.length || !safeUserId) {
    return [];
  }

  const placeholders = ids.map(() => "?").join(",");
  const sql = `
    SELECT task_id, new_value, old_value, changed_by
    FROM ${DB_PREFIX}tasks_history
    WHERE task_id IN (${placeholders})
      AND field_name = 'assignee'
      AND action_type = 'reassigned'
      AND old_value = ?
      AND changed_by = ?
  `;

  return await query(sql, [...ids, String(safeUserId), safeUserId]);
};
export const getTaskNotificationDetails = async (taskId) => {
  const filterData = prepareFilterData({ default_columns: defaultColumns, custom_columns: customColumns });
  const { where, values, join, other } = filterData;
  const select = `
    t.task_no,
    t.company_id,
    t.description,
    
    DATE_FORMAT(t.created_date, '%d %M %Y') AS created_date,
    DATE_FORMAT(t.due_date, '%d %M %Y') AS due_date,
    a.name AS assignedTo,
    
    cat.categoryName AS task_priority,
    ca.categoryName AS task_status
  `;

  where.push("t.task_id = ?");
  values.push(taskId);

  const rows = await CommonModel.GetMasterListDetails({ select, table: MODULE_TABLE, where, values, join, other });
  return rows?.[0] || null;
};

export const getLastTaskNoByPattern = async ({ prefix, company_id, resetKey, plainPattern = "", scopeStart = "", scopeEnd = "" }) => {
  if (!company_id || !prefix) {
    return null;
  }

  const where = ["company_id = ?", "task_no LIKE ?"];
  const values = [
    company_id ?? null,
    resetKey ? `${prefix}-${resetKey}%` : `${prefix}-%`
  ];

  if (plainPattern && scopeStart && scopeEnd) {
    where[1] = `(${where[1]} OR (task_no REGEXP ? AND DATE(created_date) BETWEEN ? AND ?))`;
    values.push(plainPattern, scopeStart, scopeEnd);
  }

  const sql = `
    SELECT task_no
    FROM ${DB_PREFIX}tasks
    WHERE ${where.join(" AND ")}
    ORDER BY task_id DESC
    LIMIT 1
  `;

  const rows = await query(sql, values);
  return rows?.[0]?.task_no || null;
};

export const getTasksDueTomorrow = async () => {
    const sql = ` SELECT * FROM ${DB_PREFIX}tasks WHERE DATE(due_date) = CURDATE() + INTERVAL 1 DAY AND task_status NOT IN ('275', '276') `;
    return await query(sql);
};

export const getOverdueTasks = async () => {
    const sql = ` SELECT * FROM ${DB_PREFIX}tasks WHERE DATE(due_date) < CURDATE() AND task_status NOT IN ('275', '276') `;
    return await query(sql);
};
