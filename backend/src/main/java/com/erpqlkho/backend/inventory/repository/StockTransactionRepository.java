package com.erpqlkho.backend.inventory.repository;

import com.erpqlkho.backend.inventory.entity.StockTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface StockTransactionRepository extends JpaRepository<StockTransaction, Long> {

    @Query("""
            select t.referenceId as documentId, t.type as direction, t.warehouse.name as warehouseName
            from StockTransaction t
            where t.referenceType = :referenceType and t.type in ('IN', 'OUT')
            group by t.referenceId, t.type, t.warehouse.id, t.warehouse.name
            order by min(t.id)
            """)
    List<DocumentWarehouse> findDocumentWarehouses(@Param("referenceType") String referenceType);

    interface DocumentWarehouse {
        Long getDocumentId();
        String getDirection();
        String getWarehouseName();
    }
}
