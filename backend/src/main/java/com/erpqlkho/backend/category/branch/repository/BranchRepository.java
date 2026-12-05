package com.erpqlkho.backend.category.branch.repository;

import com.erpqlkho.backend.category.branch.entity.Branch;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BranchRepository extends JpaRepository<Branch, Long> {
    boolean existsByCode(String code);

    // Bo co HO cua moi chi nhanh khac (truoc khi dat HO moi) - chay UPDATE truoc save() de khong vi
    // pham UNIQUE uk_branch_single_ho (cot sinh ho_flag) ngay trong luc ghi.
    @org.springframework.data.jpa.repository.Modifying(flushAutomatically = true, clearAutomatically = false)
    @org.springframework.data.jpa.repository.Query(
            "update Branch b set b.isHo = false where b.isHo = true and (:keepId is null or b.id <> :keepId)")
    int clearHeadOfficeExcept(@org.springframework.data.repository.query.Param("keepId") Long keepId);
}
