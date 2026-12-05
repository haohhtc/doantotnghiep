package com.erpqlkho.backend.tenant;

// Cong ty (tenant) + nguon goi (Web hay App) cua request HIEN TAI - TenantRoutingFilter dat vao dau
// moi request, TenantRoutingDataSource doc ra de chon dung database vat ly. ThreadLocal vi moi
// request Servlet chay tron tren 1 thread - BAT BUOC clear() o cuoi request (thread duoc tai su
// dung cho request sau, quen clear se "ro" tenant cu sang request cua nguoi khac).
public final class TenantContext {

    public static final String SOURCE_WEB = "WEB";
    public static final String SOURCE_APP = "APP";

    private static final ThreadLocal<String> TENANT = new ThreadLocal<>();
    private static final ThreadLocal<String> SOURCE = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void set(String tenantCode, String source) {
        TENANT.set(tenantCode);
        SOURCE.set(source);
    }

    public static String getTenant() {
        return TENANT.get();
    }

    public static String getSource() {
        String source = SOURCE.get();
        return source == null ? SOURCE_WEB : source;
    }

    public static void clear() {
        TENANT.remove();
        SOURCE.remove();
    }

    public static String routingKey(String tenantCode, String source) {
        return tenantCode + "_" + source;
    }
}
