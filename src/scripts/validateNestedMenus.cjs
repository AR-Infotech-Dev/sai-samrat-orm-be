const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const backendRoot = path.resolve(__dirname, "../..");
const req = createRequire(path.join(backendRoot, "package.json"));
req("dotenv").config({ path: path.join(backendRoot, ".env"), quiet: true });
const source = process.env.DB_NAME;
const scratch = source + "_menu_qa_" + Date.now();
const prefix = process.env.DB_PREFIX || "ab_";
const load = (file) =>
  import(pathToFileURL(path.resolve(backendRoot, "src", file)));
const silent = console.log;
(async () => {
  let db, pool;
  try {
    assert.match(scratch, /^[a-zA-Z0-9_]+_menu_qa_\d+$/);
    db = await req("mysql2/promise").createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    });
    await db.query("CREATE DATABASE `" + scratch + "`");
    for (const table of [
      "menu_master",
      "user_role_master",
      "company_master",
      "admin",
    ]) {
      await db.query(
        "CREATE TABLE `" +
          scratch +
          "`.`" +
          prefix +
          table +
          "` LIKE `" +
          source +
          "`.`" +
          prefix +
          table +
          "`",
      );
    }
    process.env.DB_NAME = scratch;
    const database = await load("config/database.js");
    pool = database.getDbPool();
    await (await load("scripts/migrateNestedMenus.js")).migrateNestedMenus();
    await (await load("scripts/migrateNestedMenus.js")).migrateNestedMenus();
    const model = await load("modules/menus/menus.model.js");
    const common = await load("shared/models/common.model.js");
    const hierarchy = await load("modules/menus/menuHierarchy.js");
    const roleModel = await load(
      "modules/module-access/module-access.model.js",
    );
    const roleAccess = await load("shared/utils/roleAccess.js");
    const accessController = await load(
      "modules/module-access/module-access.controller.js",
    );
    const permissionMiddleware = await load(
      "middlewares/permissions.middleware.js",
    );
    const fields = { created_by: 1, status: "active" };
    const parent = (
      await model.saveMenu({
        ...fields,
        menu_name: "QA Parent",
        is_parent: true,
        menu_link: "discard",
        module_name: "discard",
        table_name: "discard",
      })
    ).insertId;
    let parentRow = (
      await common.getMasterDetails("menu_master", "*", { menu_id: parent })
    )[0];
    assert.equal(parentRow.menu_link, "");
    assert.equal(parentRow.table_name, "");
    assert.equal(parentRow.module_name, null);
    const child = (
      await model.saveMenu({
        ...fields,
        menu_name: "QA Child",
        is_parent: false,
        parent_menu_id: parent,
        menu_link: "qa-child",
      })
    ).insertId;
    const sibling = (
      await model.saveMenu({
        ...fields,
        menu_name: "QA Sibling",
        menu_link: "qa-sibling",
        parent_menu_id: parent,
      })
    ).insertId;
    const subgroup = (
      await model.saveMenu({
        ...fields,
        menu_name: "QA Group",
        is_parent: true,
        parent_menu_id: parent,
      })
    ).insertId;
    await assert.rejects(
      model.saveMenu(
        { menu_name: "QA Parent", parent_menu_id: subgroup },
        parent,
      ),
      /itself/,
    );
    await assert.rejects(
      model.saveMenu(
        { menu_name: "QA Parent", parent_menu_id: parent },
        parent,
      ),
      /itself/,
    );
    await assert.rejects(
      model.saveMenu(
        { menu_name: "QA Parent", is_parent: false, menu_link: "qa-parent" },
        parent,
      ),
      /parent menu/,
    );
    await assert.rejects(
      model.saveMenu({
        ...fields,
        menu_name: "QA Invalid",
        menu_link: "qa-invalid",
        parent_menu_id: child,
      }),
      /parent menu/,
    );
    await assert.rejects(
      model.saveMenu({ ...fields, menu_name: "QA Missing link" }),
      /menu link/,
    );
    await assert.rejects(model.deleteMenus([parent]), /child menus/);
    let rows = await common.getMasterDetails("menu_master");
    let positions = rows.map((row) => ({
      menu_id: row.menu_id,
      parent_menu_id: row.parent_menu_id,
      menu_index: row.menu_index,
    }));
    const reordered = positions.map((row) =>
      row.menu_id === child
        ? { ...row, parent_menu_id: subgroup, menu_index: 1 }
        : row.menu_id === sibling
          ? { ...row, menu_index: 1 }
          : row.menu_id === subgroup
            ? { ...row, menu_index: 2 }
            : row,
    );
    await model.savePositions(reordered, 1);
    assert.equal(
      (await common.getMasterDetails("menu_master", "*", { menu_id: child }))[0]
        .parent_menu_id,
      subgroup,
    );
    await assert.rejects(model.savePositions(reordered.slice(1), 1), /Refresh/);
    await assert.rejects(
      model.savePositions(
        reordered.map((row) =>
          row.menu_id === parent ? { ...row, parent_menu_id: subgroup } : row,
        ),
        1,
      ),
      /itself/,
    );
    assert.equal(
      (
        await common.getMasterDetails("menu_master", "*", { menu_id: parent })
      )[0].parent_menu_id,
      null,
    );
    const listService = await load("modules/menus/menus.service.js");
    console.log = () => {};
    const listed = await listService.listMenuTree({
      filterData: { select: "t.*", where: ["t.menu_id = ?"], values: [child] },
      getAll: "Y",
    });
    assert.equal(listed.data[0].menu_id, parent);
    assert.equal(listed.data[0].subMenu[0].subMenu[0].menu_id, child);
    const role = await common.saveMasterDetails({
      table: "user_role_master",
      data: {
        roleName: "QA Role",
        role: 0,
        groupID: 0,
        slug: "qa_role",
        isDelete: "N",
        company_id: 1,
        ...fields,
      },
    });
    const other = await common.saveMasterDetails({
      table: "user_role_master",
      data: {
        roleName: "QA Other",
        role: 0,
        groupID: 0,
        slug: "qa_other",
        isDelete: "N",
        company_id: 1,
        ...fields,
      },
    });
    const grants = Object.fromEntries(
      [parent, child, sibling, subgroup].map((id) => [
        id,
        {
          view: true,
          add: true,
          edit: true,
          delete: true,
          fields: [{ visible: true }],
        },
      ]),
    );
    await roleModel.saveRoleAccess({
      roleId: role.insertId,
      companyId: 1,
      permissions: grants,
      actorId: 1,
    });
    let saved = await roleAccess.getRolePermissions(role.insertId, 1);
    assert.equal(saved[child].edit, true);
    assert.equal(saved[parent].edit, false);
    assert.equal(saved[child].fields, undefined);
    assert.deepEqual(await roleAccess.getRolePermissions(role.insertId, 2), {});
    assert.deepEqual(
      await roleAccess.getRolePermissions(other.insertId, 1),
      {},
    );
    const response = () => ({
      code: 0,
      payload: null,
      status(code) {
        this.code = code;
        return this;
      },
      json(payload) {
        this.payload = payload;
        return this;
      },
    });
    let allowed = false;
    const user = {
      adminID: 1,
      roleID: role.insertId,
      company_id: 1,
      role_slug: "qa_role",
    };
    await permissionMiddleware.requirePermission("qa-child", "edit")(
      { user },
      response(),
      () => {
        allowed = true;
      },
    );
    assert.equal(allowed, true);
    await roleModel.saveRoleAccess({
      roleId: role.insertId,
      companyId: 1,
      permissions: { ...grants, [parent]: { view: false } },
      actorId: 1,
    });
    saved = await roleAccess.getRolePermissions(role.insertId, 1);
    assert.deepEqual(saved, {});
    let denied = response();
    await permissionMiddleware.requirePermission("qa-child", "view")(
      { user },
      denied,
      () => assert.fail("Denied role gained access"),
    );
    assert.equal(denied.code, 403);
    const bootstrap = response();
    await accessController.getMyPermissions(
      { params: { id: 1 }, user },
      bootstrap,
    );
    assert.equal(bootstrap.code, 200);
    assert.deepEqual(bootstrap.payload.data.permissions, {});
    const impersonation = response();
    await accessController.getMyPermissions(
      { params: { id: 2 }, user },
      impersonation,
    );
    assert.equal(impersonation.code, 403);
    await model.deleteMenus([child, sibling, subgroup, parent]);
    assert.equal((await common.getMasterDetails("menu_master")).length, 0);
    console.log = silent;
    console.log(
      "PASS: migration rerun, parent creation, child assignment, nested sorting, transaction rollback, circular/self-parent prevention, deletion guards, ancestor-aware search tree, role/company isolation, field removal, API authorization, and bootstrap identity checks.",
    );
  } finally {
    console.log = silent;
    if (pool) await pool.end();
    if (db) {
      // Only the uniquely named scratch database created by this run is removed.
      if (scratch !== source && /^[a-zA-Z0-9_]+_menu_qa_\d+$/.test(scratch))
        await db.query("DROP DATABASE IF EXISTS `" + scratch + "`");
      await db.end();
    }
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
