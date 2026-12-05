import test from "node:test";
import assert from "node:assert/strict";
import {
  hasMenuAccess,
  filterMenuTree,
  sanitizeMenuPermissions,
  pickActionPermissions,
} from "../../shared/utils/menuAccess.js";
import { buildMenuTree } from "../../shared/utils/menuTree.js";

const rows = [
  {
    menu_id: 1,
    is_parent: true,
    parent_menu_id: null,
    status: "active",
    menu_index: 1,
  },
  {
    menu_id: 2,
    is_parent: true,
    parent_menu_id: 1,
    status: "active",
    menu_index: 1,
  },
  {
    menu_id: 3,
    is_parent: false,
    parent_menu_id: 2,
    status: "active",
    menu_index: 1,
    menu_link: "users",
  },
  {
    menu_id: 4,
    is_parent: false,
    parent_menu_id: 1,
    status: "active",
    menu_index: 2,
    menu_link: "products",
  },
];
const grants = Object.fromEntries(
  rows.map((row) => [
    row.menu_id,
    { view: true, add: true, edit: true, delete: true },
  ]),
);

test("a denied parent hides its entire subtree despite child grants", () => {
  const denied = { ...grants, 1: { view: false } };
  assert.deepEqual(filterMenuTree(buildMenuTree(rows), rows, denied), []);
  assert.equal(hasMenuAccess(3, rows, denied, "edit"), false);
});
test("a permitted parent remains visible with no permitted children", () => {
  const tree = filterMenuTree(buildMenuTree(rows), rows, { 1: { view: true } });
  assert.equal(tree.length, 1);
  assert.equal(tree[0].menu_id, 1);
  assert.deepEqual(tree[0].subMenu, []);
});
test("each child needs its own view; siblings stay independent", () => {
  const tree = filterMenuTree(buildMenuTree(rows), rows, {
    ...grants,
    3: { view: false },
  });
  assert.deepEqual(
    tree[0].subMenu.map((row) => row.menu_id),
    [2, 4],
  );
  assert.deepEqual(tree[0].subMenu[0].subMenu, []);
  assert.equal(hasMenuAccess(4, rows, grants, "edit"), true);
});
test("inactive ancestors and circular parent chains deny access", () => {
  assert.equal(
    hasMenuAccess(
      3,
      rows.map((row) =>
        row.menu_id === 2 ? { ...row, status: "inactive" } : row,
      ),
      grants,
    ),
    false,
  );
  assert.equal(
    hasMenuAccess(
      3,
      rows.map((row) =>
        row.menu_id === 1 ? { ...row, parent_menu_id: 2 } : row,
      ),
      grants,
    ),
    false,
  );
});
test("legacy and canonical hierarchy keys have equivalent access checks", () => {
  const legacy = rows.map(({ parent_menu_id, ...row }) => ({
    ...row,
    parent_id: parent_menu_id,
  }));
  assert.equal(hasMenuAccess(3, legacy, grants), true);
  assert.equal(
    hasMenuAccess(3, legacy, { ...grants, 2: { view: false } }),
    false,
  );
});
test("only four actions are stored; parent groups have view only", () => {
  const clean = sanitizeMenuPermissions(rows, {
    ...grants,
    3: { view: true, can_edit: "1", fields: [{ visible: true }], export: true },
  });
  assert.deepEqual(Object.keys(clean[3]), ["view", "add", "edit", "delete"]);
  assert.equal(clean[3].edit, true);
  assert.equal(clean[1].edit, false);
  assert.equal(hasMenuAccess(3, rows, grants, "export"), false);
  assert.deepEqual(pickActionPermissions("invalid json"), {});
});
