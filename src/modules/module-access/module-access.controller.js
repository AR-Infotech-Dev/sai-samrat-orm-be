import { getMenuCatalog } from "../menus/menus.access.service.js";
import * as CommonModel from "#shared/models/common.model.js";
import { successResponse, failureResponse } from "#shared/utils/apiResponse.js";
import { getRolePermissions } from "#shared/utils/roleAccess.js";
import {
  sanitizeMenuPermissions,
  pickActionPermissions,
} from "#shared/utils/menuAccess.js";
import { isSuperAdminRole } from "#shared/utils/role.utils.js";
import { saveRoleAccess } from "./module-access.model.js";

const invalid = (message, status = 400) =>
  Object.assign(new Error(message), { status });
const fail = (res, error) =>
  failureResponse(res, {
    code: 2001,
    httpStatus: error.status || 500,
    message: error.message,
  });
const positiveId = (value) =>
  /^\d+$/.test(String(value)) &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) > 0;

async function resolveScope(req) {
  const roleId = Number(req.params.id);
  const roles = await CommonModel.getMasterDetails("user_role_master", "*", {
    roleID: roleId,
    status: "active",
    isDelete: "N",
  });
  if (!positiveId(req.params.id) || !roles.length)
    throw invalid("Role not found", 404);
  const role = roles[0];
  if (isSuperAdminRole(role.slug))
    throw invalid("Super Admin already has full access", 403);
  const companyId = Number(
    req.body?.company_id ??
      req.query?.company_id ??
      (role.company_id || req.user.company_id || 0),
  );
  if (!Number.isSafeInteger(companyId) || companyId < 0)
    throw invalid("Invalid company");
  if (
    !isSuperAdminRole(req.user) &&
    companyId !== Number(req.user.company_id || 0)
  )
    throw invalid("Company access denied", 403);
  if (Number(role.company_id) && Number(role.company_id) !== companyId)
    throw invalid("Role is not available in this company", 403);
  if (companyId) {
    const companies = await CommonModel.getMasterDetails(
      "company_master",
      "company_id",
      { company_id: companyId, status: "active" },
    );
    if (!companies.length) throw invalid("Company not found", 404);
  }
  return { roleId, companyId };
}

export async function listAccessRoles(req, res) {
  try {
    const where = ["t.status = 'active'", "t.isDelete = 'N'"];
    const values = [];
    if (!isSuperAdminRole(req.user)) {
      where.push("(t.company_id = 0 OR t.company_id = ?)");
      values.push(req.user.company_id || 0);
    }
    const rows = await CommonModel.GetMasterListDetails({
      table: "user_role_master",
      select: "t.roleID,t.roleName,t.company_id,t.slug",
      where,
      values,
      other: { orderBy: "t.roleName", order: "ASC" },
    });
    return successResponse(res, {
      code: 1004,
      data: { data: rows.filter((role) => !isSuperAdminRole(role.slug)) },
    });
  } catch (error) {
    return fail(res, error);
  }
}

export async function getModulesAccess(req, res) {
  try {
    const { roleId, companyId } = await resolveScope(req);
    const permissions = await getRolePermissions(roleId, companyId);
    return successResponse(res, {
      code: 1004,
      data: { data: { role_id: roleId, company_id: companyId, permissions } },
    });
  } catch (error) {
    return fail(res, error);
  }
}

export async function getMyPermissions(req, res) {
  try {
    if (String(req.params.id) !== String(req.user.adminID))
      throw invalid("Permission access denied", 403);
    const menus = await CommonModel.getMasterDetails(
      "menu_master",
      "menu_id,parent_menu_id,is_parent,status",
    );
    const raw = isSuperAdminRole(req.user)
      ? Object.fromEntries(
          menus.map((menu) => [
            menu.menu_id,
            { view: true, add: true, edit: true, delete: true },
          ]),
        )
      : await getRolePermissions(req.user.roleID, req.user.company_id);
    return successResponse(res, {
      code: 1004,
      data: {
        data: {
          role_id: req.user.roleID,
          permissions: sanitizeMenuPermissions(menus, raw),
        },
      },
    });
  } catch (error) {
    return fail(res, error);
  }
}

export async function saveModulesAccess(req, res) {
  try {
    const scope = await resolveScope(req);
    if ("user_id" in req.body)
      throw invalid("Permissions must be assigned to a role");
    if (
      req.body.role_id !== undefined &&
      Number(req.body.role_id) !== scope.roleId
    )
      throw invalid("Role ID does not match");
    const raw = req.body.permissions;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw invalid("Permissions must be a JSON object");
    await saveRoleAccess({
      ...scope,
      permissions: pickActionPermissions(raw),
      actorId: req.user.adminID,
    });
    return successResponse(res, {
      code: 1002,
      message: "Role permissions updated successfully",
      data: { data: { role_id: scope.roleId } },
    });
  } catch (error) {
    return fail(res, error);
  }
}

export async function listAccessMenus(req, res) {
  try {
    const { tree } = await getMenuCatalog();
    return successResponse(res, { code: 1004, data: { data: tree } });
  } catch (error) {
    return fail(res, error);
  }
}
