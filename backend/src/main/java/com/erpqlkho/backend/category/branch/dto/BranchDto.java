package com.erpqlkho.backend.category.branch.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class BranchDto {

    private Long id;

    @NotBlank(message = "Ma chi nhanh khong duoc de trong")
    private String code;

    @NotBlank(message = "Ten chi nhanh khong duoc de trong")
    private String name;

    private String address;
    private String phone;

    // null khi tao moi = mac dinh active=true (xu ly trong service)
    private Boolean active;

    // Danh dau la HO (Tru so chinh) - chi 1 chi nhanh duoc la HO, tick HO moi se tu bo HO cu.
    private Boolean isHo;

    @NotNull(message = "Cong ty khong duoc de trong")
    private Long companyId;

    // Vung dia ly that (nullable) - chon theo tang Region -> Province -> District -> Ward.
    private Long regionId;
    private Long provinceId;
    private Long districtId;
    private Long wardId;

    // Bang gia mac dinh ap dung cho chi nhanh (nullable) - xem V14__price_list.sql.
    private Long priceListId;

    // Gia tri goi y mac dinh khi tao Route moi (nullable) - xem
    // V21__employee_route_customer_group_mn.sql.
    private Long defaultManagerId;
    private Long defaultSalesmanId;
}
