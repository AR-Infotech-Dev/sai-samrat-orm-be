import * as CommonModel from "#shared/models/common.model.js";
import { buildMenuTree } from "#shared/utils/menuTree.js";
import {
  filterMenuTree,
  getFullMenuPermissions,
} from "#shared/utils/menuAccess.js";
import { getRolePermissions } from "#shared/utils/roleAccess.js";
import { isSuperAdminRole } from "#shared/utils/role.utils.js";
import { toMenuResponse } from "./menuHierarchy.js";

export async function getMenuCatalog() {
  const rows = await CommonModel.getMasterDetails("menu_master");
  return { rows, tree: buildMenuTree(rows.map(toMenuResponse)) };
}

export async function getSidebarMenus(user) {
  const { rows, tree } = await getMenuCatalog();
  const permissions = isSuperAdminRole(user)
    ? getFullMenuPermissions(rows)
    : await getRolePermissions(user.roleID, user.company_id);
  return filterMenuTree(tree, rows, permissions);
}
