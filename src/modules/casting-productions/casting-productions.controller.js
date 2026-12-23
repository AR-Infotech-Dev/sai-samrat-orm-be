import { createCastingProductionBatch } from './casting-productions.model.js';
import { updateOpenBatch, deleteOpenBatches } from './casting-closing.model.js';
import {
  getDepartmentID,
  getPartParameterStandards
} from './casting-productions.model.js';
import * as CommonModel from '#shared/models/common.model.js';
import { successResponse, failureResponse } from '#shared/utils/apiResponse.js';
import { prepareFilterData } from '#shared/utils/filter.builder.js';
import { toMysqlDateTime } from '#shared/utils/dateTime.js';
import { validateBody } from '#shared/utils/bodyValidator.js';
import { getUserCompanyId } from '#shared/utils/role.utils.js';
import { env } from '#config/env.js';

const MODULE_TABLE = 'manufacturing_batches';
const PRIMARY_KEY = 'batch_id';
const default_columns = {};
const custom_columns = {
  company_id: {
    table: 'company_master',
    alias: 'dc',
    column: 'company_name',
    key2: 'company_id',
    select: ''
  },
  department_id: {
    table: 'departments',
    alias: 'dp',
    column: 'department_name',
    key2: 'department_id',
    select: ''
  },
  machine_id: {
    table: 'machines',
    alias: 'mc',
    column: 'machine_code',
    key2: 'machine_id',
    select: ''
  },
  part_id: {
    table: 'manufacturing_parts',
    alias: 'mp',
    column: 'part_name',
    key2: 'part_id',
    select: ''
  },
  shift_id: {
    table: 'shifts',
    alias: 'sh',
    column: 'shift_name',
    key2: 'shift_id',
    select: ''
  },
  operator_id: {
    table: 'admin',
    alias: 'op',
    column: 'name',
    key2: 'adminID',
    select: ''
  },
  vendor_id: {
    table: 'vendors',
    alias: 've',
    column: 'vendor_name',
    key2: 'vendor_id',
    select: ''
  },
  material_id: {
    table: 'materials',
    alias: 'mt',
    column: 'material_name',
    key2: 'material_id',
    select: ''
  },
  created_by: {
    table: 'admin',
    alias: 'ad',
    column: 'name',
    key2: 'adminID',
    select: ''
  },
  modified_by: {
    table: 'admin',
    alias: 'am',
    column: 'name',
    key2: 'adminID',
    select: ''
  }
};
const allowedColumns = [
  'batch_id',
  // 'company_id',
  'batch_number',
  'casting_type',
  'production_date',
  'department_id',
  'machine_id',
  'part_id',
  'shift_id',
  'operator_id',
  'material_id',
  'vendor_id',
  'target_quantity',
  'start_time',
  'end_time',
  'production_status',
  'parameter_standards',
  'remarks',
  'created_by',
  'created_date',
  'modified_by',
  'modified_date',
  'status',
  'qc_status'
];
const castingProductionValidationRules = {
  batch_number: {
    label: 'Batch Number',
    required: false,
    type: 'string',
    sql: {
      type: 'varchar',
      args: '100',
      inputType: 'text'
    }
  },
  casting_type: {
    label: 'Casting Type',
    required: true,
    type: 'string',
    sql: {
      type: 'enum',
      args: "'grid', 'spine'",
      options: ['grid', 'spine'],
      inputType: 'select'
    }
  },
  production_date: {
    label: 'Production Date',
    required: true,
    type: 'string',
    sql: {
      type: 'date',
      inputType: 'date'
    }
  },
  department_id: {
    label: 'Department Id',
    required: false
    // type: "number",
    // sql: {
    //   type: "int",
    //   inputType: "number",
    // },
  },
  machine_id: {
    label: 'Machine Id',
    required: true,
    type: 'number',
    sql: {
      type: 'int',
      inputType: 'number'
    }
  },
  part_id: {
    label: 'Part Id',
    required: true,
    type: 'number',
    sql: {
      type: 'int',
      inputType: 'number'
    }
  },
  shift_id: {
    label: 'Shift Id',
    required: true,
    type: 'number',
    sql: {
      type: 'int',
      inputType: 'number'
    }
  },
  operator_id: {
    label: 'Operator Id',
    required: true,
    type: 'number',
    sql: {
      type: 'int',
      inputType: 'number'
    }
  },
  material_id: {
    label: 'Material Id',
    required: true,
    type: 'number',
    sql: {
      type: 'int',
      inputType: 'number'
    }
  },
  vendor_id: {
    label: 'Vendor Id',
    required: false,
    type: 'number',
    sql: {
      type: 'int',
      nullable: true,
      hasDefault: true,
      default: null,
      inputType: 'number'
    }
  },
  target_quantity: {
    label: 'Target Quantity',
    required: true,
    type: 'number',
    sql: {
      type: 'decimal',
      args: '15,3',
      inputType: 'number'
    }
  },
  start_time: {
    label: 'Start Time',
    required: true,
    type: 'string',
    sql: {
      type: 'varchar',
      args: '100',
      inputType: 'text'
    }
  },
  end_time: {
    label: 'End Time',
    required: false,
    type: 'string',
    sql: {
      type: 'varchar',
      args: '100',
      nullable: true,
      hasDefault: true,
      default: null,
      inputType: 'text'
    }
  },
  production_status: {
    label: 'Production Status',
    required: false,
    type: 'string',
    sql: {
      type: 'enum',
      args: "'running', 'paused', 'completed', 'cancelled'",
      options: ['running', 'paused', 'completed', 'cancelled'],
      hasDefault: true,
      default: 'running',
      inputType: 'select'
    }
  },
  parameter_standards: {
    label: 'Parameter Standards',
    required: false,
    type: 'string',
    sql: {
      type: 'json',
      nullable: true,
      hasDefault: true,
      default: null,
      inputType: 'textarea'
    }
  },
  remarks: {
    label: 'Remarks',
    required: false,
    type: 'string',
    sql: {
      type: 'text',
      nullable: true,
      hasDefault: true,
      default: null,
      inputType: 'textarea'
    }
  },
  status: {
    label: 'Status',
    required: false,
    type: 'string',
    sql: {
      type: 'enum',
      args: "'active', 'inactive', 'delete'",
      options: ['active', 'inactive', 'delete'],
      hasDefault: true,
      default: 'active',
      inputType: 'select'
    }
  },
  qc_status: {
    label: 'Qc Status',
    required: false,
    type: 'string',
    sql: {
      type: 'enum',
      args: "'passed', 'failed','none'",
      options: ['passed', 'failed', 'none'],
      hasDefault: true,
      default: 'none',
      inputType: 'select'
    }
  }
};

export const list = async (req, res) => {
  try {
    const {
      page = 1,
      searchText = '',
      getAll = 'N',
      order = 'DESC',
      filters = []
    } = req.body;
    const orderBy = req.body.order_by || req.body.orderBy || 'created_date';
    const currentPage = Number(page);
    const direction = String(order).toUpperCase();
    const limit = Math.max(1, Math.min(100, Number(env.perPage) || 10));
    const start = (currentPage - 1) * limit;
    const { select, where, values, join, other } = prepareFilterData({
      filters,
      searchText,
      other: { orderBy, order: direction, searchColumns: [] },
      default_columns,
      custom_columns
    });
    other.freeTextSearch = searchText;
    other.searchColumns = [
      't.batch_number',
      't.start_time',
      't.end_time',
      't.remarks'
    ];
    where.push("t.status <> 'delete'");
    const total = Number(
      await CommonModel.getCountsByParameter({
        table: MODULE_TABLE,
        where,
        values,
        join,
        other
      })
    );
    // console.log(join);
    const data = await CommonModel.GetMasterListDetails({
      select,
      table: MODULE_TABLE,
      where,
      values,
      join,
      other,
      limit: getAll === 'Y' ? '' : limit,
      start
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
          start: total === 0 ? 0 : getAll === 'Y' ? 1 : start + 1,
          end: getAll === 'Y' ? total : Math.min(start + limit, total)
        }
      }
    });
  } catch (error) {
    return failureResponse(res, {
      code: 2008,
      httpStatus: 500,
      message: error.message
    });
  }
};

export const getCastingProductionDetails = async (req, res) => {
  try {
    const method = req.method.toUpperCase();
    const { id = null } = req.params;

    let existingPartId;
    const where = { [PRIMARY_KEY]: id };
    const join = [
      {
        type: 'LEFT JOIN',
        table: 'departments',
        alias: 'dp',
        key1: 'department_id',
        key2: 'department_id',
        column: 'department_name as department'
      }
    ];
    if (['GET', 'POST'].includes(method)) {
      if (!/^\d+$/.test(String(id)))
        return failureResponse(res, {
          code: 2001,
          httpStatus: 400,
          message: 'Invalid record ID'
        });
      const details = await CommonModel.getMasterDetails(
        MODULE_TABLE,
        '*, dp.department_name as department',
        where,
        join
      );
      // console.log('details : ', details);

      if (!details.length || details[0].status === 'delete')
        return failureResponse(res, { code: 2004, httpStatus: 404 });
      existingPartId = details[0].part_id;
      if (method === 'GET')
        return successResponse(res, {
          code: 1004,
          httpStatus: 200,
          data: { data: details[0] }
        });
    }
    switch (method) {
      case 'PUT':
      case 'POST': {
        const {
          parameter_standards: ignoredStandards,
          batch_number: ignoredBatchNumber,
          ...input
        } = req.body;
        const validation = validateBody(
          input,
          method === 'POST'
            ? Object.fromEntries(Object.entries(castingProductionValidationRules).filter(([key]) => Object.hasOwn(input, key)))
            : castingProductionValidationRules,
          { update: method === 'POST' }
        );
        if (!validation.isValid)
          return failureResponse(res, {
            code: 2001,
            httpStatus: 400,
            message: validation.message,
            data: {
              errors: validation.errors || {
                [validation.field]: validation.message
              }
            }
          });
        const data = validation.data;
        delete data.parameter_standards;
        delete data.batch_number;
        if (
          method === 'POST' &&
          data.part_id !== undefined &&
          String(data.part_id) !== String(existingPartId)
        ) {
          return failureResponse(res, {
            code: 2001,
            httpStatus: 400,
            message: 'The Part cannot be changed after a batch is created',
            data: {
              errors: { part_id: 'Create a new batch to use a different Part' }
            }
          });
        }
        if (method === 'PUT') {
          if ((data.production_status && data.production_status !== 'running') || (data.qc_status && data.qc_status !== 'none')) {
            return failureResponse(res, { code: 2001, httpStatus: 400, message: 'New batches must start running with QC pending' });
          }
          const standards = await getPartParameterStandards(data.part_id);
          if (!standards.isValid) {
            return failureResponse(res, {
              code: 2001,
              httpStatus: 400,
              message: standards.message,
              data: { errors: { part_id: standards.message } }
            });
          }
          const department = await getDepartmentID(data.casting_type);
          if (!standards.isValid) {
            return failureResponse(res, {
              code: 2001,
              httpStatus: 400,
              message: department.message,
              data: { errors: { department: department.message } }
            });
          }
          data.parameter_standards = standards.value;
          data.department_id = department.value.department_id;
          Object.assign(data, {
            created_by: req.user.adminID,
            created_date: toMysqlDateTime(),
            modified_by: req.user.adminID,
            modified_date: toMysqlDateTime()
          });
          const result = await createCastingProductionBatch(data);
          return successResponse(res, {
            code: 1001,
            httpStatus: 201,
            data: {
              insertId: result.insertId,
              data: {
                [PRIMARY_KEY]: data[PRIMARY_KEY] ?? result.insertId,
                batch_number: result.batch_number
              }
            }
          });
        }
        delete data[PRIMARY_KEY];
        Object.assign(data, {
          modified_by: req.user.adminID,
          modified_date: toMysqlDateTime()
        });
        if (Object.keys(data).length)
          await updateOpenBatch(id, req.user, data);
        return successResponse(res, {
          code: 1002,
          httpStatus: 200,
          data: { data: { [PRIMARY_KEY]: id } }
        });
      }
      default:
        return failureResponse(res, { code: 2000, httpStatus: 405 });
    }
  } catch (error) {
    const conflict = [
      'ER_DUP_ENTRY',
      'ER_ROW_IS_REFERENCED_2',
      'ER_NO_REFERENCED_ROW_2'
    ].includes(error.code);
    return failureResponse(res, {
      code: 2008,
      httpStatus: conflict ? 409 : error.status || 500,
      message: conflict
        ? 'A duplicate or related record prevents this action'
        : error.message
    });
  }
};

export const changeStatus = async (req, res) => {
  try {
    const { action = '', ids = [] } = req.body;
    if (
      typeof action !== 'string' ||
      action.trim().toLowerCase() !== 'delete' ||
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 100 ||
      ids.some(id => !/^\d+$/.test(String(id)))
    ) {
      return failureResponse(res, {
        code: 2001,
        httpStatus: 400,
        message: 'Provide a delete action and between 1 and 100 valid IDs'
      });
    }
    const selectedIds = [...new Set(ids.map(String))];
    await deleteOpenBatches(selectedIds, req.user);
    return successResponse(res, {
      code: 1003,
      httpStatus: 200,
      data: { data: { ids } }
    });
  } catch (error) {
    return failureResponse(res, {
      code: 2008,
      httpStatus: error.status || 500,
      message: error.message
    });
  }
};
