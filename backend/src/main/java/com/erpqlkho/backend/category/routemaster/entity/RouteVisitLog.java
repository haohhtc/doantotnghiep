package com.erpqlkho.backend.category.routemaster.entity;

import com.erpqlkho.backend.category.customer.entity.Customer;
import com.erpqlkho.backend.category.employee.entity.Employee;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;

// NVBH bam "Ket thuc ghe tham" 1 Khach hang trong ngay (App, man customers/visit.js) - dung de an
// khach hang do khoi danh sach "Khach hang hom nay" cua CHINH NVBH do (xem
// RouteVisibilityService.visibleCustomerIdsForCurrentUser()). Khong extends BaseEntity: bang log
// don gian, chi can created_at, khong can "sua" (bam lai trong ngay bi UNIQUE chan, coi nhu da ghi).
@Getter
@Setter
@Entity
@Table(name = "route_visit_log")
public class RouteVisitLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "employee_id", nullable = false)
    private Employee employee;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Column(name = "visit_date", nullable = false)
    private LocalDate visitDate;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @jakarta.persistence.PrePersist
    void prePersist() {
        if (createdAt == null) createdAt = LocalDateTime.now();
    }
}
