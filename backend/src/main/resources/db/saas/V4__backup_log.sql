-- Nhat ky sao luu: moi lan script sao luu 1 database cua cong ty ghi 1 dong (ket qua, dung luong, ten tep).
CREATE TABLE backup_log (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    tenant_id   INT          NULL COMMENT 'NULL neu la sao luu chinh database SAAS',
    db_name     VARCHAR(64)  NOT NULL,
    file_name   VARCHAR(255) NOT NULL,
    size_bytes  BIGINT       NOT NULL DEFAULT 0,
    status      VARCHAR(20)  NOT NULL COMMENT 'OK | FAILED',
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_backup_tenant_time (tenant_id, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
