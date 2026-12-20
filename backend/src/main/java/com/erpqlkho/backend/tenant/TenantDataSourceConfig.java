package com.erpqlkho.backend.tenant;

import com.zaxxer.hikari.HikariDataSource;
import org.flywaydb.core.Flyway;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import javax.sql.DataSource;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// Thay cho datasource don le cua Spring Boot: tao 1 connection pool cho MOI database vat ly cua
// MOI tenant (WEB_ORN, WEB_ACE, WEB_BEL; + APP_* khi bat tenantAppDbEnabled), gom vao 1
// TenantRoutingDataSource @Primary - JPA/Repository dung binh thuong, khong biet gi ve tenant.
//
// Flyway: tat che do tu chay cua Spring Boot (spring.flyway.enabled=false) vi no chi chay tren
// datasource @Primary (= chi 1 tenant mac dinh). O day tu migrate TUNG database luc khoi dong - de
// cac migration MOI (V64+) ve sau tu ap dung cho ca 3 tenant. Database tenant moi KHONG tu tao o
// day (chay lai lich su migration tu dau se loi - xem scripts/provision-tenant.sh) - thieu thi bao loi.
@Configuration
public class TenantDataSourceConfig {

    private static final Logger log = LoggerFactory.getLogger(TenantDataSourceConfig.class);

    @Value("${OLTP_DB_HOST:localhost}")
    private String host;

    @Value("${OLTP_DB_PORT:3306}")
    private String port;

    @Value("${OLTP_DB_USER:erp_user}")
    private String username;

    @Value("${OLTP_DB_PASSWORD:erp_password}")
    private String password;

    @Bean
    @Primary
    public DataSource dataSource(TenantProperties tenantProperties) {
        // Danh sach Cong ty uu tien lay tu database quan ly SAAS; khong co thi giu app.tenants (application.yml).
        List<TenantProperties.Tenant> fromCatalog = TenantCatalog.load(
                tenantProperties.getSaasDb(), host, port, username, password);
        if (fromCatalog != null) {
            tenantProperties.setTenants(fromCatalog);
        } else {
            int next = 1;
            for (TenantProperties.Tenant t : tenantProperties.getTenants()) {
                if (t.getId() == null) t.setId(next);
                next++;
            }
        }

        Map<Object, Object> targets = new HashMap<>();
        for (TenantProperties.Tenant tenant : tenantProperties.getTenants()) {
            targets.put(TenantContext.routingKey(tenant.getCode(), TenantContext.SOURCE_WEB),
                    buildAndMigrate(tenant.getCode() + "_WEB", tenant.getWebDb(), tenant.getId(), tenantProperties));
            if (tenantProperties.isTenantAppDbEnabled()) {
                targets.put(TenantContext.routingKey(tenant.getCode(), TenantContext.SOURCE_APP),
                        buildAndMigrate(tenant.getCode() + "_APP", tenant.getAppDb(), tenant.getId(), tenantProperties));
            }
        }

        String defaultCode = tenantProperties.defaultTenant().getCode();
        TenantRoutingDataSource routing = new TenantRoutingDataSource(defaultCode,
                targets.keySet().stream().map(Object::toString).collect(java.util.stream.Collectors.toSet()));
        routing.setTargetDataSources(targets);
        routing.setDefaultTargetDataSource(targets.get(TenantContext.routingKey(defaultCode, TenantContext.SOURCE_WEB)));
        routing.setLenientFallback(false);
        routing.afterPropertiesSet();
        return routing;
    }

    private DataSource buildAndMigrate(String poolName, String database, int tenantId, TenantProperties props) {
        HikariDataSource ds = new HikariDataSource();
        ds.setPoolName(poolName);
        ds.setJdbcUrl("jdbc:mysql://" + host + ":" + port + "/" + database
                + "?useSSL=false&serverTimezone=Asia/Ho_Chi_Minh&allowPublicKeyRetrieval=true");
        ds.setUsername(username);
        ds.setPassword(password);
        // 3 tenant x (Web [+ App]) pool cung tro vao 1 MySQL server - giu nho de khong vuot
        // max_connections mac dinh (151) cua MySQL.
        ds.setMaximumPoolSize(5);
        ds.setMinimumIdle(1);

        log.info("Flyway migrate database {} ({})", database, poolName);
        Flyway.configure()
                .dataSource(ds)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .load()
                .migrate();
        if (props.isTenantIdColumnEnabled()) {
            TenantColumnEnsurer.ensure(ds, database, tenantId);
        }
        return ds;
    }
}
