import { successResponse, failureResponse } from '#shared/utils/apiResponse.js';
import {
  findInspectionBatches,
  getInspectionOptions
} from './inspection.model.js';
const fail = (res, error) =>
  failureResponse(res, {
    code: 2001,
    httpStatus: error.status || 500,
    message: error.message,
    data: { errors: error.errors || {} }
  });
export async function listBatches (req, res) {
  try {
    const data = await findInspectionBatches(req.body, req.user);
    return successResponse(res, {
      code: 1004,
      httpStatus: 200,
      data: { data }
    });
  } catch (error) {
    return fail(res, error);
  }
}
export async function listOptions (req, res) {
  try {
    const data = await getInspectionOptions(req.body, req.user);
    return successResponse(res, {
      code: 1004,
      httpStatus: 200,
      data: { data }
    });
  } catch (error) {
    return fail(res, error);
  }
}
