export const inspectionError = (message, errors = {}) =>
  Object.assign(new Error(message), { status: 400, errors });

export function validateInspectionFilters (input = {}) {
  const errors = {};
  const date = String(input.production_date || '');
  const parsed = new Date(date + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  )
    errors.production_date = 'Select a valid production date';
  const result = { production_date: date };
  for (const key of ['shift_id', 'department_id']) {
    const id = Number(input[key]);
    if (
      !/^\d+$/.test(String(input[key])) ||
      !Number.isSafeInteger(id) ||
      id < 1
    )
      errors[key] = 'Select a valid option';
    result[key] = id;
  }
  if (Object.keys(errors).length)
    throw inspectionError('Select Date, Shift and Department', errors);
  return result;
}
