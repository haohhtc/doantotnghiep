package com.erpqlkho.backend.tenant;

import com.erpqlkho.backend.common.response.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// Public (xem SecurityConfig) - man Login can danh sach nay de cho chon Cong ty truoc khi dang nhap.
// Chi tra ma + ten, KHONG tra ten database (chi tiet ha tang, client khong can biet).
@RestController
@RequestMapping("/api/tenants")
@RequiredArgsConstructor
public class TenantController {

    private final TenantProperties tenantProperties;

    public record TenantSummary(String code, String name) {}

    @GetMapping
    public ApiResponse<List<TenantSummary>> list() {
        return ApiResponse.ok(tenantProperties.getTenants().stream()
                .filter(TenantProperties.Tenant::isActive)
                .map(t -> new TenantSummary(t.getCode(), t.getName()))
                .toList());
    }
}
