package com.erpqlkho.backend.category.branch.entity;

import com.erpqlkho.backend.category.company.entity.Company;
import com.erpqlkho.backend.category.district.entity.District;
import com.erpqlkho.backend.category.employee.entity.Employee;
import com.erpqlkho.backend.category.pricelist.entity.PriceList;
import com.erpqlkho.backend.category.province.entity.Province;
import com.erpqlkho.backend.category.region.entity.Region;
import com.erpqlkho.backend.category.ward.entity.Ward;
import com.erpqlkho.backend.common.base.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "branch")
public class Branch extends BaseEntity {

    @Column(nullable = false, unique = true, length = 50)
    private String code;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 500)
    private String address;

    @Column(length = 30)
    private String phone;

    @Column(nullable = false)
    private boolean active = true;

    // Chi nhanh HO (Tru so chinh) - toan Cong ty chi DUNG 1 (UNIQUE o DB qua cot sinh ho_flag, xem
    // V64__branch_head_office.sql). Kieu Boolean (khong phai boolean) de JSON ra dung ten "isHo".
    @Column(name = "is_ho", nullable = false)
    private Boolean isHo = false;

    // Cap to chuc cha (nullable o DB de an toan migrate, nhung luon duoc backfill/bat buoc chon
    // khi tao moi - xem BranchDto/BranchService) - xem V12__company_setup.sql.
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "company_id")
    private Company company;

    // Vung dia ly that (nullable) - chon theo tang Region -> Province -> District -> Ward tu
    // V11__geography.sql.
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "region_id")
    private Region region;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "province_id")
    private Province province;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "district_id")
    private District district;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "ward_id")
    private Ward ward;

    // Bang gia mac dinh ap dung cho chi nhanh nay (nullable) - xem V14__price_list.sql.
    // Chi la fallback cap 2 trong PriceListService.lookupPrice (uu tien customer.priceList truoc).
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "price_list_id")
    private PriceList priceList;

    // Gia tri goi y mac dinh khi tao Route moi (nullable, khong bat buoc) - xem
    // V21__employee_route_customer_group_mn.sql.
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "default_manager_id")
    private Employee defaultManager;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "default_salesman_id")
    private Employee defaultSalesman;
}
