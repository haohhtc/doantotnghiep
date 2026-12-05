package com.erpqlkho.backend.user.entity;

import com.erpqlkho.backend.category.branch.entity.Branch;
import com.erpqlkho.backend.category.employeeposition.entity.EmployeePosition;
import com.erpqlkho.backend.category.salesmantype.entity.SalesmanType;
import com.erpqlkho.backend.common.base.BaseEntity;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Entity
@Table(name = "user")
public class User extends BaseEntity {

    @Column(nullable = false, unique = true, length = 50)
    private String username;

    // @JsonIgnore: khong bao gio tra hash mat khau ve client, du la User dung truc tiep
    // (GET /api/users) hay long ben trong entity khac (Warehouse.manager...).
    @JsonIgnore
    @Column(nullable = false)
    private String password; // BCrypt hash

    @Column(name = "full_name", length = 150)
    private String fullName;

    @Column(length = 150)
    private String email;

    // EAGER: Role duoc doc trong CustomUserDetailsService/JwtAuthFilter (khong co @Transactional),
    // LAZY se nem LazyInitializationException vi session da dong (chan MOI request co xac thuc).
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "role_id", nullable = false)
    private Role role;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserStatus status = UserStatus.ACTIVE;

    // Chuc vu / Loai nhan vien ban hang / Chi nhanh lam viec (nullable) - Employee Master Data
    // don gian hoa, dung chung bang User thay vi tach bang rieng - xem
    // V16__employee_position_salesman_type.sql va tonghop.md muc "Nhan vien".
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "position_id")
    private EmployeePosition position;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "salesman_type_id")
    private SalesmanType salesmanType;

    // NHIEU Chi nhanh (truoc la 1-1 qua branch_id, xem V63__user_multi_branch.sql) - 1 nguoi quyen
    // cao (vd Quan ly vung) co the duoc gan quan ly 2-3 chi nhanh cung luc. ADMIN khong doc danh
    // sach nay de gioi han (luon xem/chon duoc het moi Chi nhanh, xu ly rieng o noi dung).
    // Cat vong lap JSON: Branch.defaultManager/defaultSalesman -> Employee.user -> User.branches -> Branch...
    @JsonIgnoreProperties({"defaultManager", "defaultSalesman"})
    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(name = "user_branch", joinColumns = @JoinColumn(name = "user_id"), inverseJoinColumns = @JoinColumn(name = "branch_id"))
    private List<Branch> branches = new ArrayList<>();

    // Tuong thich nguoc: rat nhieu noi (EmployeeService.resolveCurrentBranch(), VanSaleAdvanceService/
    // VanSaleReturnService.enrichResolvedBranch(), App Van-Sale doc employee.user.branch...) can
    // DUNG 1 "chi nhanh dang lam viec" cua 1 NVBH - khac voi "tap chi nhanh tai khoan nay duoc
    // QUAN LY" (branches, dung cho Header chuyen chi nhanh). Lay/dat chi nhanh DAU TIEN trong
    // danh sach lam "chi nhanh chinh" - JSON response van co ca "branch" (1 object, tuong thich cu)
    // lan "branches" (mang day du, dung cho man hinh moi) cung luc.
    public Branch getBranch() {
        return branches.isEmpty() ? null : branches.get(0);
    }

    public void setBranch(Branch branch) {
        this.branches = branch == null ? new ArrayList<>() : new ArrayList<>(List.of(branch));
    }

    // Quyen chi tiet (trang x hanh dong, vd "sales_order:confirm") - danh sach phan cach dau phay,
    // xem PermissionCatalog.java. ADMIN luon duoc TOAN BO quyen (tu dong, khong doc cot nay) - chi
    // apply cho WAREHOUSE_MANAGER/SALES_STAFF. Chi bao phu 7 nhom uu tien, cac trang khac van dung
    // Role nhu cu (xem SecurityConfig.java).
    @Column(columnDefinition = "TEXT")
    private String permissions;

    public enum UserStatus {
        ACTIVE, LOCKED
    }
}
