import { getDbPool, DB_PREFIX } from "#config/database.js";
import * as CommonModel from "#shared/models/common.model.js";
import { sanitizeMenuPermissions } from "#shared/utils/menuAccess.js";
import { toMysqlDateTime } from "#shared/utils/dateTime.js";

export async function saveRoleAccess({
  roleId,
  companyId,
  permissions,
  actorId,
}) {
  const connection = await getDbPool().getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `SELECT roleID FROM ${DB_PREFIX}user_role_master WHERE roleID = ? FOR UPDATE`,
      [roleId],
    );
    const [menus] = await connection.query(
      `SELECT menu_id,parent_menu_id,is_parent,status FROM ${DB_PREFIX}menu_master ORDER BY menu_id FOR UPDATE`,
    );
    const clean = sanitizeMenuPermissions(menus, permissions);
    const [existing] = await connection.execute(
      `SELECT access_id FROM ${DB_PREFIX}role_module_access WHERE role_id = ? AND company_id = ? FOR UPDATE`,
      [roleId, companyId],
    );
    const data = { permissions: JSON.stringify(clean), status: "active" };
    if (existing.length) {
      await CommonModel.updateMasterDetails({
        table: "role_module_access",
        connection,
        where: { access_id: existing[0].access_id },
        data: {
          ...data,
          modified_by: actorId,
          modified_date: toMysqlDateTime(),
        },
      });
    } else {
      await CommonModel.saveMasterDetails({
        table: "role_module_access",
        connection,
        data: {
          ...data,
          role_id: roleId,
          company_id: companyId,
          created_by: actorId,
          created_date: toMysqlDateTime(),
        },
      });
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
