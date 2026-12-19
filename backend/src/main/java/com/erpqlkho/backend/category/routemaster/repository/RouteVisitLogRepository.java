package com.erpqlkho.backend.category.routemaster.repository;

import com.erpqlkho.backend.category.routemaster.entity.RouteVisitLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface RouteVisitLogRepository extends JpaRepository<RouteVisitLog, Long> {
    List<RouteVisitLog> findByEmployeeIdAndVisitDate(Long employeeId, LocalDate visitDate);
    boolean existsByEmployeeIdAndCustomerIdAndVisitDate(Long employeeId, Long customerId, LocalDate visitDate);
}
