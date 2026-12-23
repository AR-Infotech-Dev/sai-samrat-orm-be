
import { env } from "#config/env.js";
import { sendEmail } from "#shared/utils/email.js";
import { renderTemplate } from "#shared/utils/templateMaker.js";
import { getAdminName, getCategoryName, } from "./task.model.js";

export const sendTaskEmail = async ({
    to,
    subject,
    templateName,
    templateData,
    company_id,
    attachments = [],
}) => {
    try {
        if (!to) return;
        const template = await renderTemplate(
            templateName,
            "email",
            {
                ...templateData,
                appName: env.appName,
                companyName: env.appName,
            }
        );
        return await sendEmail({
            to,
            subject,
            html: template,
            text: "",
            attachments,
            company_id,
        });
    } catch (error) {
        console.error("Task Email Error:", error);

        return {
            success: false,
            message: "Failed to send task email",
            error: error.message,
        };
    }
};

export const sendNewTaskEmail = async (data, assignedById = data.created_by) => {
    try {
        if (!data?.assignee) return;
        const assigneeDetails = await getAdminName(data.assignee);
        if (!assigneeDetails?.email) return;
        const assignedBy = await getAdminName(assignedById);
        const taskStatus = await getCategoryName(data.task_status);
        const taskPriority = await getCategoryName(data.task_priority);

        return await sendTaskEmail({
            to: assigneeDetails.email,
            subject: `New Task Assigned - ${data.task_no}`,
            templateName: "taskAssigned",
            templateData: {
                subject: "New Task Assigned",
                message: "A new task has been assigned to you. Please review the task details and complete it within the given deadline.",
                footerMessage: "Please review the task details and start working on the task.",
                name: assigneeDetails.name,
                task_no: data.task_no,
                title: data.title || "-",
                status: taskStatus?.name || data.task_status || "-",
                priority: taskPriority?.name || data.task_priority || "-",
                personLabel: "Assigned By",
                personName: assignedBy?.name || "-",
                startDate: data.start_date || "-",
                dueDate: data.due_date || "-",
                description: data.description || "",
            },
            company_id: 6 || data.company_id || null,
        });
    } catch (error) {
        console.error("New Task Email Error:", error);
    }
};

//TASK COMPLETED
export const sendTaskCompletedEmail = async (data, completedById) => {
    try {
        if (!data?.created_by) return;
        const creatorDetails = await getAdminName(data.created_by);
        if (!creatorDetails?.email) {
            console.error("Task Creator email not found.");
            return;
        }

        const completedBy = await getAdminName(completedById);
        const taskStatus = await getCategoryName(data.task_status);
        const taskPriority = await getCategoryName(data.task_priority);
        return await sendTaskEmail({
            to: creatorDetails.email,
            subject: `Task Completed - ${data.task_no}`,
            templateName: "taskAssigned",
            templateData: {
                subject: "Task Completed",
                message: "The task has been successfully completed. Please review the details below.",
                footerMessage: "The task has been successfully completed.",
                name: creatorDetails.name,
                task_no: data.task_no,
                title: data.title || "-",
                status: taskStatus?.name || "Completed",
                priority: taskPriority?.name || "-",
                personLabel: "Completed By",
                personName: completedBy?.name || "-",
                startDate: data.start_date || "-",
                dueDate: data.due_date || "-",
                description: data.description || "",
            },
            company_id: 6 || data.company_id || null,
        });

    } catch (error) {
        console.error("Task Completed Email Error:", error);
    }
};

//attachment added
export const sendTaskAttachmentEmail = async (data, uploadedById, attachmentName, attachmentPath) => {
    try {
        const taskDetails = data;
        if (!taskDetails?.created_by) return;
        const creatorDetails = await getAdminName(taskDetails.created_by);
        const assigneeDetails = taskDetails.assignee
            ? await getAdminName(taskDetails.assignee)
            : null;
        const uploadedBy = await getAdminName(uploadedById);
        const taskStatus = await getCategoryName(taskDetails.task_status);
        const taskPriority = await getCategoryName(taskDetails.task_priority);
        const recipients = [
            {
                id: Number(taskDetails.created_by),
                email: creatorDetails?.email,
                name: creatorDetails?.name,
            },
            {
                id: Number(taskDetails.assignee),
                email: assigneeDetails?.email,
                name: assigneeDetails?.name,
            },
        ];

        const uniqueRecipients = [
            ...new Map(recipients.filter((user) => user.email && user.id && user.id !== Number(uploadedById)).map((user) =>
                [user.id, user])).values(),
        ];
        if (!uniqueRecipients.length) return;

        for (const user of uniqueRecipients) {
            await sendTaskEmail({
                to: user.email,
                subject: `Task Attachment Added - ${taskDetails.task_no}`,
                templateName: "taskAssigned",
                templateData: {
                    subject: "Task Attachment Added",
                    message: "A new attachment has been added to this task.",
                    footerMessage: `Attachment added: ${attachmentName}`,
                    name: user.name,
                    task_no: taskDetails.task_no,
                    title: taskDetails.title || "-",
                    status: taskStatus?.name || "-",
                    priority: taskPriority?.name || "-",
                    personLabel: "Uploaded By",
                    personName: uploadedBy?.name || "-",
                    startDate: taskDetails.start_date || "-",
                    dueDate: taskDetails.due_date || "-",
                    description: taskDetails.description || "",
                },
                attachments: [
                    {
                        filename: attachmentName,
                        path: attachmentPath,
                    },
                ],
                company_id: 6 || taskDetails.company_id || null,
            });
        }
    } catch (error) {
        console.error("Task Attachment Email Error:", error);
    }
};

export const sendDueDateReminderEmail = async (data) => {
    try {
        if (!data?.assignee) return;
        const assigneeDetails = await getAdminName(data.assignee);
        if (!assigneeDetails?.email) return;
        const assignedBy = await getAdminName(data.created_by);
        const taskStatus = await getCategoryName(data.task_status);
        const taskPriority = await getCategoryName(data.task_priority);

        return await sendTaskEmail({
            to: assigneeDetails.email,
            subject: `Task Due Tomorrow - ${data.task_no}`,
            templateName: "taskAssigned",
            templateData: {
                subject: "Task Due Tomorrow",
                message: "This task is due tomorrow. Please complete it before the deadline.",
                footerMessage: "Reminder: Your task is due tomorrow.",
                name: assigneeDetails.name,
                task_no: data.task_no,
                title: data.title || "-",
                status: taskStatus?.name || "-",
                priority: taskPriority?.name || "-",
                personLabel: "Assigned By",
                personName: assignedBy?.name || "-",
                startDate: data.start_date || "-",
                dueDate: data.due_date || "-",
                description: data.description || "",
            },
            company_id: data.company_id || null,
        });

    } catch (error) {
        console.error("Due Date Reminder Email Error:", error);
    }
};


// OVERDUE EMAIL
export const sendOverdueEmail = async (data, skipEmails = []) => {
    try {
        if (!data?.created_by) return [];
        const creatorDetails = await getAdminName(data.created_by);
        const assigneeDetails = data.assignee
            ? await getAdminName(data.assignee)
            : null;
        const assignedBy = await getAdminName(data.created_by);
        const taskStatus = await getCategoryName(data.task_status);
        const taskPriority = await getCategoryName(data.task_priority);
        const recipients = [creatorDetails, assigneeDetails,];
        const uniqueRecipients = [...new Map(recipients.filter((user) => user?.email).map((user) => [user.email, user])).values(),];
        const filteredRecipients = uniqueRecipients.filter((user) => !skipEmails.includes(user.email));
        const results = [];

        for (const user of filteredRecipients) {
            const result = await sendTaskEmail({
                to: user.email,
                subject: `Task Overdue - ${data.task_no}`,
                templateName: "taskAssigned",
                templateData: {
                    subject: "Task Overdue",
                    message: "This task is overdue and is still not completed.",
                    footerMessage: "Please complete this task as soon as possible.",
                    name: user.name,
                    task_no: data.task_no,
                    title: data.title || "-",
                    status: taskStatus?.name || "-",
                    priority: taskPriority?.name || "-",
                    personLabel: "Assigned By",
                    personName: assignedBy?.name || "-",
                    startDate: data.start_date || "-",
                    dueDate: data.due_date || "-",
                    description: data.description || "",
                },
                company_id: data.company_id || null,
            });
            results.push({
                email: user.email,
                result,
            });
        }
        return results;
    } catch (error) {
        console.error("Overdue Email Error:", error);
        return [];
    }
};
