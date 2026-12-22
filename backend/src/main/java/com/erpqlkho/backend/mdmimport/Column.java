package com.erpqlkho.backend.mdmimport;

/** Mot cot cua tep Excel mau: key noi bo, nhan hien thi, bat buoc hay khong, goi y va vi du. */
public record Column(String key, String label, boolean required, String hint, String example) {
}
