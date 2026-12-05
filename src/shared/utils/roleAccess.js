import * as CommonModel from "#shared/models/common.model.js";
import { pickActionPermissions } from "./menuAccess.js";

export async function getCurrentAccessUser(adminID) {
  const rows = await CommonModel.GetMasterListDetails({
    table: "admin",
    select: "t.adminID,t.roleID,t.company_id,r.slug AS role_slug",
    join: [
      {
        type: "INNER JOIN",
        table: "user_role_master",
        alias: "r",
        key1: "roleID",
        key2: "roleID",
      },
    ],
    where: [
      "t.adminID = ?",
      "t.status = 'active'",
      "r.status = 'active'",
      "r.isDelete = 'N'",
      "(r.company_id = 0 OR r.company_id = t.company_id)",
    ],
    values: [adminID],
  });
  return rows[0] || null;
}

export async function getRolePermissions(roleId, companyId) {
  if (!roleId) return {};
  const rows = await CommonModel.getMasterDetails(
    "role_module_access",
    "permissions",
    {
      role_id: roleId,
      company_id: Number(companyId || 0),
      status: "active",
    },
  );
  return pickActionPermissions(rows[0]?.permissions);
}
