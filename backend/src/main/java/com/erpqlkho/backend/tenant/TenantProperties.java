package com.erpqlkho.backend.tenant;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

// Danh sach Cong ty (tenant) doc tu app.tenants trong application.yml. Nam NGOAI cac database
// tenant (khong luu trong WEB_* nao ca) vi phai biet danh sach nay TRUOC khi chon ket noi DB nao.
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app")
public class TenantProperties {

    private List<Tenant> tenants = new ArrayList<>();

    // Bat database App rieng (APP_*) - tat cho den khi co co che dong bo App<->Web, truoc do request
    // tu App (X-Client: APP) van dung chung database Web cua CUNG tenant.
    private boolean tenantAppDbEnabled = false;

    // Database QUAN LY tenant (SAAS) - so dang ky cac Cong ty khach hang, xem TenantCatalog.
    // Doc duoc thi danh sach tenant lay tu day (ghi de app.tenants); khong doc duoc thi dung app.tenants
    // trong application.yml nhu cu (phong khi chua tao SAAS / moi truong khac) -> khong lam hong he thong.
    private String saasDb = "SAAS";

    // Tu dong them cot tenant_id vao MOI bang cua tung database tenant (TenantColumnEnsurer). Tat = false.
    private boolean tenantIdColumnEnabled = true;

    public Optional<Tenant> find(String code) {
        if (code == null) return Optional.empty();
        return tenants.stream().filter(t -> t.getCode().equalsIgnoreCase(code)).findFirst();
    }

    public Tenant defaultTenant() {
        return tenants.get(0);
    }

    @Getter
    @Setter
    public static class Tenant {
        // Ma tenant_id trong SAAS.tenant - cung la gia tri cot tenant_id cua moi bang trong database cua cong ty.
        private Integer id;
        private String status = "ACTIVE";
        private String code;
        private String name;
        private String webDb;
        private String dwhDb;
        private String appDb;

        public boolean isActive() {
            return "ACTIVE".equalsIgnoreCase(status);
        }
    }
}
