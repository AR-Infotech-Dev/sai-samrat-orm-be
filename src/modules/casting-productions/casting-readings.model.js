import * as CommonModel from '#shared/models/common.model.js';
import { DB_PREFIX } from '#config/database.js';
import { withBatchLock } from './casting-closing.model.js';
import { getRolePermissions } from '#shared/utils/roleAccess.js';
import { hasMenuAccess } from '#shared/utils/menuAccess.js';
import {
  getUserCompanyId,
  isSuperAdminRole
} from '#shared/utils/role.utils.js';
import { toMysqlDateTime } from '#shared/utils/dateTime.js';
import {
  allowedReadingTypes,
  parseReadingJson,
  readingError,
  validateReading
} from './casting-readings.utils.js';

export async function getAccessibleReadingBatch (id) {
  if (!/^\d+$/.test(String(id))) throw readingError('Invalid batch ID');
  const [batch] = await CommonModel.getMasterDetails(
    'manufacturing_batches',
    '*',
    { batch_id: id }
  );
  if (!batch || batch.status === 'delete')
    throw readingError('Batch not found', 404);
  return batch;
}

const related = async (table, key, id, select) => {
  if (id == null || id === '') return null;
  const [row] = await CommonModel.getMasterDetails(table, select, {
    [key]: id
  });
  return row || null;
};

export async function getBatchReadingContext (batch, user, requestedPage) {
  const page = Math.max(1, Number.parseInt(requestedPage, 10) || 1);
  const limit = 20;
  const [
    machine,
    part,
    material,
    vendor,
    shift,
    operator,
    viewer,
    history,
    count
  ] = await Promise.all([
    related(
      'machines',
      'machine_id',
      batch.machine_id,
      't.machine_id,t.machine_code,t.machine_name,t.production_capacity,t.capacity_unit,t.capacity_basis_hours,t.machine_status'
    ),
    related(
      'manufacturing_parts',
      'part_id',
      batch.part_id,
      't.part_id,t.part_code,t.part_name,t.physical_specifications'
    ),
    related(
      'materials',
      'material_id',
      batch.material_id,
      't.material_id,t.material_code,t.material_name,t.alloy_type,colour_code,t.composition,t.unit'
    ),
    related(
      'vendors',
      'vendor_id',
      batch.vendor_id,
      't.vendor_id,t.vendor_code,t.vendor_name,t.contact_person,t.mobile_no,t.email'
    ),
    related(
      'shifts',
      'shift_id',
      batch.shift_id,
      't.shift_id,t.shift_name,t.start_time,t.end_time'
    ),
    related('admin', 'adminID', batch.operator_id, 't.adminID,t.name'),
    related('admin', 'adminID', user.adminID, 't.adminID,t.name'),
    CommonModel.GetMasterListDetails({
      table: 'manufacturing_checks',
      select: 't.*,a.name AS recorded_by_name',
      join: [
        {
          type: 'LEFT JOIN',
          table: 'admin',
          alias: 'a',
          key1: 'checked_by',
          key2: 'adminID'
        }
      ],
      where: ['t.batch_id = ?', 't.status = ?'],
      values: [batch.batch_id, 'active'],
      other: { orderBy: 't.reading_at DESC,t.check_id', order: 'DESC' },
      limit,
      start: (page - 1) * limit
    }),
    CommonModel.GetMasterListDetails({
      table: 'manufacturing_checks',
      select: 'COUNT(*) AS total',
      where: ['t.batch_id = ?', 't.status = ?'],
      values: [batch.batch_id, 'active']
    })
  ]);
  const standards = parseReadingJson(batch.parameter_standards);
  if (!Array.isArray(standards))
    throw readingError('Invalid saved batch standards', 409);
  const total = Number(count[0]?.total || 0);
  return {
    batch,
    machine,
    part,
    material,
    vendor,
    shift,
    operator,
    viewer,
    standards,
    allowed_reading_types:
      batch.production_status === 'cancelled' ||
      ['passed', 'failed'].includes(batch.qc_status)
        ? []
        : allowedReadingTypes(user).filter(
            type => batch.production_status !== 'completed' || type === 'qc'
          ),
    history: history.map(row => ({
      ...row,
      readings: parseReadingJson(row.readings)
    })),
    pagination: { page, limit, total, hasMore: page * limit < total }
  };
}

export async function saveBatchReading (batch, user, input) {
  return withBatchLock(batch.batch_id, user, async (execute, lockedBatch) => {
    batch = lockedBatch;
    if ( batch.production_status === 'cancelled' || ['passed', 'failed'].includes(batch.qc_status) )
      throw readingError('Readings are locked for this batch', 409);
    if (batch.production_status === 'completed' && input.check_type !== 'qc')
      throw readingError(
        'Production readings cannot be added after closing',
        409
      );
    const standards = parseReadingJson(batch.parameter_standards);
    if (!Array.isArray(standards))
      throw readingError('Invalid saved batch standards', 409);
    const reading = validateReading(
      input,
      standards,
      allowedReadingTypes(user)
    );
    const data = {
      batch_id: batch.batch_id,
      company_id: batch.company_id ?? getUserCompanyId(user),
      check_type: allowedReadingTypes(user)[0],
      reading_at: toMysqlDateTime(),
      checked_by: user.adminID,
      readings: JSON.stringify(reading.readings),
      deviations: reading.deviations,
      result: reading.result,
      remarks: reading.remarks || null,
      created_by: user.adminID,
      created_date: toMysqlDateTime(),
      status: 'active'
    };
    const keys = Object.keys(data);
    const result = await execute(
      `INSERT INTO \`${DB_PREFIX}manufacturing_checks\` (${keys
        .map(key => `\`${key}\``)
        .join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
      Object.values(data)
    );
    return {
      check_id: result.insertId,
      result: reading.result,
      deviations: reading.deviations
    };
  });
}
