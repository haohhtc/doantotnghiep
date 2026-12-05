package com.erpqlkho.backend.inventory.controller;

import com.erpqlkho.backend.common.response.ApiResponse;
import com.erpqlkho.backend.common.response.BulkActionResult;
import com.erpqlkho.backend.inventory.dto.VanSaleAdvanceDto;
import com.erpqlkho.backend.inventory.entity.VanSaleAdvance;
import com.erpqlkho.backend.inventory.service.VanSaleAdvanceService;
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
@RequestMapping("/api/van-sale-advances")
@RequiredArgsConstructor
public class VanSaleAdvanceController {

    private final VanSaleAdvanceService vanSaleAdvanceService;

    @GetMapping
    public ApiResponse<List<VanSaleAdvance>> findAll() {
        return ApiResponse.ok(vanSaleAdvanceService.findAll());
    }

    @GetMapping("/{id}")
    public ApiResponse<VanSaleAdvance> findById(@PathVariable Long id) {
        return ApiResponse.ok(vanSaleAdvanceService.findById(id));
    }

    @PostMapping
    public ApiResponse<VanSaleAdvance> create(@Valid @RequestBody VanSaleAdvanceDto dto) {
        return ApiResponse.ok("Tao phieu ung hang thanh cong", vanSaleAdvanceService.create(dto));
    }

    @PutMapping("/{id}")
    public ApiResponse<VanSaleAdvance> update(@PathVariable Long id, @Valid @RequestBody VanSaleAdvanceDto dto) {
        return ApiResponse.ok("Cap nhat thanh cong", vanSaleAdvanceService.update(id, dto));
    }

    @PostMapping("/{id}/confirm")
    public ApiResponse<VanSaleAdvance> confirm(@PathVariable Long id) {
        return ApiResponse.ok("Da duyet phieu ung hang", vanSaleAdvanceService.confirm(id));
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<VanSaleAdvance> reject(@PathVariable Long id) {
        return ApiResponse.ok("Da tu choi phieu ung hang", vanSaleAdvanceService.reject(id));
    }

    // Xac nhan/Tu choi hang loat - xem comment o InventoryTransferController.bulkRun().
    @PostMapping("/bulk-confirm")
    public ApiResponse<BulkActionResult> bulkConfirm(@RequestBody List<Long> ids) {
        return ApiResponse.ok(bulkRun(ids, vanSaleAdvanceService::confirm));
    }

    @PostMapping("/bulk-reject")
    public ApiResponse<BulkActionResult> bulkReject(@RequestBody List<Long> ids) {
        return ApiResponse.ok(bulkRun(ids, vanSaleAdvanceService::reject));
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
        vanSaleAdvanceService.delete(id);
        return ApiResponse.ok("Da xoa phieu ung hang", null);
    }
}
