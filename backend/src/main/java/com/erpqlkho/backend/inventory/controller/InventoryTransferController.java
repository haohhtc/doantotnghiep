package com.erpqlkho.backend.inventory.controller;

import com.erpqlkho.backend.common.response.ApiResponse;
import com.erpqlkho.backend.common.response.BulkActionResult;
import com.erpqlkho.backend.inventory.dto.InventoryTransferDto;
import com.erpqlkho.backend.inventory.entity.InventoryTransfer;
import com.erpqlkho.backend.inventory.service.InventoryTransferService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;

@RestController
@RequestMapping("/api/inventory-transfers")
@RequiredArgsConstructor
public class InventoryTransferController {

    private final InventoryTransferService inventoryTransferService;

    @GetMapping
    public ApiResponse<List<InventoryTransfer>> findAll() {
        return ApiResponse.ok(inventoryTransferService.findAll());
    }

    @GetMapping("/{id}")
    public ApiResponse<InventoryTransfer> findById(@PathVariable Long id) {
        return ApiResponse.ok(inventoryTransferService.findById(id));
    }

    @PostMapping
    public ApiResponse<InventoryTransfer> create(@Valid @RequestBody InventoryTransferDto dto) {
        return ApiResponse.ok("Tao phieu dieu chuyen thanh cong", inventoryTransferService.create(dto));
    }

    @PutMapping("/{id}")
    public ApiResponse<InventoryTransfer> update(@PathVariable Long id, @Valid @RequestBody InventoryTransferDto dto) {
        return ApiResponse.ok("Cap nhat phieu dieu chuyen thanh cong", inventoryTransferService.update(id, dto));
    }

    // Buoc 1: kho nguon xac nhan xuat hang - tru ton kho nguon.
    @PostMapping("/{id}/confirm-send")
    public ApiResponse<InventoryTransfer> confirmSend(@PathVariable Long id) {
        return ApiResponse.ok("Da xac nhan xuat kho nguon - dang van chuyen", inventoryTransferService.confirmSend(id));
    }

    // Buoc 2: kho dich xac nhan nhan hang - cong ton kho dich.
    @PostMapping("/{id}/confirm-receive")
    public ApiResponse<InventoryTransfer> confirmReceive(@PathVariable Long id) {
        return ApiResponse.ok("Da xac nhan nhan hang - da cong ton kho dich", inventoryTransferService.confirmReceive(id));
    }

    // Kho dich tu choi nhan hang - hoan tra ton kho nguon, chuyen IN_TRANSIT -> REJECTED.
    @PostMapping("/{id}/reject")
    public ApiResponse<InventoryTransfer> reject(@PathVariable Long id) {
        return ApiResponse.ok("Da tu choi phieu dieu chuyen - da hoan tra ton kho nguon", inventoryTransferService.reject(id));
    }

    // Xac nhan/Tu choi hang loat (trang "Xac nhan di chuyen hang ton kho" - chon nhieu dong bang
    // checkbox). Goi lai DUNG service method don le qua proxy (khong tu goi noi bo trong Service)
    // de moi phieu van giu nguyen @Transactional rieng cua no - 1 phieu loi khong anh huong phieu khac.
    @PostMapping("/bulk-confirm-receive")
    public ApiResponse<BulkActionResult> bulkConfirmReceive(@RequestBody List<Long> ids) {
        return ApiResponse.ok(bulkRun(ids, inventoryTransferService::confirmReceive));
    }

    @PostMapping("/bulk-reject")
    public ApiResponse<BulkActionResult> bulkReject(@RequestBody List<Long> ids) {
        return ApiResponse.ok(bulkRun(ids, inventoryTransferService::reject));
    }

    private BulkActionResult bulkRun(List<Long> ids, java.util.function.Consumer<Long> action) {
        int success = 0;
        List<String> errors = new ArrayList<>();
        for (Long id : ids) {
            try {
                action.accept(id);
                success++;
            } catch (Exception e) {
                errors.add("Phieu id=" + id + ": " + e.getMessage());
            }
        }
        return new BulkActionResult(success, errors.size(), errors);
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        inventoryTransferService.delete(id);
        return ApiResponse.ok("Da xoa phieu dieu chuyen", null);
    }
}
