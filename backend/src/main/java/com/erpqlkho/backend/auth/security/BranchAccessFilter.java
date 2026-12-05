package com.erpqlkho.backend.auth.security;

import com.erpqlkho.backend.user.entity.User;
import com.erpqlkho.backend.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Chan DU LIEU theo chi nhanh/NPP o Backend (khong chi an o Frontend) cho tai khoan KHONG phai cap
// HO (xem BranchAccess): adminNPP_xx chi doc/ghi duoc du lieu chi nhanh minh duoc gan.
//   1. Tham so ?branchId= / ?warehouseId= (va from/to) tro toi chi nhanh khong duoc gan -> 403.
//   2. Duong dan /api/branches/{id}/... cua chi nhanh khac -> 403.
//   3. GHI (POST/PUT/PATCH/DELETE):
//      - /api/<chung tu>/{id}/... (sua/xac nhan/huy/xoa): chung tu thuoc kho/chi nhanh khac -> 403.
//      - Body JSON tao moi co warehouseId/fromWarehouseId/branchId/salesOrderId/deliveryOrderId cua
//        chi nhanh khac -> 403 (Chuyen kho: chi can KHO NGUON thuoc chi nhanh minh).
//   4. GET .../search (danh sach phan trang, tong so do DB dem) khong gui branchId -> tu gan branchId
//      cua tai khoan (khi gan dung 1 chi nhanh) de tong so ban ghi dung pham vi.
//   5. Danh sach tra ve: BranchScopeResponseAdvice bo cac ban ghi chi nhanh/kho khong duoc gan.
// Tai khoan chua gan chi nhanh nao (vd NVBH cu tren App) giu nguyen hanh vi cu - khong loc.
// KHONG la @Component: neu la Bean, Spring Boot tu dang ky them 1 lan o chuoi filter servlet (chay
// TRUOC Spring Security, chua co Authentication) va OncePerRequestFilter se bo qua lan chay that.
public class BranchAccessFilter extends OncePerRequestFilter {

    private static final Pattern BRANCH_PATH = Pattern.compile("^/api/branches/(\\d+)(/.*)?$");
    private static final Pattern DOC_PATH = Pattern.compile("^/api/([a-z-]+)/(\\d+)(/.*)?$");
    private static final List<String> WAREHOUSE_PARAMS = List.of("warehouseId", "fromWarehouseId", "toWarehouseId");
    private static final int MAX_BODY = 2 * 1024 * 1024;

    // Chung tu -> SQL tra cac chi nhanh lien quan (theo id). Chuyen kho tra ca kho nguon + kho dich
    // (duoc thao tac neu 1 trong 2 thuoc chi nhanh minh - vd ben nhan xac nhan nhan hang).
    private static final Map<String, String> DOC_BRANCH_SQL = Map.ofEntries(
            Map.entry("sales-orders", "SELECT w.branch_id FROM sales_order d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("delivery-orders", "SELECT w.branch_id FROM delivery_order d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("invoices", "SELECT w.branch_id FROM invoice i LEFT JOIN sales_order s ON s.id = i.sales_order_id "
                    + "LEFT JOIN delivery_order d ON d.id = i.delivery_order_id "
                    + "JOIN warehouse w ON w.id = COALESCE(s.warehouse_id, d.warehouse_id) WHERE i.id = ?"),
            Map.entry("sales-returns", "SELECT w.branch_id FROM sales_return d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("goods-receipts", "SELECT w.branch_id FROM goods_receipt d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("goods-issues", "SELECT w.branch_id FROM goods_issue d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("purchase-requests", "SELECT w.branch_id FROM purchase_request d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("purchase-returns", "SELECT w.branch_id FROM purchase_return d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("stock-takes", "SELECT w.branch_id FROM stock_take d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("stock-receipts", "SELECT w.branch_id FROM stock_receipt d JOIN warehouse w ON w.id = d.warehouse_id WHERE d.id = ?"),
            Map.entry("inventory-transfers", "SELECT w.branch_id FROM inventory_transfer d JOIN warehouse w "
                    + "ON w.id IN (d.from_warehouse_id, d.to_warehouse_id) WHERE d.id = ?"),
            Map.entry("customers", "SELECT branch_id FROM customer WHERE id = ?"),
            Map.entry("route-masters", "SELECT branch_id FROM route_master WHERE id = ?"),
            Map.entry("warehouses", "SELECT branch_id FROM warehouse WHERE id = ?"));

    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public BranchAccessFilter(UserRepository userRepository, JdbcTemplate jdbcTemplate) {
        this.userRepository = userRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String uri = request.getRequestURI();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken
                || !uri.startsWith("/api/")) {
            chain.doFilter(request, response);
            return;
        }
        User user = userRepository.findByUsername(auth.getName()).orElse(null);
        Set<Long> allowed = BranchAccess.allowedBranchIds(user);
        if (allowed == null || allowed.isEmpty()) {
            chain.doFilter(request, response);
            return;
        }
        String method = request.getMethod();

        // 1 + 2: tham so / duong dan chi nhanh
        String branchParam = request.getParameter("branchId");
        if (branchParam != null && !branchParam.isBlank() && !isAllowed(parseLong(branchParam), allowed)) {
            deny(response, "Tai khoan khong duoc phan quyen chi nhanh nay");
            return;
        }
        Matcher m = BRANCH_PATH.matcher(uri);
        if (m.matches() && !isAllowed(Long.parseLong(m.group(1)), allowed)) {
            deny(response, "Tai khoan khong duoc phan quyen chi nhanh nay");
            return;
        }
        for (String p : WAREHOUSE_PARAMS) {
            if (!warehouseAllowed(request.getParameter(p), allowed)) {
                deny(response, "Tai khoan khong duoc phan quyen kho cua chi nhanh nay");
                return;
            }
        }

        HttpServletRequest effective = request;
        if (!"GET".equals(method) && !"OPTIONS".equals(method)) {
            // 3a: thao tac tren chung tu co san
            Matcher dm = DOC_PATH.matcher(uri);
            if (dm.matches() && DOC_BRANCH_SQL.containsKey(dm.group(1))) {
                List<Long> branches = jdbcTemplate.queryForList(DOC_BRANCH_SQL.get(dm.group(1)), Long.class, Long.parseLong(dm.group(2)));
                if (!branches.isEmpty() && branches.stream().noneMatch(allowed::contains)) {
                    deny(response, "Tai khoan khong duoc thao tac chung tu cua chi nhanh khac");
                    return;
                }
            }
            // 3b: body JSON tao/sua
            String contentType = request.getContentType();
            if (contentType != null && contentType.contains("json") && request.getContentLength() <= MAX_BODY) {
                byte[] body = request.getInputStream().readAllBytes();
                effective = new CachedBodyRequest(request, body);
                String violation = checkBody(body, allowed);
                if (violation != null) {
                    deny(response, violation);
                    return;
                }
            }
        } else if ("GET".equals(method) && uri.endsWith("/search") && (branchParam == null || branchParam.isBlank())
                && allowed.size() == 1) {
            // 4: tong so ban ghi phan trang dung pham vi chi nhanh
            effective = new ExtraParamRequest(request, "branchId", String.valueOf(allowed.iterator().next()));
        }

        // 5: loc tung ban ghi trong JSON tra ve (xem BranchScopeResponseAdvice).
        effective.setAttribute(BranchScopeResponseAdvice.ALLOWED_ATTR, allowed);
        chain.doFilter(effective, response);
    }

    private String checkBody(byte[] body, Set<Long> allowed) {
        if (body.length == 0) return null;
        JsonNode node;
        try {
            node = objectMapper.readTree(body);
        } catch (IOException e) {
            return null; // body khong phai JSON hop le - de Controller tu bao loi
        }
        if (node == null || !node.isObject()) return null;
        if (node.hasNonNull("branchId") && !isAllowed(node.get("branchId").asLong(), allowed)) {
            return "Tai khoan khong duoc phan quyen chi nhanh nay";
        }
        // Chuyen kho: kho NGUON phai thuoc chi nhanh minh (kho dich duoc phep la chi nhanh khac).
        String sourceWarehouse = node.hasNonNull("fromWarehouseId") ? node.get("fromWarehouseId").asText()
                : node.hasNonNull("warehouseId") ? node.get("warehouseId").asText() : null;
        if (!warehouseAllowed(sourceWarehouse, allowed)) {
            return "Tai khoan khong duoc phan quyen kho cua chi nhanh nay";
        }
        if (node.hasNonNull("salesOrderId") && !docAllowed("sales-orders", node.get("salesOrderId").asLong(), allowed)) {
            return "Tai khoan khong duoc thao tac don hang cua chi nhanh khac";
        }
        if (node.hasNonNull("deliveryOrderId") && !docAllowed("delivery-orders", node.get("deliveryOrderId").asLong(), allowed)) {
            return "Tai khoan khong duoc thao tac don giao hang cua chi nhanh khac";
        }
        return null;
    }

    private boolean docAllowed(String resource, long id, Set<Long> allowed) {
        List<Long> branches = jdbcTemplate.queryForList(DOC_BRANCH_SQL.get(resource), Long.class, id);
        return branches.isEmpty() || branches.stream().anyMatch(allowed::contains);
    }

    private boolean warehouseAllowed(String warehouseId, Set<Long> allowed) {
        if (warehouseId == null || warehouseId.isBlank()) return true;
        Long id = parseLong(warehouseId);
        if (id == null) return true;
        List<Long> ids = jdbcTemplate.queryForList("SELECT branch_id FROM warehouse WHERE id = ?", Long.class, id);
        return ids.isEmpty() || ids.get(0) == null || allowed.contains(ids.get(0));
    }

    private static boolean isAllowed(Long branchId, Set<Long> allowed) {
        return branchId != null && allowed.contains(branchId);
    }

    private static Long parseLong(String v) {
        try {
            return Long.parseLong(v.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static void deny(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("{\"success\":false,\"message\":\"" + message + "\",\"data\":null}");
    }

    // Request da doc body (de kiem tra) - tra lai body cho Controller doc tiep.
    private static final class CachedBodyRequest extends HttpServletRequestWrapper {
        private final byte[] body;

        CachedBodyRequest(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                }

                @Override
                public int read() {
                    return in.read();
                }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(new ByteArrayInputStream(body), StandardCharsets.UTF_8));
        }
    }

    private static final class ExtraParamRequest extends HttpServletRequestWrapper {
        private final Map<String, String[]> params;

        ExtraParamRequest(HttpServletRequest request, String name, String value) {
            super(request);
            this.params = new HashMap<>(request.getParameterMap());
            this.params.put(name, new String[]{value});
        }

        @Override
        public String getParameter(String n) {
            String[] v = params.get(n);
            return v == null || v.length == 0 ? null : v[0];
        }

        @Override
        public Map<String, String[]> getParameterMap() {
            return Collections.unmodifiableMap(params);
        }

        @Override
        public java.util.Enumeration<String> getParameterNames() {
            return Collections.enumeration(params.keySet());
        }

        @Override
        public String[] getParameterValues(String n) {
            return params.get(n);
        }
    }
}
