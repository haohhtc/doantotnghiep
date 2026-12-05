package com.erpqlkho.backend.category.routemaster.service;

import com.erpqlkho.backend.category.customer.entity.Customer;
import com.erpqlkho.backend.category.customer.repository.CustomerRepository;
import com.erpqlkho.backend.category.employee.entity.Employee;
import com.erpqlkho.backend.category.employee.repository.EmployeeRepository;
import com.erpqlkho.backend.category.routemaster.entity.RouteMasterOutlet;
import com.erpqlkho.backend.category.routemaster.entity.RouteVisitLog;
import com.erpqlkho.backend.category.routemaster.repository.RouteMasterOutletRepository;
import com.erpqlkho.backend.category.routemaster.repository.RouteSalesmanAssignmentRepository;
import com.erpqlkho.backend.category.routemaster.repository.RouteVisitLogRepository;
import com.erpqlkho.backend.common.exception.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.IsoFields;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

// "Khach hang hom nay" cua 1 NVBH: chi hien khach hang (a) thuoc (cac) Tuyen NVBH do dang duoc gan
// HOM NAY, (b) dung Thu trong tuan THEO LICH GHE THAM cua khach hang do (RouteMasterOutlet.monday..
// sunday), (c) dung Tuan trong nam (ISO week, visit_weeks - xem V40__route_outlet_visit_weeks.sql,
// CUNG cong thuc voi computeVisitType() o SalesOrder/index.jsx de khop dung tag "Dung tuyen/Trai
// tuyen" da co), VA (d) CHUA bam "Ket thuc ghe tham" cho khach hang do trong ngay hom nay (xem
// RouteVisitLog). Tai khoan khong phai NVBH (ADMIN, adminNPP_xx, Thu kho...) khong bi gioi han gi
// (tra ve null) - gioi han nay CHI danh cho nhan vien ban hang truc tiep.
@Service
@RequiredArgsConstructor
public class RouteVisibilityService {

    private final EmployeeRepository employeeRepository;
    private final RouteSalesmanAssignmentRepository routeSalesmanAssignmentRepository;
    private final RouteMasterOutletRepository routeMasterOutletRepository;
    private final RouteVisitLogRepository routeVisitLogRepository;
    private final CustomerRepository customerRepository;

    // @Transactional: RouteSalesmanAssignment.routeMaster la LAZY, can session con mo luc doc.
    @Transactional(readOnly = true)
    public Set<Long> visibleCustomerIdsForCurrentUser() {
        Employee employee = currentEmployeeOrNull();
        if (employee == null || !"NVBH".equals(employee.getType())) return null;

        LocalDate today = LocalDate.now();
        Set<Long> routeIds = routeSalesmanAssignmentRepository.findByEmployeeIdOrderByEffectiveDateAsc(employee.getId())
                .stream()
                .filter(a -> !a.getEffectiveDate().isAfter(today) && (a.getEndDate() == null || !a.getEndDate().isBefore(today)))
                .map(a -> a.getRouteMaster().getId())
                .collect(Collectors.toSet());
        if (routeIds.isEmpty()) return Set.of();

        DayOfWeek dow = today.getDayOfWeek();
        int weekNum = today.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
        Set<Long> visitedToday = routeVisitLogRepository.findByEmployeeIdAndVisitDate(employee.getId(), today).stream()
                .map(v -> v.getCustomer().getId())
                .collect(Collectors.toSet());

        return routeMasterOutletRepository.findByRouteMasterIdIn(routeIds).stream()
                .filter(o -> matchesWeekday(o, dow))
                .filter(o -> parseWeeks(o.getVisitWeeks()).contains(weekNum))
                .map(o -> o.getCustomer().getId())
                .filter(id -> !visitedToday.contains(id))
                .collect(Collectors.toSet());
    }

    // NVBH bam "Ket thuc ghe tham" (App, man customers/visit.js) - ghi nhan de an khach hang nay
    // khoi danh sach "hom nay" cua chinh minh (bam lai trong cung ngay khong loi, coi nhu da ghi).
    @Transactional
    public void completeVisit(Long customerId) {
        Employee employee = currentEmployeeOrNull();
        if (employee == null) {
            throw ApiException.conflict("Tai khoan dang nhap chua duoc gan Nhan vien");
        }
        LocalDate today = LocalDate.now();
        if (routeVisitLogRepository.existsByEmployeeIdAndCustomerIdAndVisitDate(employee.getId(), customerId, today)) {
            return;
        }
        Customer customer = customerRepository.findById(customerId)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay khach hang id=" + customerId));
        RouteVisitLog log = new RouteVisitLog();
        log.setEmployee(employee);
        log.setCustomer(customer);
        log.setVisitDate(today);
        routeVisitLogRepository.save(log);
    }

    private Employee currentEmployeeOrNull() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return employeeRepository.findByUser_Username(username).orElse(null);
    }

    private boolean matchesWeekday(RouteMasterOutlet o, DayOfWeek dow) {
        return switch (dow) {
            case MONDAY -> o.isMonday();
            case TUESDAY -> o.isTuesday();
            case WEDNESDAY -> o.isWednesday();
            case THURSDAY -> o.isThursday();
            case FRIDAY -> o.isFriday();
            case SATURDAY -> o.isSaturday();
            case SUNDAY -> o.isSunday();
        };
    }

    // Giong he cach tinh o Frontend (SalesOrder/index.jsx computeVisitType) - chuoi rong -> khong
    // khop tuan nao (dung quy uoc da co, khong tu suy "moi tuan deu hien" de tranh lech 2 noi).
    private Set<Integer> parseWeeks(String csv) {
        if (csv == null || csv.isBlank()) return Set.of();
        return Arrays.stream(csv.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Integer::parseInt)
                .collect(Collectors.toSet());
    }
}
