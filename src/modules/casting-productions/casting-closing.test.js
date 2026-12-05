import test from "node:test";
import assert from "node:assert/strict";
import {
  validateClosing,
  validateDecision,
  summarizeChecks,
  closingPermissions,
} from "./casting-closing.utils.js";

const valid = {
  produced_quantity: "1000",
  scrap_quantity: "10",
  dross_weight: "0",
  alloy_remaining: "",
};
test("closing accepts explicit zero dross and optional alloy", () => {
  assert.equal(validateClosing(valid).dross_weight, 0);
  assert.equal(validateClosing(valid).alloy_remaining, null);
});
for (const value of ["", null, -1, "abc", "1e3", "0.0001", Infinity, true]) {
  test(`reject invalid dross ${String(value)}`, () =>
    assert.throws(
      () => validateClosing({ ...valid, dross_weight: value }),
      (e) => Boolean(e.errors.dross_weight),
    ));
}
test("scrap cannot exceed production", () =>
  assert.throws(() => validateClosing({ ...valid, scrap_quantity: "1001" })));
test("rejection requires reason", () =>
  assert.throws(() =>
    validateDecision({ decision: "rejected", remarks: "  " }),
  ));
test("approval and rejection payloads", () => {
  assert.equal(validateDecision({ decision: "approved" }).decision, "approved");
  assert.equal(
    validateDecision({ decision: "rejected", remarks: " failed roll test " })
      .remarks,
    "failed roll test",
  );
});
const standards = [{ parameter_id: 1, check_type: "qc", is_required: true }];
const pass = {
  check_type: "qc",
  deviations: 0,
  result: "within_limits",
  readings: [{ parameter_id: 1, actual_value: 2.6, result: "within_limits" }],
};
test("no checks or no configured QC blocks approval", () => {
  assert.equal(summarizeChecks([], standards).can_approve, false);
  assert.equal(summarizeChecks([pass], []).can_approve, false);
});
test("passing configured readings enable approval", () =>
  assert.equal(summarizeChecks([pass], standards).can_approve, true));
test("any historical QC failure blocks approval despite later pass", () => {
  const fail = { ...pass, deviations: 1, result: "deviation" };
  assert.equal(summarizeChecks([fail, pass], standards).can_approve, false);
});
test("missing parameter blocks approval", () =>
  assert.equal(
    summarizeChecks([{ ...pass, readings: [] }], standards).can_approve,
    false,
  ));
test("production deviations counted separately from QC", () => {
  const summary = summarizeChecks(
    [pass, { check_type: "production", deviations: 2 }],
    standards,
  );
  assert.equal(summary.production.deviations, 2);
  assert.equal(summary.can_approve, true);
});
test("role restrictions", () => {
  assert.equal(
    closingPermissions({ role_slug: "production_manager" }).can_decide,
    false,
  );
  assert.equal(
    closingPermissions({ role_slug: "qc_inspector" }).can_close,
    false,
  );
  assert.equal(closingPermissions({ role_slug: "employee" }).can_decide, false);
});
