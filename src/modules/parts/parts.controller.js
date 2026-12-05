import { validatePartParameters } from "./parts.utils.js";
import { getTableColumns } from "#shared/utils/tablePayload.js";
import * as CommonModel from "#shared/models/common.model.js";
import { successResponse, failureResponse } from "#shared/utils/apiResponse.js";
import { prepareFilterData } from "#shared/utils/filter.builder.js";
import { toMysqlDateTime } from "#shared/utils/dateTime.js";
import { validateBody } from "#shared/utils/bodyValidator.js";
import { getUserCompanyId } from "#shared/utils/role.utils.js";
import { env } from "#config/env.js";

const MODULE_TABLE = "manufacturing_parts";
const PRIMARY_KEY = "part_id";
const default_columns = {};
const custom_columns = {
  // company_id: {
  //   table: 'company_master',
  //   alias: 'dc',
  //   column: 'company_name',
  //   key2: 'company_id',
  //   select: ''
  // },
  created_by: {
    table: "admin",
    alias: "ad",
    column: "name",
    key2: "adminID",
    select: "",
  },
  modified_by: {
    table: "admin",
    alias: "am",
    column: "name",
    key2: "adminID",
    select: "",
  },
};
const allowedColumns = [
  "part_id",
  // 'company_id',
  "part_code",
  "part_name",
  "product_type",
  "physical_specifications",
  "standard_weight",
  "weight_unit",
  "quantity_unit",
  "remarks",
  "created_by",
  "created_date",
  "modified_by",
  "modified_date",
  "status",
];
const manufacturingPartsValidationRules = {
  process_parameters: {
    label: "Process Parameters",
    required: false,
    type: "string",
    sql: { type: "json", nullable: true, inputType: "textarea" },
  },
  part_code: {
    label: "Part Code",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "100",
      inputType: "text",
    },
  },
  part_name: {
    label: "Part Name",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "150",
      inputType: "text",
    },
  },
  product_type: {
    label: "Product Type",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "100",
      inputType: "text",
    },
  },
  physical_specifications: {
    label: "Physical Specifications",
    required: true,
    type: "string",
    sql: {
      type: "text",
      inputType: "textarea",
    },
  },
  standard_weight: {
    label: "Standard Weight",
    required: true,
    type: "number",
    sql: {
      type: "decimal",
      args: "15,6",
      inputType: "number",
    },
  },
  weight_unit: {
    label: "Weight Unit",
    required: true,
    type: "string",
    sql: {
      type: "enum",
      args: "'g','kg'",
      options: ["g", "kg"],
      inputType: "select",
    },
  },
  quantity_unit: {
    label: "Quantity Unit",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "30",
      inputType: "text",
    },
  },
  remarks: {
    label: "Remarks",
    required: false,
    type: "string",
    sql: {
      type: "text",
      nullable: true,
      inputType: "textarea",
    },
  },
  status: {
    label: "Status",
    required: false,
    type: "string",
    sql: {
      type: "enum",
      args: "'active','inactive','delete'",
      options: ["active", "inactive"],
      hasDefault: true,
      default: "active",
      inputType: "select",
    },
  },
};

export const list = async (req, res) => {
  try {
    const {
      page = 1,
      searchText = "",
      getAll = "N",
      order = "DESC",
      filters = [],
    } = req.body;
    const orderBy = req.body.order_by || req.body.orderBy || "created_date";
    const currentPage = Number(page);
    const direction = String(order).toUpperCase();
    const limit = Math.max(1, Math.min(100, Number(env.perPage) || 10));
    const start = (currentPage - 1) * limit;
    const { select, where, values, join, other } = prepareFilterData({
      filters,
      searchText,
      other: { orderBy, order: direction, searchColumns: [] },
      default_columns,
      custom_columns,
    });
    other.freeTextSearch = searchText;
    other.searchColumns = [
      "t.part_code",
      "t.part_name",
      "t.product_type",
      "t.physical_specifications",
      "t.quantity_unit",
      "t.remarks",
    ];
    where.push("t.status <> 'delete'");
    const total = Number(
      await CommonModel.getCountsByParameter({
        table: MODULE_TABLE,
        where,
        values,
        join,
        other,
      }),
    );
    const data = await CommonModel.GetMasterListDetails({
      select,
      table: MODULE_TABLE,
      where,
      values,
      join,
      other,
      limit: getAll === "Y" ? "" : limit,
      start,
    });
    return successResponse(res, {
      code: 1004,
      httpStatus: 200,
      data: {
        data,
        pagination: {
          total,
          page: currentPage,
          limit,
          totalPages: Math.ceil(total / limit),
          start: total === 0 ? 0 : getAll === "Y" ? 1 : start + 1,
          end: getAll === "Y" ? total : Math.min(start + limit, total),
        },
      },
    });
  } catch (error) {
    return failureResponse(res, {
      code: 2008,
      httpStatus: 500,
      message: error.message,
    });
  }
};

export const getManufacturingPartsDetails = async (req, res) => {
  try {
    const method = req.method.toUpperCase();
    const { id = null } = req.params;
    const where = { [PRIMARY_KEY]: id };
    if (["GET", "POST"].includes(method)) {
      if (!/^\d+$/.test(String(id)))
        return failureResponse(res, {
          code: 2001,
          httpStatus: 400,
          message: "Invalid record ID",
        });
      const details = await CommonModel.getMasterDetails(
        MODULE_TABLE,
        "*",
        where,
      );
      if (!details.length || details[0].status === "delete")
        return failureResponse(res, { code: 2004, httpStatus: 404 });
      if (method === "GET")
        return successResponse(res, {
          code: 1004,
          httpStatus: 200,
          data: { data: details[0] },
        });
    }
    switch (method) {
      case "PUT":
      case "POST": {
        const validation = validateBody(
          req.body,
          manufacturingPartsValidationRules,
          { update: method === "POST" },
        );
        if (!validation.isValid)
          return failureResponse(res, {
            code: 2001,
            httpStatus: 400,
            message: validation.message,
            data: {
              errors: validation.errors || {
                [validation.field]: validation.message,
              },
            },
          });
        const data = validation.data;
        if (req.body.process_parameters !== undefined) {
          const columns = await getTableColumns(MODULE_TABLE);
          if (!columns.includes("process_parameters")) {
            if (
              data.process_parameters != null &&
              (!Array.isArray(data.process_parameters) ||
                data.process_parameters.length)
            )
              return failureResponse(res, {
                code: 2001,
                httpStatus: 409,
                message:
                  "Apply the manufacturing Part parameters migration before saving parameter checks",
              });
            delete data.process_parameters;
          } else {
            const definitions = await CommonModel.getMasterDetails(
              "manufacturing_parameters",
              "parameter_id,parameter_name,input_type,unit,status",
            );
            const checks = validatePartParameters(
              data.process_parameters ?? [],
              definitions,
            );
            if (Object.keys(checks.errors).length)
              return failureResponse(res, {
                code: 2001,
                httpStatus: 400,
                message: "Please check the parameter configuration",
                data: { errors: checks.errors },
              });
            data.process_parameters = JSON.stringify(checks.value);
          }
        } else {
          delete data.process_parameters;
        }

        if (method === "PUT") {
          Object.assign(data, {
            created_by: req.user.adminID,
            created_date: toMysqlDateTime(),
            modified_by: req.user.adminID,
            modified_date: toMysqlDateTime(),
          });
          const result = await CommonModel.saveMasterDetails({
            table: MODULE_TABLE,
            data,
          });
          return successResponse(res, {
            code: 1001,
            httpStatus: 201,
            data: {
              insertId: result.insertId,
              data: { [PRIMARY_KEY]: data[PRIMARY_KEY] ?? result.insertId },
            },
          });
        }
        delete data[PRIMARY_KEY];
        Object.assign(data, {
          modified_by: req.user.adminID,
          modified_date: toMysqlDateTime(),
        });
        if (Object.keys(data).length)
          await CommonModel.updateMasterDetails({
            table: MODULE_TABLE,
            data,
            where,
          });
        return successResponse(res, {
          code: 1002,
          httpStatus: 200,
          data: { data: { [PRIMARY_KEY]: id } },
        });
      }
      default:
        return failureResponse(res, { code: 2000, httpStatus: 405 });
    }
  } catch (error) {
    const conflict = [
      "ER_DUP_ENTRY",
      "ER_ROW_IS_REFERENCED_2",
      "ER_NO_REFERENCED_ROW_2",
    ].includes(error.code);
    return failureResponse(res, {
      code: 2008,
      httpStatus: conflict ? 409 : 500,
      message: conflict
        ? "A duplicate or related record prevents this action"
        : error.message,
    });
  }
};

export const changeStatus = async (req, res) => {
  try {
    const { action = "", ids = [] } = req.body;
    if (
      typeof action !== "string" ||
      action.trim().toLowerCase() !== "delete" ||
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 100 ||
      ids.some((id) => !/^\d+$/.test(String(id)))
    ) {
      return failureResponse(res, {
        code: 2001,
        httpStatus: 400,
        message: "Provide a delete action and between 1 and 100 valid IDs",
      });
    }
    const selectedIds = [...new Set(ids.map(String))];
    for (const id of selectedIds) {
      const details = await CommonModel.getMasterDetails(MODULE_TABLE, "*", {
        [PRIMARY_KEY]: id,
      });
      if (!details.length || details[0].status === "delete")
        return failureResponse(res, { code: 2004, httpStatus: 404 });
    }
    // CommonModel handles the whole scoped batch in one parameterized update.
    await CommonModel.updateMasterDetails({
      table: MODULE_TABLE,
      data: {
        status: "delete",
        modified_by: req.user.adminID,
        modified_date: toMysqlDateTime(),
      },
      where: { [PRIMARY_KEY]: selectedIds },
    });
    return successResponse(res, {
      code: 1003,
      httpStatus: 200,
      data: { data: { ids } },
    });
  } catch (error) {
    return failureResponse(res, {
      code: 2008,
      httpStatus: 500,
      message: error.message,
    });
  }
};
