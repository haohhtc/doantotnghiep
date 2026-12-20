package com.erpqlkho.backend.tenant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// Dam bao MOI bang cua database tenant co cot tenant_id = ma tenant trong SAAS.tenant.
//
// Cach lam KHONG anh huong code nghiep vu: cot NOT NULL co DEFAULT = ma tenant (ADD COLUMN ...
// ALGORITHM=INSTANT, khong khoa bang, khong chep lai du lieu). Hibernate chi INSERT cac cot da map nen
// MySQL tu dien tenant_id; ddl-auto=validate chi kiem tra cot da map nen cot thua khong gay loi.
//
// Chay LAI moi lan khoi dong (idempotent) nen tu "chua" duoc 2 truong hop:
//  - Migration moi tao bang moi -> bang do tu duoc them tenant_id o lan khoi dong ke tiep.
//  - Database tenant moi nhan ban tu WEB_ORN (provision-tenant.sh) mang DEFAULT cua ORN -> tu sua ve
//    dung ma tenant va cap nhat lai cac dong da chep sang.
public final class TenantColumnEnsurer {

    private static final Logger log = LoggerFactory.getLogger(TenantColumnEnsurer.class);

    public static final String COLUMN = "tenant_id";

    private TenantColumnEnsurer() {
    }

    public static void ensure(DataSource ds, String database, int tenantId) {
        try (Connection c = ds.getConnection()) {
            List<String> tables = new ArrayList<>();
            try (PreparedStatement ps = c.prepareStatement(
                    "SELECT TABLE_NAME FROM information_schema.TABLES "
                            + "WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> 'flyway_schema_history'")) {
                ps.setString(1, database);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) tables.add(rs.getString(1));
                }
            }

            Map<String, String> defaults = new HashMap<>();
            try (PreparedStatement ps = c.prepareStatement(
                    "SELECT TABLE_NAME, COLUMN_DEFAULT FROM information_schema.COLUMNS "
                            + "WHERE TABLE_SCHEMA = ? AND COLUMN_NAME = ?")) {
                ps.setString(1, database);
                ps.setString(2, COLUMN);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) defaults.put(rs.getString(1), rs.getString(2));
                }
            }

            int added = 0;
            int fixed = 0;
            try (Statement st = c.createStatement()) {
                for (String table : tables) {
                    if (!defaults.containsKey(table)) {
                        addColumn(st, table, tenantId);
                        added++;
                    } else if (!String.valueOf(tenantId).equals(defaults.get(table))) {
                        st.execute("ALTER TABLE `" + table + "` ALTER COLUMN " + COLUMN + " SET DEFAULT " + tenantId);
                        st.executeUpdate("UPDATE `" + table + "` SET " + COLUMN + " = " + tenantId
                                + " WHERE " + COLUMN + " <> " + tenantId);
                        fixed++;
                    }
                }
            }
            if (added > 0 || fixed > 0) {
                log.info("{}: them cot {} vao {} bang, chinh lai {} bang (tenant_id={})",
                        database, COLUMN, added, fixed, tenantId);
            }
        } catch (SQLException e) {
            // Khong chan khoi dong: cot tenant_id chi la du lieu quan tri, nghiep vu khong phu thuoc vao no.
            log.warn("{}: khong dam bao duoc cot {} ({})", database, COLUMN, e.getMessage());
        }
    }

    private static void addColumn(Statement st, String table, int tenantId) throws SQLException {
        String ddl = "ALTER TABLE `" + table + "` ADD COLUMN " + COLUMN + " INT NOT NULL DEFAULT " + tenantId;
        try {
            st.execute(ddl + ", ALGORITHM=INSTANT");
        } catch (SQLException instantUnsupported) {
            st.execute(ddl);
        }
    }
}
