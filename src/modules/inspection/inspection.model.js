import * as CommonModel from '#shared/models/common.model.js';
import {
  getUserCompanyId,
  isSuperAdminRole
} from '#shared/utils/role.utils.js';
import {
  inspectionError,
  validateInspectionFilters
} from './inspection.utils.js';

// function addCompanyScope (where, values, user) {
//   if (!isSuperAdminRole(user)) {
//     where.push('(t.company_id IS NULL OR t.company_id = ?)');
//     values.push(getUserCompanyId(user));
//   }
// }
export async function findInspectionBatches (input, user) {
  const filters = validateInspectionFilters(input);
  const where = [
    't.production_date = ?',
    't.shift_id = ?',
    't.department_id = ?',
    't.status = ?',
    't.production_status IN (?,?)'
  ];
  const values = [
    filters.production_date,
    filters.shift_id,
    filters.department_id,
    'active',
    'running',
    'paused'
  ];
  if (input.machine_id) {
    where.push('t.machine_id = ?');
    values.push(input.machine_id);
  }
  // console.log('Inspection filters:', filters);
  // addCompanyScope(where, values, user);
  return CommonModel.GetMasterListDetails({
    table: 'manufacturing_batches',
    select:
      't.batch_id,t.batch_number,t.casting_type,t.production_date,t.production_status,t.target_quantity,m.machine_code,m.machine_name,p.part_name,s.shift_name',
    where,
    values,
    join: [
      {
        type: 'LEFT JOIN',
        table: 'machines',
        alias: 'm',
        key1: 'machine_id',
        key2: 'machine_id'
      },
      {
        type: 'LEFT JOIN',
        table: 'manufacturing_parts',
        alias: 'p',
        key1: 'part_id',
        key2: 'part_id'
      },
      {
        type: 'LEFT JOIN',
        table: 'shifts',
        alias: 's',
        key1: 'shift_id',
        key2: 'shift_id'
      }
    ],
    other: { orderBy: 't.batch_id', order: 'DESC' }
  });
}
export async function getInspectionOptions (input, user) {
  const sources = {
    shifts: {
      table: 'shifts',
      select: 't.shift_id,t.shift_name,t.start_time,t.end_time',
      name: 'shift_name'
    },
    departments: {
      table: 'departments',
      select: 't.department_id,t.department_name',
      name: 'department_name'
    },
    machines: {
      table: 'machines',
      select: 't.machine_id,t.machine_name ,t.machine_code,t.department_id',
      name: 'machine_name'
    }
  };
  const source = sources[input.entity];
  if (!source) throw inspectionError('Invalid inspection selection source');
  const where = ['t.status = ?'],
    values = ['active'];
  if (input.entity === 'machines') {
    if (!input.department_id) return [];
    if ( !/^\d+$/.test(String(input.department_id)) || Number(input.department_id) < 1 )
      throw inspectionError('Select a valid department');
    where.push('t.department_id = ?');
    values.push(input.department_id);
  }
  const text = String(input.text || '').trim();
  if (text) {
    where.push(`t.${source.name} LIKE ?`);
    values.push(`%${text}%`);
  }
  // addCompanyScope(where, values, user);
  return CommonModel.GetMasterListDetails({
    table: source.table,
    select: source.select,
    where,
    values,
    other: { orderBy: `t.${source.name}`, order: 'ASC' }
  });
}
