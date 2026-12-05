import { successResponse, failureResponse } from "#shared/utils/apiResponse.js";
import * as service from "./casting-closing.service.js";
import { validateClosing, validateDecision } from "./casting-closing.utils.js";

const handle = (operation) => async (req, res) => {
  try {
    const data = await operation(req);
    return successResponse(res, {
      code: 1002,
      httpStatus: 200,
      data: { data },
    });
  } catch (error) {
    const missing = error.code === "ER_NO_SUCH_TABLE";
    return failureResponse(res, {
      code: 2001,
      httpStatus: missing
        ? 409
        : error.code === "ER_DUP_ENTRY"
          ? 409
          : error.status || 500,
      message: missing
        ? "Apply the manufacturing batch closing migration first"
        : error.code === "ER_DUP_ENTRY"
          ? "This batch action has already been recorded"
          : error.message,
      data: { errors: error.errors || {} },
    });
  }
};
export const context = handle((req) =>
  service.getClosingContext(req.params.id, req.user),
);
export const close = handle((req) =>
  service.closeBatch(req.params.id, req.user, validateClosing(req.body)),
);
export const decide = handle((req) =>
  service.decideBatch(req.params.id, req.user, validateDecision(req.body)),
);
