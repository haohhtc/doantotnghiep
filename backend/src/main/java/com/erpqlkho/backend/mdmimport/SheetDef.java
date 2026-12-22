package com.erpqlkho.backend.mdmimport;

import java.util.List;

/** Mot sheet du lieu trong tep Excel: ten sheet va cac cot cua no. */
public record SheetDef(String name, List<Column> columns) {
}
