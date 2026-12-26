const db = require('../database');

// Raw SQL: role_id, permission_id and category_id are association columns, not
// attributes of the bare models. Multi-row statements keep seeding fast.

/** rows: [id, permission, system, category_id, grouped_under] */
const upsertPermissions = (rows) =>
  db.query(
    `INSERT INTO Permissions (id, permission, \`system\`, category_id, grouped_under)
     VALUES ${rows.map(() => '(?)').join(', ')}
     ON DUPLICATE KEY UPDATE
       permission = VALUES(permission),
       \`system\` = VALUES(\`system\`),
       category_id = VALUES(category_id),
       grouped_under = VALUES(grouped_under)`,
    { replacements: rows }
  );

/** rows: [role_id, permission_id, system]. Existing grants are left in place. */
const grantRolePermissions = (rows) =>
  db.query(
    `INSERT INTO RolePermissions (role_id, permission_id, \`system\`)
     VALUES ${rows.map(() => '(?)').join(', ')}
     ON DUPLICATE KEY UPDATE \`system\` = VALUES(\`system\`)`,
    { replacements: rows }
  );

/** Takes these permissions from every role and user but those of one role. */
async function keepOnlyWithRole(permissionIds, roleId) {
  await db.query('DELETE FROM RolePermissions WHERE permission_id IN (?) AND role_id <> ?', {
    replacements: [permissionIds, roleId],
  });
  await db.query(
    `DELETE UserPermissions FROM UserPermissions
       JOIN Users ON Users.id = UserPermissions.user_id
     WHERE UserPermissions.permission_id IN (?) AND Users.role_id <> ?`,
    { replacements: [permissionIds, roleId] }
  );
}

module.exports = { upsertPermissions, grantRolePermissions, keepOnlyWithRole };
