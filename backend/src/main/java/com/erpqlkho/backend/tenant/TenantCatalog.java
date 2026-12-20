package com.erpqlkho.backend.tenant;

import org.flywaydb.core.Flyway;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

// Doc danh sach Cong ty tu database quan ly SAAS (bang tenant) - "so dang ky khach hang" cua nguoi ban
// phan mem. Tu migrate SAAS (db/saas) luc khoi dong. SAAS chua co / khong ket noi duoc -> tra null,
// TenantDataSourceConfig dung danh sach app.tenants trong application.yml (he thong van chay nhu cu).
public final class TenantCatalog {

    private static final Logger log = LoggerFactory.getLogger(TenantCatalog.class);

    private TenantCatalog() {
    }

    public static List<TenantProperties.Tenant> load(String saasDb, String host, String port,
                                                     String username, String password) {
        String url = "jdbc:mysql://" + host + ":" + port + "/" + saasDb
                + "?useSSL=false&serverTimezone=Asia/Ho_Chi_Minh&allowPublicKeyRetrieval=true";
        try {
            Flyway.configure()
                    .dataSource(url, username, password)
                    .locations("classpath:db/saas")
                    .baselineOnMigrate(true)
                    .load()
                    .migrate();

            List<TenantProperties.Tenant> tenants = new ArrayList<>();
            try (Connection c = DriverManager.getConnection(url, username, password);
                 Statement st = c.createStatement();
                 ResultSet rs = st.executeQuery(
                         "SELECT tenant_id, code, name, status, web_db, dwh_db, app_db FROM tenant ORDER BY tenant_id")) {
                while (rs.next()) {
                    TenantProperties.Tenant t = new TenantProperties.Tenant();
                    t.setId(rs.getInt("tenant_id"));
                    t.setCode(rs.getString("code"));
                    t.setName(rs.getString("name"));
                    t.setStatus(rs.getString("status"));
                    t.setWebDb(rs.getString("web_db"));
                    t.setDwhDb(rs.getString("dwh_db"));
                    t.setAppDb(rs.getString("app_db"));
                    tenants.add(t);
                }
            }
            if (tenants.isEmpty()) {
                log.warn("SAAS.tenant trong - dung danh sach app.tenants trong application.yml");
                return null;
            }
            log.info("Nap {} Cong ty tu database quan ly {}", tenants.size(), saasDb);
            return tenants;
        } catch (RuntimeException | SQLException e) {
            log.warn("Khong doc duoc database quan ly {} ({}) - dung danh sach app.tenants trong application.yml. "
                    + "Chay scripts/provision-saas.sh de tao SAAS.", saasDb, e.getMessage());
            return null;
        }
    }
}
