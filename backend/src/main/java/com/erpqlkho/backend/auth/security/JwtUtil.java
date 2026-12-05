package com.erpqlkho.backend.auth.security;

import com.erpqlkho.backend.tenant.TenantContext;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Date;
import java.util.HexFormat;

@Component
public class JwtUtil {

    @Value("${app.jwt.secret}")
    private String secret;

    @Value("${app.jwt.expiration-ms}")
    private long expirationMs;

    private SecretKey key() {
        return Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    // Gan kem Cong ty (tenant) dang dang nhap - moi Cong ty 1 database rieng nhung CUNG secret ky
    // token, thieu claim nay thi token cap o Orion dung duoc o Acecook neu trung username (vd
    // "manager" co o ca 3 database) - xem JwtAuthFilter.
    // Them pham vi chi nhanh (ho + branches = ma chi nhanh duoc gan) - service Bao cao (Python,
    // ai-services/reports) tu kiem chu ky token va ep loc du lieu theo cac claim nay, khong tin
    // tham so branch_code Frontend gui len.
    public String generateToken(String username, String roleCode, boolean headOffice, java.util.List<String> branchCodes) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .subject(username)
                .claim("role", roleCode)
                .claim("tenant", TenantContext.getTenant())
                .claim("ho", headOffice)
                .claim("branches", branchCodes)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key())
                .compact();
    }

    public String extractUsername(String token) {
        return parseClaims(token).getSubject();
    }

    public String extractTenant(String token) {
        return parseClaims(token).get("tenant", String.class);
    }

    public boolean isValid(String token) {
        try {
            Claims claims = parseClaims(token);
            return claims.getExpiration().after(new Date());
        } catch (Exception e) {
            return false;
        }
    }

    private Claims parseClaims(String token) {
        return Jwts.parser().verifyWith(key()).build()
                .parseSignedClaims(token)
                .getPayload();
    }

    // Bam token (SHA-256) de luu vao active_session - KHONG bao gio luu token goc (V30, Login
    // Device Management) - xem tonghop.md.
    public static String hashToken(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 khong kha dung", e);
        }
    }
}
