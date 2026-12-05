package db.migration;

import com.erpqlkho.backend.auth.security.PermissionCatalog;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

/**
 * V65: Mo hinh tai khoan quan tri 2 cap (chay tren MOI database tenant WEB_ORN/WEB_ACE/WEB_BEL):
 * <ul>
 *   <li><b>adminHO</b> (Role ADMIN, gan chi nhanh HO): xem/lam TOAN BO tinh nang + moi chi nhanh.
 *       Doi ten tu tai khoan "manager" cu (giu nguyen id -> lich su chung tu/nhat ky khong mat).</li>
 *   <li><b>adminNPP_&lt;ma chi nhanh&gt;</b> (Role moi NPP_ADMIN, gan DUNG 1 chi nhanh): chi tinh nang
 *       duoc phan quyen (mac dinh PermissionCatalog.defaultCodesForRole("NPP_ADMIN")) va chi du
 *       lieu chi nhanh do (chan o Backend - xem BranchAccessFilter).</li>
 * </ul>
 * Mat khau demo thong nhat cho MOI tai khoan: Test@123 (theo yeu cau nguoi dung, 2026-12-05).
 * Viet bang Java (khong phai SQL) de dung chung PermissionCatalog + BCrypt voi code chinh, tranh
 * chep tay chuoi quyen/hash bi lech.
 */
public class V65__ho_npp_admin_accounts extends BaseJavaMigration {

    private static final String DEMO_PASSWORD = "Test@123";

    @Override
    public void migrate(Context context) throws Exception {
        Connection c = context.getConnection();

        // 1. Role Quan tri NPP
        try (Statement st = c.createStatement()) {
            st.executeUpdate("INSERT INTO role (code, name, description, created_at) "
                    + "SELECT 'NPP_ADMIN', 'Quản trị NPP', 'Quản trị 1 NPP/chi nhánh - chỉ dữ liệu NPP được gán', NOW() "
                    + "FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM role WHERE code = 'NPP_ADMIN')");
        }
        long nppRoleId = queryLong(c, "SELECT id FROM role WHERE code = 'NPP_ADMIN'");
        long hoBranchId = queryLong(c, "SELECT id FROM branch WHERE is_ho = 1 LIMIT 1");

        // 2. Mat khau demo cho TAT CA tai khoan
        String hash = new BCryptPasswordEncoder().encode(DEMO_PASSWORD);
        try (PreparedStatement ps = c.prepareStatement("UPDATE user SET password = ?")) {
            ps.setString(1, hash);
            ps.executeUpdate();
        }

        // 3. manager -> adminHO, gan chi nhanh HO
        if (queryLong(c, "SELECT COUNT(*) FROM user WHERE username = 'adminHO'") == 0) {
            try (Statement st = c.createStatement()) {
                st.executeUpdate("UPDATE user SET username = 'adminHO', full_name = 'Quản trị HO' WHERE username = 'manager'");
            }
        }
        Long adminHoId = queryLongOrNull(c, "SELECT id FROM user WHERE username = 'adminHO'");
        if (adminHoId != null) {
            try (Statement st = c.createStatement()) {
                st.executeUpdate("UPDATE user SET role_id = (SELECT id FROM role WHERE code = 'ADMIN') WHERE id = " + adminHoId);
                st.executeUpdate("DELETE FROM user_branch WHERE user_id = " + adminHoId);
                st.executeUpdate("INSERT INTO user_branch (user_id, branch_id) VALUES (" + adminHoId + ", " + hoBranchId + ")");
            }
        }

        // 4. adminNPP_<ma> cho moi chi nhanh khong phai HO
        String nppPermissions = PermissionCatalog.defaultCodesForRole("NPP_ADMIN");
        List<Object[]> branches = new ArrayList<>();
        try (Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("SELECT id, code, name FROM branch WHERE is_ho = 0 ORDER BY id")) {
            while (rs.next()) {
                branches.add(new Object[]{rs.getLong(1), rs.getString(2), rs.getString(3)});
            }
        }
        for (Object[] b : branches) {
            long branchId = (Long) b[0];
            String username = "adminNPP_" + b[1];
            if (queryLong(c, "SELECT COUNT(*) FROM user WHERE username = '" + username.replace("'", "''") + "'") > 0) {
                continue;
            }
            try (PreparedStatement ps = c.prepareStatement(
                    "INSERT INTO user (username, password, full_name, role_id, status, permissions, created_at) "
                            + "VALUES (?, ?, ?, ?, 'ACTIVE', ?, NOW())", Statement.RETURN_GENERATED_KEYS)) {
                ps.setString(1, username);
                ps.setString(2, hash);
                ps.setString(3, "Quản trị NPP " + b[2]);
                ps.setLong(4, nppRoleId);
                ps.setString(5, nppPermissions);
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    keys.next();
                    long userId = keys.getLong(1);
                    try (Statement st = c.createStatement()) {
                        st.executeUpdate("INSERT INTO user_branch (user_id, branch_id) VALUES (" + userId + ", " + branchId + ")");
                    }
                }
            }
        }
    }

    private static long queryLong(Connection c, String sql) throws Exception {
        Long v = queryLongOrNull(c, sql);
        if (v == null) throw new IllegalStateException("Khong co ket qua: " + sql);
        return v;
    }

    private static Long queryLongOrNull(Connection c, String sql) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            return rs.next() ? rs.getLong(1) : null;
        }
    }
}
