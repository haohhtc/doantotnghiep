package com.erpqlkho.backend.mdmimport;

/** Loi cua mot dong (row = so dong trong Excel, dong 1 la tieu de). */
public record RowError(int row, String column, String message) {
}
