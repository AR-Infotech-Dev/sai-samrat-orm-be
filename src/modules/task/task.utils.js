import { DB_PREFIX } from "#config/database.js";
import { env } from "#config/env.js";
import * as CommonModel from "#shared/models/common.model.js";
import { getIO } from "#socket/index.js";
import { sendEmail } from "#shared/utils/email.js";
import { renderTemplate } from "#shared/utils/templateMaker.js";
import { canViewAllByRole, isAdminRole, isSuperAdminRole } from "#shared/utils/role.utils.js";
import { getTaskNotificationDetails } from "./task.model.js";

export const isSuperAdmin = (user = {}) => isSuperAdminRole(user);

export const isAdmin = (user = {}) => isAdminRole(user);

export const canViewAllTasks = (user = {}) => canViewAllByRole(user);

export const getAssigneeHistoryExistsSql = (userId, condition) =>
  `EXISTS (SELECT 1 FROM ${DB_PREFIX}tasks_history h WHERE h.task_id = t.task_id AND h.field_name = 'assignee' AND h.action_type = 'reassigned' AND (${condition}))`;

export const getTaskVisibilitySelect = (userId = null) => {
  const safeUserId = Number(userId || 0);
  if (!safeUserId) return "";

  const delegatedExists = getAssigneeHistoryExistsSql(safeUserId, `h.new_value = ${safeUserId}`);
  const reassignedExists = getAssigneeHistoryExistsSql(safeUserId, `(h.old_value = ${safeUserId} OR h.changed_by = ${safeUserId})`);

  return `,
    CASE
      WHEN ${delegatedExists} THEN 'delegated'
      WHEN ${reassignedExists} THEN 'reassigned'
      ELSE ''
    END AS delegation_flag,
    CASE WHEN ${delegatedExists} THEN 'Y' ELSE 'N' END AS is_delegated,
    CASE WHEN ${reassignedExists} THEN 'Y' ELSE 'N' END AS is_reassigned,
    CASE
      WHEN t.created_by = ${safeUserId} THEN 'created'
      WHEN t.assignee = ${safeUserId} THEN 'assigned'
      WHEN ${delegatedExists} THEN 'delegated'
      WHEN ${reassignedExists} THEN 'reassigned'
      ELSE 'company'
    END AS visibility_reason
  `;
};

const parseDateOnly = (value = null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
};

const isCustomerAmcActive = (customer = {}) => {
  if (String(customer?.is_amc || "").toLowerCase() !== "yes") return false;

  const endDate = parseDateOnly(customer?.amc_end_date);
  if (!endDate) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return endDate >= today;
};

export const normalizeTaskAddOns = (value = []) => {
  if (typeof value === "string") {
    try {
      return normalizeTaskAddOns(JSON.parse(value));
    } catch {
      return value.split(",").map((item) => item.trim()).filter(Boolean);
    }
  }

  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (typeof item === "object" && item !== null) {
        return String(item.name || item.add_on_name || item.label || item.value || "").trim();
      }

      return String(item || "").trim();
    })
    .filter(Boolean);
};

export const prepareTaskBody = (source = {}) => ({
  ...source,
  ...(Object.prototype.hasOwnProperty.call(source, "product_add_ons")
    ? { product_add_ons: JSON.stringify(normalizeTaskAddOns(source.product_add_ons)) }
    : {}),
});

export const emitNotification = (userId = null, data = {}) => {
  try {
    if (!userId) return;
    const io = getIO();
    io.to(`user_${userId}`).emit("new_notification", data);
  } catch (error) {
    console.error("Socket Error :", error.message);
  }
};

export const sendEmailToClient = async (taskId, subject = "", message = "", redirectUrl = "", is) => {
  if (!taskId) {
    return { success: false, message: "Task ID is required" };
  }

  const details = await getTaskNotificationDetails(taskId);
  if (!details) {
    return { success: false, message: "Task details not found" };
  }
  const company = await CommonModel.getMasterDetails(
    "company_master",
    "google_review_enabled, google_review_link",
    {
      company_id: details.company_id,
    }
  );

  const googleReviewEnabled =
    company.length > 0 &&
    company[0].google_review_enabled === "y" &&
    !!company[0].google_review_link?.trim();

  const googleReviewUrl =
    company.length > 0
      ? company[0].google_review_link || ""
      : "";

  if (!details.email || details.email.trim() === "") {
    return { success: false, message: "Client email not found" };
  }
  const html = await renderTemplate("taskNotification", "email", {
    clientName: details.clientName || "User",
    taskNo: details.task_no || "-",
    subject: subject || "Task Notification",
    createdDate: details.created_date || "-",
    dueDate: details.due_date || "-",
    assignedTo: details.assignedTo || "-",
    message: message || "Your task has been updated successfully.",
    // category: details.query_type || "-",
    contact_person: details.contact_person || "-",
    contact_no: details.contact_no || "-",
    status: details.task_status || "-",
    priority: details.task_priority || "-",
    description: details.description || "-",
    appName: env?.appName || "Support System",
    redirectUrl,
    redirectUrlText: "Feedback",

    googleReviewEnabled,
    googleReviewUrl,
  });

  const result = await sendEmail({
    to: details.email,
    subject: subject || "Task Notification",
    html,
    text: "",
    company_id: details.company_id || null,
  });
  return result?.success
    ? { success: true }
    : { success: false, message: result?.error || "Email sending failed" };
};
