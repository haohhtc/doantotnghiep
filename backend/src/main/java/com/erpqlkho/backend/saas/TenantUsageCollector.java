package com.erpqlkho.backend.saas;

import com.erpqlkho.backend.tenant.TenantContext;
import com.erpqlkho.backend.tenant.TenantProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;

// Thu thap muc su dung cua TUNG cong ty (so nguoi dung, chi nhanh, don hang, dung luong) -> SAAS.tenant_usage.
// View SAAS.v_tenant_billing dua tren anh chup moi nhat de tinh tien thang. Chay luc khoi dong + 02:00 moi dem.
// Doc du lieu cong ty qua DataSource dinh tuyen (TenantContext) nen KHONG the doc nham database cong ty khac.
@Component
public class TenantUsageCollector {

    private static final Logger log = LoggerFactory.getLogger(TenantUsageCollector.class);

    private final SaasStore saas;
    private final TenantProperties tenants;
    private final JdbcTemplate tenantJdbc;

    public TenantUsageCollector(SaasStore saas, TenantProperties tenants, DataSource routingDataSource) {
        this.saas = saas;
        this.tenants = tenants;
        this.tenantJdbc = new JdbcTemplate(routingDataSource);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        collect();
    }

    @Scheduled(cron = "0 0 2 * * *")
    public void collect() {
        if (!saas.available()) return;
        for (TenantProperties.Tenant t : tenants.getTenants()) {
            if (t.getId() == null) continue;
            try {
                TenantContext.set(t.getCode(), TenantContext.SOURCE_WEB);
                Integer users = tenantJdbc.queryForObject("SELECT COUNT(*) FROM user WHERE status = 'ACTIVE'", Integer.class);
                Integer branches = tenantJdbc.queryForObject("SELECT COUNT(*) FROM branch", Integer.class);
                Integer warehouses = tenantJdbc.queryForObject("SELECT COUNT(*) FROM warehouse", Integer.class);
                Integer customers = tenantJdbc.queryForObject("SELECT COUNT(*) FROM customer", Integer.class);
                Integer orders30 = tenantJdbc.queryForObject(
                        "SELECT COUNT(*) FROM sales_order WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)", Integer.class);
                Integer ordersAll = tenantJdbc.queryForObject("SELECT COUNT(*) FROM sales_order", Integer.class);
                Double sizeMb = tenantJdbc.queryForObject(
                        "SELECT COALESCE(SUM(DATA_LENGTH + INDEX_LENGTH), 0) / 1048576 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
                        Double.class, t.getWebDb());
                saas.jdbc().update(
                        "INSERT INTO tenant_usage (tenant_id, active_users, branches, warehouses, customers, orders_30d, orders_total, web_size_mb) "
                                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                        t.getId(), users, branches, warehouses, customers, orders30, ordersAll,
                        Math.round(sizeMb * 10) / 10.0);
            } catch (Exception e) {
                log.warn("Khong thu thap duoc muc su dung cua {}: {}", t.getCode(), e.getMessage());
            } finally {
                TenantContext.clear();
            }
        }
        log.info("Da thu thap muc su dung {} cong ty vao SAAS", tenants.getTenants().size());
    }
}
