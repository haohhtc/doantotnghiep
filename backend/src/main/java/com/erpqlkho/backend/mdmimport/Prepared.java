package com.erpqlkho.backend.mdmimport;

import java.util.List;

/** Ket qua kiem tra: cac doi tuong hop le (san sang ghi) va danh sach loi. */
public record Prepared(List<Object> items, List<RowError> errors) {
}
