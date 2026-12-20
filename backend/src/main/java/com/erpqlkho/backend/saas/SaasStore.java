package com.erpqlkho.backend.saas;

import com.erpqlkho.backend.tenant.TenantProperties;
import com.zaxxer.hikari.HikariDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Connection;

// Cua vao database quan ly SAAS (nhat ky dang nhap, muc su dung...). SAAS chua co/khong ket noi duoc
// -> jdbc() tra null va moi tinh nang SAAS TU TAT (dang nhap, nghiep vu van chay nhu cu, khong loi).
@Component
public class SaasStore {

    private static final Logger log = LoggerFactory.getLogger(SaasStore.class);

    private final JdbcTemplate jdbc;

    public SaasStore(TenantProperties props,
                     @Value("${OLTP_DB_HOST:localhost}") String host,
                     @Value("${OLTP_DB_PORT:3306}") String port,
                     @Value("${OLTP_DB_USER:erp_user}") String user,
                     @Value("${OLTP_DB_PASSWORD:erp_password}") String password) {
        JdbcTemplate template = null;
        HikariDataSource ds = new HikariDataSource();
        try {
            ds.setPoolName("SAAS");
            ds.setJdbcUrl("jdbc:mysql://" + host + ":" + port + "/" + props.getSaasDb()
                    + "?useSSL=false&serverTimezone=Asia/Ho_Chi_Minh&allowPublicKeyRetrieval=true");
            ds.setUsername(user);
            ds.setPassword(password);
            ds.setMaximumPoolSize(3);
            ds.setMinimumIdle(0);
            ds.setConnectionTimeout(3000);
            ds.setInitializationFailTimeout(-1);
            try (Connection ignored = ds.getConnection()) {
                template = new JdbcTemplate(ds);
            }
        } catch (Exception e) {
            log.warn("Khong ket noi duoc database quan ly SAAS ({}) - tinh nang quan ly tenant tam tat", e.getMessage());
            ds.close();
        }
        this.jdbc = template;
    }

    public boolean available() {
        return jdbc != null;
    }

    public JdbcTemplate jdbc() {
        return jdbc;
    }
}
