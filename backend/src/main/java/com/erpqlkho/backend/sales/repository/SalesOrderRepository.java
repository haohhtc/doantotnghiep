package com.erpqlkho.backend.sales.repository;

import com.erpqlkho.backend.sales.entity.SalesOrder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SalesOrderRepository extends JpaRepository<SalesOrder, Long> {

    // Dung cho luoi "Quan ly ban hang" (phan trang server-side) - loc theo chi nhanh (qua kho xuat)
    // + tim theo so don/ten khach hang, moi nhat truoc. Xem SalesOrderController.search().
    @org.springframework.data.jpa.repository.Query("""
            select so from SalesOrder so
            where (:branchId is null or so.warehouse.branch.id = :branchId)
              and (:salesmanId is null or so.salesman.id = :salesmanId)
              and (:status is null or :status = '' or so.status = :status)
              and (:orderType is null or :orderType = '' or so.orderType = :orderType)
              and (:search is null or :search = ''
                   or lower(so.docNumber) like lower(concat('%', :search, '%'))
                   or lower(so.customer.name) like lower(concat('%', :search, '%')))
            order by so.id desc
            """)
    Page<SalesOrder> search(@org.springframework.data.repository.query.Param("branchId") Long branchId,
                             @org.springframework.data.repository.query.Param("salesmanId") Long salesmanId,
                             @org.springframework.data.repository.query.Param("status") String status,
                             @org.springframework.data.repository.query.Param("orderType") String orderType,
                             @org.springframework.data.repository.query.Param("search") String search,
                             Pageable pageable);

    // "Da dat hang" (theo don vi co so) cua 1 san pham tai 1 kho: don PENDING/CONFIRMED con giu cho - voi kho
    // Main den khi Don giao hang duoc Xac nhan (hang da sang Kho Van), voi kho Van den khi xuat Hoa don.
    // 3 truong hop cong don (V39 - sua loi "quen cam coc" o Kho Van sau khi giao):
    //   1) Don con nam o kho nguon (Main) - chua co DO CLOSED.
    //   2) Don dat thang tu kho Van (van sale truc tiep) - chua xuat hoa don.
    //   3) Don nguon la Main nhung DA co DO CLOSED chuyen sang dung kho Van nay - hang da nam o Van
    //      cho xuat hoa don, phai tinh la "da dat hang" tai Van de khong bi ban trung cho don khac.
    // excludeOrderId: bo qua chinh don dang sua/duyet (truyen -1 neu khong co) de khong tu cong don voi
    // chinh no. Cung cong thuc voi cot "Da dat hang" o trang Ton kho (frontend Inventories/index.jsx).
    // Chi loai don co hoa don CON HIEU LUC (status <> CANCELLED) - don co hoa don da Huy (xem
    // InvoiceService.cancel(), V45) van phai tinh la dang giu cho cho den khi xuat hoa don MOI.
    @org.springframework.data.jpa.repository.Query("""
            select coalesce(sum(d.baseQuantity), 0) from SalesOrderDetail d
            where d.product.id = :productId
              and d.salesOrder.status in ('PENDING', 'CONFIRMED')
              and d.salesOrder.id <> :excludeOrderId
              and not exists (select 1 from Invoice i where i.salesOrder = d.salesOrder and i.status <> 'CANCELLED')
              and (
                (d.salesOrder.warehouse.id = :warehouseId
                  and d.salesOrder.warehouse.warehouseType <> 'VAN'
                  and not exists (select 1 from DeliveryOrder o where o.salesOrder = d.salesOrder and o.status = 'CLOSED'))
                or (d.salesOrder.warehouse.id = :warehouseId
                  and d.salesOrder.warehouse.warehouseType = 'VAN')
                or exists (select 1 from DeliveryOrder o2 where o2.salesOrder = d.salesOrder and o2.status = 'CLOSED'
                  and o2.vanWarehouse.id = :warehouseId)
              )
            """)
    java.math.BigDecimal sumCommittedBase(@org.springframework.data.repository.query.Param("productId") Long productId,
                                          @org.springframework.data.repository.query.Param("warehouseId") Long warehouseId,
                                          @org.springframework.data.repository.query.Param("excludeOrderId") Long excludeOrderId);

    boolean existsByDocNumber(String docNumber);

    // Du lieu toi thieu de trang Ton kho tu tinh cot "Da dat hang" (frontend Inventories/index.jsx) -
    // thay the viec tai TOAN BO SalesOrder (entity co 7 quan he EAGER @ManyToOne + 1 EAGER @OneToMany
    // "details" - moi quan he la 1 JOIN, ~6000+ don lam GET /sales-orders rat cham, dung het nguyen
    // nhan lam cham man Don hang ban truoc day). Chi lay dung 5 cot can cho logic cong don o Frontend,
    // da loc san status = PENDING/CONFIRMED (khong can Frontend tu loc nua).
    interface PendingCommittedLine {
        Long getSalesOrderId();
        Long getWarehouseId();
        String getWarehouseType();
        Long getProductId();
        java.math.BigDecimal getBaseQuantity();
    }

    @org.springframework.data.jpa.repository.Query(
            "select o.id as salesOrderId, o.warehouse.id as warehouseId, o.warehouse.warehouseType as warehouseType, "
                    + "d.product.id as productId, d.baseQuantity as baseQuantity "
                    + "from SalesOrderDetail d join d.salesOrder o "
                    + "where o.status in ('PENDING', 'CONFIRMED')")
    List<PendingCommittedLine> findPendingCommittedLines();
}
