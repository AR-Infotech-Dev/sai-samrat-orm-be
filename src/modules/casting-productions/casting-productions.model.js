import { getCastingBatchNumberStem } from "./casting-batch-number.utils.js";
import * as CommonModel from "#shared/models/common.model.js";
import {
  getUserCompanyId,
  isSuperAdminRole,
} from "#shared/utils/role.utils.js";

export const getPartParameterStandards = async (partId) => {
  const [part] = await CommonModel.getMasterDetails(
    "manufacturing_parts",
    "*",
    { part_id: partId },
  );
  if (!part || part.status !== "active") {
    return { isValid: false, message: "Select an active manufacturing Part" };
  }
  try {
    const raw = part.process_parameters;
    const standards =
      raw == null || raw === ""
        ? []
        : typeof raw === "string"
          ? JSON.parse(raw)
          : raw;
    if (
      !Array.isArray(standards) ||
      standards.some(
        (parameter) =>
          !parameter ||
          typeof parameter !== "object" ||
          Array.isArray(parameter),
      )
    ) {
      return {
        isValid: false,
        message: "Please check the selected Part's parameter configuration",
      };
    }
    return { isValid: true, value: JSON.stringify(standards) };
  } catch {
    return {
      isValid: false,
      message: "Please check the selected Part's parameter configuration",
    };
  }
};

export const getDepartmentID = async (casting_type) => {
  const where = [];
  try {
    where["department_name"] =
      casting_type == "grid" ? "Grid Casting" : "Grid Casting";
    const raw = await CommonModel.getMasterDetails("departments", "*", where);
    if (
      !raw.length ||
      !raw[0]?.department_name?.includes(where?.department_name ?? "")
    ) {
      return {
        isValid: false,
        message: `Department is not found for ${where["department_name"]} `,
      };
    }
    return { isValid: true, value: raw[0] };
  } catch (error) {
    console.log("error : ", error);
    return {
      isValid: false,
      message: `Department is not found for ${where["department_name"]} `,
    };
  }
};

export const generateCastingBatchNumber = async ({
  casting_type,
  production_date,
}) => {
  const stem = getCastingBatchNumberStem(casting_type, production_date);
  const [last] = await CommonModel.GetMasterListDetails({
    table: "manufacturing_batches",
    select:
      "MAX(CAST(SUBSTRING_INDEX(t.batch_number, '-', -1) AS UNSIGNED)) AS last_number",
    where: ["t.batch_number LIKE ?"],
    values: [stem + "%"],
  });
  const sequence = Number(last?.last_number ?? 0) + 1;
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Batch sequence is outside the supported range");
  }
  return stem + String(sequence).padStart(3, "0");
};

export const createCastingProductionBatch = async (data) => {
  // The unique batch_number index is the final guard across concurrent requests.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const batchNumber = await generateCastingBatchNumber(data);
    try {
      const result = await CommonModel.saveMasterDetails({
        table: "manufacturing_batches",
        data: { ...data, batch_number: batchNumber },
      });
      return { ...result, batch_number: batchNumber };
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY" || attempt === 4) throw error;
      const duplicates = await CommonModel.getMasterDetails(
        "manufacturing_batches",
        "batch_id",
        { batch_number: batchNumber },
      );
      if (!duplicates.length) throw error;
    }
  }
};
