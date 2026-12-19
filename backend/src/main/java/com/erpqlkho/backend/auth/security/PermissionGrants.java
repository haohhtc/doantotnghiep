package com.erpqlkho.backend.auth.security;

import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.user.entity.User;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public final class PermissionGrants {

    private PermissionGrants() {
    }

    public static Set<String> parse(String csv) {
        Set<String> codes = new LinkedHashSet<>();
        if (csv != null) {
            Arrays.stream(csv.split(",")).map(String::trim).filter(code -> !code.isEmpty()).forEach(codes::add);
        }
        return codes;
    }

    public static Set<String> validate(List<String> codes) {
        Set<String> valid = new LinkedHashSet<>(PermissionCatalog.allCodes());
        for (String code : codes) {
            if (!valid.contains(code)) {
                throw ApiException.conflict("Ma quyen khong hop le: " + code);
            }
        }
        return new LinkedHashSet<>(codes);
    }

    public static List<String> effective(User user) {
        if ("ADMIN".equals(user.getRole().getCode())) {
            return PermissionCatalog.allCodes();
        }
        Set<String> codes = parse(user.getRole().getPermissions());
        codes.addAll(parse(user.getPermissions()));
        return List.copyOf(codes);
    }
}
