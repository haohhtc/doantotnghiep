package com.erpqlkho.backend.sales.service;

import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.category.uom.entity.Uom;
import com.erpqlkho.backend.category.uomgroup.service.UomConversionService;
import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.inventory.service.StockService;
import com.erpqlkho.backend.printing.repository.PrintedNoteRepository;
import com.erpqlkho.backend.printing.repository.PrintedNoteSummary;
import com.erpqlkho.backend.sales.dto.DeliveryOrderDto;
import com.erpqlkho.backend.sales.entity.DeliveryOrder;
import com.erpqlkho.backend.sales.entity.DeliveryOrderItem;
import com.erpqlkho.backend.sales.entity.Invoice;
import com.erpqlkho.backend.sales.entity.SalesOrder;
import com.erpqlkho.backend.sales.entity.SalesOrderDetail;
import com.erpqlkho.backend.sales.repository.DeliveryOrderRepository;
import com.erpqlkho.backend.sales.repository.InvoiceRepository;
import com.erpqlkho.backend.sales.repository.SalesOrderRepository;
import com.erpqlkho.backend.system.service.NumberingConfigService;
import com.erpqlkho.backend.user.entity.User;
import com.erpqlkho.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

// Don giao hang (DO): tao tu 1 Don hang ban da CONFIRMED (moi SO toi da 1 DO). Xac nhan DO
// (DRAFT -> CLOSED) moi that su tru ton kho theo dung so luong GIAO THUC TE cua tung dong (co the
// khac so luong da dat) - xem DeliveryOrder.java.
@Service
@RequiredArgsConstructor
public class DeliveryOrderService {

    private final DeliveryOrderRepository deliveryOrderRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final InvoiceRepository invoiceRepository;
    private final WarehouseRepository warehouseRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final StockService stockService;
    private final NumberingConfigService numberingConfigService;
    private final UomConversionService uomConversionService;
    private final PrintedNoteRepository printedNoteRepository;

    public List<DeliveryOrder> findAll() {
        return deliveryOrderRepository.findAll();
    }

    public List<DeliveryOrder> findBySalesOrderId(Long salesOrderId) {
        return deliveryOrderRepository.findBySalesOrderId(salesOrderId);
    }

    public org.springframework.data.domain.Page<DeliveryOrder> search(
            Long branchId, String status, String search, org.springframework.data.domain.Pageable pageable) {
        return deliveryOrderRepository.search(branchId, status, search, pageable);
    }

    // Man hinh "Phieu in nhanh" - xem DeliveryOrderRepository.searchForPrint. printStatus:
    // ALL/NOT_PRINTED/PRINTED (xem ghi chu tren repository ve y nghia tung gia tri).
    public org.springframework.data.domain.Page<DeliveryOrder> searchForPrint(
            Long branchId, LocalDate fromDate, LocalDate toDate, String orderType, String printStatus,
            org.springframework.data.domain.Pageable pageable) {
        LocalDateTime fromDateTime = fromDate != null ? fromDate.atStartOfDay() : null;
        LocalDateTime toDateTime = toDate != null ? toDate.atTime(23, 59, 59) : null;
        var page = deliveryOrderRepository.searchForPrint(
                branchId, fromDate, toDate, fromDateTime, toDateTime, orderType, printStatus, pageable);
        applyPrintSummary(page.getContent());
        return page;
    }

    // Gan so lan tai + lan tai gan nhat (tu bang printed_note) vao tung don trong trang KET QUA -
    // KHONG query toan bo bang printed_note, chi lay dung cac docNumber dang hien thi.
    private void applyPrintSummary(List<DeliveryOrder> orders) {
        if (orders.isEmpty()) return;
        List<String> docNumbers = orders.stream().map(DeliveryOrder::getDocNumber).toList();
        Map<String, PrintedNoteSummary> byDocNumber = printedNoteRepository.summarize("DELIVERY_NOTE", docNumbers)
                .stream().collect(java.util.stream.Collectors.toMap(PrintedNoteSummary::getDocNumber, s -> s));
        for (DeliveryOrder order : orders) {
            PrintedNoteSummary summary = byDocNumber.get(order.getDocNumber());
            order.setPrintCount(summary != null ? summary.getPrintCount().intValue() : 0);
            order.setLastPrintedAt(summary != null ? summary.getLastPrintedAt() : null);
        }
    }

    public List<DeliveryOrderRepository.ClosedVanMapping> findClosedVanMapping() {
        return deliveryOrderRepository.findClosedVanMapping();
    }

    public List<DeliveryOrderRepository.StatusBySalesOrder> findStatusBySalesOrder() {
        return deliveryOrderRepository.findStatusBySalesOrder();
    }

    public DeliveryOrder findById(Long id) {
        return deliveryOrderRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay don giao hang id=" + id));
    }

    // V49: 1 Don hang ban co the tao NHIEU Don giao hang (giao nhieu dot) - khong con chan "da co
    // DGH roi" nhu truoc, thay bang kiem tra TUNG DONG khong duoc vuot qua so luong CON LAI chua
    // giao (= da dat - tong da giao o cac dot truoc, cong don tren moi don vi co so).
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public DeliveryOrder create(DeliveryOrderDto dto) {
        SalesOrder salesOrder = findSalesOrder(dto.getSalesOrderId());
        if (!"CONFIRMED".equals(salesOrder.getStatus())) {
            throw ApiException.conflict("Chi tao duoc Don giao hang tu Don hang ban da duyet (CONFIRMED)");
        }

        DeliveryOrder order = newDraft(salesOrder, dto);

        List<DeliveryOrderItem> items = new ArrayList<>();
        if (dto.getItems() != null && !dto.getItems().isEmpty()) {
            for (DeliveryOrderDto.ItemDto itemDto : dto.getItems()) {
                items.add(buildItem(order, salesOrder, itemDto));
            }
        } else {
            // Khong truyen items: mac dinh lay het phan CON LAI chua giao cua tung dong (khong
            // phai nguyen so luong da dat nhu truoc - se vuot qua con lai neu da giao 1 phan roi).
            for (SalesOrderDetail detail : salesOrder.getDetails()) {
                BigDecimal remaining = remainingToDeliver(salesOrder, detail.getProduct().getId(), null);
                if (remaining.signum() <= 0) continue;
                DeliveryOrderItem item = new DeliveryOrderItem();
                item.setDeliveryOrder(order);
                item.setProduct(detail.getProduct());
                item.setUom(detail.getUom());
                BigDecimal factor = uomConversionService.factorOf(detail.getProduct(), detail.getUom());
                item.setBaseQuantity(remaining);
                item.setQuantity(remaining.divide(factor, 3, RoundingMode.HALF_UP));
                items.add(item);
            }
        }
        assertWithinRemaining(salesOrder, items, null);
        order.getItems().addAll(items);

        return deliveryOrderRepository.save(order);
    }

    void createInitialDraft(SalesOrder salesOrder) {
        DeliveryOrder order = newDraft(salesOrder, new DeliveryOrderDto());
        for (SalesOrderDetail detail : salesOrder.getDetails()) {
            DeliveryOrderItem item = new DeliveryOrderItem();
            item.setDeliveryOrder(order);
            item.setProduct(detail.getProduct());
            item.setUom(detail.getUom());
            item.setQuantity(detail.getQuantity());
            item.setBaseQuantity(detail.getUom() == null ? detail.getQuantity() : detail.getBaseQuantity());
            order.getItems().add(item);
        }
        assertWithinRemaining(salesOrder, order.getItems(), null);
        deliveryOrderRepository.save(order);
    }

    private DeliveryOrder newDraft(SalesOrder salesOrder, DeliveryOrderDto dto) {
        DeliveryOrder order = new DeliveryOrder();
        order.setDocNumber(resolveDocNumber(dto.getDocNumber()));
        order.setDocDate(dto.getDocDate() != null ? dto.getDocDate() : LocalDate.now());
        order.setSalesOrder(salesOrder);
        order.setWarehouse(dto.getWarehouseId() != null ? findWarehouse(dto.getWarehouseId()) : salesOrder.getWarehouse());
        order.setRemarks(dto.getRemarks());
        order.setStatus("DRAFT");
        order.setCreatedBy(currentUser());
        return order;
    }

    // Tong so luong (don vi co so) con lai chua giao cua 1 san pham trong 1 don hang = tong da dat
    // (cong don moi dong trung san pham, khac DVT) tru tong da giao o CAC don giao hang dang hoat
    // dong (khong CANCELLED) cua chinh don hang do. excludeDeliveryOrderId: bo qua chinh DGH dang
    // sua (null neu dang tao moi) de khong tu tru voi chinh no.
    private BigDecimal remainingToDeliver(SalesOrder salesOrder, Long productId, Long excludeDeliveryOrderId) {
        // Don RAT CU (truoc V36, d.getUom() == null) chua tung duoc tinh baseQuantity (dang luu 0
        // trong DB) - dung quantity thay the (coi nhu he so 1, dung quy uoc da chot: "đơn/dòng cũ
        // không có ĐVT coi như hệ số 1"), neu khong moi don cu se luon bi tinh "con lai = 0", chan
        // khong tao duoc Don giao hang cho don do (xem frontend DeliveryOrder/index.jsx cung sua).
        BigDecimal ordered = salesOrder.getDetails().stream()
                .filter(d -> d.getProduct().getId().equals(productId))
                .map(d -> d.getUom() == null ? d.getQuantity() : d.getBaseQuantity())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal delivered = deliveryOrderRepository.findBySalesOrderIdAndStatusNot(salesOrder.getId(), "CANCELLED").stream()
                .filter(d -> excludeDeliveryOrderId == null || !d.getId().equals(excludeDeliveryOrderId))
                .flatMap(d -> d.getItems().stream())
                .filter(item -> item.getProduct().getId().equals(productId))
                .map(DeliveryOrderItem::getBaseQuantity)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return ordered.subtract(delivered);
    }

    // Chan giao vuot qua con lai - tinh tong theo tung san pham (cong don neu 1 DGH co nhieu dong
    // cung san pham, vd 2 DVT khac nhau).
    private void assertWithinRemaining(SalesOrder salesOrder, List<DeliveryOrderItem> items, Long excludeDeliveryOrderId) {
        var requestedByProduct = items.stream()
                .collect(java.util.stream.Collectors.groupingBy(
                        item -> item.getProduct().getId(),
                        java.util.stream.Collectors.reducing(BigDecimal.ZERO, DeliveryOrderItem::getBaseQuantity, BigDecimal::add)));
        for (var entry : requestedByProduct.entrySet()) {
            BigDecimal remaining = remainingToDeliver(salesOrder, entry.getKey(), excludeDeliveryOrderId);
            if (entry.getValue().compareTo(remaining) > 0) {
                Product product = findProduct(entry.getKey());
                throw ApiException.conflict("San pham " + product.getCode() + " giao vuot qua so luong con lai cua don hang (con lai "
                        + remaining.stripTrailingZeros().toPlainString() + ")");
            }
        }
    }

    @Transactional
    public DeliveryOrder update(Long id, DeliveryOrderDto dto) {
        DeliveryOrder order = findByIdForUpdate(id);
        requireUnshippedDraft(order);

        if (dto.getDocDate() != null) order.setDocDate(dto.getDocDate());
        if (dto.getWarehouseId() != null) order.setWarehouse(findWarehouse(dto.getWarehouseId()));
        order.setRemarks(dto.getRemarks());

        if (dto.getItems() != null) {
            List<DeliveryOrderItem> items = new ArrayList<>();
            for (DeliveryOrderDto.ItemDto itemDto : dto.getItems()) {
                items.add(buildItem(order, order.getSalesOrder(), itemDto));
            }
            assertWithinRemaining(order.getSalesOrder(), items, order.getId());
            order.getItems().clear();
            order.getItems().addAll(items);
        }

        return deliveryOrderRepository.save(order);
    }

    // DVT: lay theo dto neu co, khong thi lay DVT cua dong cung san pham trong Don hang ban goc.
    private DeliveryOrderItem buildItem(DeliveryOrder order, SalesOrder salesOrder, DeliveryOrderDto.ItemDto itemDto) {
        Product product = findProduct(itemDto.getProductId());
        Uom uom = itemDto.getUomId() != null
                ? uomConversionService.findUom(itemDto.getUomId())
                : salesOrder.getDetails().stream()
                        .filter(d -> d.getProduct().getId().equals(product.getId()))
                        .map(SalesOrderDetail::getUom)
                        .findFirst().orElse(null);
        DeliveryOrderItem item = new DeliveryOrderItem();
        item.setDeliveryOrder(order);
        item.setProduct(product);
        item.setUom(uom);
        item.setQuantity(itemDto.getQuantity());
        item.setBaseQuantity(uomConversionService.toBase(product, uom, itemDto.getQuantity()));
        item.setNote(itemDto.getNote());
        return item;
    }

    @Transactional
    public void delete(Long id) {
        DeliveryOrder order = findByIdForUpdate(id);
        requireUnshippedDraft(order);
        deliveryOrderRepository.delete(order);
    }

    @Transactional
    public DeliveryOrder confirm(Long id) {
        DeliveryOrder order = findByIdForUpdate(id);
        requireDraft(order);
        issueFromSource(order);

        order.setStatus("CLOSED");
        order.setConfirmedBy(currentUser());
        return deliveryOrderRepository.save(order);
    }

    private void issueFromSource(DeliveryOrder order) {
        if (order.isSourceStockIssued() || order.getVanWarehouse() != null) {
            return;
        }
        Warehouse source = order.getWarehouse();
        for (DeliveryOrderItem item : order.getItems()) {
            stockService.decrease(item.getProduct(), source, item.getBaseQuantity(), "DELIVERY_ORDER", order.getId());
        }
        order.setSourceStockIssued(true);
    }

    // Huy dot giao va mo lai don ban sau khi huy dot giao cuoi cung.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public DeliveryOrder cancel(Long id) {
        DeliveryOrder order = findByIdForUpdate(id);
        if ("CANCELLED".equals(order.getStatus())) {
            throw ApiException.conflict("Don giao hang da bi huy roi");
        }
        SalesOrder salesOrder = findSalesOrder(order.getSalesOrder().getId());
        Long salesOrderId = salesOrder.getId();
        List<Invoice> activeInvoices = invoiceRepository.findByDeliveryOrderIdAndStatusNot(order.getId(), "CANCELLED");
        if (!activeInvoices.isEmpty()) {
            throw ApiException.conflict("Dot giao hang nay da co Hoa don (" + activeInvoices.get(0).getInvoiceNumber()
                    + ") - phai huy (het) Hoa don truoc khi huy Don giao hang");
        }

        if (invoiceRepository.existsBySalesOrderIdAndDeliveryOrderIsNullAndStatusNot(salesOrderId, "CANCELLED")
                && deliveryOrderRepository.findFirstBySalesOrderIdAndStatusNotOrderByIdAsc(salesOrderId, "CANCELLED")
                        .filter(first -> first.getId().equals(id)).isPresent()) {
            throw ApiException.conflict("Dot giao hang nay co hoa don cu dang hieu luc - phai huy hoa don truoc");
        }

        Warehouse source = order.getWarehouse();
        Warehouse legacyVan = order.getVanWarehouse();
        if (order.isSourceStockIssued()) {
            for (DeliveryOrderItem item : order.getItems()) {
                stockService.increase(item.getProduct(), source, item.getBaseQuantity(), "DELIVERY_ORDER_CANCEL", order.getId());
            }
            order.setSourceStockIssued(false);
        } else if (legacyVan != null && !source.getId().equals(legacyVan.getId())) {
            for (DeliveryOrderItem item : order.getItems()) {
                stockService.decrease(item.getProduct(), legacyVan, item.getBaseQuantity(), "DELIVERY_ORDER_CANCEL", order.getId());
                stockService.increase(item.getProduct(), source, item.getBaseQuantity(), "DELIVERY_ORDER_CANCEL", order.getId());
            }
            order.setVanWarehouse(null);
        }

        order.setStatus("CANCELLED");
        DeliveryOrder cancelled = deliveryOrderRepository.save(order);
        if ("CONFIRMED".equals(salesOrder.getStatus())
                && !deliveryOrderRepository.existsBySalesOrderIdAndStatusNot(salesOrderId, "CANCELLED")
                && !invoiceRepository.existsBySalesOrderIdAndStatusNot(salesOrderId, "CANCELLED")) {
            salesOrder.setStatus("PENDING");
            salesOrder.setConfirmedBy(null);
            salesOrderRepository.save(salesOrder);
        }
        return cancelled;
    }

    private void requireUnshippedDraft(DeliveryOrder order) {
        requireDraft(order);
        if (order.isSourceStockIssued() || order.getVanWarehouse() != null) {
            throw ApiException.conflict("Hang da xuat kho. Hay huy don giao hang de hoan kho truoc.");
        }
    }

    private void requireDraft(DeliveryOrder order) {
        if (!"DRAFT".equals(order.getStatus())) {
            throw ApiException.conflict("Don giao hang da xac nhan, khong the sua/xoa");
        }
    }

    private String resolveDocNumber(String docNumber) {
        if (docNumber != null && !docNumber.isBlank()) {
            if (deliveryOrderRepository.existsByDocNumber(docNumber)) {
                throw ApiException.conflict("So phieu da ton tai: " + docNumber);
            }
            return docNumber;
        }
        return numberingConfigService.nextNumber("DELIVERY_ORDER");
    }

    private DeliveryOrder findByIdForUpdate(Long id) {
        return deliveryOrderRepository.findForUpdateById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay don giao hang id=" + id));
    }

    private SalesOrder findSalesOrder(Long id) {
        return salesOrderRepository.findForUpdateById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay don hang id=" + id));
    }

    private Warehouse findWarehouse(Long id) {
        return warehouseRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay kho id=" + id));
    }

    private Product findProduct(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay san pham id=" + id));
    }

    private User currentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay user dang dang nhap"));
    }
}
