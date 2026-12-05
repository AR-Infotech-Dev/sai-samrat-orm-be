export const isParentMenu = (menu) =>
  [true, 1, "1", "true", "yes"].includes(menu?.is_parent);
export const menuId = (menu) =>
  String(menu?.menu_id ?? menu?.menuID ?? menu?.id);
export const parentId = (menu) =>
  String(
    (menu && "parent_menu_id" in menu
      ? menu.parent_menu_id
      : (menu?.parent_id ?? menu?.parentID)) || 0,
  );
export function buildMenuTree(menus = []) {
  const nodes = new Map();
  function collect(rows, inheritedParent = "0") {
    for (const row of rows) {
      const id = menuId(row);
      if (nodes.has(id)) continue;
      const parent = parentId(row) !== "0" ? parentId(row) : inheritedParent;
      nodes.set(id, {
        ...row,
        parent_menu_id: parent === "0" ? null : parent,
        subMenu: [],
      });
      collect(row.subMenu || row.submenu || row.children || [], id);
    }
  }
  collect(menus);
  const roots = [];
  for (const node of nodes.values()) {
    const seen = new Set([menuId(node)]);
    let ancestor = parentId(node),
      cyclic = false;
    while (nodes.has(ancestor)) {
      if (seen.has(ancestor)) {
        cyclic = true;
        break;
      }
      seen.add(ancestor);
      ancestor = parentId(nodes.get(ancestor));
    }
    const parent = nodes.get(parentId(node));
    if (parent && !cyclic) parent.subMenu.push(node);
    else roots.push(node);
  }
  const sort = (rows) =>
    rows
      .sort(
        (a, b) =>
          Number(a.menu_index ?? 999) - Number(b.menu_index ?? 999) ||
          Number(menuId(a)) - Number(menuId(b)),
      )
      .map((row) => ({ ...row, subMenu: sort(row.subMenu) }));
  return sort(roots);
}
