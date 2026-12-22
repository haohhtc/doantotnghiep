package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.category.branch.dto.BranchDto;
import com.erpqlkho.backend.category.branch.repository.BranchRepository;
import com.erpqlkho.backend.category.branch.service.BranchService;
import com.erpqlkho.backend.category.customer.dto.CustomerDto;
import com.erpqlkho.backend.category.customer.repository.CustomerRepository;
import com.erpqlkho.backend.category.customer.service.CustomerService;
import com.erpqlkho.backend.category.customerchannel.dto.CustomerChannelDto;
import com.erpqlkho.backend.category.customerchannel.repository.CustomerChannelRepository;
import com.erpqlkho.backend.category.customerchannel.service.CustomerChannelService;
import com.erpqlkho.backend.category.customergroup.dto.CustomerGroupDto;
import com.erpqlkho.backend.category.customergroup.dto.CustomerGroupMemberDto;
import com.erpqlkho.backend.category.customergroup.repository.CustomerGroupRepository;
import com.erpqlkho.backend.category.customergroup.service.CustomerGroupService;
import com.erpqlkho.backend.category.district.dto.DistrictDto;
import com.erpqlkho.backend.category.district.repository.DistrictRepository;
import com.erpqlkho.backend.category.district.service.DistrictService;
import com.erpqlkho.backend.category.employee.dto.EmployeeDto;
import com.erpqlkho.backend.category.employee.repository.EmployeeRepository;
import com.erpqlkho.backend.category.employee.service.EmployeeService;
import com.erpqlkho.backend.category.employeeposition.dto.EmployeePositionDto;
import com.erpqlkho.backend.category.employeeposition.repository.EmployeePositionRepository;
import com.erpqlkho.backend.category.employeeposition.service.EmployeePositionService;
import com.erpqlkho.backend.category.pricelist.dto.PriceListDto;
import com.erpqlkho.backend.category.pricelist.dto.PriceListItemDto;
import com.erpqlkho.backend.category.pricelist.repository.PriceListRepository;
import com.erpqlkho.backend.category.pricelist.service.PriceListService;
import com.erpqlkho.backend.category.product.dto.ItemBranchDto;
import com.erpqlkho.backend.category.product.dto.ProductDto;
import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.product.service.ProductService;
import com.erpqlkho.backend.category.productcategory.dto.ProductCategoryDto;
import com.erpqlkho.backend.category.productcategory.repository.ProductCategoryRepository;
import com.erpqlkho.backend.category.productcategory.service.ProductCategoryService;
import com.erpqlkho.backend.category.productgroup.dto.ProductGroupDto;
import com.erpqlkho.backend.category.productgroup.dto.ProductGroupItemDto;
import com.erpqlkho.backend.category.productgroup.repository.ProductGroupRepository;
import com.erpqlkho.backend.category.productgroup.service.ProductGroupService;
import com.erpqlkho.backend.category.province.dto.ProvinceDto;
import com.erpqlkho.backend.category.province.repository.ProvinceRepository;
import com.erpqlkho.backend.category.province.service.ProvinceService;
import com.erpqlkho.backend.category.region.dto.RegionDto;
import com.erpqlkho.backend.category.region.repository.RegionRepository;
import com.erpqlkho.backend.category.region.service.RegionService;
import com.erpqlkho.backend.category.routemaster.dto.RouteAssignmentDto;
import com.erpqlkho.backend.category.routemaster.dto.RouteMasterDto;
import com.erpqlkho.backend.category.routemaster.dto.RouteMasterOutletDto;
import com.erpqlkho.backend.category.routemaster.repository.RouteMasterRepository;
import com.erpqlkho.backend.category.routemaster.service.RouteMasterService;
import com.erpqlkho.backend.category.salesmantype.dto.SalesmanTypeDto;
import com.erpqlkho.backend.category.salesmantype.repository.SalesmanTypeRepository;
import com.erpqlkho.backend.category.salesmantype.service.SalesmanTypeService;
import com.erpqlkho.backend.category.sellingzone.dto.SellingZoneDto;
import com.erpqlkho.backend.category.sellingzone.repository.SellingZoneRepository;
import com.erpqlkho.backend.category.sellingzone.service.SellingZoneService;
import com.erpqlkho.backend.category.supplier.dto.SupplierDto;
import com.erpqlkho.backend.category.supplier.repository.SupplierRepository;
import com.erpqlkho.backend.category.supplier.service.SupplierService;
import com.erpqlkho.backend.category.taxgroup.dto.TaxGroupDto;
import com.erpqlkho.backend.category.taxgroup.repository.TaxGroupRepository;
import com.erpqlkho.backend.category.taxgroup.service.TaxGroupService;
import com.erpqlkho.backend.category.uom.dto.UomDto;
import com.erpqlkho.backend.category.uom.repository.UomRepository;
import com.erpqlkho.backend.category.uom.service.UomService;
import com.erpqlkho.backend.category.uomgroup.dto.UomConversionDto;
import com.erpqlkho.backend.category.uomgroup.dto.UomGroupDto;
import com.erpqlkho.backend.category.uomgroup.repository.UomGroupRepository;
import com.erpqlkho.backend.category.uomgroup.service.UomGroupService;
import com.erpqlkho.backend.category.ward.dto.WardDto;
import com.erpqlkho.backend.category.ward.repository.WardRepository;
import com.erpqlkho.backend.category.ward.service.WardService;
import com.erpqlkho.backend.category.warehouse.dto.WarehouseDto;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.category.warehouse.service.WarehouseService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static com.erpqlkho.backend.mdmimport.SpecImporter.*;

/**
 * Khai bao tat ca nhom du lieu nen co the nhap tu Excel. Moi @Bean la mot nhom (tuong ung mot man hinh Danh muc),
 * cac cot lay day du theo cac truong cua popup them moi. Nhom phu thuoc phai nhap sau nhom ma no tham chieu (xem order).
 */
@Configuration
public class CatalogImporters {

    private static String s(V v, String k) {
        return v.str(k);
    }

    // ====================== DIA GIOI ======================
    @Bean
    MdmImporter regionImporter(Lookups lk, RegionService svc, RegionRepository repo) {
        return new SpecImporter(lk, "regions", "Vùng miền", "Vùng miền (Bắc, Trung, Nam...).", 10, List.of(
                text("code", "Mã vùng", true, 50, "MB"), text("name", "Tên vùng", true, 150, "Miền Bắc")),
                (v, r) -> { RegionDto d = new RegionDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); return d; },
                o -> svc.create((RegionDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter provinceImporter(Lookups lk, ProvinceService svc, ProvinceRepository repo) {
        return new SpecImporter(lk, "provinces", "Tỉnh / Thành phố", "Tỉnh, thành phố thuộc vùng miền.", 11, List.of(
                text("code", "Mã tỉnh/thành", true, 50, "HN"), text("name", "Tên tỉnh/thành", true, 150, "Hà Nội"),
                ref("region", "Mã vùng", true, "region", "Vùng", "MB")),
                (v, r) -> { ProvinceDto d = new ProvinceDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setRegionId(v.id("region")); return d; },
                o -> svc.create((ProvinceDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter districtImporter(Lookups lk, DistrictService svc, DistrictRepository repo) {
        return new SpecImporter(lk, "districts", "Quận / Huyện", "Quận, huyện thuộc tỉnh/thành.", 12, List.of(
                text("code", "Mã quận/huyện", true, 50, "Q1"), text("name", "Tên quận/huyện", true, 150, "Quận 1"),
                ref("province", "Mã tỉnh/thành", true, "province", "Tỉnh/Thành phố", "HCM")),
                (v, r) -> { DistrictDto d = new DistrictDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setProvinceId(v.id("province")); return d; },
                o -> svc.create((DistrictDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter wardImporter(Lookups lk, WardService svc, WardRepository repo) {
        return new SpecImporter(lk, "wards", "Phường / Xã", "Phường, xã thuộc quận/huyện.", 13, List.of(
                text("code", "Mã phường/xã", true, 50, "P-BN"), text("name", "Tên phường/xã", true, 150, "Phường Bến Nghé"),
                ref("district", "Mã quận/huyện", true, "district", "Quận/Huyện", "Q1")),
                (v, r) -> { WardDto d = new WardDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setDistrictId(v.id("district")); return d; },
                o -> svc.create((WardDto) o)).code("code", repo::existsByCode);
    }

    // ====================== SAN PHAM / DON VI / THUE ======================
    @Bean
    MdmImporter uomImporter(Lookups lk, UomService svc, UomRepository repo) {
        return new SpecImporter(lk, "uoms", "Đơn vị tính", "Đơn vị tính (Gói, Thùng, Chai...).", 20, List.of(
                text("code", "Mã ĐVT", true, 50, "GOI"), text("name", "Tên ĐVT", true, 100, "Gói")),
                (v, r) -> { UomDto d = new UomDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); return d; },
                o -> svc.create((UomDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter uomGroupImporter(Lookups lk, UomGroupService svc, UomGroupRepository repo) {
        SpecImporter head = new SpecImporter(lk, "uom-groups", "Nhóm đơn vị tính", "Nhóm ĐVT với đơn vị gốc. Hệ số quy đổi nhập ở mục Quy đổi đơn vị tính.", 21, List.of(
                text("code", "Mã nhóm ĐVT", true, 50, "NHOM-GOI-THUNG"), text("name", "Tên nhóm ĐVT", true, 150, "Gói - Thùng"),
                ref("baseUom", "Mã ĐVT gốc", true, "uom", "Đơn vị tính", "GOI")),
                (v, r) -> { UomGroupDto d = new UomGroupDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setBaseUomId(v.id("baseUom")); return d; },
                o -> svc.create((UomGroupDto) o)).code("code", repo::existsByCode);
        return new CompositeImporter(head, "Nhóm đơn vị tính", "code", List.of(
                new CompositeImporter.Detail("Quy đổi ĐVT", uomConversionImporterImpl(lk, svc), "uomGroup")));
    }

    @Bean
    MdmImporter uomConversionImporter(Lookups lk, UomGroupService svc) {
        return uomConversionImporterImpl(lk, svc);
    }

    private static SpecImporter uomConversionImporterImpl(Lookups lk, UomGroupService svc) {
        return new SpecImporter(lk, "uom-conversions", "Quy đổi đơn vị tính", "Hệ số quy đổi của từng ĐVT trong nhóm ĐVT.", 22, List.of(
                ref("group", "Mã nhóm ĐVT", true, "uomGroup", "Nhóm ĐVT", "NHOM-GOI-THUNG"),
                ref("uom", "Mã ĐVT", true, "uom", "Đơn vị tính", "THUNG"),
                dec("factor", "Hệ số quy đổi", true, "Số lượng ĐVT gốc trong 1 ĐVT này", "30")),
                (v, r) -> {
                    if (v.dec("factor").signum() <= 0) r.error("Hệ số quy đổi", "Phải lớn hơn 0");
                    UomConversionDto d = new UomConversionDto();
                    d.setUomId(v.id("uom"));
                    d.setFactor(v.dec("factor"));
                    return new Object[]{v.id("group"), d};
                },
                o -> { Object[] a = (Object[]) o; svc.addConversion((Long) a[0], (UomConversionDto) a[1]); })
                .pair("Nhóm ĐVT + ĐVT", v -> v.id("group") + "|" + v.id("uom"));
    }

    @Bean
    MdmImporter taxGroupImporter(Lookups lk, TaxGroupService svc, TaxGroupRepository repo) {
        return new SpecImporter(lk, "tax-groups", "Nhóm thuế", "Nhóm thuế và thuế suất.", 23, List.of(
                text("code", "Mã nhóm thuế", true, 50, "VAT8"), text("name", "Tên nhóm thuế", true, 150, "VAT 8%"),
                dec("rate", "Thuế suất (%)", true, "Từ 0 đến 100", "8")),
                (v, r) -> {
                    if (v.dec("rate").signum() < 0 || v.dec("rate").compareTo(new BigDecimal(100)) > 0) r.error("Thuế suất (%)", "Phải từ 0 đến 100");
                    TaxGroupDto d = new TaxGroupDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setRatePercent(v.dec("rate"));
                    return d;
                },
                o -> svc.create((TaxGroupDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter productCategoryImporter(Lookups lk, ProductCategoryService svc, ProductCategoryRepository repo) {
        return new SpecImporter(lk, "product-categories", "Nhóm sản phẩm (danh mục)",
                "Danh mục sản phẩm, có thể phân cấp cha - con. Nhóm cha phải có sẵn trong hệ thống (nhập nhóm cha trước).", 24, List.of(
                text("code", "Mã nhóm sản phẩm", true, 50, "MI"), text("name", "Tên nhóm sản phẩm", true, 150, "Mì ăn liền"),
                ref("parent", "Mã nhóm cha", false, "category", "Nhóm sản phẩm", "")),
                (v, r) -> { ProductCategoryDto d = new ProductCategoryDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setParentId(v.id("parent")); return d; },
                o -> svc.create((ProductCategoryDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter productGroupImporter(Lookups lk, ProductGroupService svc, ProductGroupRepository repo) {
        SpecImporter head = new SpecImporter(lk, "product-groups", "Nhóm hàng", "Nhóm hàng để gom sản phẩm (thành viên nhập ở mục Thành viên nhóm hàng).", 25, List.of(
                text("code", "Mã nhóm hàng", true, 50, "NH-KM"), text("name", "Tên nhóm hàng", true, 150, "Hàng khuyến mãi"),
                text("description", "Mô tả", false, 500, "")),
                (v, r) -> { ProductGroupDto d = new ProductGroupDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setDescription(s(v, "description")); return d; },
                o -> svc.create((ProductGroupDto) o)).code("code", repo::existsByCode);
        return new CompositeImporter(head, "Nhóm hàng", "code", List.of(
                new CompositeImporter.Detail("Sản phẩm trong nhóm", productGroupMemberImporterImpl(lk, svc), "productGroup")));
    }

    @Bean
    MdmImporter productGroupMemberImporter(Lookups lk, ProductGroupService svc) {
        return productGroupMemberImporterImpl(lk, svc);
    }

    private static SpecImporter productGroupMemberImporterImpl(Lookups lk, ProductGroupService svc) {
        return new SpecImporter(lk, "product-group-members", "Thành viên nhóm hàng", "Gán sản phẩm vào nhóm hàng.", 43, List.of(
                ref("group", "Mã nhóm hàng", true, "productGroup", "Nhóm hàng", "NH-KM"),
                ref("product", "Mã sản phẩm", true, "product", "Sản phẩm", "SP001")),
                (v, r) -> { ProductGroupItemDto d = new ProductGroupItemDto(); d.setProductId(v.id("product")); return new Object[]{v.id("group"), d}; },
                o -> { Object[] a = (Object[]) o; svc.addItem((Long) a[0], (ProductGroupItemDto) a[1]); })
                .pair("Nhóm hàng + Sản phẩm", v -> v.id("group") + "|" + v.id("product"));
    }

    private record Prod(ProductDto dto, List<Long> branchIds) {
    }

    @Bean
    MdmImporter productImporter(Lookups lk, ProductService svc, ProductRepository repo) {
        return new SpecImporter(lk, "products", "Sản phẩm", "Sản phẩm, ĐVT, thuế và chi nhánh áp dụng.", 41, List.of(
                text("code", "Mã sản phẩm", true, 50, "SP001"),
                text("name", "Tên sản phẩm", true, 255, "Mì Hảo Hảo tôm chua cay"),
                text("foreignName", "Tên nước ngoài", false, 255, "Hao Hao Noodles"),
                ref("category", "Mã nhóm sản phẩm", true, "category", "Nhóm sản phẩm", "MI"),
                ref("uomGroup", "Mã nhóm đơn vị tính", false, "uomGroup", "Nhóm ĐVT", "NHOM-GOI-THUNG"),
                ref("purchaseUom", "ĐVT mua", false, "uom", "Đơn vị tính", "THUNG"),
                ref("purchaseTax", "Thuế mua", false, "taxGroup", "Nhóm thuế", "VAT8"),
                ref("saleUom", "ĐVT bán", false, "uom", "Đơn vị tính", "GOI"),
                ref("saleTax", "Thuế bán", false, "taxGroup", "Nhóm thuế", "VAT8"),
                ref("inventoryUom", "ĐVT kho", false, "uom", "Đơn vị tính", "GOI"),
                ref("inventoryTax", "Thuế kho", false, "taxGroup", "Nhóm thuế", "VAT8"),
                refs("branches", "Chi nhánh áp dụng", "branch", "Chi nhánh", "CN-HCM;CN-HN"),
                bool("active", "Đang hoạt động", "Có"),
                text("description", "Mô tả", false, 1000, "")),
                (v, r) -> {
                    ProductDto d = new ProductDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setForeignName(s(v, "foreignName"));
                    d.setCategoryId(v.id("category")); d.setDescription(s(v, "description")); d.setActive(v.bool("active"));
                    d.setUomGroupId(v.id("uomGroup"));
                    d.setPurchaseUomId(v.id("purchaseUom")); d.setPurchaseTaxGroupId(v.id("purchaseTax"));
                    d.setSaleUomId(v.id("saleUom")); d.setSaleTaxGroupId(v.id("saleTax"));
                    d.setInventoryUomId(v.id("inventoryUom")); d.setInventoryTaxGroupId(v.id("inventoryTax"));
                    return new Prod(d, v.ids("branches"));
                },
                o -> {
                    Prod it = (Prod) o;
                    Product p = svc.create(it.dto());
                    for (Long branchId : it.branchIds()) {
                        ItemBranchDto b = new ItemBranchDto();
                        b.setBranchId(branchId);
                        svc.assignBranch(p.getId(), b);
                    }
                }).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter priceListImporter(Lookups lk, PriceListService svc, PriceListRepository repo) {
        SpecImporter head = new SpecImporter(lk, "price-lists", "Bảng giá", "Bảng giá bán / mua (dòng giá nhập ở mục Dòng giá).", 26, List.of(
                text("code", "Mã bảng giá", true, 50, "BG-BAN-LE"), text("name", "Tên bảng giá", true, 150, "Bảng giá bán lẻ"),
                enumOf("type", "Loại bảng giá", true, "SALE", "SALE", "PURCHASE"),
                bool("active", "Đang hoạt động", "Có")),
                (v, r) -> { PriceListDto d = new PriceListDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setType(s(v, "type")); d.setActive(v.bool("active")); return d; },
                o -> svc.create((PriceListDto) o)).code("code", repo::existsByCode);
        return new CompositeImporter(head, "Bảng giá", "code", List.of(
                new CompositeImporter.Detail("Dòng giá", priceListItemImporterImpl(lk, svc), "priceList")));
    }

    @Bean
    MdmImporter priceListItemImporter(Lookups lk, PriceListService svc) {
        return priceListItemImporterImpl(lk, svc);
    }

    private static SpecImporter priceListItemImporterImpl(Lookups lk, PriceListService svc) {
        return new SpecImporter(lk, "price-list-items", "Dòng giá trong bảng giá", "Giá của sản phẩm theo ĐVT và thời gian hiệu lực.", 45, List.of(
                ref("priceList", "Mã bảng giá", true, "priceList", "Bảng giá", "BG-BAN-LE"),
                ref("product", "Mã sản phẩm", true, "product", "Sản phẩm", "SP001"),
                ref("uom", "Mã ĐVT", true, "uom", "Đơn vị tính", "GOI"),
                dec("price", "Giá", true, "Số không âm", "4500"),
                date("startDate", "Ngày hiệu lực", true, "01/01/2026"),
                date("endDate", "Ngày hết hiệu lực", false, "")),
                (v, r) -> {
                    if (v.dec("price").signum() < 0) r.error("Giá", "Giá không được âm");
                    if (v.date("endDate") != null && v.date("endDate").isBefore(v.date("startDate"))) r.error("Ngày hết hiệu lực", "Không được trước ngày hiệu lực");
                    PriceListItemDto d = new PriceListItemDto();
                    d.setProductId(v.id("product")); d.setUomId(v.id("uom")); d.setPrice(v.dec("price"));
                    d.setStartDate(v.date("startDate")); d.setEndDate(v.date("endDate"));
                    return new Object[]{v.id("priceList"), d};
                },
                o -> { Object[] a = (Object[]) o; svc.addItem((Long) a[0], (PriceListItemDto) a[1]); })
                .pair("Bảng giá + SP + ĐVT + ngày", v -> v.id("priceList") + "|" + v.id("product") + "|" + v.id("uom") + "|" + v.date("startDate"));
    }

    // ====================== TO CHUC ======================
    /** Dien day du vung/tinh/quan/phuong tu cap thap nhat va bao loi neu cac cap khong thuoc nhau. */
    private static Long[] geo(Lookups lk, V v, Reporter r) {
        Long reg = v.id("region"), pro = v.id("province"), dis = v.id("district"), war = v.id("ward");
        if (war != null) {
            Long d = lk.wardToDistrict().get(war);
            if (dis != null && !dis.equals(d)) r.error("Mã phường/xã", "Phường/xã không thuộc quận/huyện đã chọn");
            else dis = d;
        }
        if (dis != null) {
            Long p = lk.districtToProvince().get(dis);
            if (pro != null && !pro.equals(p)) r.error("Mã quận/huyện", "Quận/huyện không thuộc tỉnh/thành đã chọn");
            else pro = p;
        }
        if (pro != null) {
            Long g = lk.provinceToRegion().get(pro);
            if (reg != null && !reg.equals(g)) r.error("Mã tỉnh/thành", "Tỉnh/thành không thuộc vùng đã chọn");
            else reg = g;
        }
        return new Long[]{reg, pro, dis, war};
    }

    private static List<F> geoFields() {
        return List.of(
                ref("region", "Mã vùng", false, "region", "Vùng", "MN"),
                ref("province", "Mã tỉnh/thành", false, "province", "Tỉnh/Thành phố", "HCM"),
                ref("district", "Mã quận/huyện", false, "district", "Quận/Huyện", "Q1"),
                ref("ward", "Mã phường/xã", false, "ward", "Phường/Xã", "P-BN"));
    }

    private static List<F> join(List<F> a, List<F> b, List<F> c) {
        List<F> out = new ArrayList<>(a);
        out.addAll(b);
        out.addAll(c);
        return out;
    }

    @Bean
    MdmImporter employeePositionImporter(Lookups lk, EmployeePositionService svc, EmployeePositionRepository repo) {
        return new SpecImporter(lk, "employee-positions", "Chức vụ", "Chức vụ nhân viên.", 30, List.of(
                text("code", "Mã chức vụ", true, 50, "SALESMAN"), text("name", "Tên chức vụ", true, 150, "Nhân viên bán hàng"),
                text("description", "Mô tả", false, 500, "")),
                (v, r) -> { EmployeePositionDto d = new EmployeePositionDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setDescription(s(v, "description")); return d; },
                o -> svc.create((EmployeePositionDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter salesmanTypeImporter(Lookups lk, SalesmanTypeService svc, SalesmanTypeRepository repo) {
        return new SpecImporter(lk, "salesman-types", "Loại nhân viên bán hàng", "Phân loại nhân viên bán hàng (PreSales, VanSales...).", 31, List.of(
                text("code", "Mã loại NVBH", true, 50, "PRESALES"), text("name", "Tên loại NVBH", true, 150, "Bán hàng đặt trước"),
                text("description", "Mô tả", false, 500, "")),
                (v, r) -> { SalesmanTypeDto d = new SalesmanTypeDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setDescription(s(v, "description")); return d; },
                o -> svc.create((SalesmanTypeDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter employeeImporter(Lookups lk, EmployeeService svc, EmployeeRepository repo) {
        return new SpecImporter(lk, "employees", "Nhân viên", "Nhân viên bán hàng (NVBH) và nhân viên văn phòng (NV).", 32, List.of(
                enumOf("type", "Loại nhân viên", true, "NVBH", "NVBH", "NV"),
                text("code", "Mã nhân viên", true, 50, "NV001"),
                text("fullName", "Họ và tên", true, 150, "Nguyễn Văn A"),
                text("phone", "Điện thoại", false, 30, "0901234567"),
                email("email", "Email", false, ""),
                enumOf("gender", "Giới tính", false, "MALE", "MALE", "FEMALE"),
                date("birthDate", "Ngày sinh", false, "15/08/1995"),
                text("address", "Địa chỉ", false, 255, ""),
                text("idCard", "Số CMND/CCCD", false, 30, ""),
                text("taxCode", "Mã số thuế", false, 30, ""),
                ref("position", "Mã chức vụ", false, "position", "Chức vụ", "SALESMAN"),
                date("hireDate", "Ngày vào làm", false, "01/03/2024"),
                date("resignDate", "Ngày nghỉ việc", false, ""),
                boolDef("deliveryMan", "Là nhân viên giao hàng", "Có / Không (để trống = Không)", "Không"),
                bool("active", "Đang hoạt động", "Có"),
                ref("user", "Tài khoản đăng nhập", false, "user", "Tài khoản", "")),
                (v, r) -> {
                    EmployeeDto d = new EmployeeDto();
                    d.setType(s(v, "type")); d.setCode(s(v, "code")); d.setFullName(s(v, "fullName")); d.setPhone(s(v, "phone"));
                    d.setEmail(s(v, "email")); d.setGender(s(v, "gender")); d.setBirthDate(v.date("birthDate")); d.setAddress(s(v, "address"));
                    d.setIdCardNumber(s(v, "idCard")); d.setTaxCode(s(v, "taxCode")); d.setPositionId(v.id("position"));
                    d.setHireDate(v.date("hireDate")); d.setResignDate(v.date("resignDate"));
                    if (d.getHireDate() != null && d.getResignDate() != null && d.getResignDate().isBefore(d.getHireDate())) {
                        r.error("Ngày nghỉ việc", "Không được trước ngày vào làm");
                    }
                    d.setDeliveryMan(v.bool("deliveryMan")); d.setActive(v.bool("active")); d.setUserId(v.id("user"));
                    return d;
                },
                o -> svc.create((EmployeeDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter branchImporter(Lookups lk, BranchService svc, BranchRepository repo) {
        return new SpecImporter(lk, "branches", "Chi nhánh", "Chi nhánh / nhà phân phối. Hệ thống tự tạo 3 kho mặc định cho chi nhánh bán hàng.", 33, join(List.of(
                text("code", "Mã chi nhánh", true, 50, "CN-HCM"), text("name", "Tên chi nhánh", true, 150, "Chi nhánh TP.HCM"),
                ref("company", "Mã công ty", true, "company", "Công ty", "ORN"),
                text("address", "Địa chỉ", false, 255, ""), text("phone", "Điện thoại", false, 30, "")),
                geoFields(), List.of(
                ref("priceList", "Mã bảng giá mặc định", false, "priceList", "Bảng giá", ""),
                ref("manager", "Mã quản lý mặc định", false, "employee", "Nhân viên", ""),
                ref("salesman", "Mã NVBH mặc định", false, "employee", "Nhân viên", ""),
                boolDef("isHo", "Là trụ sở chính (HO)", "Có / Không (để trống = Không). Chỉ một HO toàn công ty", "Không"),
                bool("active", "Đang hoạt động", "Có"))),
                (v, r) -> {
                    BranchDto d = new BranchDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setCompanyId(v.id("company"));
                    d.setAddress(s(v, "address")); d.setPhone(s(v, "phone"));
                    Long[] g = geo(lk, v, r);
                    d.setRegionId(g[0]); d.setProvinceId(g[1]); d.setDistrictId(g[2]); d.setWardId(g[3]);
                    d.setPriceListId(v.id("priceList")); d.setDefaultManagerId(v.id("manager")); d.setDefaultSalesmanId(v.id("salesman"));
                    d.setIsHo(v.bool("isHo")); d.setActive(v.bool("active"));
                    return d;
                },
                o -> svc.create((BranchDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter warehouseImporter(Lookups lk, WarehouseService svc, WarehouseRepository repo) {
        return new SpecImporter(lk, "warehouses", "Kho", "Kho thuộc chi nhánh (kho chính, kho xe tải, kho hàng lỗi).", 34, List.of(
                text("code", "Mã kho", true, 50, "KHO-HCM-02"), text("name", "Tên kho", true, 150, "Kho phụ HCM"),
                ref("branch", "Mã chi nhánh", false, "branch", "Chi nhánh", "CN-HCM"),
                enumOf("type", "Loại kho", false, "MAIN", "MAIN", "VAN", "DAMAGE"),
                text("address", "Địa chỉ", false, 255, ""),
                ref("manager", "Tài khoản quản lý kho", false, "user", "Tài khoản", ""),
                bool("active", "Đang hoạt động", "Có")),
                (v, r) -> {
                    WarehouseDto d = new WarehouseDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setBranchId(v.id("branch"));
                    d.setWarehouseType(s(v, "type")); d.setAddress(s(v, "address")); d.setManagerId(v.id("manager")); d.setActive(v.bool("active"));
                    return d;
                },
                o -> svc.create((WarehouseDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter sellingZoneImporter(Lookups lk, SellingZoneService svc, SellingZoneRepository repo) {
        return new SpecImporter(lk, "selling-zones", "Vùng bán hàng", "Vùng bán hàng thuộc chi nhánh.", 35, join(List.of(
                text("code", "Mã vùng bán hàng", true, 50, "VBH-Q1"), text("name", "Tên vùng bán hàng", true, 150, "Vùng Quận 1"),
                ref("branch", "Mã chi nhánh", true, "branch", "Chi nhánh", "CN-HCM")),
                geoFields(), List.of(
                text("regionText", "Vùng (ghi chú)", false, 150, ""),
                text("provinceText", "Tỉnh (ghi chú)", false, 150, ""),
                text("wardText", "Phường/xã (ghi chú)", false, 150, ""))),
                (v, r) -> {
                    SellingZoneDto d = new SellingZoneDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setBranchId(v.id("branch"));
                    Long[] g = geo(lk, v, r);
                    d.setRegionId(g[0]); d.setProvinceId(g[1]); d.setDistrictId(g[2]); d.setWardId(g[3]);
                    d.setRegion(s(v, "regionText")); d.setProvince(s(v, "provinceText")); d.setWard(s(v, "wardText"));
                    return d;
                },
                o -> svc.create((SellingZoneDto) o)).code("code", repo::existsByCode);
    }

    // ====================== KHACH HANG / NHA CUNG CAP ======================
    @Bean
    MdmImporter supplierImporter(Lookups lk, SupplierService svc, SupplierRepository repo) {
        return new SpecImporter(lk, "suppliers", "Nhà cung cấp", "Nhà cung cấp hàng hóa.", 40, List.of(
                text("code", "Mã nhà cung cấp", true, 50, "NCC001"), text("name", "Tên nhà cung cấp", true, 255, "Công ty Acecook Việt Nam"),
                text("foreignName", "Tên nước ngoài", false, 255, ""), text("contactPerson", "Người liên hệ", false, 150, "Nguyễn Văn A"),
                text("phone", "Điện thoại", false, 30, "0901234567"), email("email", "Email", false, ""),
                text("address", "Địa chỉ", false, 255, ""), bool("active", "Đang hoạt động", "Có")),
                (v, r) -> {
                    SupplierDto d = new SupplierDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setForeignName(s(v, "foreignName"));
                    d.setContactPerson(s(v, "contactPerson")); d.setPhone(s(v, "phone")); d.setEmail(s(v, "email")); d.setAddress(s(v, "address"));
                    d.setActive(v.bool("active"));
                    return d;
                },
                o -> svc.create((SupplierDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter customerChannelImporter(Lookups lk, CustomerChannelService svc, CustomerChannelRepository repo) {
        return new SpecImporter(lk, "customer-channels", "Kênh bán hàng", "Kênh bán hàng (GT, MT...).", 36, List.of(
                text("code", "Mã kênh", true, 50, "GT"), text("name", "Tên kênh", true, 150, "General Trade"),
                text("description", "Mô tả", false, 500, "")),
                (v, r) -> { CustomerChannelDto d = new CustomerChannelDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setDescription(s(v, "description")); return d; },
                o -> svc.create((CustomerChannelDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter customerGroupImporter(Lookups lk, CustomerGroupService svc, CustomerGroupRepository repo) {
        SpecImporter head = new SpecImporter(lk, "customer-groups", "Nhóm khách hàng", "Nhóm khách hàng (thành viên nhập ở mục Thành viên nhóm khách hàng).", 37, List.of(
                text("code", "Mã nhóm KH", true, 50, "VIP"), text("name", "Tên nhóm KH", true, 150, "Khách hàng VIP"),
                text("description", "Mô tả", false, 500, "")),
                (v, r) -> { CustomerGroupDto d = new CustomerGroupDto(); d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setDescription(s(v, "description")); return d; },
                o -> svc.create((CustomerGroupDto) o)).code("code", repo::existsByCode);
        return new CompositeImporter(head, "Nhóm khách hàng", "code", List.of(
                new CompositeImporter.Detail("Khách hàng trong nhóm", customerGroupMemberImporterImpl(lk, svc), "customerGroup")));
    }

    @Bean
    MdmImporter customerImporter(Lookups lk, CustomerService svc, CustomerRepository repo) {
        return new SpecImporter(lk, "customers", "Khách hàng", "Điểm bán / khách hàng, gắn với chi nhánh, địa giới, kênh và bảng giá.", 42, join(List.of(
                text("code", "Mã khách hàng", true, 50, "KH001"), text("name", "Tên khách hàng", true, 255, "Tạp hóa Minh Anh"),
                ref("branch", "Mã chi nhánh", true, "branch", "Chi nhánh", "CN-HCM"),
                text("phone", "Điện thoại", false, 30, "0901234567"), email("email", "Email", false, ""),
                text("address", "Địa chỉ", false, 255, "45 Nguyễn Trãi")),
                geoFields(), List.of(
                ref("channel", "Mã kênh bán hàng", false, "channel", "Kênh", "GT"),
                ref("priceList", "Mã bảng giá", false, "priceList", "Bảng giá", "BG-BAN-LE"),
                bool("active", "Đang hoạt động", "Có"))),
                (v, r) -> {
                    CustomerDto d = new CustomerDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setBranchId(v.id("branch"));
                    d.setPhone(s(v, "phone")); d.setEmail(s(v, "email")); d.setAddress(s(v, "address"));
                    Long[] g = geo(lk, v, r);
                    d.setRegionId(g[0]); d.setProvinceId(g[1]); d.setDistrictId(g[2]); d.setWardId(g[3]);
                    d.setChannelId(v.id("channel")); d.setPriceListId(v.id("priceList")); d.setActive(v.bool("active"));
                    return d;
                },
                o -> svc.create((CustomerDto) o)).code("code", repo::existsByCode);
    }

    @Bean
    MdmImporter customerGroupMemberImporter(Lookups lk, CustomerGroupService svc) {
        return customerGroupMemberImporterImpl(lk, svc);
    }

    private static SpecImporter customerGroupMemberImporterImpl(Lookups lk, CustomerGroupService svc) {
        return new SpecImporter(lk, "customer-group-members", "Thành viên nhóm khách hàng", "Gán khách hàng vào nhóm khách hàng.", 44, List.of(
                ref("group", "Mã nhóm KH", true, "customerGroup", "Nhóm khách hàng", "VIP"),
                ref("customer", "Mã khách hàng", true, "customer", "Khách hàng", "KH001")),
                (v, r) -> { CustomerGroupMemberDto d = new CustomerGroupMemberDto(); d.setCustomerId(v.id("customer")); return new Object[]{v.id("group"), d}; },
                o -> { Object[] a = (Object[]) o; svc.addMember((Long) a[0], (CustomerGroupMemberDto) a[1]); })
                .pair("Nhóm KH + Khách hàng", v -> v.id("group") + "|" + v.id("customer"));
    }

    // ====================== TUYEN BAN HANG ======================
    @Bean
    MdmImporter routeMasterImporter(Lookups lk, RouteMasterService svc, RouteMasterRepository repo) {
        SpecImporter head = new SpecImporter(lk, "route-masters", "Khung tuyến bán hàng", "Khung tuyến (khách hàng của tuyến nhập ở mục Khách hàng trong tuyến).", 46, List.of(
                text("code", "Mã khung tuyến", true, 50, "KT-Q1-01"), text("name", "Tên khung tuyến", true, 150, "Tuyến Quận 1 - số 1"),
                text("type", "Loại tuyến", false, 50, "PRESALES"), text("channel", "Kênh", false, 50, "GT"),
                text("sellingCategory", "Danh mục bán hàng", false, 100, ""),
                ref("zone", "Mã vùng bán hàng", true, "zone", "Vùng bán hàng", "VBH-Q1"),
                ref("branch", "Mã chi nhánh", true, "branch", "Chi nhánh", "CN-HCM"),
                ref("manageBy", "Tài khoản quản lý", false, "user", "Tài khoản", ""),
                ref("salesman", "Tài khoản NVBH", false, "user", "Tài khoản", ""),
                date("effectiveDate", "Ngày hiệu lực", true, "01/01/2026"), date("endDate", "Ngày kết thúc", false, "")),
                (v, r) -> {
                    if (v.date("endDate") != null && v.date("endDate").isBefore(v.date("effectiveDate"))) r.error("Ngày kết thúc", "Không được trước ngày hiệu lực");
                    RouteMasterDto d = new RouteMasterDto();
                    d.setCode(s(v, "code")); d.setName(s(v, "name")); d.setType(s(v, "type")); d.setChannel(s(v, "channel"));
                    d.setSellingCategory(s(v, "sellingCategory")); d.setSellingZoneId(v.id("zone")); d.setBranchId(v.id("branch"));
                    d.setManageById(v.id("manageBy")); d.setSalesmanId(v.id("salesman"));
                    d.setEffectiveDate(v.date("effectiveDate")); d.setEndDate(v.date("endDate"));
                    return d;
                },
                o -> svc.create((RouteMasterDto) o)).code("code", repo::existsByCode);
        return new CompositeImporter(head, "Khung tuyến", "code", List.of(
                new CompositeImporter.Detail("Khách hàng trong tuyến", routeOutletImporterImpl(lk, svc), "route"),
                new CompositeImporter.Detail("NVBH của tuyến", routeAssignmentsImpl(lk, svc, false), "route"),
                new CompositeImporter.Detail("Quản lý của tuyến", routeAssignmentsImpl(lk, svc, true), "route")));
    }

    @Bean
    MdmImporter routeOutletImporter(Lookups lk, RouteMasterService svc) {
        return routeOutletImporterImpl(lk, svc);
    }

    private static SpecImporter routeOutletImporterImpl(Lookups lk, RouteMasterService svc) {
        return new SpecImporter(lk, "route-outlets", "Khách hàng trong tuyến",
                "Gán khách hàng vào khung tuyến, kèm thứ tự và lịch ghé thăm. Mỗi khách hàng chỉ thuộc một tuyến.", 47, List.of(
                ref("route", "Mã khung tuyến", true, "route", "Khung tuyến", "KT-Q1-01"),
                ref("customer", "Mã khách hàng", true, "customer", "Khách hàng", "KH001"),
                integer("order", "Thứ tự ghé thăm", false, "Số nguyên dương", "1"),
                boolDef("mon", "Thứ 2", "Có / Không", "Có"), boolDef("tue", "Thứ 3", "Có / Không", ""),
                boolDef("wed", "Thứ 4", "Có / Không", "Có"), boolDef("thu", "Thứ 5", "Có / Không", ""),
                boolDef("fri", "Thứ 6", "Có / Không", "Có"), boolDef("sat", "Thứ 7", "Có / Không", ""),
                boolDef("sun", "Chủ nhật", "Có / Không", ""),
                text("visitWeeks", "Các tuần ghé thăm", false, 200, "1,3,5 (để trống = mọi tuần)")),
                (v, r) -> {
                    RouteMasterOutletDto d = new RouteMasterOutletDto();
                    d.setCustomerId(v.id("customer")); d.setVisitOrder(v.integer("order"));
                    d.setMonday(v.bool("mon")); d.setTuesday(v.bool("tue")); d.setWednesday(v.bool("wed")); d.setThursday(v.bool("thu"));
                    d.setFriday(v.bool("fri")); d.setSaturday(v.bool("sat")); d.setSunday(v.bool("sun"));
                    String w = s(v, "visitWeeks");
                    if (w != null) {
                        for (String p : w.split(",")) {
                            try {
                                int n = Integer.parseInt(p.trim());
                                if (n < 1 || n > 53) throw new NumberFormatException();
                            } catch (NumberFormatException e) {
                                r.error("Các tuần ghé thăm", "Tuần phải là số từ 1 đến 53, cách nhau dấu phẩy");
                                break;
                            }
                        }
                        d.setVisitWeeks(w.replace(" ", ""));
                    }
                    return new Object[]{v.id("route"), d};
                },
                o -> { Object[] a = (Object[]) o; svc.assignOutlet((Long) a[0], (RouteMasterOutletDto) a[1]); })
                .pair("Khách hàng", v -> "c" + v.id("customer"));
    }

    private static SpecImporter routeAssignmentsImpl(Lookups lk, RouteMasterService svc, boolean manager) {
        String who = manager ? "Quản lý" : "NVBH";
        return new SpecImporter(lk, manager ? "route-managers" : "route-salesmen", manager ? "Quản lý của khung tuyến" : "NVBH của khung tuyến",
                "Phân công " + who + " phụ trách khung tuyến theo khoảng thời gian (các khoảng của cùng tuyến không được chồng nhau).",
                manager ? 49 : 48, List.of(
                ref("route", "Mã khung tuyến", true, "route", "Khung tuyến", "KT-Q1-01"),
                ref("employee", "Mã nhân viên", true, "employee", "Nhân viên", "NV001"),
                date("effectiveDate", "Ngày hiệu lực", true, "01/01/2026"),
                date("endDate", "Ngày kết thúc", false, "")),
                (v, r) -> {
                    if (v.date("endDate") != null && v.date("endDate").isBefore(v.date("effectiveDate"))) r.error("Ngày kết thúc", "Không được trước ngày hiệu lực");
                    RouteAssignmentDto d = new RouteAssignmentDto();
                    d.setEmployeeId(v.id("employee")); d.setEffectiveDate(v.date("effectiveDate")); d.setEndDate(v.date("endDate"));
                    return new Object[]{v.id("route"), d};
                },
                o -> {
                    Object[] a = (Object[]) o;
                    if (manager) svc.addManagerAssignment((Long) a[0], (RouteAssignmentDto) a[1]);
                    else svc.addSalesmanAssignment((Long) a[0], (RouteAssignmentDto) a[1]);
                }).pair("Tuyến + nhân viên + ngày hiệu lực", v -> v.id("route") + "|" + v.id("employee") + "|" + v.date("effectiveDate"));
    }

    @Bean
    MdmImporter routeSalesmanAssignmentImporter(Lookups lk, RouteMasterService svc) {
        return routeAssignmentsImpl(lk, svc, false);
    }

    @Bean
    MdmImporter routeManagerAssignmentImporter(Lookups lk, RouteMasterService svc) {
        return routeAssignmentsImpl(lk, svc, true);
    }
}
