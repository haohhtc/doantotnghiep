package com.erpqlkho.backend.mdmimport;

import java.util.List;

public record ImportResult(
        String type,
        String fileName,
        int totalRows,
        int validRows,
        int errorCount,
        List<RowError> errors,
        boolean committed,
        int inserted,
        Long batchId,
        String message) {
}
