package com.erpqlkho.backend.sales.repository;

import com.erpqlkho.backend.sales.entity.SalesRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SalesRequestRepository extends JpaRepository<SalesRequest, Long> {
    boolean existsByDocNumber(String docNumber);

    // Khoa dong khi chuyen thanh don hang: request thu 2 (bam 2 lan) phai cho request dau commit,
    // luc do phieu da CONVERTED -> requireDraft tu choi, khong tao trung don.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM SalesRequest r WHERE r.id = :id")
    Optional<SalesRequest> findByIdForUpdate(@Param("id") Long id);
}
