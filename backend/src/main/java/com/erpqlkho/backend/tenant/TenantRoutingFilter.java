package com.erpqlkho.backend.tenant;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

// Doc header X-Tenant (Cong ty: ORN/ACE/BEL) + X-Client (WEB/APP) -> TenantContext, chay TRUOC
// Spring Security (JwtAuthFilter can doc bang user cua DUNG database tenant de xac thuc token).
// Thieu X-Tenant -> tenant mac dinh (tuong thich client cu chua gui header). Gui sai ma tenant ->
// tu choi 400 ngay, KHONG doan bua sang tenant khac.
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
@RequiredArgsConstructor
public class TenantRoutingFilter extends OncePerRequestFilter {

    public static final String TENANT_HEADER = "X-Tenant";
    public static final String CLIENT_HEADER = "X-Client";

    private final TenantProperties tenantProperties;
    private final org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

        String requested = request.getHeader(TENANT_HEADER);
        TenantProperties.Tenant tenant;
        // Danh sach Cong ty (man Login) va preflight CORS khong phu thuoc tenant: trinh duyet con luu
        // ma cu (vd "ORI" truoc khi doi thanh "ORN") van phai lay duoc danh sach de chon lai.
        boolean tenantAgnostic = "OPTIONS".equalsIgnoreCase(request.getMethod())
                || "/api/tenants".equals(request.getRequestURI());
        if (requested == null || requested.isBlank() || tenantAgnostic) {
            tenant = tenantProperties.defaultTenant();
        } else {
            tenant = tenantProperties.find(requested.trim()).orElse(null);
            if (tenant == null) {
                reject(request, response, HttpServletResponse.SC_BAD_REQUEST,
                        "Ma cong ty khong hop le: " + requested.replaceAll("[^A-Za-z0-9_-]", ""));
                return;
            }
            // Cong ty bi tam ngung (SAAS.tenant.status = SUSPENDED): chan ngay, khong cham toi database cua ho.
            if (!tenant.isActive()) {
                reject(request, response, HttpServletResponse.SC_FORBIDDEN,
                        "Cong ty " + tenant.getCode() + " dang tam ngung su dung dich vu");
                return;
            }
        }

        String source = TenantContext.SOURCE_APP.equalsIgnoreCase(request.getHeader(CLIENT_HEADER))
                ? TenantContext.SOURCE_APP
                : TenantContext.SOURCE_WEB;

        TenantContext.set(tenant.getCode(), source);
        try {
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    // Filter nay chay TRUOC CORS cua Spring Security -> tu gan header CORS, neu khong trinh duyet chan
    // response va Frontend chi thay loi mang chung chung.
    private void reject(HttpServletRequest request, HttpServletResponse response, int status, String message)
            throws IOException {
        String origin = request.getHeader("Origin");
        if (origin != null && corsConfigurationSource != null) {
            var cors = corsConfigurationSource.getCorsConfiguration(request);
            if (cors != null && cors.checkOrigin(origin) != null) {
                response.setHeader("Access-Control-Allow-Origin", origin);
                response.setHeader("Vary", "Origin");
            }
        }
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"success\":false,\"message\":\"" + message + "\",\"data\":null}");
    }
}
