package com.erpqlkho.backend.sales.repository;

import com.erpqlkho.backend.sales.dto.InvoiceOptionDto;
import com.erpqlkho.backend.sales.entity.Invoice;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {
    boolean existsByInvoiceNumber(String invoiceNumber);
    boolean existsBySalesOrderIdAndStatusNot(Long salesOrderId, String status);
    boolean existsBySalesOrderIdAndDeliveryOrderIsNullAndStatusNot(Long salesOrderId, String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Invoice> findForUpdateById(Long id);

    // Dung cho combobox "Hoa don goc" o man Tra hang cua khach (SalesReturn) - chi 4 truong rut
    // gon, KHONG tai ca Invoice (xem InvoiceOptionDto vi sao can cai nay).
    @org.springframework.data.jpa.repository.Query("""
            select new com.erpqlkho.backend.sales.dto.InvoiceOptionDto(
                i.id, i.invoiceNumber, i.salesOrder.customer.name, i.salesOrder.warehouse.branch.id)
            from Invoice i
            """)
    List<InvoiceOptionDto> findAllOptions();

    // Danh sach rieng sales_order_id dang co Hoa don CON HIEU LUC (khac CANCELLED) - dung cho
    // trang Ton kho tinh "Da dat hang" (xem InventoriesController) khong can tai toan bo Hoa don
    // (chi can biet DON NAO da xuat hoa don, khong can chi tiet dong hang).
    @org.springframework.data.jpa.repository.Query(
            "select distinct i.salesOrder.id from Invoice i where i.status <> 'CANCELLED'")
    List<Long> findActiveSalesOrderIds();

    String HAS_RETURN = """
            exists (
                select 1 from SalesReturn r
                where r.status in ('DRAFT', 'CLOSED')
                  and (r.invoice = i or (
                      r.invoice is null and r.salesOrder = i.salesOrder
                      and not exists (select 1 from Invoice other where other.salesOrder = i.salesOrder and other.id <> i.id)
                  ))
            )
            """;

    @org.springframework.data.jpa.repository.Query(
            "select i.id from Invoice i where i.id in :invoiceIds and i.status <> 'CANCELLED' and " + HAS_RETURN)
    Set<Long> findReturnedInvoiceIds(@org.springframework.data.repository.query.Param("invoiceIds") List<Long> invoiceIds);

    @org.springframework.data.jpa.repository.Query("""
            select i from Invoice i
            where (:branchId is null or i.salesOrder.warehouse.branch.id = :branchId)
              and (:displayStatus is null or :displayStatus = ''
                   or (:displayStatus = 'CANCELLED' and i.status = 'CANCELLED')
                   or (:displayStatus = 'RETURNED' and i.status <> 'CANCELLED'
                       and
            """ + HAS_RETURN + """
                   )
                   or (:displayStatus = 'ACTIVE' and i.status <> 'CANCELLED'
                       and not
            """ + HAS_RETURN + """
                   ))
              and (:search is null or :search = ''
                   or lower(i.invoiceNumber) like lower(concat('%', :search, '%'))
                   or lower(i.salesOrder.docNumber) like lower(concat('%', :search, '%')))
            order by i.id desc
            """)
    Page<Invoice> search(@org.springframework.data.repository.query.Param("branchId") Long branchId,
                          @org.springframework.data.repository.query.Param("displayStatus") String displayStatus,
                          @org.springframework.data.repository.query.Param("search") String search,
                          Pageable pageable);

    // V49: 1 Don giao hang co the co nhieu hoa don (xuat tung phan) nen tra ve List, khong con la
    // "1 hoa don duy nhat cua don hang" nhu truoc (xem InvoiceService.create()/cancel(),
    // DeliveryOrderService.cancel()).
    List<Invoice> findByDeliveryOrderIdAndStatusNot(Long deliveryOrderId, String status);

    List<Invoice> findBySalesOrderIdAndStatusNot(Long salesOrderId, String status);

    // Dung cho luoi "Don giao hang" (phan trang) tinh "con lai chua xuat hoa don" cho tung dong -
    // chi can hoa don cua CAC don giao dang hien tren trang, khong can toan bo (xem
    // InvoiceController.findAll(deliveryOrderIds), frontend DeliveryOrder/index.jsx).
    List<Invoice> findByDeliveryOrderIdIn(List<Long> deliveryOrderIds);

    // App Van-Sale (di dong): xem chi tiet 1 don - chi can hoa don cua DUNG don do, khong tai het
    // toan bo bang (xem InvoiceController, du lieu lon se rat nang cho mobile).
    List<Invoice> findBySalesOrderId(Long salesOrderId);
}
