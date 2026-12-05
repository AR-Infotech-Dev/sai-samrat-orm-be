export const emptyPartParameter = () => ({
  parameter_id: "",
  check_type: "production",
  input_type: "",
  parameter_name: "",
  unit: "",
  min_value: "",
  max_value: "",
  expected_result: "ok",
  is_required: true,
});

export function parsePartParameters(value) {
  if (value == null || value === "") return [];
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}

// No API calls: resolve metadata from the Parameter Master records supplied by the caller.
export function validatePartParameters(source, definitions = null) {
  const errors = {},
    value = [],
    seen = new Set();
  if (!Array.isArray(source) || source.length > 100)
    return {
      value,
      errors: {
        process_parameters: "Provide an array of up to 100 parameter checks",
      },
    };
  const catalog =
    definitions &&
    new Map(
      definitions.map((parameter) => [
        String(parameter.parameter_id),
        parameter,
      ]),
    );
  const numeric = (input) =>
    input == null || String(input).trim() === ""
      ? null
      : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(input).trim()) &&
          Number.isFinite(Number(input))
        ? String(input).trim()
        : undefined;
  source.forEach((entry, index) => {
    const row =
      entry && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
    const path = `process_parameters.${index}.`;
    const id = Number(row.parameter_id);
    if (!Number.isSafeInteger(id) || id < 1)
      errors[path + "parameter_id"] = "Select a parameter";
    const parameter = catalog ? catalog.get(String(row.parameter_id)) : row;
    if (catalog && (!parameter || parameter.status === "delete"))
      errors[path + "parameter_id"] =
        "Parameter no longer exists; choose another";
    const type = parameter?.input_type;
    if (!["number", "ok_not_ok"].includes(type))
      errors[path + "parameter_id"] = "Select a valid parameter";
    if (!["production", "qc"].includes(row.check_type))
      errors[path + "check_type"] = "Select Production or QC";
    const key = `${id}:${row.check_type}`;
    if (seen.has(key))
      errors[path + "parameter_id"] =
        "This parameter is already assigned to this check type";
    seen.add(key);
    if (typeof row.is_required !== "boolean")
      errors[path + "is_required"] = "Required must be true or false";
    let min = null,
      max = null,
      expected = null;
    if (type === "number") {
      min = numeric(row.min_value);
      max = numeric(row.max_value);
      if (min === undefined)
        errors[path + "min_value"] = "Enter a valid minimum";
      if (max === undefined)
        errors[path + "max_value"] = "Enter a valid maximum";
      if (min === null && max === null)
        errors[path + "min_value"] = "Enter at least one limit";
      if (min != null && max != null && Number(min) > Number(max))
        errors[path + "max_value"] =
          "Maximum must be greater than or equal to minimum";
    } else if (type === "ok_not_ok") {
      expected = row.expected_result;
      if (!["ok", "not_ok"].includes(expected))
        errors[path + "expected_result"] = "Select OK or Not OK";
    }
    value.push({
      parameter_id: id,
      parameter_name: String(parameter?.parameter_name || ""),
      input_type: type,
      unit: String(parameter?.unit || ""),
      check_type: row.check_type,
      min_value: min,
      max_value: max,
      expected_result: expected,
      is_required: row.is_required,
    });
  });
  return { value, errors };
}
