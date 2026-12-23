import {
  getAccessibleReadingBatch,
  getBatchReadingContext
} from './casting-readings.model.js';
import { readingError } from './casting-readings.utils.js';
import {
  getClosingRecords,
  closeBatchRecord,
  decideBatchRecord
} from './casting-closing.model.js';
import {
  closingPermissions,
  summarizeChecks
} from './casting-closing.utils.js';
import * as CommonModel from '#shared/models/common.model.js';
import { getRolePermissions } from '#shared/utils/roleAccess.js';
import { hasMenuAccess } from '#shared/utils/menuAccess.js';
import {
  getUserCompanyId,
  isSuperAdminRole
} from '#shared/utils/role.utils.js';

async function actionPermissions (batch, user) {
  const roles = closingPermissions(user);
  if (isSuperAdminRole(user)) return roles;
  const [menus, permissions] = await Promise.all([
    CommonModel.getMasterDetails('menu_master'),
    getRolePermissions(user.roleID, getUserCompanyId(user))
  ]);
  const canEdit = links =>
    menus.some(
      menu =>
        links.includes(
          String(menu.menu_link || '').replace(/^\/+|\/+$/g, '')
        ) && hasMenuAccess(menu.menu_id, menus, permissions, 'edit')
    );
  const links = [
    `${batch.casting_type}-casting`,
    `${batch.casting_type}_casting`,
    'casting-productions'
  ];
  return {
    can_close: roles.can_close && canEdit(links),
    can_decide: roles.can_decide && canEdit([...links, 'inspection'])
  };
}

export async function getClosingContext (id, user) {
  const batch = await getAccessibleReadingBatch(id, user);
  const [context, records] = await Promise.all([
    getBatchReadingContext(batch, user, 1),
    getClosingRecords(id)
  ]);
  // console.log('Closing context:', context);
  return {
    ...context,
    ...records,
    summary: summarizeChecks(records.checks, batch.parameter_standards),
    permissions: await actionPermissions(batch, user)
  };
}
export async function closeBatch (id, user, data) {
  const batch = await getAccessibleReadingBatch(id, user);
  if (!(await actionPermissions(batch, user)).can_close)
    throw readingError(
      'Only an authorized production manager can close a batch',
      403
    );
  return closeBatchRecord(id, user, data);
}
export async function decideBatch (id, user, data) {
  const batch = await getAccessibleReadingBatch(id, user);
  if (!(await actionPermissions(batch, user)).can_decide)
    throw readingError(
      'Only an authorized QC inspector can decide a batch',
      403
    );
  return decideBatchRecord(id, user, data);
}
