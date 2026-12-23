
import cron from "node-cron";
import { DB_PREFIX, query } from "#config/database.js";
import { getTasksDueTomorrow, getOverdueTasks, getAdminName, } from "./task.model.js";
import { sendDueDateReminderEmail, sendOverdueEmail, } from "./task.email.js";

const isTaskEmailAlreadySent = async (taskId, email, emailType, dueDate) => {
    const sql = `
        SELECT email_log_id
        FROM ${DB_PREFIX}task_email_logs
        WHERE task_id = ?
          AND recipient_email = ?
          AND email_type = ?
          AND due_date = ?
          AND status = 'sent'
        LIMIT 1
    `;
    const rows = await query(sql, [taskId, email, emailType, dueDate]);
    return rows.length > 0;
};

const saveTaskEmailLog = async (taskId, email, emailType, dueDate, status) => {
    const sql = `
        INSERT INTO ${DB_PREFIX}task_email_logs
        (task_id, recipient_email, email_type, due_date, status)
        VALUES (?, ?, ?, ?, ?)
    `;

    await query(sql, [taskId, email, emailType, dueDate, status]);
};

export const startTaskCron = () => {
    cron.schedule("0 11 * * *", async () => {
        try {
            const dueTasks = await getTasksDueTomorrow();
            for (const task of dueTasks) {
                try {
                    if (!task.assignee || !task.due_date) continue;
                    const assignee = await getAdminName(task.assignee);
                    if (!assignee?.email) continue;
                    const alreadySent = await isTaskEmailAlreadySent(
                        task.task_id,
                        assignee.email,
                        "due_date_reminder",
                        task.due_date
                    );

                    if (alreadySent) continue;
                    const result = await sendDueDateReminderEmail(task);
                    await saveTaskEmailLog(
                        task.task_id,
                        assignee.email,
                        "due_date_reminder",
                        task.due_date,
                        result?.success ? "sent" : "failed"
                    );

                } catch (error) {
                    console.error("Due Reminder Error:", error);
                }
            }

            const overdueTasks = await getOverdueTasks();
            for (const task of overdueTasks) {
                try {
                    if (!task.due_date) continue;
                    const creator = await getAdminName(task.created_by);
                    const assignee = task.assignee ? await getAdminName(task.assignee) : null;
                    const recipients = [creator, assignee,];
                    const uniqueRecipients = [...new Map(recipients.filter((user) => user?.email).map((user) => [user.email, user])).values(),];
                    const skipEmails = [];
                    for (const user of uniqueRecipients) {
                        const alreadySent = await isTaskEmailAlreadySent(
                            task.task_id,
                            user.email,
                            "overdue",
                            task.due_date
                        );
                        if (alreadySent) {
                            skipEmails.push(user.email);
                        }
                    }

                    if (skipEmails.length === uniqueRecipients.length) continue;
                    const results = await sendOverdueEmail(task, skipEmails);
                    for (const item of results) {
                        await saveTaskEmailLog(
                            task.task_id,
                            item.email,
                            "overdue",
                            task.due_date,
                            item.result?.success ? "sent" : "failed"
                        );
                    }
                } catch (error) {
                    console.error("Overdue Email Error:", error);
                }
            }
        } catch (error) {
            console.error("Task Cron Error:", error);
        }
    }, {
        timezone: "Asia/Kolkata",
    });
};
