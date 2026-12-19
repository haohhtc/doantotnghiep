package com.erpqlkho.backend.inventory.service;

import com.erpqlkho.backend.category.branch.entity.Branch;
import com.erpqlkho.backend.category.employee.entity.Employee;
import com.erpqlkho.backend.category.employee.repository.EmployeeRepository;
import com.erpqlkho.backend.category.employee.service.EmployeeService;
import com.erpqlkho.backend.category.product.entity.Product;
import com.erpqlkho.backend.category.product.repository.ProductRepository;
import com.erpqlkho.backend.category.uom.entity.Uom;
import com.erpqlkho.backend.category.uomgroup.service.UomConversionService;
import com.erpqlkho.backend.category.warehouse.entity.Warehouse;
import com.erpqlkho.backend.category.warehouse.repository.WarehouseRepository;
import com.erpqlkho.backend.common.exception.ApiException;
import com.erpqlkho.backend.inventory.dto.VanSaleReturnDto;
import com.erpqlkho.backend.inventory.entity.VanSaleReturn;
import com.erpqlkho.backend.inventory.entity.VanSaleReturnItem;
import com.erpqlkho.backend.inventory.repository.StockTransactionRepository;
import com.erpqlkho.backend.inventory.repository.VanSaleReturnRepository;
import com.erpqlkho.backend.system.service.NumberingConfigService;
import com.erpqlkho.backend.user.entity.User;
import com.erpqlkho.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

// "Tra hang" (App Van-Sale) - chieu NGUOC lai VanSaleAdvanceService: NVBH tra hang con du cuoi
// ngay ve Kho Main. App CHI gui yeu cau (DRAFT) - phai cho thu kho xac nhan tren Web (giong
// VanSaleAdvanceService) moi thuc su chuyen Van->Main CHI NHANH that VA tru "Kho NV" cua dung
// nguoi tra (chan neu vuot so dang co - xem EmployeeStockService.decrease()).
@Service
@RequiredArgsConstructor
public class VanSaleReturnService {

    private final VanSaleReturnRepository vanSaleReturnRepository;
    private final EmployeeRepository employeeRepository;
    private final EmployeeService employeeService;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final UserRepository userRepository;
    private final StockService stockService;
    private final StockTransactionRepository stockTransactionRepository;
    private final EmployeeStockService employeeStockService;
    private final NumberingConfigService numberingConfigService;
    private final UomConversionService uomConversionService;
    private final InventoryEventPublisher inventoryEventPublisher;

    // @Transactional (du chi readOnly) BAT BUOC o day - resolveCurrentBranch() co the phai lazy-
    // load RouteMaster cua 1 RouteSalesmanAssignment (quan he LAZY) - xem VanSaleAdvanceService.
    @Transactional(readOnly = true)
    public List<VanSaleReturn> findAll() {
        List<VanSaleReturn> all = vanSaleReturnRepository.findAll();
        all.forEach(this::enrichResolvedBranch);
        Map<Long, VanSaleReturn> closedById = all.stream()
                .filter(document -> "CLOSED".equals(document.getStatus()))
                .collect(Collectors.toMap(VanSaleReturn::getId, Function.identity()));
        if (!closedById.isEmpty()) {
            stockTransactionRepository.findDocumentWarehouses("VAN_SALE_RETURN").forEach(movement -> {
                VanSaleReturn document = closedById.get(movement.getDocumentId());
                if (document != null) {
                    if ("OUT".equals(movement.getDirection()) && document.getFromWarehouseName() == null) {
                        document.setFromWarehouseName(movement.getWarehouseName());
                    } else if ("IN".equals(movement.getDirection()) && document.getToWarehouseName() == null) {
                        document.setToWarehouseName(movement.getWarehouseName());
                    }
                }
            });
        }
        return all;
    }

    @Transactional(readOnly = true)
    public VanSaleReturn findById(Long id) {
        VanSaleReturn ret = vanSaleReturnRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Khong tim thay phieu tra hang id=" + id));
        enrichResolvedBranch(ret);
        return ret;
    }

    // NVBH thuong KHONG gan san user.branch (chi nhanh suy dong tu Tuyen) nen gan tam chi nhanh
    // suy ra duoc vao object tra ve (CHI trong bo nho, KHONG luu xuong DB) de Frontend loc dung
    // theo Chi nhanh dang chon o Header - xem VanSaleAdvanceService.enrichResolvedBranch().
    private void enrichResolvedBranch(VanSaleReturn ret) {
        Employee employee = ret.getEmployee();
        if (employee != null && employee.getUser() != null && employee.getUser().getBranch() == null) {
            employee.getUser().setBranch(employeeService.resolveCurrentBranch(employee));
        }
    }

    @Transactional
    public VanSaleReturn create(VanSaleReturnDto dto) {
        VanSaleReturn ret = new VanSaleReturn();
        ret.setDocNumber(resolveDocNumber(dto.getDocNumber()));
        ret.setStatus("DRAFT");
        ret.setCreatedBy(currentUser());
        applyDto(ret, dto);

        VanSaleReturn saved = vanSaleReturnRepository.save(ret);
        // Bao realtime cho Web NGAY luc tao (giong VanSaleAdvanceService.create()) - "co yeu cau
        // Tra hang moi dang cho xac nhan". Kem branchId de Frontend loc dung chi nhanh.
        Branch branch = employeeService.resolveCurrentBranch(saved.getEmployee());
        inventoryEventPublisher.publish("RETURN", saved.getEmployee().getFullName(),
                branch == null ? null : branch.getId(), saved.getEmployee().getId(), saved.getDocNumber());
        return saved;
    }

    @Transactional
    public VanSaleReturn update(Long id, VanSaleReturnDto dto) {
        VanSaleReturn ret = findById(id);
        requireDraft(ret);
        applyDto(ret, dto);
        return vanSaleReturnRepository.save(ret);
    }

    @Transactional
    public void delete(Long id) {
        VanSaleReturn ret = findById(id);
        requireDraft(ret);
        vanSaleReturnRepository.delete(ret);
    }

    @Transactional
    public VanSaleReturn confirm(Long id) {
        VanSaleReturn ret = findById(id);
        requireDraft(ret);

        Warehouse main = resolveWarehouse(ret.getEmployee(), "MAIN");
        Warehouse van = resolveWarehouse(ret.getEmployee(), "VAN");
        // Chan truoc het tat ca neu co du 1 dong vuot "Kho NV" dang co, tranh tru nua chung roi
        // moi loi (EmployeeStockService.decrease() da tu chan, nhung kiem tra het truoc van tot hon).
        for (VanSaleReturnItem item : ret.getItems()) {
            java.math.BigDecimal current = employeeStockService.currentQuantity(ret.getEmployee().getId(), item.getProduct().getId());
            if (current.compareTo(item.getBaseQuantity()) < 0) {
                throw ApiException.conflict("Kho cua nhan vien " + ret.getEmployee().getFullName() + " khong du san pham "
                        + item.getProduct().getCode() + " de tra (dang co " + current.stripTrailingZeros().toPlainString()
                        + ", can tra " + item.getBaseQuantity().stripTrailingZeros().toPlainString() + ")");
            }
        }
        for (VanSaleReturnItem item : ret.getItems()) {
            stockService.decrease(item.getProduct(), van, item.getBaseQuantity(), "VAN_SALE_RETURN", ret.getId());
            stockService.increase(item.getProduct(), main, item.getBaseQuantity(), "VAN_SALE_RETURN", ret.getId());
            employeeStockService.decrease(ret.getEmployee(), item.getProduct(), item.getBaseQuantity(), "VAN_SALE_RETURN", ret.getId());
        }

        ret.setStatus("CLOSED");
        VanSaleReturn saved = vanSaleReturnRepository.save(ret);
        // Bao rieng cho App Van-Sale (NVBH co phieu vua duoc duyet) - khac eventType voi luc tao
        // (RETURN) de App phan biet "co phieu moi" voi "phieu CUA MINH vua duoc duyet" - xem
        // VanSaleAdvanceService.confirm().
        inventoryEventPublisher.publish("RETURN_CONFIRMED", saved.getEmployee().getFullName(),
                van.getBranch().getId(), saved.getEmployee().getId(), saved.getDocNumber());
        return saved;
    }

    // Tu choi khi con DRAFT - chua dung den ton kho (confirm() moi la buoc thuc su chuyen kho) nen
    // chi doi trang thai, khong can hoan tra gi - xem VanSaleAdvanceService.reject().
    @Transactional
    public VanSaleReturn reject(Long id) {
        VanSaleReturn ret = findById(id);
        if (!"DRAFT".equals(ret.getStatus())) {
            throw ApiException.conflict("Khong the tu choi: phieu dang o trang thai " + ret.getStatus());
        }

        ret.setStatus("REJECTED");
        VanSaleReturn saved = vanSaleReturnRepository.save(ret);
        Branch branch = employeeService.resolveCurrentBranch(saved.getEmployee());
        inventoryEventPublisher.publish("RETURN_REJECTED", saved.getEmployee().getFullName(),
                branch == null ? null : branch.getId(), saved.getEmployee().getId(), saved.getDocNumber());
        return saved;
    }

    private void applyDto(VanSaleReturn ret, VanSaleReturnDto dto) {
        ret.setDocDate(dto.getDocDate());
        ret.setEmployee(findEmployee(dto.getEmployeeId()));
        ret.setReason(dto.getReason());
        ret.setRemarks(dto.getRemarks());

        ret.getItems().clear();
        List<VanSaleReturnItem> items = new ArrayList<>();
        for (VanSaleReturnDto.ItemDto itemDto : dto.getItems()) {
            Product product = findProduct(itemDto.getProductId());
            Uom uom = itemDto.getUomId() != null ? uomConversionService.findUom(itemDto.getUomId()) : null;
            VanSaleReturnItem item = new VanSaleReturnItem();
            item.setVanSaleReturn(ret);
            item.setProduct(product);
            item.setUom(uom);
            item.setQuantity(itemDto.getQuantity());
            item.setBaseQuantity(uomConversionService.toBase(product, uom, itemDto.getQuantity()));
            items.add(item);
        }
        ret.getItems().addAll(items);
    }

    private Warehouse resolveWarehouse(Employee employee, String warehouseType) {
        Branch branch = employeeService.resolveCurrentBranch(employee);
        if (branch == null) {
            throw ApiException.conflict("Nhan vien " + employee.getFullName() + " chua gan tai khoan/chi nhanh/tuyen, khong xac dinh duoc kho");
        }
        return warehouseRepository.findFirstByBranchIdAndWarehouseType(branch.getId(), warehouseType)
                .orElseThrow(() -> ApiException.conflict("Chi nhanh cua nhan vien nay chua co Kho " + warehouseType));
    }

    private void requireDraft(VanSaleReturn ret) {
        if (!"DRAFT".equals(ret.getStatus())) {
            throw ApiException.conflict("Phieu tra hang da duyet, khong the sua/xoa");
        }
    }

    private String resolveDocNumber(String docNumber) {
        if (docNumber != null && !docNumber.isBlank()) {
            if (vanSaleReturnRepository.existsByDocNumber(docNumber)) {
                throw ApiException.conflict("So phieu da ton tai: " + docNumber);
            }
            return docNumber;
        }
        return numberingConfigService.nextNumber("VAN_SALE_RETURN");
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
