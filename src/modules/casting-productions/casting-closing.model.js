import { getDbPool, query, DB_PREFIX } from '#config/database.js';
import {
  getUserCompanyId,
  isSuperAdminRole
} from '#shared/utils/role.utils.js';
import { toMysqlDateTime } from '#shared/utils/dateTime.js';
import { readingError, parseReadingJson } from './casting-readings.utils.js';
import { summarizeChecks } from './casting-closing.utils.js';

const table = name => `\`${DB_PREFIX}${name}\``;
const readChecks = (execute, id) =>
  execute(
    `SELECT c.*, a.name AS recorded_by_name FROM ${table(
      'manufacturing_checks'
    )} c LEFT JOIN ${table(
      'admin'
    )} a ON a.adminID=c.checked_by WHERE c.batch_id=? AND c.status=? ORDER BY c.reading_at DESC,c.check_id DESC`,
    [id, 'active']
  );

export async function getClosingRecords (batchId) {
  const [checks, closings, decisions] = await Promise.all([
    readChecks(query, batchId),
    query(
      `SELECT c.*,a.name AS closed_by_name FROM ${table(
        'manufacturing_batch_closings'
      )} c LEFT JOIN ${table(
        'admin'
      )} a ON a.adminID=c.closed_by WHERE c.batch_id=?`,
      [batchId]
    ),
    query(
      `SELECT d.*,a.name AS decided_by_name FROM ${table(
        'manufacturing_batch_decisions'
      )} d LEFT JOIN ${table(
        'admin'
      )} a ON a.adminID=d.decided_by WHERE d.batch_id=? ORDER BY d.decision_id DESC`,
      [batchId]
    )
  ]);
  return {
    checks: checks.map(c => ({
      ...c,
      readings: parseReadingJson(c.readings)
    })),
    closing: closings[0] || null,
    decisions
  };
}

export async function withBatchLock (batchId, user, operation) {
  const connection = await getDbPool().getConnection();
  try {
    await connection.beginTransaction();
    const execute = async (sql, values) =>
      (await connection.execute(sql, values))[0];
    const [batch] = await execute(
      `SELECT * FROM ${table(
        'manufacturing_batches'
      )} WHERE batch_id=? FOR UPDATE`,
      [batchId]
    );
    if (!batch || batch.status === 'delete')
      throw readingError('Batch not found', 404);
    const result = await operation(execute, batch);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Field names must come from controller validation, never from request keys.
export const updateOpenBatch = (id, user, data) =>
  withBatchLock(id, user, async (execute, batch) => {
    if (batch.production_status === 'completed')
      throw readingError('Closed batches cannot be edited or reopened', 409);
    if (data.production_status === 'completed')
      throw readingError('Use Batch Closing to complete production', 409);
    if (data.qc_status !== undefined && data.qc_status !== batch.qc_status)
      throw readingError('Use the QC decision action', 409);
    if (
      data.company_id !== undefined &&
      String(data.company_id) !== String(batch.company_id)
    )
      throw readingError('A batch cannot be moved to another company', 409);
    delete data.qc_status;
    const fields = Object.keys(data);
    if (fields.length)
      await execute(
        `UPDATE ${table('manufacturing_batches')} SET ${fields
          .map(key => `\`${key}\`=?`)
          .join(',')} WHERE batch_id=?`,
        [...fields.map(key => data[key]), id]
      );
  });

export async function deleteOpenBatches (ids, user) {
  const connection = await getDbPool().getConnection();
  try {
    await connection.beginTransaction();
    const placeholders = ids.map(() => '?').join(',');
    const [batches] = await connection.execute(
      `SELECT * FROM ${table(
        'manufacturing_batches'
      )} WHERE batch_id IN (${placeholders}) ORDER BY batch_id FOR UPDATE`,
      ids
    );
    if (
      batches.length !== ids.length ||
      batches.some(batch => batch.status === 'delete')
    )
      throw readingError('Batch not found', 404);
    if (batches.some(batch => batch.production_status === 'completed'))
      throw readingError('Closed batches cannot be deleted', 409);
    if (
      !isSuperAdminRole(user) &&
      batches.some(
        batch =>
          !getUserCompanyId(user) ||
          String(batch.company_id) !== String(getUserCompanyId(user))
      )
    )
      throw readingError('Permission denied', 403);
    await connection.execute(
      `UPDATE ${table(
        'manufacturing_batches'
      )} SET status=?,modified_by=?,modified_date=? WHERE batch_id IN (${placeholders})`,
      ['delete', user.adminID, toMysqlDateTime(), ...ids]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export const closeBatchRecord = (id, user, data) =>
  withBatchLock(id, user, async (execute, batch) => {
    if (!['running', 'paused'].includes(batch.production_status))
      throw readingError('Only running or paused batches can be closed', 409);
    const [prior] = await execute(
      `SELECT closing_id FROM ${table(
        'manufacturing_batch_closings'
      )} WHERE batch_id=?`,
      [id]
    );
    if (prior) throw readingError('This batch has already been closed', 409);
    const now = toMysqlDateTime();
    await execute(
      `INSERT INTO ${table(
        'manufacturing_batch_closings'
      )} (batch_id,company_id,produced_quantity,scrap_quantity,dross_weight,alloy_remaining,remarks,closed_by,closed_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        id,
        batch.company_id,
        data.produced_quantity,
        data.scrap_quantity,
        data.dross_weight,
        data.alloy_remaining,
        data.remarks || null,
        user.adminID,
        now
      ]
    );
    await execute(
      `UPDATE ${table(
        'manufacturing_batches'
      )} SET production_status=?,qc_status=?,end_time=?,modified_by=?,modified_date=? WHERE batch_id=?`,
      ['completed', 'none', now, user.adminID, now, id]
    );
    return {
      batch_id: Number(id),
      production_status: 'completed',
      qc_status: 'none'
    };
  });

export const decideBatchRecord = (id, user, data) =>
  withBatchLock(id, user, async (execute, batch) => {
    const [closing] = await execute(
      `SELECT closing_id FROM ${table(
        'manufacturing_batch_closings'
      )} WHERE batch_id=?`,
      [id]
    );
    if (!closing || batch.production_status !== 'completed')
      throw readingError('Close production before the final QC decision', 409);
    const [prior] = await execute(
      `SELECT decision_id FROM ${table(
        'manufacturing_batch_decisions'
      )} WHERE batch_id=?`,
      [id]
    );
    if (prior)
      throw readingError('The final QC decision is already recorded', 409);
    const summary = summarizeChecks(
      await readChecks(execute, id),
      batch.parameter_standards
    );
    if (data.decision === 'approved' && !summary.can_approve)
      throw readingError(
        summary.qc_failed
          ? 'A failed QC reading blocks batch approval'
          : 'Complete the configured QC checks before approval',
        409
      );
    const now = toMysqlDateTime();
    await execute(
      `INSERT INTO ${table(
        'manufacturing_batch_decisions'
      )} (batch_id,company_id,decision,remarks,decided_by,decided_at) VALUES (?,?,?,?,?,?)`,
      [
        id,
        batch.company_id,
        data.decision,
        data.remarks || null,
        user.adminID,
        now
      ]
    );
    const qcStatus = data.decision === 'approved' ? 'passed' : 'failed';
    await execute(
      `UPDATE ${table(
        'manufacturing_batches'
      )} SET qc_status=?,modified_by=?,modified_date=? WHERE batch_id=?`,
      [qcStatus, user.adminID, now, id]
    );
    return { batch_id: Number(id), qc_status: qcStatus };
  });
