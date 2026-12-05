package com.erpqlkho.backend.sales.service;

import com.erpqlkho.backend.category.customer.dto.CustomerRouteInfoDto;
import com.erpqlkho.backend.category.customer.entity.Customer;
import com.erpqlkho.backend.category.customer.repository.CustomerRepository;
import com.erpqlkho.backend.category.customer.service.CustomerService;
import com.erpqlkho.backend.category.employee.entity.Employee;
import com.erpqlkho.backend.category.employee.repository.EmployeeRepository;
import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.routemaster.entity.RouteMaster;
import com.erpqlkho.backend.category.routemaster.repository.RouteMasterRepository;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.category.uom.entity.Uom;
import com.erpqlkho.backend.category.uomgroup.service.UomConversionService;
import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.inventory.service.InventoryEventPublisher;
import com.erpqlkho.backend.sales.dto.SalesOrderDto;
import com.erpqlkho.backend.sales.dto.VanSaleInvoiceDto;
import com.erpqlkho.backend.sales.entity.SalesOrder;
import com.erpqlkho.backend.sales.entity.SalesOrderDetail;
import com.erpqlkho.backend.sales.repository.SalesOrderRepository;
import com.erpqlkho.backend.system.service.NumberingConfigService;
import com.erpqlkho.backend.tenant.TenantContext;
import com.erpqlkho.backend.user.entity.User;
import com.erpqlkho.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

// SALE-01..05: tao/quan ly don hang ban, xac nhan (SALE-05) chi duyet don - KHONG tru kho (xem
// V33: kho chi tru khi Xac nhan Don giao hang tao tu don nay, o DeliveryOrderService).
@Service
@RequiredArgsConstructor
public class SalesOrderService {

    private final SalesOrderRepository salesOrderRepository;
    private final CustomerRepository customerRepository;
    private final WarehouseRepository warehouseRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final NumberingConfigService numberingConfigService;
    private final UomConversionService uomConversionService;
    private final AvailabilityService availabilityService;
    private final RouteMasterRepository routeMasterRepository;
    private final EmployeeRepository employeeRepository;
    private final CustomerService customerService;
    private final InventoryEventPublisher inventoryEventPublisher;
    private final InvoiceService invoiceService;

    public org.springframework.data.domain.Page<SalesOrder> search(
            Long branchId, Long salesmanId, String status, String orderType, String search,
            org.springframework.data.domain.Pageable pageable) {
        return salesOrderRepository.search(branchId, salesmanId, status, orderType, search, pageable);
    }

    public List<SalesOrder> findAll() {
        return salesOrderRepository.findAll();
    }

    public List<SalesOrderRepository.PendingCommittedLine> findPendingCommittedLines() {
        return salesOrderRepository.findPendingCommittedLines();
    }

    public SalesOrder findById(Long id) {
        return salesOrderRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay don hang id=" + id));
    }

    @Transactional
    public SalesOrder create(SalesOrderDto dto) {
        SalesOrder order = new SalesOrder();
        order.setDocNumber(resolveDocNumber(dto.getDocNumber()));
        order.setStatus("PENDING");
        order.setCreatedBy(currentUser());
        applyDto(order, dto);
        availabilityService.assertAvailable(order.getWarehouse(), order.getDetails(), null, order.getSalesman());

        SalesOrder saved = salesOrderRepository.save(order);
        if ("STANDARD".equals(saved.getOrderType())) {
            saved = autoInvoiceVanSale(saved);
        }
        publishOrderEvent("ORDER_CREATED", saved);
        return saved;
    }

    // Don Van-Sales ("tien trao chao muc"): tao xong KHONG cho duyet - tu chuyen CONFIRMED va xuat
    // luon Hoa don (ACTIVE = dang mo) cho DU so luong cua don, khong qua Don giao hang. Viec xuat hoa
    // don tru Kho Van + Kho NV cua NVBH (InvoiceService.createVanSale). Tat ca chung 1 giao dich voi
    // create(): thieu hang Kho NV/Kho Van thi rollback ca don, khong de lai don treo.
    private SalesOrder autoInvoiceVanSale(SalesOrder order) {
        if (order.getSalesman() == null) {
            throw ApiException.conflict("Don Van-Sales phai gan NVBH ban hang (de tru dung Kho NV)");
        }
        order.setStatus("CONFIRMED");
        order.setConfirmedBy(order.getCreatedBy());
        SalesOrder confirmed = salesOrderRepository.save(order);

        VanSaleInvoiceDto invoiceDto = new VanSaleInvoiceDto();
        invoiceDto.setSalesOrderId(confirmed.getId());
        List<VanSaleInvoiceDto.ItemDto> items = new ArrayList<>();
        for (SalesOrderDetail detail : confirmed.getDetails()) {
            VanSaleInvoiceDto.ItemDto item = new VanSaleInvoiceDto.ItemDto();
            item.setProductId(detail.getProduct().getId());
            item.setUomId(detail.getUom() != null ? detail.getUom().getId() : null);
            item.setQuantity(detail.getQuantity());
            items.add(item);
        }
        invoiceDto.setItems(items);
        invoiceService.createVanSale(invoiceDto);
        return confirmed;
    }

    @Transactional
    public SalesOrder update(Long id, SalesOrderDto dto) {
        SalesOrder order = findById(id);
        requirePending(order);
        requireWebForPreOrder(order, "sua");
        applyDto(order, dto);
        availabilityService.assertAvailable(order.getWarehouse(), order.getDetails(), order.getId(), order.getSalesman());
        SalesOrder saved = salesOrderRepository.save(order);
        publishOrderEvent("ORDER_UPDATED", saved);
        return saved;
    }

    @Transactional
    public void delete(Long id) {
        SalesOrder order = findById(id);
        requirePending(order);
        requireWebForPreOrder(order, "xoa");
        publishOrderEvent("ORDER_DELETED", order);
        salesOrderRepository.delete(order);
    }

    // SALE-05: xac nhan don hang - chi duyet don (khong tru kho, xem V33). V49: KHONG con tu dong
    // tao Don giao hang nua - 1 don hang gio co the tao NHIEU Don giao hang (giao nhieu dot), nen
    // viec tao DO phai la hanh dong rieng, chu dong, nguoi dung tu bam "+Tao don giao hang" bao
    // nhieu lan tuy y (moi lan chon giao bao nhieu, con lai bao nhieu se tinh tu dong). Kho chi
    // thuc su tru khi Xac nhan tung Don giao hang (DeliveryOrderService.confirm()).
    @Transactional
    public SalesOrder confirm(Long id) {
        SalesOrder order = findById(id);
        requirePending(order);
        requireWebForPreOrder(order, "xac nhan");
        availabilityService.assertAvailable(order.getWarehouse(), order.getDetails(), order.getId(), order.getSalesman());

        order.setStatus("CONFIRMED");
        order.setConfirmedBy(currentUser());
        SalesOrder saved = salesOrderRepository.save(order);
        publishOrderEvent("ORDER_CONFIRMED", saved);
        return saved;
    }

    @Transactional
    public SalesOrder cancel(Long id) {
        SalesOrder order = findById(id);
        requirePending(order);
        order.setStatus("CANCELLED");
        SalesOrder saved = salesOrderRepository.save(order);
        publishOrderEvent("ORDER_CANCELLED", saved);
        return saved;
    }

    // Realtime cho trang Don hang (Web) + cot "Da dat hang" o trang Ton kho - chi nhanh lay theo kho
    // cua don (de Web loc theo Chi nhanh dang chon o Header).
    private void publishOrderEvent(String eventType, SalesOrder order) {
        Warehouse warehouse = order.getWarehouse();
        Long branchId = warehouse != null && warehouse.getBranch() != null ? warehouse.getBranch().getId() : null;
        Employee salesman = order.getSalesman();
        String actor = salesman != null ? salesman.getFullName()
                : order.getCreatedBy() != null ? order.getCreatedBy().getFullName() : "";
        inventoryEventPublisher.publish(eventType, actor, branchId, salesman == null ? null : salesman.getId(),
                order.getDocNumber());
    }

    private void applyDto(SalesOrder order, SalesOrderDto dto) {
        String orderType = dto.getOrderType() == null || dto.getOrderType().isBlank() ? "STANDARD" : dto.getOrderType();
        if (!List.of("PRE_ORDER", "SAMPLE", "STANDARD").contains(orderType)) {
            throw ApiException.conflict("Loai don hang khong hop le: " + orderType);
        }
        Warehouse warehouse = findWarehouse(dto.getWarehouseId());
        Customer customer = findCustomer(dto.getCustomerId());
        if ("PRE_ORDER".equals(orderType)) {
            if (dto.getDeliveryDate() == null) {
                throw ApiException.conflict("Don Pre-order bat buoc phai chon Ngay giao hang");
            }
            if (!"MAIN".equals(warehouse.getWarehouseType())) {
                throw ApiException.conflict("Don Pre-order bat buoc xuat tu Kho chinh (Main)");
            }
        }
        if ("STANDARD".equals(orderType) && !"VAN".equals(warehouse.getWarehouseType())) {
            throw ApiException.conflict("Don Van-Sales (STANDARD) bat buoc xuat tu Kho Van");
        }
        if (!warehouse.getBranch().getId().equals(customer.getBranch().getId())) {
            throw ApiException.conflict("Kho xuat phai cung chi nhanh voi khach hang");
        }

        order.setOrderType(orderType);
        order.setDeliveryDate(dto.getDeliveryDate());
        order.setRemarks(dto.getRemarks());
        order.setDocDate(dto.getDocDate());
        order.setCustomer(customer);
        order.setWarehouse(warehouse);
        RouteMaster routeMaster = dto.getRouteMasterId() != null ? findRouteMaster(dto.getRouteMasterId()) : null;
        Employee salesman = dto.getSalesmanId() != null ? findEmployee(dto.getSalesmanId()) : null;
        // Client (web form) tu tinh Tuyen/NVBH roi gui kem (xem fetchRouteInfo o SalesOrder/index.jsx)
        // - nhung neu goi API truc tiep (script/test/tich hop khac) bo qua buoc do, server VAN tu
        // suy ra lai tu Khach hang + Ngay dat hang (dung CHINH logic cua GET /customers/{id}/route-info),
        // chi dien vao phan con thieu - khong ghi de gia tri client da gui ro rang. Tranh luu NULL
        // mot cach khong can thiet khi khach hang THAT SU da duoc gan tuyen/NVBH.
        if (routeMaster == null || salesman == null) {
            CustomerRouteInfoDto routeInfo = customerService.findRouteInfo(customer.getId(), dto.getDocDate());
            if (routeMaster == null && routeInfo.getRouteMasterId() != null) {
                routeMaster = findRouteMaster(routeInfo.getRouteMasterId());
            }
            if (salesman == null && routeInfo.getSalesmanId() != null) {
                salesman = findEmployee(routeInfo.getSalesmanId());
            }
        }
        order.setRouteMaster(routeMaster);
        order.setSalesman(salesman);

        order.getDetails().clear();
        List<SalesOrderDetail> details = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        for (SalesOrderDto.DetailDto detailDto : dto.getDetails()) {
            SalesOrderDetail detail = new SalesOrderDetail();
            detail.setSalesOrder(order);
            Product product = findProduct(detailDto.getProductId());
            Uom uom = uomConversionService.findUom(detailDto.getUomId());
            detail.setProduct(product);
            detail.setUom(uom);
            detail.setQuantity(detailDto.getQuantity());
            detail.setBaseQuantity(uomConversionService.toBase(product, uom, detailDto.getQuantity()));
            // Don mau: mien phi, ep don gia = 0 bat ke client gui gi.
            BigDecimal unitPrice = "SAMPLE".equals(orderType) ? BigDecimal.ZERO : detailDto.getUnitPrice();
            detail.setUnitPrice(unitPrice);
            BigDecimal amount = detailDto.getQuantity().multiply(unitPrice);
            detail.setAmount(amount);
            total = total.add(amount);
            details.add(detail);
        }
        order.getDetails().addAll(details);
        order.setTotalAmount(total);
    }

    private void requirePending(SalesOrder order) {
        if (!"PENDING".equals(order.getStatus())) {
            throw ApiException.conflict("Don hang khong con o trang thai cho xac nhan");
        }
    }

    // Don Pre-order: NVBH tren App CHI duoc tao don (dang PENDING), moi thao tac sau do (Sua/Xoa/
    // Xac nhan) phai lam tren Web (nguoi khac duyet) - theo yeu cau nguoi dung. Don Van-Sales
    // (STANDARD) khong bi han che vi da tu dong CONFIRMED ngay luc tao (xem autoInvoiceVanSale()),
    // requirePending() da tu chan sua/xoa/xac nhan lai duoc roi nen khong can kiem tra them o day.
    private void requireWebForPreOrder(SalesOrder order, String action) {
        if ("PRE_ORDER".equals(order.getOrderType()) && TenantContext.SOURCE_APP.equals(TenantContext.getSource())) {
            throw ApiException.conflict("Don Pre-order chi duoc " + action + " tren Web, khong duoc tren App");
        }
    }

    private String resolveDocNumber(String docNumber) {
        if (docNumber != null && !docNumber.isBlank()) {
            if (salesOrderRepository.existsByDocNumber(docNumber)) {
                throw ApiException.conflict("So don da ton tai: " + docNumber);
            }
            return docNumber;
        }
        return numberingConfigService.nextNumber("SALES_ORDER");
    }

    private Customer findCustomer(Long id) {
        return customerRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay khach hang id=" + id));
    }

    private Warehouse findWarehouse(Long id) {
        return warehouseRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay kho id=" + id));
    }

    private RouteMaster findRouteMaster(Long id) {
        return routeMasterRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay khung tuyen id=" + id));
    }

    private Employee findEmployee(Long id) {
        return employeeRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay nhan vien id=" + id));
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
