package com.erpqlkho.backend.mdmimport;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Tien ich chung cho cac importer: kiem tra bat buoc, do dai, trung ma trong tep, tra cuu ma. */
public abstract class AbstractImporter implements MdmImporter {

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    protected static final class Ctx {
        final List<RowError> errors = new ArrayList<>();
        final Set<String> seenCodes = new HashSet<>();
        int row;

        void error(String column, String message) {
            errors.add(new RowError(row, column, message));
        }
    }

    protected static String upper(String s) {
        return s == null ? "" : s.trim().toUpperCase(Locale.ROOT);
    }

    protected boolean requireText(Ctx ctx, ImportRow r, String key, String label, int maxLen) {
        String v = r.get(key);
        if (v.isEmpty()) {
            ctx.error(label, "Không được để trống");
            return false;
        }
        return checkLen(ctx, v, label, maxLen);
    }

    protected boolean checkLen(Ctx ctx, String v, String label, int maxLen) {
        if (v.length() > maxLen) {
            ctx.error(label, "Dài quá " + maxLen + " ký tự");
            return false;
        }
        return true;
    }

    protected void checkEmail(Ctx ctx, String v, String label) {
        if (!v.isEmpty() && !EMAIL.matcher(v).matches()) ctx.error(label, "Email không hợp lệ: " + v);
    }

    /** Ma trong tep khong duoc lap lai giua cac dong. */
    protected void checkDuplicateInFile(Ctx ctx, String code, String label) {
        if (!code.isEmpty() && !ctx.seenCodes.add(upper(code))) {
            ctx.error(label, "Mã bị lặp trong tệp: " + code);
        }
    }

    /** Tra ma ve id; bao loi neu ma khong co trong danh muc. required=false cho phep de trong. */
    protected Long lookup(Ctx ctx, Map<String, Long> map, String code, String label, boolean required) {
        if (code.isEmpty()) {
            if (required) ctx.error(label, "Không được để trống");
            return null;
        }
        Long id = map.get(upper(code));
        if (id == null) ctx.error(label, "Mã không tồn tại trong danh mục: " + code);
        return id;
    }
}
