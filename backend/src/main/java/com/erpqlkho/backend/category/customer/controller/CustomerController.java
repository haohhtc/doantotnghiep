package com.erpqlkho.backend.category.customer.controller;

import com.erpqlkho.backend.category.customer.dto.CustomerDto;
import com.erpqlkho.backend.category.customer.dto.CustomerRouteInfoDto;
import com.erpqlkho.backend.category.customer.entity.Customer;
import com.erpqlkho.backend.category.customer.service.CustomerService;
import com.erpqlkho.backend.category.routemaster.service.RouteVisibilityService;
import com.erpqlkho.backend.common.response.ApiResponse;
import com.erpqlkho.backend.common.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/customers")
@RequiredArgsConstructor
public class CustomerController {

    private final CustomerService customerService;
    private final RouteVisibilityService routeVisibilityService;

    // Mac dinh (khong truyen todayOnly): tra ve FULL list nhu truoc gio - dung cho moi noi can CHON
    // khach hang (vd Select luc Tao don hang) KHONG bi anh huong, van tao don duoc cho khach "trai
    // tuyen/trai tuan" nhu thiet ke goc (chi canh bao bang tag "Trai tuyen", khong chan).
    // ?todayOnly=true (CHI man "Khach hang hom nay" cua App dung - xem customers/index.js): NVBH chi
    // thay khach hang dung Tuyen dang duoc gan + dung lich ghe tham (Thu/Tuan) hom nay + CHUA bam
    // "Ket thuc ghe tham" - xem RouteVisibilityService. Tai khoan khac (ADMIN, adminNPP_xx, Thu
    // kho...) khong bi gioi han gi du co truyen todayOnly (tra ve null = full list).
    @GetMapping
    public ApiResponse<List<Customer>> findAll(@RequestParam(required = false) Boolean todayOnly) {
        List<Customer> all = customerService.findAll();
        if (!Boolean.TRUE.equals(todayOnly)) return ApiResponse.ok(all);
        java.util.Set<Long> visible = routeVisibilityService.visibleCustomerIdsForCurrentUser();
        if (visible == null) return ApiResponse.ok(all);
        return ApiResponse.ok(all.stream().filter(c -> visible.contains(c.getId())).toList());
    }

    // Dung rieng cho luoi "Quan ly khach hang" (phan trang + loc server-side).
    @GetMapping("/search")
    public ApiResponse<PageResponse<Customer>> search(
            @RequestParam(required = false) Long branchId,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        var result = customerService.search(branchId, active, search, PageRequest.of(page, size));
        return ApiResponse.ok(PageResponse.from(result));
    }

    @GetMapping("/{id}")
    public ApiResponse<Customer> findById(@PathVariable Long id) {
        return ApiResponse.ok(customerService.findById(id));
    }

    @PostMapping
    public ApiResponse<Customer> create(@Valid @RequestBody CustomerDto dto) {
        return ApiResponse.ok("Tao khach hang thanh cong", customerService.create(dto));
    }

    @PutMapping("/{id}")
    public ApiResponse<Customer> update(@PathVariable Long id, @Valid @RequestBody CustomerDto dto) {
        return ApiResponse.ok("Cap nhat khach hang thanh cong", customerService.update(id, dto));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> deactivate(@PathVariable Long id) {
        customerService.deactivate(id);
        return ApiResponse.ok("Da xoa khach hang", null);
    }

    // Chi nhanh + lich ghe tham cua khach hang (suy ra tu tuyen dang gan) - dung cho Sales Order
    // validate Chi nhanh va tinh "Loai ghe tham" - xem tonghop.md Nhom 6.
    @GetMapping("/{id}/route-info")
    public ApiResponse<CustomerRouteInfoDto> findRouteInfo(@PathVariable Long id, @RequestParam(required = false) LocalDate date) {
        return ApiResponse.ok(customerService.findRouteInfo(id, date));
    }
}
