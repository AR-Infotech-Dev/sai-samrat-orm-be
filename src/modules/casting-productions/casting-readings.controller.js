import { successResponse, failureResponse } from "#shared/utils/apiResponse.js";
import {
  getAccessibleReadingBatch,
  getBatchReadingContext,
  saveBatchReading,
} from "./casting-readings.model.js";

const fail = (res, error) =>
  failureResponse(res, {
    code: error.status === 403 ? 2007 : 2001,
    httpStatus: error.code === "ER_NO_SUCH_TABLE" ? 409 : error.status || 500,
    message:
      error.code === "ER_NO_SUCH_TABLE"
        ? "Apply the manufacturing readings migration before using batch readings"
        : error.message,
    data: { errors: error.errors || {} },
  });

export async function getReadings(req, res) {
  try {
    const batch = await getAccessibleReadingBatch(req.params.id, req.user);
    const data = await getBatchReadingContext(batch, req.user, req.query.page);
    return successResponse(res, {
      code: 1004,
      httpStatus: 200,
      data: { data },
    });
  } catch (error) {
    return fail(res, error);
  }
}

export async function addReading(req, res) {
  try {
    const batch = await getAccessibleReadingBatch(req.params.id, req.user);
    // console.log("Batch retrieved:", batch);
    const data = await saveBatchReading(batch, req.user, req.body);
    return successResponse(res, {
      code: 1001,
      httpStatus: 201,
      data: { data },
      message: "Reading saved successfully",
    });
  } catch (error) {
    console.error("Error in addReading:", error);
    return fail(res, error);
  }
}
