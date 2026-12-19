package com.erpqlkho.backend.sales.repository;

import com.erpqlkho.backend.sales.entity.SalesOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface SalesOrderRepository extends JpaRepository<SalesOrder, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SalesOrder> findForUpdateById(Long id);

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

    interface CommittedStock {
        Long getWarehouseId();
        Long getProductId();
        java.math.BigDecimal getBaseQuantity();
    }

    // Keep only the undelivered quantity at the source. Older deliveries may still reserve stock
    // in a van while waiting for the remaining quantity to be invoiced.
    @org.springframework.data.jpa.repository.Query(value = """
            with ordered as (
                select s.id as order_id, s.warehouse_id, l.product_id,
                       sum(case when l.uom_id is null then l.quantity else l.base_quantity end) as quantity
                from sales_order s
                join sales_order_detail l on l.sales_order_id = s.id
                where s.status in ('PENDING', 'CONFIRMED')
                  and (:productId is null or l.product_id = :productId)
                  and (:excludeOrderId is null or s.id <> :excludeOrderId)
                  and not exists (
                      select 1 from invoice i
                      where i.sales_order_id = s.id and i.delivery_order_id is null and i.status <> 'CANCELLED'
                  )
                group by s.id, s.warehouse_id, l.product_id
            ), fulfilled as (
                select d.sales_order_id as order_id, l.product_id, sum(l.base_quantity) as quantity
                from delivery_order d
                join delivery_order_item l on l.delivery_order_id = d.id
                join ordered q on q.order_id = d.sales_order_id and q.product_id = l.product_id
                where d.status <> 'CANCELLED'
                  and (d.source_stock_issued or d.van_warehouse_id is not null or d.status = 'CLOSED')
                group by d.sales_order_id, l.product_id
            ), van_delivery as (
                select d.id as delivery_id, d.van_warehouse_id as warehouse_id, l.product_id,
                       sum(l.base_quantity) as quantity
                from delivery_order d
                join delivery_order_item l on l.delivery_order_id = d.id
                join ordered q on q.order_id = d.sales_order_id and q.product_id = l.product_id
                where d.status <> 'CANCELLED' and d.van_warehouse_id is not null
                group by d.id, d.van_warehouse_id, l.product_id
            ), van_invoice as (
                select i.delivery_order_id, l.product_id, sum(l.base_quantity) as quantity
                from invoice i
                join invoice_item l on l.invoice_id = i.id
                join van_delivery v on v.delivery_id = i.delivery_order_id and v.product_id = l.product_id
                where i.status <> 'CANCELLED'
                group by i.delivery_order_id, l.product_id
            ), committed as (
                select q.warehouse_id, q.product_id, greatest(0, q.quantity - coalesce(f.quantity, 0)) as quantity
                from ordered q
                left join fulfilled f on f.order_id = q.order_id and f.product_id = q.product_id
                union all
                select v.warehouse_id, v.product_id, greatest(0, v.quantity - coalesce(i.quantity, 0)) as quantity
                from van_delivery v
                left join van_invoice i on i.delivery_order_id = v.delivery_id and i.product_id = v.product_id
            )
            select c.warehouse_id as warehouseId, c.product_id as productId, sum(c.quantity) as baseQuantity
            from committed c
            join warehouse w on w.id = c.warehouse_id
            where (:branchId is null or w.branch_id = :branchId)
              and (:warehouseId is null or c.warehouse_id = :warehouseId)
              and c.quantity > 0
            group by c.warehouse_id, c.product_id
            """, nativeQuery = true)
    List<CommittedStock> findCommittedStock(
            @org.springframework.data.repository.query.Param("branchId") Long branchId,
            @org.springframework.data.repository.query.Param("productId") Long productId,
            @org.springframework.data.repository.query.Param("warehouseId") Long warehouseId,
            @org.springframework.data.repository.query.Param("excludeOrderId") Long excludeOrderId);

    default java.math.BigDecimal sumCommittedBase(Long productId, Long warehouseId, Long excludeOrderId) {
        return findCommittedStock(null, productId, warehouseId, excludeOrderId).stream()
                .findFirst().map(CommittedStock::getBaseQuantity).orElse(java.math.BigDecimal.ZERO);
    }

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

    @org.springframework.data.jpa.repository.Query(value = """
            with direct_issues as (
                select d.sales_order_id, l.product_id, sum(l.base_quantity) as quantity
                from delivery_order d
                join delivery_order_item l on l.delivery_order_id = d.id
                where d.source_stock_issued and d.status <> 'CANCELLED'
                group by d.sales_order_id, l.product_id
            )
            select s.id as salesOrderId, w.id as warehouseId, w.warehouse_type as warehouseType,
                   l.product_id as productId,
                   greatest(0, sum(l.base_quantity) - coalesce(f.quantity, 0)) as baseQuantity
            from sales_order_detail l
            join sales_order s on s.id = l.sales_order_id
            join warehouse w on w.id = s.warehouse_id
            left join direct_issues f on f.sales_order_id = s.id and f.product_id = l.product_id
            where s.status in ('PENDING', 'CONFIRMED')
            group by s.id, w.id, w.warehouse_type, l.product_id, f.quantity
            having baseQuantity > 0
            """, nativeQuery = true)
    List<PendingCommittedLine> findPendingCommittedLines();
}
