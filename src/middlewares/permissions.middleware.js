import * as CommonModel from "#shared/models/common.model.js";
import { failureResponse } from "#shared/utils/apiResponse.js";
import { isSuperAdminRole } from "#shared/utils/role.utils.js";
import { getRolePermissions } from "#shared/utils/roleAccess.js";
import { hasMenuAccess } from "#shared/utils/menuAccess.js";

export const requirePermission =
  (moduleKey, action) => async (req, res, next) => {
    try {
      if (isSuperAdminRole(req.user)) return next();
      const menus = await CommonModel.getMasterDetails("menu_master");
      const candidates = (
        Array.isArray(moduleKey) ? moduleKey : [moduleKey]
      ).map((key) => String(key).replace(/^\/+|\/+$/g, ""));
      const menu = menus.find(
        (row) =>
          candidates.includes(row.module_name) ||
          candidates.includes(String(row.menu_link).replace(/^\/+|\/+$/g, "")),
      );
      const permissions = await getRolePermissions(
        req.user.roleID,
        req.user.company_id,
      );
      if (!menu || !hasMenuAccess(menu.menu_id, menus, permissions, action)) {
        return failureResponse(res, {
          code: 2007,
          httpStatus: 403,
          message: "Permission denied",
        });
      }
      req.permissions = permissions;
      req.permissionMenuId = menu.menu_id;
      return next();
    } catch (error) {
      return failureResponse(res, {
        code: 2008,
        httpStatus: 500,
        message: error.message,
      });
    }
  };
