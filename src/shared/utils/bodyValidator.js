import { parseClockTime } from "./time.js";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmpty = (value) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "");

export const validateBody = (body = {}, fieldRules = {}, options = {}) => {
  const sqlFields = Object.entries(fieldRules)
    .filter(([, rule]) => rule.sql)
    .map(([name, rule]) => ({
      args: "",
      options: [],
      nullable: false,
      hasDefault: false,
      ...rule.sql,
      name,
      label: rule.label || name,
      required: Boolean(rule.required),
      writable: true,
    }));
  if (sqlFields.length) {
    const { data, errors } = parseSqlFields(body, sqlFields, options);
    const field = Object.keys(errors)[0];
    return {
      isValid: !field,
      data: field ? {} : data,
      ...(field ? { field, message: errors[field], errors } : {}),
    };
  }
  const data = {};

  for (const [key, rule] of Object.entries(fieldRules)) {
    const { label = key, required = false, type = "string" } = rule;

    const value = body[key];

    if (required && isEmpty(value)) {
      return {
        isValid: false,
        message: `${label} is required`,
        field: key,
        data: {},
      };
    }

    if (value === undefined) {
      continue;
    }

    if (!isEmpty(value)) {
      if (type === "email" && !EMAIL_REGEX.test(String(value).trim())) {
        return {
          isValid: false,
          message: `${label} must be a valid email`,
          field: key,
          data: {},
        };
      }

      if (type === "date" && Number.isNaN(Date.parse(value))) {
        return {
          isValid: false,
          message: `${label} must be a valid date`,
          field: key,
          data: {},
        };
      }

      if (type === "number" && Number.isNaN(Number(value))) {
        return {
          isValid: false,
          message: `${label} must be a valid number`,
          field: key,
          data: {},
        };
      }
    }

    data[key] = body[key];
  }

  return {
    isValid: true,
    data,
  };
};

// SQL-derived, pure validation shared in shape by FE and BE. No API/database calls.
function parseSqlFields(source = {}, fields = [], { update = false } = {}) {
  const data = {},
    errors = {};
  for (const f of fields) {
    if (!f.writable || (update && f.primary)) continue;
    let value = source[f.name];
    if (value === undefined || value === null || value === "") {
      if (f.required) errors[f.name] = `${f.label} is required`;
      else if (value === undefined && f.hasDefault) continue;
      else if (f.nullable) data[f.name] = null;
      else if (f.default !== undefined && f.default !== null)
        data[f.name] = f.default;
      else if (!f.hasDefault) data[f.name] = "";
      continue;
    }
    if (f.type === "json") {
      try {
        value = typeof value === "string" ? JSON.parse(value) : value;
        JSON.stringify(value);
      } catch {
        errors[f.name] = `${f.label} must contain valid JSON`;
        continue;
      }
    } else {
      if (!["string", "number", "boolean"].includes(typeof value)) {
        errors[f.name] = `${f.label} must be a scalar value`;
        continue;
      }
      value = String(value);
      if (f.inputType === "clockTime") {
        const clock = parseClockTime(value);
        if (!clock) {
          errors[f.name] = f.label + " must be a valid 12-hour or 24-hour time";
          continue;
        }
        value = clock.value;
      }
      if (f.options.length && !f.options.includes(value))
        errors[f.name] = `Select a valid ${f.label}`;
      if (f.inputType === "number") {
        const integer = /int|bool/.test(f.type);
        const pattern = integer
          ? /^[+-]?\d+$/
          : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
        if (!pattern.test(value) || !Number.isFinite(Number(value)))
          errors[f.name] =
            `${f.label} must be a valid ${integer ? "integer" : "number"}`;
        else if (f.unsigned && Number(value) < 0)
          errors[f.name] = `${f.label} cannot be negative`;
        else if (/decimal|numeric/.test(f.type)) {
          const [precision, scale = 0] = f.args.split(",").map(Number);
          const [whole, fraction = ""] = value.replace(/^[+-]/, "").split(".");
          if (
            whole.replace(/^0+/, "").length > precision - scale ||
            fraction.length > scale
          )
            errors[f.name] = `${f.label} exceeds DECIMAL(${f.args})`;
        } else if (integer) {
          const bits = /tinyint|bool/.test(f.type)
            ? 8
            : /smallint/.test(f.type)
              ? 16
              : /mediumint/.test(f.type)
                ? 24
                : /bigint/.test(f.type)
                  ? 64
                  : 32;
          const n = BigInt(value),
            lo = f.unsigned ? 0n : -(1n << BigInt(bits - 1)),
            hi = (1n << BigInt(f.unsigned ? bits : bits - 1)) - 1n;
          if (n < lo || n > hi)
            errors[f.name] = `${f.label} is outside its SQL integer range`;
        }
        // Keep numeric strings: BIGINT/DECIMAL must not lose precision in JavaScript.
      }
      if (/^(var)?char$/.test(f.type) && [...value].length > Number(f.args))
        errors[f.name] = `${f.label} allows at most ${f.args} characters`;
      if (["date", "datetime-local"].includes(f.inputType)) {
        const datePart = value.slice(0, 10);
        const date = new Date(`${datePart}T00:00:00Z`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(datePart) ||
          Number.isNaN(date.getTime()) ||
          date.toISOString().slice(0, 10) !== datePart
        )
          errors[f.name] = `${f.label} must be a valid date`;
        if (f.inputType === "date" && value.length !== 10)
          errors[f.name] = `${f.label} must be a valid date`;
        if (f.inputType === "datetime-local") {
          if (
            !/^\d{4}-\d{2}-\d{2}[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(
              value,
            )
          )
            errors[f.name] = `${f.label} must be a valid date and time`;
          value = value.replace("T", " ");
          if (value.length === 16) value += ":00";
        }
      }
      if (
        f.inputType === "time" &&
        !/^-?\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(value)
      )
        errors[f.name] = `${f.label} must be a valid time`;
    }
    data[f.name] = value;
  }
  return { data, errors };
}
