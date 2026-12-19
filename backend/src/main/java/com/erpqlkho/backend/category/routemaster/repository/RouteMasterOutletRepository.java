package com.erpqlkho.backend.category.routemaster.repository;

import com.erpqlkho.backend.category.routemaster.entity.RouteMasterOutlet;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RouteMasterOutletRepository extends JpaRepository<RouteMasterOutlet, Long> {
    List<RouteMasterOutlet> findByRouteMasterId(Long routeMasterId);
    // Nhieu Tuyen cung luc - xem RouteVisibilityService (1 NVBH co the duoc gan nhieu Tuyen tai cung 1 thoi diem).
    List<RouteMasterOutlet> findByRouteMasterIdIn(java.util.Collection<Long> routeMasterIds);
    Optional<RouteMasterOutlet> findByRouteMasterIdAndCustomerId(Long routeMasterId, Long customerId);
    boolean existsByRouteMasterIdAndCustomerId(Long routeMasterId, Long customerId);
    boolean existsByCustomerId(Long customerId);
    Optional<RouteMasterOutlet> findByCustomerId(Long customerId);
}
