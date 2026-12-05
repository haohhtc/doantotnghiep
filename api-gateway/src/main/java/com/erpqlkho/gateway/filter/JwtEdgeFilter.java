package com.erpqlkho.gateway.filter;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.List;
import java.util.Map;

// Xac thuc o BIEN (edge authentication): request /api/** khong co JWT hop le bi tu choi 401 ngay tai
// Gateway, khong toi duoc Backend hay AI service -> giam tai + 1 cho kiem soat chung. Day la lop
// bao ve THEM: Backend (Spring Security) va AI service (common/auth_scope.py) VAN tu kiem token va
// phan quyen chi tiet (vai tro, chi nhanh) nhu cu - Gateway chi chan request khong dang nhap/gia mao.
// Cung secret + thuat toan voi Backend (jjwt chon HS256/384/512 theo do dai secret).
@Component
public class JwtEdgeFilter implements GlobalFilter, Ordered {

    // Khop cac duong dan Backend dang permitAll (xem backend SecurityConfig).
    private static final List<String> PUBLIC_PREFIXES = List.of("/api/auth/", "/ws", "/actuator", "/fallback");
    private static final Map<String, String> HMAC_ALGS = Map.of(
            "HS256", "HmacSHA256", "HS384", "HmacSHA384", "HS512", "HmacSHA512");

    private final byte[] secret;
    private final ObjectMapper mapper = new ObjectMapper();

    public JwtEdgeFilter(@Value("${app.jwt.secret}") String secret) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getRawPath();
        if (!path.startsWith("/api/") || isPublic(request, path)) {
            return chain.filter(exchange);
        }
        String auth = request.getHeaders().getFirst("Authorization");
        if (auth == null || !auth.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return reject(exchange, "Chua dang nhap (thieu token)");
        }
        String error = verify(auth.substring(7).trim());
        return error == null ? chain.filter(exchange) : reject(exchange, error);
    }

    private boolean isPublic(ServerHttpRequest request, String path) {
        if (HttpMethod.OPTIONS.equals(request.getMethod())) return true;
        if (HttpMethod.GET.equals(request.getMethod()) && path.equals("/api/tenants")) return true;
        return PUBLIC_PREFIXES.stream().anyMatch(path::startsWith);
    }

    /** null = hop le; nguoc lai la ly do tu choi. */
    String verify(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) return "Token khong dung dinh dang";
            Base64.Decoder dec = Base64.getUrlDecoder();
            JsonNode header = mapper.readTree(dec.decode(parts[0]));
            String alg = HMAC_ALGS.get(header.path("alg").asText());
            if (alg == null) return "Thuat toan ky token khong duoc chap nhan";
            Mac mac = Mac.getInstance(alg);
            mac.init(new SecretKeySpec(secret, alg));
            byte[] expected = mac.doFinal((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
            if (!MessageDigest.isEqual(expected, dec.decode(parts[2]))) return "Chu ky token khong hop le";
            JsonNode payload = mapper.readTree(dec.decode(parts[1]));
            if (payload.has("exp") && payload.get("exp").asLong() * 1000 < System.currentTimeMillis()) {
                return "Token da het han, vui long dang nhap lai";
            }
            return null;
        } catch (Exception e) {
            return "Token khong hop le";
        }
    }

    private Mono<Void> reject(ServerWebExchange exchange, String message) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.UNAUTHORIZED);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        byte[] body = ("{\"success\":false,\"message\":\"" + message + "\",\"detail\":\"" + message
                + "\",\"data\":null,\"source\":\"api-gateway\"}").getBytes(StandardCharsets.UTF_8);
        DataBuffer buffer = response.bufferFactory().wrap(body);
        return response.writeWith(Mono.just(buffer));
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }
}
