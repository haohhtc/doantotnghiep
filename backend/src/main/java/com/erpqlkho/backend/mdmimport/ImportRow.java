package com.erpqlkho.backend.mdmimport;

import java.util.Map;

/** Mot dong du lieu da doc tu Excel: so dong + gia tri theo key cot (da cat khoang trang). */
public record ImportRow(int number, Map<String, String> cells) {
    public String get(String key) {
        String v = cells.get(key);
        return v == null ? "" : v;
    }
}
