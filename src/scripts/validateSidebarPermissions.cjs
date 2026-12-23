const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const backendRoot = path.resolve(__dirname, "../..");
const req = createRequire(path.join(backendRoot, "package.json"));
req("dotenv").config({ path: path.join(backendRoot, ".env"), quiet: true });
const source = process.env.DB_NAME;
const scratch = source + "_sidebar_qa_" + Date.now();
const prefix = process.env.DB_PREFIX || "ab_";
const load = (file) =>
  import(pathToFileURL(path.join(backendRoot, "src", file)));
const originalLog = console.log;

(async () => {
  let db, pool, server;
  let scenarios = 0;
  try {
    assert.match(scratch, /^[a-zA-Z0-9_]+_sidebar_qa_\d+$/);
    db = await req("mysql2/promise").createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    });
    await db.query("CREATE DATABASE `" + scratch + "`");
    for (const table of [
      "menu_master",
      "admin",
      "user_role_master",
      "role_module_access",
      "module_access",
      "company_master",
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
    const common = await load("shared/models/common.model.js");
    const { hashPassword } = await load("shared/utils/password.js");
    const password = "Sidebar-fixture-2026!";
    const passwordHash = await hashPassword(password);
    for (const [roleID, roleName, slug] of [
      [1, "Admin", "admin"],
      [27, "Employee", "employee"],
      [28, "Super Admin", "super_admin"],
    ]) {
      await common.saveMasterDetails({
        table: "user_role_master",
        data: {
          roleID,
          roleName,
          slug,
          role: 0,
          groupID: 0,
          company_id: 0,
          created_by: 20,
          status: "active",
          isDelete: "N",
        },
      });
    }
    for (const [adminID, roleID] of [
      [17, 27],
      [18, 27],
      [19, 1],
      [20, 28],
    ]) {
      await common.saveMasterDetails({
        table: "admin",
        data: {
          adminID,
          roleID,
          userName: "sidebar-qa-" + adminID,
          email: "qa-" + adminID + "@example.invalid",
          password: passwordHash,
          company_id: null,
          created_by: 20,
          status: "active",
        },
      });
    }
    const menus = [
      {
        menu_id: 1,
        menu_name: "Settings",
        is_parent: 1,
        parent_menu_id: null,
        menu_index: 1,
      },
      {
        menu_id: 2,
        menu_name: "Users",
        menu_link: "users",
        module_name: "users",
        parent_menu_id: 1,
        menu_index: 1,
      },
      {
        menu_id: 3,
        menu_name: "Products",
        menu_link: "products",
        module_name: "products",
        parent_menu_id: 1,
        menu_index: 2,
      },
      {
        menu_id: 4,
        menu_name: "Nested",
        is_parent: 1,
        parent_menu_id: 1,
        menu_index: 3,
      },
      {
        menu_id: 5,
        menu_name: "Categories",
        menu_link: "categories",
        module_name: "categories",
        parent_menu_id: 4,
        menu_index: 1,
      },
      {
        menu_id: 6,
        menu_name: "Access Control",
        menu_link: "access-control",
        module_name: "access-control",
        parent_menu_id: null,
        menu_index: 2,
      },
    ];
    for (const menu of menus)
      await common.saveMasterDetails({
        table: "menu_master",
        data: {
          menu_link: "",
          table_name: "",
          is_parent: 0,
          status: "active",
          created_by: 20,
          ...menu,
        },
      });
    await common.saveMasterDetails({
      table: "module_access",
      data: {
        user_id: 17,
        company_id: 0,
        permissions: JSON.stringify({ 3: { view: true, edit: true } }),
        status: "active",
        created_by: 20,
      },
    });
    const express = req("express");
    const app = express();
    app.use(req("cors")({ origin: true, credentials: true }));
    app.use(req("cookie-parser")());
    app.use(express.json());
    const auth = (await load("modules/auth/auth.routes.js")).default;
    const bootstrap = (await load("modules/bootstrap/bootstrap.routes.js"))
      .default;
    const access = (await load("modules/module-access/module-access.routes.js"))
      .default;
    const { verifyToken } = await load("middlewares/auth.middleware.js");
    const { requirePermission } = await load(
      "middlewares/permissions.middleware.js",
    );
    app.use("/api/v1", auth, bootstrap);
    app.use("/api/v1/permissions", verifyToken, access);
    for (const moduleName of ["users", "products"])
      app.get(
        "/api/v1/probe/" + moduleName,
        verifyToken,
        requirePermission(moduleName, "view"),
        (_req, res) => res.json({ allowed: true }),
      );
    server = await new Promise((resolve) => {
      const live = app.listen(0, "127.0.0.1", () => resolve(live));
    });
    const origin = "http://127.0.0.1:" + server.address().port;
    console.log = (...values) => {
      if (values[0] instanceof Error) originalLog(values[0].message);
    };
    const request = async (route, { cookie, method = "GET", body } = {}) => {
      const response = await fetch(origin + "/api/v1" + route, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const payload = await response.json();
      return {
        status: response.status,
        body: payload,
        cookie: response.headers
          .getSetCookie()
          .find((value) => value.startsWith("access_token="))
          ?.split(";")[0],
      };
    };
    const login = async (id) => {
      const result = await request("/login", {
        method: "POST",
        body: { username: "sidebar-qa-" + id, password },
      });
      assert.equal(result.status, 200, result.body.message);
      assert.ok(result.cookie);
      return result.cookie;
    };
    assert.equal((await request("/get-permissions/17")).status, 401);
    scenarios++;
    const superCookie = await login(20);
    const employee = await login(17);
    const colleague = await login(18);
    const admin = await login(19);
    scenarios++;
    const roles = await request("/permissions/roles", { cookie: superCookie });
    assert.equal(roles.status, 200);
    assert.deepEqual(
      roles.body.data.map((role) => role.roleID),
      [1, 27],
    );
    scenarios++;
    const save = (role_id, permissions, cookie = superCookie) =>
      request("/permissions/save/" + role_id, {
        cookie,
        method: "POST",
        body: { role_id, company_id: 0, permissions },
      });
    const employeeGrants = {
      1: { view: true },
      2: { view: true, edit: true, fields: [{ editable: true }] },
      6: { view: true },
    };
    assert.equal((await save(27, employeeGrants)).status, 200);
    scenarios++;
    const permissions = await request("/get-permissions/17", {
      cookie: employee,
    });
    assert.equal(permissions.status, 200);
    assert.equal(permissions.body.data.permissions[2].edit, true);
    assert.equal(permissions.body.data.permissions[2].fields, undefined);
    assert.deepEqual(
      (await request("/get-permissions/18", { cookie: colleague })).body.data
        .permissions,
      permissions.body.data.permissions,
    );
    scenarios++;
    const tree = (
      await request("/get-menus", {
        cookie: employee,
        method: "POST",
        body: { getAll: "Y" },
      })
    ).body.data;
    assert.deepEqual(
      tree.map((menu) => menu.menu_id),
      [1, 6],
    );
    assert.deepEqual(
      tree[0].subMenu.map((menu) => menu.menu_id),
      [2],
    );
    scenarios++;
    assert.equal(
      (await request("/probe/users", { cookie: employee })).status,
      200,
    );
    assert.equal(
      (await request("/probe/products", { cookie: employee })).status,
      403,
    );
    scenarios++;
    assert.equal(
      (await request("/get-permissions/18", { cookie: employee })).status,
      403,
    );
    scenarios++;
    assert.equal((await save(27, employeeGrants, employee)).status, 403);
    scenarios++;
    assert.equal(
      (await request("/permissions/27?company_id=2", { cookie: employee }))
        .status,
      403,
    );
    scenarios++;
    assert.equal(
      (await save(1, { 1: { view: true }, 3: { view: true } })).status,
      200,
    );
    assert.equal(
      (await request("/probe/products", { cookie: admin })).status,
      200,
    );
    assert.equal(
      (await request("/probe/users", { cookie: admin })).status,
      403,
    );
    scenarios++;
    assert.equal(
      (await save(27, { 1: { view: true }, 6: { view: true } })).status,
      200,
    );
    const emptyParent = (
      await request("/get-menus", {
        cookie: employee,
        method: "POST",
        body: {},
      })
    ).body.data;
    assert.equal(emptyParent[0].menu_id, 1);
    assert.deepEqual(emptyParent[0].subMenu, []);
    scenarios++;
    assert.equal(
      (
        await save(27, {
          1: { view: false },
          2: { view: true },
          6: { view: true },
        })
      ).status,
      200,
    );
    const deniedParent = (
      await request("/get-menus", {
        cookie: employee,
        method: "POST",
        body: {},
      })
    ).body.data;
    assert.deepEqual(
      deniedParent.map((menu) => menu.menu_id),
      [6],
    );
    assert.equal(
      (await request("/probe/users", { cookie: employee })).status,
      403,
    );
    scenarios++;
    const catalog = await request("/permissions/menus", {
      cookie: superCookie,
    });
    assert.equal(catalog.status, 200);
    assert.equal(catalog.body.data[0].subMenu.length, 3);
    scenarios++;
    await common.updateMasterDetails({
      table: "user_role_master",
      where: { roleID: 27 },
      data: { status: "inactive" },
    });
    assert.equal(
      (await request("/get-permissions/17", { cookie: employee })).status,
      401,
    );
    scenarios++;
    // console.log = originalLog;
    // console.log(
    //   "PASS " +
    //     scenarios +
    //     " real HTTP scenarios: login, no-company role save/read, same-role users, independent roles, nested sidebar filtering, empty parent visibility, backend authorization, legacy user grant isolation, and inactive-role revocation.",
    // );
  } finally {
    // console.log = originalLog;
    if (server) await new Promise((resolve) => server.close(resolve));
    if (pool) await pool.end();
    if (db) {
      if (scratch !== source && /^[a-zA-Z0-9_]+_sidebar_qa_\d+$/.test(scratch))
        await db.query("DROP DATABASE IF EXISTS `" + scratch + "`");
      await db.end();
    }
  }
})().catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
