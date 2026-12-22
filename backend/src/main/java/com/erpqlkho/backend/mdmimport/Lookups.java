package com.erpqlkho.backend.mdmimport;

import com.erpqlkho.backend.category.branch.repository.BranchRepository;
import com.erpqlkho.backend.category.company.repository.CompanyRepository;
import com.erpqlkho.backend.category.customer.repository.CustomerRepository;
import com.erpqlkho.backend.category.customerchannel.repository.CustomerChannelRepository;
import com.erpqlkho.backend.category.customergroup.repository.CustomerGroupRepository;
import com.erpqlkho.backend.category.district.repository.DistrictRepository;
import com.erpqlkho.backend.category.employee.repository.EmployeeRepository;
import com.erpqlkho.backend.category.employeeposition.repository.EmployeePositionRepository;
import com.erpqlkho.backend.category.pricelist.repository.PriceListRepository;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.productcategory.repository.ProductCategoryRepository;
import com.erpqlkho.backend.category.productgroup.repository.ProductGroupRepository;
import com.erpqlkho.backend.category.province.repository.ProvinceRepository;
import com.erpqlkho.backend.category.region.repository.RegionRepository;
import com.erpqlkho.backend.category.routemaster.repository.RouteMasterRepository;
import com.erpqlkho.backend.category.sellingzone.repository.SellingZoneRepository;
import com.erpqlkho.backend.category.taxgroup.repository.TaxGroupRepository;
import com.erpqlkho.backend.category.uom.repository.UomRepository;
import com.erpqlkho.backend.category.uomgroup.repository.UomGroupRepository;
import com.erpqlkho.backend.category.ward.repository.WardRepository;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.user.repository.UserRepository;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.function.Supplier;

/** Tra cuu ma -> id cho moi danh muc, dung chung cho cac importer. Doc truc tiep tu co so du lieu cua cong ty dang dang nhap. */
@Component
public class Lookups {

    private record Source(String label, Supplier<List<Object[]>> rows) {
    }

    private final Map<String, Source> sources = new LinkedHashMap<>();
    private final WardRepository wardRepository;
    private final DistrictRepository districtRepository;
    private final ProvinceRepository provinceRepository;

    public Lookups(RegionRepository region, ProvinceRepository province, DistrictRepository district,
                   WardRepository ward, CompanyRepository company, BranchRepository branch,
                   PriceListRepository priceList, CustomerChannelRepository channel, UomRepository uom,
                   UomGroupRepository uomGroup, TaxGroupRepository taxGroup, ProductCategoryRepository category,
                   EmployeePositionRepository position, EmployeeRepository employee, SellingZoneRepository zone,
                   CustomerRepository customer, ProductRepository product, ProductGroupRepository productGroup,
                   CustomerGroupRepository customerGroup, RouteMasterRepository route, WarehouseRepository warehouse,
                   UserRepository user) {
        this.wardRepository = ward;
        this.districtRepository = district;
        this.provinceRepository = province;
        reg("region", "Vùng", region::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("province", "Tỉnh/Thành phố", province::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("district", "Quận/Huyện", district::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("ward", "Phường/Xã", ward::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("company", "Công ty", company::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("branch", "Chi nhánh", branch::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("priceList", "Bảng giá", priceList::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("channel", "Kênh bán hàng", channel::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("uom", "Đơn vị tính", uom::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("uomGroup", "Nhóm ĐVT", uomGroup::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("taxGroup", "Nhóm thuế", taxGroup::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("category", "Nhóm sản phẩm", category::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("position", "Chức vụ", position::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("employee", "Nhân viên", employee::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getFullName());
        reg("zone", "Vùng bán hàng", zone::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("customer", "Khách hàng", customer::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("product", "Sản phẩm", product::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("productGroup", "Nhóm SP (nhóm hàng)", productGroup::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("customerGroup", "Nhóm khách hàng", customerGroup::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("route", "Khung tuyến", route::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("warehouse", "Kho", warehouse::findAll, e -> e.getCode(), e -> e.getId(), e -> e.getName());
        reg("user", "Tài khoản", user::findAll, e -> e.getUsername(), e -> e.getId(), e -> e.getUsername());
    }

    private <E> void reg(String name, String label, Supplier<List<E>> src,
                         Function<E, String> code, Function<E, Long> id, Function<E, String> nm) {
        sources.put(name, new Source(label, () -> {
            List<Object[]> out = new ArrayList<>();
            for (E e : src.get()) out.add(new Object[]{code.apply(e), id.apply(e), nm.apply(e)});
            return out;
        }));
    }

    /** Ma (viet hoa) -> id. */
    public Map<String, Long> map(String name) {
        Source s = sources.get(name);
        if (s == null) throw new IllegalArgumentException("Danh mục tra cứu không tồn tại: " + name);
        Map<String, Long> out = new HashMap<>();
        for (Object[] r : s.rows().get()) {
            if (r[0] != null) out.put(((String) r[0]).trim().toUpperCase(Locale.ROOT), (Long) r[1]);
        }
        return out;
    }

    public List<RefRow> refs(String name) {
        Source s = sources.get(name);
        List<RefRow> out = new ArrayList<>();
        for (Object[] r : s.rows().get()) out.add(new RefRow(s.label(), (String) r[0], (String) r[2]));
        return out;
    }

    public Map<Long, Long> wardToDistrict() {
        Map<Long, Long> m = new HashMap<>();
        wardRepository.findAll().forEach(w -> m.put(w.getId(), w.getDistrict().getId()));
        return m;
    }

    public Map<Long, Long> districtToProvince() {
        Map<Long, Long> m = new HashMap<>();
        districtRepository.findAll().forEach(d -> m.put(d.getId(), d.getProvince().getId()));
        return m;
    }

    public Map<Long, Long> provinceToRegion() {
        Map<Long, Long> m = new HashMap<>();
        provinceRepository.findAll().forEach(p -> m.put(p.getId(), p.getRegion().getId()));
        return m;
    }
}
