package com.erpqlkho.backend.saas;

import com.erpqlkho.backend.common.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

// Khoa tai khoan khi dang nhap sai lien tiep + ghi nhat ky dang nhap TAP TRUNG vao SAAS.login_audit.
// Chinh sach theo tung cong ty (SAAS.tenant.max_failed_logins / lockout_minutes).
// Moi loi o day (SAAS hong, thieu bang...) bi nuot: bao ve dang nhap khong duoc phep lam hong dang nhap.
@Service
public class LoginGuard {

    private static final Logger log = LoggerFactory.getLogger(LoginGuard.class);

    private final SaasStore saas;

    public LoginGuard(SaasStore saas) {
        this.saas = saas;
    }

    // Goi TRUOC khi kiem tra mat khau. Dang bi khoa -> ghi nhan lan thu + nem 429.
    public void assertNotLocked(String tenantCode, String username, HttpServletRequest request) {
        if (!saas.available() || tenantCode == null || username == null) return;
        try {
            List<Map<String, Object>> policy = saas.jdbc().queryForList(
                    "SELECT max_failed_logins, lockout_minutes FROM tenant WHERE code = ?", tenantCode);
            if (policy.isEmpty()) return;
            int max = ((Number) policy.get(0).get("max_failed_logins")).intValue();
            int minutes = ((Number) policy.get(0).get("lockout_minutes")).intValue();
            if (max <= 0) return;

            // Chi dem lan sai SAU lan dang nhap thanh cong gan nhat va trong cua so khoa.
            Map<String, Object> row = saas.jdbc().queryForMap(
                    "SELECT COUNT(*) AS fails, "
                            + "       COALESCE(TIMESTAMPDIFF(MINUTE, NOW(), DATE_ADD(MAX(created_at), INTERVAL ? MINUTE)), 0) AS left_min "
                            + "FROM login_audit "
                            + "WHERE tenant_code = ? AND username = ? AND success = 0 AND reason = 'BAD_CREDENTIALS' "
                            + "  AND created_at > GREATEST(DATE_SUB(NOW(), INTERVAL ? MINUTE), "
                            + "      COALESCE((SELECT MAX(created_at) FROM login_audit "
                            + "                WHERE tenant_code = ? AND username = ? AND success = 1), TIMESTAMP('1970-01-02')))",
                    minutes, tenantCode, username, minutes, tenantCode, username);
            int fails = ((Number) row.get("fails")).intValue();
            if (fails >= max) {
                int left = Math.max(1, ((Number) row.get("left_min")).intValue() + 1);
                record(tenantCode, username, false, "LOCKED", request);
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                        "Tai khoan tam khoa do dang nhap sai " + max + " lan. Thu lai sau " + left + " phut");
            }
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.warn("LoginGuard bo qua (khong kiem tra duoc khoa tai khoan): {}", e.getMessage());
        }
    }

    public void record(String tenantCode, String username, boolean success, String reason, HttpServletRequest request) {
        if (!saas.available() || tenantCode == null || username == null) return;
        try {
            String ip = null;
            String agent = null;
            if (request != null) {
                String fwd = request.getHeader("X-Forwarded-For");
                ip = fwd != null && !fwd.isBlank() ? fwd.split(",")[0].trim() : request.getRemoteAddr();
                agent = request.getHeader("User-Agent");
            }
            saas.jdbc().update(
                    "INSERT INTO login_audit (tenant_code, username, success, reason, ip_address, user_agent) "
                            + "VALUES (?, ?, ?, ?, ?, ?)",
                    tenantCode, cut(username, 100), success ? 1 : 0, reason, cut(ip, 64), cut(agent, 255));
        } catch (Exception e) {
            log.warn("Khong ghi duoc nhat ky dang nhap SAAS: {}", e.getMessage());
        }
    }

    private static String cut(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }
}
