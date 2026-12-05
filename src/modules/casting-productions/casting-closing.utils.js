import { readingError, parseReadingJson } from "./casting-readings.utils.js";
import { isSuperAdminRole } from "#shared/utils/role.utils.js";

export const closingPermissions = (user) => ({
  can_close:
    isSuperAdminRole(user) ||
    String(user?.role_slug || "").toLowerCase() === "production_manager",
  can_decide:
    isSuperAdminRole(user) ||
    String(user?.role_slug || "").toLowerCase() === "qc_inspector",
});

export function validateClosing(input = {}) {
  const errors = {};
  const data = {};
  for (const key of [
    "produced_quantity",
    "scrap_quantity",
    "dross_weight",
    "alloy_remaining",
  ]) {
    const value = input[key];
    if (key === "alloy_remaining" && (value == null || value === "")) {
      data[key] = null;
      continue;
    }
    if (
      (typeof value !== "number" && typeof value !== "string") ||
      !/^\d{1,12}(?:\.\d{1,3})?$/.test(String(value).trim()) ||
      !Number.isFinite(Number(value)) ||
      Number(value) < 0
    ) {
      errors[key] = "Enter a non-negative number, up to 3 decimal places";
    } else data[key] = Number(value);
  }
  if (data.scrap_quantity > data.produced_quantity)
    errors.scrap_quantity = "Scrap cannot exceed total grids produced";
  if (input.remarks != null && typeof input.remarks !== "string")
    errors.remarks = "Enter valid remarks";
  data.remarks = typeof input.remarks === "string" ? input.remarks.trim() : "";
  if (data.remarks.length > 2000) errors.remarks = "Maximum 2000 characters";
  if (Object.keys(errors).length)
    throw readingError("Please check closing values", 400, errors);
  return data;
}

export function validateDecision(input = {}) {
  if (!["approved", "rejected"].includes(input.decision))
    throw readingError("Select a valid QC decision", 400, {
      decision: "Required",
    });
  const remarks = typeof input.remarks === "string" ? input.remarks.trim() : "";
  if (remarks.length > 2000 || (input.decision === "rejected" && !remarks))
    throw readingError("Please check decision remarks", 400, {
      remarks: remarks
        ? "Maximum 2000 characters"
        : "Rejection reason is required",
    });
  return { decision: input.decision, remarks };
}

export function summarizeChecks(checks, savedStandards) {
  const standards = parseReadingJson(savedStandards);
  if (!Array.isArray(standards))
    throw readingError("Invalid saved standards", 409);
  const qcStandards = standards.filter((p) => p.check_type === "qc");
  const required = qcStandards.filter((p) => p.is_required !== false);
  const summary = {
    production: { count: 0, deviations: 0 },
    qc: { count: 0, deviations: 0 },
    qc_failed: false,
    qc_complete: false,
  };
  let incomplete = false;
  for (const check of checks) {
    if (!summary[check.check_type]) continue;
    summary[check.check_type].count++;
    summary[check.check_type].deviations += Number(check.deviations) || 0;
    if (check.check_type !== "qc") continue;
    const readings = parseReadingJson(check.readings);
    if (!Array.isArray(readings))
      throw readingError("Invalid QC readings", 409);
    if (
      check.result === "deviation" ||
      Number(check.deviations) > 0 ||
      readings.some((r) => ["low", "high", "deviation"].includes(r.result))
    )
      summary.qc_failed = true;
    if (
      !readings.length ||
      readings.some(
        (r) =>
          r.actual_value != null &&
          !["within_limits", "low", "high", "deviation"].includes(r.result),
      ) ||
      required.some(
        (p) =>
          !readings.some(
            (r) =>
              String(r.parameter_id) === String(p.parameter_id) &&
              r.actual_value != null &&
              r.actual_value !== "" &&
              r.result === "within_limits",
          ),
      )
    )
      incomplete = true;
  }
  summary.qc_complete =
    qcStandards.length > 0 && summary.qc.count > 0 && !incomplete;
  summary.can_approve = summary.qc_complete && !summary.qc_failed;
  return summary;
}
