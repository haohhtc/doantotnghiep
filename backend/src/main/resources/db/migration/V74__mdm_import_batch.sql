-- Nhat ky cac lan nhap du lieu nen (MDM) tu tep Excel cua tung cong ty.
-- status: SUCCESS (da ghi), REJECTED (co dong loi, khong ghi gi), FAILED (loi he thong, da hoan tac)
CREATE TABLE IF NOT EXISTS mdm_import_batch (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    import_type   VARCHAR(40)  NOT NULL,
    file_name     VARCHAR(255) NULL,
    total_rows    INT          NOT NULL DEFAULT 0,
    success_rows  INT          NOT NULL DEFAULT 0,
    error_count   INT          NOT NULL DEFAULT 0,
    status        VARCHAR(20)  NOT NULL,
    message       VARCHAR(500) NULL,
    created_by    VARCHAR(100) NULL,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_mdm_import_batch_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
