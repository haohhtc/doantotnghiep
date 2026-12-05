package com.erpqlkho.backend.auth.security;

import com.erpqlkho.backend.category.branch.entity.Branch;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.common.response.ApiResponse;
import com.erpqlkho.backend.common.response.PageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// Lop chan DU LIEU cuoi cung theo chi nhanh/NPP (bo sung cho BranchAccessFilter): phan lon API danh
// sach tra TOAN BO ban ghi (Frontend tu loc theo chi nhanh dang chon), nen voi tai khoan bi gioi
// han (adminNPP_xx...), truoc khi tra JSON se BO cac ban ghi thuoc chi nhanh/kho khong duoc gan.
// Chi nhanh cua 1 ban ghi suy ra tu: branch / warehouse / fromWarehouse / toWarehouse / vanWarehouse
// (hoac cac truong ...Id tuong ung), di qua salesOrder/deliveryOrder (vd Hoa don). Ban ghi KHONG
// suy ra duoc chi nhanh (danh muc dung chung: San pham, Bang gia...) giu nguyen. Danh muc Kho/Chi
// nhanh cung giu nguyen (can ten kho dich khi Chuyen kho lien chi nhanh).
// Chi ap dung cho GET; GET 1 ban ghi (/{id}) cua chi nhanh khac -> 403.
@RestControllerAdvice
@RequiredArgsConstructor
public class BranchScopeResponseAdvice implements ResponseBodyAdvice<Object> {

    public static final String ALLOWED_ATTR = "erp.allowedBranchIds";
    private static final String WAREHOUSE_MAP_ATTR = "erp.warehouseBranchMap";
    private static final List<String> WAREHOUSE_GETTERS = List.of("getWarehouse", "getFromWarehouse", "getToWarehouse", "getVanWarehouse");
    private static final List<String> WAREHOUSE_ID_KEYS = List.of("warehouseId", "fromWarehouseId", "toWarehouseId", "vanWarehouseId");
    private static final List<String> PARENT_GETTERS = List.of("getSalesOrder", "getDeliveryOrder");

    private final JdbcTemplate jdbcTemplate;

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    @SuppressWarnings({"unchecked", "rawtypes"})
    public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
                                  Class<? extends HttpMessageConverter<?>> converterType,
                                  ServerHttpRequest request, ServerHttpResponse response) {
        if (!(body instanceof ApiResponse<?> api) || api.getData() == null) return body;
        if (!(request instanceof ServletServerHttpRequest servletRequest)) return body;
        var raw = servletRequest.getServletRequest();
        if (!"GET".equals(raw.getMethod())) return body;
        Object attr = raw.getAttribute(ALLOWED_ATTR);
        if (!(attr instanceof Set<?> allowedRaw) || allowedRaw.isEmpty()) return body;
        Set<Long> allowed = (Set<Long>) allowedRaw;
        Context ctx = new Context(raw, allowed);

        Object data = api.getData();
        if (data instanceof List<?> list) {
            return new ApiResponse<>(api.isSuccess(), api.getMessage(), filter(list, ctx));
        }
        if (data instanceof PageResponse<?> page) {
            List filtered = filter(page.content(), ctx);
            return new ApiResponse<>(api.isSuccess(), api.getMessage(),
                    new PageResponse<>(filtered, page.page(), page.size(),
                            page.totalElements() - (page.content().size() - filtered.size()), page.totalPages()));
        }
        if (!isMasterData(data) && !isAllowed(data, ctx)) {
            response.setStatusCode(HttpStatus.FORBIDDEN);
            return ApiResponse.error("Tai khoan khong duoc phan quyen du lieu chi nhanh nay");
        }
        return body;
    }

    private List<Object> filter(List<?> list, Context ctx) {
        return list.stream().filter(item -> item == null || isMasterData(item) || isAllowed(item, ctx)).map(o -> (Object) o).toList();
    }

    private static boolean isMasterData(Object o) {
        return o instanceof Warehouse || o instanceof Branch;
    }

    private boolean isAllowed(Object item, Context ctx) {
        Set<Long> branches = new HashSet<>();
        collectBranches(item, ctx, branches, 0);
        return branches.isEmpty() || branches.stream().anyMatch(ctx.allowed::contains);
    }

    private void collectBranches(Object item, Context ctx, Set<Long> out, int depth) {
        if (item == null || depth > 1) return;
        if (item instanceof Map<?, ?> map) {
            addLong(out, map.get("branchId"));
            for (String k : WAREHOUSE_ID_KEYS) addWarehouse(out, map.get(k), ctx);
            return;
        }
        Object branch = call(item, "getBranch");
        if (branch instanceof Branch b) out.add(b.getId());
        addLong(out, call(item, "getBranchId"));
        for (String g : WAREHOUSE_GETTERS) {
            Object w = call(item, g);
            if (w instanceof Warehouse wh && wh.getBranch() != null) out.add(wh.getBranch().getId());
        }
        for (String k : WAREHOUSE_ID_KEYS) {
            addWarehouse(out, call(item, "get" + Character.toUpperCase(k.charAt(0)) + k.substring(1)), ctx);
        }
        if (out.isEmpty()) {
            for (String g : PARENT_GETTERS) collectBranches(call(item, g), ctx, out, depth + 1);
        }
    }

    private void addWarehouse(Set<Long> out, Object warehouseId, Context ctx) {
        Long id = toLong(warehouseId);
        if (id == null) return;
        Long branchId = ctx.warehouseBranches().get(id);
        if (branchId != null) out.add(branchId);
    }

    private static void addLong(Set<Long> out, Object v) {
        Long id = toLong(v);
        if (id != null) out.add(id);
    }

    private static Long toLong(Object v) {
        if (v instanceof Number n) return n.longValue();
        return null;
    }

    private static Object call(Object target, String getter) {
        try {
            Method m = target.getClass().getMethod(getter);
            return m.invoke(target);
        } catch (NoSuchMethodException e) {
            return null;
        } catch (Exception e) {
            return null; // proxy LAZY chua nap... -> bo qua, khong lam hong response
        }
    }

    private final class Context {
        final jakarta.servlet.http.HttpServletRequest request;
        final Set<Long> allowed;

        Context(jakarta.servlet.http.HttpServletRequest request, Set<Long> allowed) {
            this.request = request;
            this.allowed = allowed;
        }

        @SuppressWarnings("unchecked")
        Map<Long, Long> warehouseBranches() {
            Object cached = request.getAttribute(WAREHOUSE_MAP_ATTR);
            if (cached instanceof Map<?, ?> m) return (Map<Long, Long>) m;
            Map<Long, Long> map = new HashMap<>();
            jdbcTemplate.query("SELECT id, branch_id FROM warehouse", rs -> {
                long b = rs.getLong(2);
                if (!rs.wasNull()) map.put(rs.getLong(1), b);
            });
            request.setAttribute(WAREHOUSE_MAP_ATTR, map);
            return map;
        }
    }
}
