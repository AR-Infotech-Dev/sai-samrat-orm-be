export const MODULE_TABLE = "tasks";

export const TASK_STATUS_TODO = "273";
export const TASK_STATUS_INPROGRESS = "274";
export const TASK_STATUS_DONE = "275";
export const TASK_STATUS_CLOSED = "276";

export const TASK_SEARCH_COLUMNS = [
  "t.task_no",
  "t.title",
  "t.reason",
  "t.description",
  "cat.categoryName",
  "ca.categoryName",
  "ct.categoryName",
  // "a.name",
  // "cs.name",
  // "ad.name",
  // "am.name",
];
export const DEFAULT_TASK_PREFIX = "TASK";
export const DEFAULT_TASK_PADDING = 4;
export const ALLOWED_RESET_PREFERENCES = ["none", "daily", "monthly", "yearly"];
