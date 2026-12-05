package com.erpqlkho.backend.tenant;

import org.springframework.jdbc.datasource.lookup.AbstractRoutingDataSource;

import java.util.Set;

// Chon database vat ly theo TenantContext cua request hien tai (vd "ACE_WEB" -> WEB_ACE).
// Khong co request (luc khoi dong: Hibernate validate schema...) -> dung tenant mac dinh.
// App DB chua bat (truoc khi co dong bo App<->Web) -> nguon APP tam dung chung DB Web CUNG tenant,
// KHONG BAO GIO roi sang database cua tenant khac (lenientFallback=false o TenantDataSourceConfig).
public class TenantRoutingDataSource extends AbstractRoutingDataSource {

    private final String defaultTenantCode;
    private final Set<String> availableKeys;

    public TenantRoutingDataSource(String defaultTenantCode, Set<String> availableKeys) {
        this.defaultTenantCode = defaultTenantCode;
        this.availableKeys = availableKeys;
    }

    @Override
    protected Object determineCurrentLookupKey() {
        String tenant = TenantContext.getTenant();
        if (tenant == null) {
            tenant = defaultTenantCode;
        }
        String key = TenantContext.routingKey(tenant, TenantContext.getSource());
        if (!availableKeys.contains(key)) {
            key = TenantContext.routingKey(tenant, TenantContext.SOURCE_WEB);
        }
        return key;
    }
}
