import * as CommonModel from "#shared/models/common.model.js";
import { successResponse, failureResponse } from "#shared/utils/apiResponse.js";
import { prepareFilterData } from "#shared/utils/filter.builder.js";
import { toMysqlDateTime } from "#shared/utils/dateTime.js";
import { validateBody } from "#shared/utils/bodyValidator.js";
import { getUserCompanyId } from "#shared/utils/role.utils.js";
import { env } from "#config/env.js";

const MODULE_TABLE = "machines";
const PRIMARY_KEY = "machine_id";
const default_columns = {
  department_id: {
    table: "departments",
    alias: "dp",
    column: "department_name",
    key2: "department_id",
    select: "",
  },
};
const custom_columns = {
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
  "machine_id",
  "company_id",
  "department_id",
  "machine_code",
  "machine_name",
  "production_capacity",
  "capacity_unit",
  "capacity_basis_hours",
  "machine_status",
  "remarks",
  "created_by",
  "created_date",
  "modified_by",
  "modified_date",
  "status",
];
const machinesValidationRules = {
  department_id: {
    label: "Department Id",
    required: true,
    type: "number",
    sql: {
      type: "int",
      inputType: "number",
    },
  },
  machine_code: {
    label: "Machine Code",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "50",
      inputType: "text",
    },
  },
  machine_name: {
    label: "Machine Name",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "150",
      inputType: "text",
    },
  },
  production_capacity: {
    label: "Production Capacity",
    required: true,
    type: "number",
    sql: {
      type: "decimal",
      args: "15,2",
      inputType: "number",
    },
  },
  capacity_unit: {
    label: "Capacity Unit",
    required: true,
    type: "string",
    sql: {
      type: "varchar",
      args: "30",
      inputType: "text",
    },
  },
  capacity_basis_hours: {
    label: "Capacity Basis Hours",
    required: true,
    type: "number",
    sql: {
      type: "decimal",
      args: "6,2",
      inputType: "number",
    },
  },
  machine_status: {
    label: "Machine Status",
    required: false,
    type: "string",
    sql: {
      type: "enum",
      args: "'working','maintenance'",
      options: ["working", "maintenance"],
      hasDefault: true,
      default: "working",
      inputType: "select",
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
    // if (
    //   !Number.isSafeInteger(currentPage) ||
    //   currentPage < 1 ||
    //   currentPage > 1000000 ||
    //   !allowedColumns.includes(orderBy) ||
    //   !["ASC", "DESC"].includes(direction) ||
    //   typeof searchText !== "string" ||
    //   searchText.length > 500 ||
    //   !Array.isArray(filters) ||
    //   filters.length > 50 ||
    //   filters.some(
    //     (filter) => !filter || !allowedColumns.includes(filter.field),
    //   )
    // ) {
    //   return failureResponse(res, {
    //     code: 2001,
    //     httpStatus: 400,
    //     message: "Invalid pagination, search, filter or sorting options",
    //   });
    // }
    // const scope = { company_id: getUserCompanyId(req.user) };
    // if (
    //   Object.values(scope).some(
    //     (value) => value === undefined || value === null || value === "",
    //   )
    // ) {
    //   return failureResponse(res, {
    //     code: 2000,
    //     httpStatus: 403,
    //     message: "Missing authenticated company, branch or tenant context",
    //   });
    // }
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
      "t.machine_code",
      "t.machine_name",
      "t.capacity_unit",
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

export const getMachinesDetails = async (req, res) => {
  try {
    const method = req.method.toUpperCase();
    const { id = null } = req.params;
    // const scope = { company_id: getUserCompanyId(req.user) };
    // if (
    //   Object.values(scope).some(
    //     (value) => value === undefined || value === null || value === "",
    //   )
    // ) {
    //   return failureResponse(res, {
    //     code: 2000,
    //     httpStatus: 403,
    //     message: "Missing authenticated company, branch or tenant context",
    //   });
    // }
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
        const validation = validateBody(req.body, machinesValidationRules, {
          update: method === "POST",
        });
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
    // const scope = { company_id: getUserCompanyId(req.user) }
    // if (
    //   Object.values(scope).some(
    //     value => value === undefined || value === null || value === ''
    //   )
    // ) {
    //   return failureResponse(res, {
    //     code: 2000,
    //     httpStatus: 403,
    //     message: 'Missing authenticated company, branch or tenant context'
    //   })
    // }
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
      where: { [PRIMARY_KEY]: selectedIds, ...scope },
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
