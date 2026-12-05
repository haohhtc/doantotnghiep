package com.erpqlkho.backend.category.routemaster.controller;

import com.erpqlkho.backend.category.routemaster.service.RouteVisibilityService;
import com.erpqlkho.backend.common.response.ApiResponse;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.Setter;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// NVBH bam "Ket thuc ghe tham" 1 Khach hang tren App (man customers/visit.js) - xem
// RouteVisibilityService.completeVisit().
@RestController
@RequestMapping("/api/route-visits")
@RequiredArgsConstructor
public class RouteVisitController {

    private final RouteVisibilityService routeVisibilityService;

    @PostMapping
    public ApiResponse<Void> complete(@RequestBody CompleteVisitDto dto) {
        routeVisibilityService.completeVisit(dto.getCustomerId());
        return ApiResponse.ok("Da ket thuc ghe tham", null);
    }

    @Getter
    @Setter
    public static class CompleteVisitDto {
        private Long customerId;
    }
}
