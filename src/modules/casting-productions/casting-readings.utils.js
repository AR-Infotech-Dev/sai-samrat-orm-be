export const READING_ROLE_TYPES = Object.freeze({
  production_manager: ['production'],
  qc_inspector: ['qc']
});

export function allowedReadingTypes (user = {}) {
  return [
    ...(READING_ROLE_TYPES[String(user.role_slug || '').toLowerCase()] || [])
  ];
}

export function readingError (message, status = 400, errors = {}) {
  return Object.assign(new Error(message), { status, errors });
}

export function parseReadingJson (value, fallback = []) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      throw readingError('Invalid saved parameter standards', 409);
    }
  }
  return value;
}

export function validateReading (input, standards, allowedTypes) {
  const errors = {};
  if (!allowedTypes.includes(input.check_type))
    throw readingError('Your role cannot add this reading type', 403);
  const configured = standards.filter(
    parameter => parameter.check_type === input.check_type
  );
  if (!configured.length)
    throw readingError(
      'No parameters are configured for this reading type in the batch standards',
      409
    );
  const rawTime = String(input.reading_at || '').replace('T', ' ');
  const readingAt = rawTime.length === 16 ? rawTime + ':00' : rawTime;
  const date = new Date(readingAt.replace(' ', 'T') + 'Z');
  if (
    !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(readingAt) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 19).replace('T', ' ') !== readingAt
  ) {
    errors.reading_at = 'Enter a valid reading date and time';
  }
  if (typeof input.remarks !== 'undefined' && typeof input.remarks !== 'string')
    errors.remarks = 'Enter valid remarks';
  const remarks = typeof input.remarks === 'string' ? input.remarks.trim() : '';
  if (remarks.length > 2000)
    errors.remarks = 'Remarks must be 2000 characters or fewer';
  const supplied = Array.isArray(input.values) ? input.values : [];
  if (!Array.isArray(input.values)) errors.values = 'Enter reading values';
  const acceptedIds = new Set(
    configured.map(parameter => String(parameter.parameter_id))
  );
  const values = new Map();
  for (const row of supplied) {
    const id = String(row?.parameter_id);
    if (!acceptedIds.has(id) || values.has(id))
      errors.values = 'Unknown or duplicate parameter in this reading';
    values.set(id, row?.value);
  }
  let entered = 0;
  let deviations = 0;
  const readings = configured.map(parameter => {
    const raw = values.get(String(parameter.parameter_id));
    let actual = null;
    let result = 'not_recorded';
    const blank = raw == null || (typeof raw === 'string' && !raw.trim());
    const key = `values.${parameter.parameter_id}`;
    if (blank) {
      if (parameter.is_required !== false) errors[key] = 'Required';
    } else if (parameter.input_type === 'number') {
      if (
        (typeof raw !== 'string' && typeof raw !== 'number') ||
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(raw).trim()) ||
        !Number.isFinite(Number(raw))
      ) {
        errors[key] = 'Enter a valid number';
      } else {
        actual = Number(raw);
        entered++;
        result =
          parameter.min_value != null && actual < Number(parameter.min_value)
            ? 'low'
            : parameter.max_value != null &&
              actual > Number(parameter.max_value)
            ? 'high'
            : 'within_limits';
      }
    } else if (parameter.input_type === 'ok_not_ok') {
      if (!['ok', 'not_ok'].includes(raw)) errors[key] = 'Select OK or Not OK';
      else {
        actual = raw;
        entered++;
        result =
          raw === parameter.expected_result ? 'within_limits' : 'deviation';
      }
    } else {
      throw readingError(
        'Unsupported parameter configuration in the batch standards',
        409
      );
    }
    if (['low', 'high', 'deviation'].includes(result)) deviations++;
    return { ...parameter, actual_value: actual, result };
  });
  if (!entered && !Object.keys(errors).length)
    errors.values = 'Enter at least one reading';
  if (Object.keys(errors).length)
    throw readingError('Please check the reading values', 400, errors);
  return {
    reading_at: readingAt,
    check_type: input.check_type,
    remarks,
    readings,
    deviations,
    result: deviations ? 'deviation' : 'within_limits'
  };
}
