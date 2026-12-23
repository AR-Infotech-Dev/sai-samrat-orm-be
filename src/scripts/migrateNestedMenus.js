import { query, DB_PREFIX, getDbPool } from "../config/database.js";
import { pathToFileURL } from "node:url";

// Additive and rerunnable. User-specific grants are deliberately not promoted to roles.
export async function migrateNestedMenus() {
  const table = "`" + DB_PREFIX + "menu_master`";
  const columns = new Set(
    (await query("SHOW COLUMNS FROM " + table)).map((row) => row.Field),
  );
  const changes = [];
  if (!columns.has("is_parent"))
    changes.push("ADD COLUMN is_parent TINYINT(1) NOT NULL DEFAULT 0");
  if (!columns.has("parent_menu_id"))
    changes.push("ADD COLUMN parent_menu_id INT NULL DEFAULT NULL");
  if (changes.length)
    await query("ALTER TABLE " + table + " " + changes.join(", "));
  const indexes = await query("SHOW INDEX FROM " + table);
  if (!indexes.some((index) => index.Key_name === "idx_menu_parent_order")) {
    await query(
      "ALTER TABLE " +
        table +
        " ADD INDEX idx_menu_parent_order (parent_menu_id,menu_index)",
    );
  }
  await query(`CREATE TABLE IF NOT EXISTS \`${DB_PREFIX}role_module_access\` (
    access_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    role_id INT NOT NULL, company_id INT NOT NULL, permissions JSON NULL,
    created_by INT NULL, created_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modified_by INT NULL, modified_date DATETIME NULL,
    status ENUM('active','inactive','delete') NOT NULL DEFAULT 'active',
    UNIQUE KEY uq_role_company (role_id,company_id)
  ) ENGINE=InnoDB`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await migrateNestedMenus();
    // console.log("Nested menu and role permission schema ready.");
  } finally {
    await getDbPool().end();
  }
}
