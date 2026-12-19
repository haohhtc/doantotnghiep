package com.erpqlkho.backend.category.pricelist.service;

import com.erpqlkho.backend.category.customer.entity.Customer;
import com.erpqlkho.backend.category.customer.repository.CustomerRepository;
import com.erpqlkho.backend.category.pricelist.dto.PriceListDto;
import com.erpqlkho.backend.category.pricelist.dto.PriceListItemDto;
import com.erpqlkho.backend.category.pricelist.entity.PriceList;
import com.erpqlkho.backend.category.pricelist.entity.PriceListItem;
import com.erpqlkho.backend.category.pricelist.repository.PriceListItemRepository;
import com.erpqlkho.backend.category.pricelist.repository.PriceListRepository;
import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ItemBranchRepository;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.uom.entity.Uom;
import com.erpqlkho.backend.category.uom.repository.UomRepository;
import com.erpqlkho.backend.category.uomgroup.repository.UomConversionRepository;
import com.erpqlkho.backend.category.uomgroup.service.UomConversionService;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.common.exception.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class PriceListService {

    private static final Set<String> VALID_TYPES = Set.of("PURCHASE", "SALE");

    private final PriceListRepository priceListRepository;
    private final PriceListItemRepository priceListItemRepository;
    private final ProductRepository productRepository;
    private final UomRepository uomRepository;
    private final CustomerRepository customerRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemBranchRepository itemBranchRepository;
    private final UomConversionService uomConversionService;
    private final UomConversionRepository uomConversionRepository;

    public List<PriceList> findAll() {
        return priceListRepository.findAll();
    }

    public PriceList findById(Long id) {
        return priceListRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay bang gia id=" + id));
    }

    @Transactional
    public PriceList create(PriceListDto dto) {
        if (priceListRepository.existsByCode(dto.getCode())) {
            throw ApiException.conflict("Ma bang gia da ton tai: " + dto.getCode());
        }
        PriceList priceList = new PriceList();
        priceList.setCode(dto.getCode());
        priceList.setName(dto.getName());
        priceList.setType(validateType(dto.getType()));
        priceList.setActive(dto.getActive() == null || dto.getActive());
        return priceListRepository.save(priceList);
    }

    @Transactional
    public PriceList update(Long id, PriceListDto dto) {
        PriceList priceList = findById(id);
        if (!priceList.getCode().equals(dto.getCode()) && priceListRepository.existsByCode(dto.getCode())) {
            throw ApiException.conflict("Ma bang gia da ton tai: " + dto.getCode());
        }
        priceList.setCode(dto.getCode());
        priceList.setName(dto.getName());
        priceList.setType(validateType(dto.getType()));
        if (dto.getActive() != null) {
            priceList.setActive(dto.getActive());
        }
        return priceListRepository.save(priceList);
    }

    private String validateType(String type) {
        if (type == null || !VALID_TYPES.contains(type)) {
            throw new ApiException("Loai bang gia phai la PURCHASE hoac SALE");
        }
        return type;
    }

    // Xoa that - chan neu dang bi Branch/Customer tham chieu. Xoa het dong gia ben trong truoc
    // (giong pattern UomGroup xoa het UomConversion truoc khi xoa nhom).
    @Transactional
    public void delete(Long id) {
        PriceList priceList = findById(id);
        try {
            priceListItemRepository.deleteAll(priceListItemRepository.findByPriceListId(id));
            priceListRepository.delete(priceList);
            priceListRepository.flush();
        } catch (Exception e) {
            throw ApiException.conflict("Khong the xoa: bang gia dang duoc chi nhanh/khach hang khac su dung");
        }
    }

    // --- Dong gia trong bang gia ---

    public List<PriceListItem> findItems(Long priceListId) {
        findById(priceListId);
        return priceListItemRepository.findByPriceListId(priceListId);
    }

    @Transactional
    public PriceListItem addItem(Long priceListId, PriceListItemDto dto) {
        PriceList priceList = findById(priceListId);
        Product product = findProduct(dto.getProductId());
        Uom uom = findUom(dto.getUomId());

        if (dto.getEndDate() != null && dto.getEndDate().isBefore(dto.getStartDate())) {
            throw new ApiException("Ngay het hieu luc khong duoc truoc ngay hieu luc");
        }

        List<PriceListItem> existing = priceListItemRepository
                .findByPriceListIdAndProductIdAndUomId(priceListId, dto.getProductId(), dto.getUomId());
        for (PriceListItem other : existing) {
            validateNoOverlap(other.getStartDate(), other.getEndDate(), dto.getStartDate(), dto.getEndDate());
        }

        PriceListItem item = new PriceListItem();
        item.setPriceList(priceList);
        item.setProduct(product);
        item.setUom(uom);
        item.setPrice(dto.getPrice());
        item.setStartDate(dto.getStartDate());
        item.setEndDate(dto.getEndDate());
        item.setCreatedAt(LocalDateTime.now());
        return priceListItemRepository.save(item);
    }

    // Sua gia/hieu luc cua 1 dong gia da co - KHONG cho doi San pham/DVT (doi 2 truong nay coi nhu
    // la 1 dong khac, phai xoa/them lai). Dung de sua nhanh gia/ngay hieu luc ma khong can xoa roi
    // them lai (vd SP da bi phan bo chi nhanh thi khong xoa duoc - xem removeItem).
    @Transactional
    public PriceListItem updateItem(Long priceListId, Long itemId, PriceListItemDto dto) {
        PriceListItem item = priceListItemRepository.findById(itemId)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay dong gia id=" + itemId));
        if (!item.getPriceList().getId().equals(priceListId)) {
            throw ApiException.notFound("Dong gia nay khong thuoc bang gia id=" + priceListId);
        }
        if (dto.getEndDate() != null && dto.getEndDate().isBefore(dto.getStartDate())) {
            throw new ApiException("Ngay het hieu luc khong duoc truoc ngay hieu luc");
        }

        List<PriceListItem> existing = priceListItemRepository
                .findByPriceListIdAndProductIdAndUomId(priceListId, item.getProduct().getId(), item.getUom().getId());
        for (PriceListItem other : existing) {
            if (other.getId().equals(itemId)) continue;
            validateNoOverlap(other.getStartDate(), other.getEndDate(), dto.getStartDate(), dto.getEndDate());
        }

        item.setPrice(dto.getPrice());
        item.setStartDate(dto.getStartDate());
        item.setEndDate(dto.getEndDate());
        return priceListItemRepository.save(item);
    }

    // Giong RouteMasterService.validateNoOverlap(): cho phep nhieu dong gia cung SP+DVT nhung
    // khoang hieu luc khong duoc giao nhau, de lookupPrice luon tim duoc toi da 1 dong hop le.
    private void validateNoOverlap(LocalDate existingStart, LocalDate existingEnd, LocalDate newStart, LocalDate newEnd) {
        LocalDate existingEndOrMax = existingEnd != null ? existingEnd : LocalDate.MAX;
        LocalDate newEndOrMax = newEnd != null ? newEnd : LocalDate.MAX;
        boolean overlap = !newStart.isAfter(existingEndOrMax) && !existingStart.isAfter(newEndOrMax);
        if (overlap) {
            throw ApiException.conflict("Khoang hieu luc bi chong lap voi 1 dong gia khac cua san pham + don vi tinh nay (hieu luc "
                    + existingStart + " den " + (existingEnd != null ? existingEnd : "chua ket thuc") + ")");
        }
    }

    @Transactional
    public void removeItem(Long priceListId, Long itemId) {
        PriceListItem item = priceListItemRepository.findById(itemId)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay dong gia id=" + itemId));
        if (!item.getPriceList().getId().equals(priceListId)) {
            throw ApiException.notFound("Dong gia nay khong thuoc bang gia id=" + priceListId);
        }
        // Khong cho xoa dong gia cua SP dang duoc phan bo o chi nhanh nao do (chi cho sua gia) -
        // don/phieu cu khong bi anh huong vi unitPrice da chot cung tung dong, rule nay chi bao ve
        // tinh nhat quan cho don/phieu MOI sau nay - xem tonghop.md Nhom 4.
        if (itemBranchRepository.existsByProductId(item.getProduct().getId())) {
            throw ApiException.conflict("Khong the xoa: san pham nay dang duoc phan bo o mot chi nhanh - chi duoc sua gia, khong duoc xoa");
        }
        priceListItemRepository.delete(item);
    }

    // Giá bán ưu tiên bảng giá khách hàng, sau đó bảng giá chi nhánh.
    // Giá mua ưu tiên bảng giá mua của chi nhánh, sau đó các bảng giá mua đang hoạt động.

    @Transactional(readOnly = true)
    public BigDecimal lookupPrice(Long productId, Long customerId, Long warehouseId, String purpose, Long uomId, LocalDate date) {
        Product product = findProduct(productId);
        LocalDate effectiveDate = date != null ? date : LocalDate.now();
        if ("PURCHASE".equals(purpose)) {
            return lookupPurchasePrice(product, warehouseId, uomId, effectiveDate);
        }

        if (customerId != null) {
            Customer customer = customerRepository.findById(customerId).orElse(null);
            if (customer != null && customer.getPriceList() != null && purpose.equals(customer.getPriceList().getType())) {
                Optional<BigDecimal> price = pickPrice(customer.getPriceList().getId(), productId, product, purpose, uomId, effectiveDate);
                if (price.isPresent()) return price.get();
            }
        }

        if (warehouseId != null) {
            Warehouse warehouse = warehouseRepository.findById(warehouseId).orElse(null);
            if (warehouse != null && warehouse.getBranch() != null && warehouse.getBranch().getPriceList() != null
                    && purpose.equals(warehouse.getBranch().getPriceList().getType())) {
                Optional<BigDecimal> price = pickPrice(warehouse.getBranch().getPriceList().getId(), productId, product, purpose, uomId, effectiveDate);
                if (price.isPresent()) return price.get();
            }
        }

        throw new ApiException("Không tìm thấy giá " + ("SALE".equals(purpose) ? "bán" : "mua")
                + " hợp lệ cho sản phẩm \"" + product.getName() + "\" vào ngày " + effectiveDate
                + " - vui lòng cấu hình bảng giá trước");
    }

    private BigDecimal lookupPurchasePrice(Product product, Long warehouseId, Long uomId, LocalDate date) {
        PriceList branchList = warehouseId == null ? null : warehouseRepository.findById(warehouseId)
                .map(Warehouse::getBranch).map(branch -> branch.getPriceList()).orElse(null);
        Uom target = uomId == null ? product.getPurchaseUom() : findUom(uomId);
        var group = product.getUomGroup();
        Map<Long, BigDecimal> factors = new HashMap<>();
        if (group != null) {
            factors.put(group.getBaseUom().getId(), BigDecimal.ONE);
            uomConversionRepository.findByUomGroupId(group.getId())
                    .forEach(conversion -> factors.put(conversion.getUom().getId(), conversion.getFactor()));
            if (target == null) target = group.getBaseUom();
            if (!factors.containsKey(target.getId())) {
                throw new ApiException("Đơn vị tính không thuộc nhóm quy đổi của sản phẩm " + product.getName());
            }
        } else if (target == null) {
            target = product.getInventoryUom();
        }

        Long targetId = target == null ? null : target.getId();
        PriceListItem source = priceListItemRepository
                .findByProductIdAndPriceListTypeAndPriceListActiveTrue(product.getId(), "PURCHASE").stream()
                .filter(item -> isEffective(item, date))
                .filter(item -> targetId == null || item.getUom().getId().equals(targetId)
                        || factors.containsKey(item.getUom().getId()))
                .min(Comparator.<PriceListItem, Boolean>comparing(item -> branchList == null
                                || !item.getPriceList().getId().equals(branchList.getId()))
                        .thenComparing(item -> !item.getUom().getId().equals(targetId))
                        .thenComparing(item -> item.getPriceList().getId())
                        .thenComparing(item -> group == null || !item.getUom().getId().equals(group.getBaseUom().getId()))
                        .thenComparing(PriceListItem::getId))
                .orElseThrow(() -> new ApiException("Không tìm thấy giá mua hợp lệ cho sản phẩm "
                        + product.getName() + " vào ngày " + date + " theo đơn vị tính đã chọn"));

        Long sourceId = source.getUom().getId();
        if (targetId == null || sourceId.equals(targetId)) return source.getPrice();
        return source.getPrice().multiply(factors.get(targetId))
                .divide(factors.get(sourceId), 2, RoundingMode.HALF_UP);
    }

    private boolean isEffective(PriceListItem item, LocalDate date) {
        return !item.getStartDate().isAfter(date)
                && (item.getEndDate() == null || !item.getEndDate().isBefore(date));
    }

    // DVT can gia: uomId nguoi dung chon -> (khong co) sale_uom/purchase_uom cua san pham. Co dong gia
    // dung DVT do thi lay thang; khong co thi SUY RA tu 1 dong gia khac: gia co so = gia / he so cua dong
    // do, roi nhan he so DVT can tim (VD co gia HOP 40.000, he so 12 -> gia GOI = 3.333,33, THUNG x144).
    // Khong chon DVT nao va san pham cung khong co DVT mac dinh -> lay dong dau (nhu truoc).
    private Optional<BigDecimal> pickPrice(Long priceListId, Long productId, Product product, String purpose, Long uomId, LocalDate date) {
        List<PriceListItem> items = priceListItemRepository.findByPriceListIdAndProductId(priceListId, productId).stream()
                .filter(i -> isEffective(i, date))
                .toList();
        if (items.isEmpty()) return Optional.empty();
        Uom defaultUom = "SALE".equals(purpose) ? product.getSaleUom() : product.getPurchaseUom();
        Long targetUomId = uomId != null ? uomId : (defaultUom != null ? defaultUom.getId() : null);
        if (targetUomId == null) return Optional.of(items.get(0).getPrice());

        Optional<PriceListItem> exact = items.stream().filter(i -> i.getUom().getId().equals(targetUomId)).findFirst();
        if (exact.isPresent()) return Optional.of(exact.get().getPrice());

        PriceListItem source = items.get(0);
        Uom target = uomRepository.findById(targetUomId).orElse(null);
        BigDecimal basePrice = source.getPrice().divide(uomConversionService.factorOf(product, source.getUom()), 6, RoundingMode.HALF_UP);
        return Optional.of(basePrice.multiply(uomConversionService.factorOf(product, target)).setScale(2, RoundingMode.HALF_UP));
    }
    private Product findProduct(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay san pham id=" + id));
    }

    private Uom findUom(Long id) {
        return uomRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay don vi tinh id=" + id));
    }
}
