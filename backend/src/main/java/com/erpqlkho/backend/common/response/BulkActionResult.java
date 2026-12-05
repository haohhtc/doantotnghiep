package com.erpqlkho.backend.common.response;

import java.util.List;

// Ket qua xu ly hang loat (bulk Xac nhan/Tu choi nhieu phieu cung luc - xem InventoryTransferController/
// VanSaleAdvanceController/VanSaleReturnController). Moi phieu xu ly DOC LAP (vong lap goi lai dung
// service method don le qua Spring proxy, giu nguyen @Transactional rieng tung phieu) - 1 phieu loi
// (vd sai trang thai, het ton kho) KHONG lam dung ca loat, chi ghi nhan lai vao "errors".
public record BulkActionResult(int successCount, int failCount, List<String> errors) {
}
