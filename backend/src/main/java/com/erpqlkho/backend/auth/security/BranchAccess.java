package com.erpqlkho.backend.auth.security;

import com.erpqlkho.backend.category.branch.entity.Branch;
import com.erpqlkho.backend.user.entity.User;

import java.util.Set;
import java.util.stream.Collectors;

// Pham vi DU LIEU (chi nhanh/NPP) cua 1 tai khoan - tach biet voi pham vi TINH NANG (PERM_xxx):
//   - Cap HO (khong gioi han): Role ADMIN, hoac tai khoan duoc gan chi nhanh HO (adminHO).
//   - Con lai (adminNPP_xx, Thu kho, NVBH...): chi cac chi nhanh trong User.branches.
public final class BranchAccess {

    private BranchAccess() {
    }

    public static boolean isHeadOffice(User user) {
        if (user == null) return false;
        if ("ADMIN".equals(user.getRole().getCode())) return true;
        return user.getBranches().stream().anyMatch(b -> Boolean.TRUE.equals(b.getIsHo()));
    }

    // null = khong gioi han (cap HO).
    public static Set<Long> allowedBranchIds(User user) {
        if (isHeadOffice(user)) return null;
        return user.getBranches().stream().map(Branch::getId).collect(Collectors.toSet());
    }
}
