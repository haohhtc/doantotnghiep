package db.migration;

import com.erpqlkho.backend.auth.security.PermissionCatalog;
import com.erpqlkho.backend.auth.security.PermissionGrants;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

public class V69__role_permissions extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws SQLException {
        Connection connection = context.getConnection();
        try (var statement = connection.createStatement()) {
            statement.execute("ALTER TABLE role ADD COLUMN permissions TEXT NULL");
        }

        Map<Long, String> roles = new LinkedHashMap<>();
        try (var statement = connection.createStatement();
             var rows = statement.executeQuery("SELECT id, code FROM role")) {
            while (rows.next()) {
                roles.put(rows.getLong("id"), rows.getString("code"));
            }
        }

        for (var role : roles.entrySet()) {
            if (!"ADMIN".equals(role.getValue())) {
                migrateRole(connection, role.getKey(), role.getValue());
            }
        }

        try (var statement = connection.createStatement()) {
            statement.executeUpdate("UPDATE role SET permissions = '' WHERE permissions IS NULL");
            statement.execute("ALTER TABLE role MODIFY COLUMN permissions TEXT NOT NULL");
        }
    }

    private void migrateRole(Connection connection, long roleId, String roleCode) throws SQLException {
        Set<String> inherited = PermissionGrants.parse(PermissionCatalog.defaultCodesForRole(roleCode));
        Map<Long, Set<String>> users = new LinkedHashMap<>();
        try (var query = connection.prepareStatement("SELECT id, permissions FROM user WHERE role_id = ?")) {
            query.setLong(1, roleId);
            try (var rows = query.executeQuery()) {
                while (rows.next()) {
                    Set<String> grants = PermissionGrants.parse(rows.getString("permissions"));
                    // Promote defaults only when every existing user already has them.
                    inherited.retainAll(grants);
                    users.put(rows.getLong("id"), grants);
                }
            }
        }

        try (var update = connection.prepareStatement("UPDATE role SET permissions = ? WHERE id = ?")) {
            update.setString(1, String.join(",", inherited));
            update.setLong(2, roleId);
            update.executeUpdate();
        }

        if (inherited.isEmpty()) {
            return;
        }
        try (var update = connection.prepareStatement("UPDATE user SET permissions = ? WHERE id = ?")) {
            for (var user : users.entrySet()) {
                user.getValue().removeAll(inherited);
                update.setString(1, String.join(",", user.getValue()));
                update.setLong(2, user.getKey());
                update.addBatch();
            }
            update.executeBatch();
        }
    }
}
