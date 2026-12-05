package com.erpqlkho.backend.system.repository;

import com.erpqlkho.backend.system.entity.NumberingConfig;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface NumberingConfigRepository extends JpaRepository<NumberingConfig, Long> {
    Optional<NumberingConfig> findByDocType(String docType);

    // SELECT ... FOR UPDATE: request sau phai CHO request truoc commit so moi roi moi doc duoc.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM NumberingConfig c WHERE c.docType = :docType")
    Optional<NumberingConfig> findByDocTypeForUpdate(@org.springframework.data.repository.query.Param("docType") String docType);
}
