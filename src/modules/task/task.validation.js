export const taskValidationRules = {
  task_id: { label: "Task ID", type: "number" },
  title: { label: "Task Title", required: true, max: 255 },
  assignee: { label: "Assignee", type: "number" },
  task_priority: { label: "Task Priority", type: "number" },
  task_status: { label: "Task Status", type: "number" },
  due_date: { label: "Due Date", type: "date" },
  description: { label: "Description" },
  initial_comment: { label: "Initial Comment", max: 5000 },
  created_by: { label: "Created By", type: "number" },
  modified_by: { label: "Modified By", type: "number" },
};
