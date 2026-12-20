-- SAAS: database QUAN LY cac Cong ty (tenant) cua nha cung cap phan mem (nguoi ban web).
-- Day la "so dang ky khach hang": moi Cong ty mua dich vu = 1 dong o day, co ma tenant_id.
-- Du lieu nghiep vu van nam o database RIENG cua tung Cong ty (WEB_*, DWH_*) - moi bang trong do
-- co them cot tenant_id mang ma nay (xem TenantColumnEnsurer).

CREATE TABLE tenant (
    tenant_id   INT          NOT NULL AUTO_INCREMENT,
    code        VARCHAR(10)  NOT NULL COMMENT 'Ma cong ty hien thi o man Login (ORN/ACE/BEL)',
    name        VARCHAR(150) NOT NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE' COMMENT 'ACTIVE | SUSPENDED (tam ngung: khong dang nhap duoc)',
    plan        VARCHAR(30)  NOT NULL DEFAULT 'STANDARD' COMMENT 'Goi dich vu',
    web_db      VARCHAR(64)  NOT NULL COMMENT 'Database nghiep vu (OLTP) cua cong ty',
    dwh_db      VARCHAR(64)  NOT NULL COMMENT 'Data Warehouse cua cong ty',
    app_db      VARCHAR(64)  NULL COMMENT 'Database App (chua bat)',
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (tenant_id),
    UNIQUE KEY uq_tenant_code (code),
    UNIQUE KEY uq_tenant_web_db (web_db),
    UNIQUE KEY uq_tenant_dwh_db (dwh_db)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Ma tenant_id CO DINH tu luc tao (da ghi vao cot tenant_id cua moi bang tenant) - khong doi, khong tai su dung.
INSERT INTO tenant (tenant_id, code, name, status, plan, web_db, dwh_db, app_db) VALUES
    (1, 'ORN', 'Orion Việt Nam',   'ACTIVE', 'STANDARD', 'WEB_ORN', 'DWH_ORN', 'APP_ORN'),
    (2, 'ACE', 'Acecook Việt Nam', 'ACTIVE', 'STANDARD', 'WEB_ACE', 'DWH_ACE', 'APP_ACE'),
    (3, 'BEL', 'Bel Việt Nam',     'ACTIVE', 'STANDARD', 'WEB_BEL', 'DWH_BEL', 'APP_BEL');

-- Xem nhanh tinh hinh tung cong ty: trang thai + so bang + dung luong database Web.
-- (Chi tinh duoc database ma user ung dung co quyen - DWH nam o MySQL server khac nen khong dem o day.)
CREATE VIEW v_tenant_overview AS
SELECT t.tenant_id,
       t.code,
       t.name,
       t.status,
       t.plan,
       t.web_db,
       t.dwh_db,
       COALESCE(s.table_count, 0)                         AS web_tables,
       ROUND(COALESCE(s.total_bytes, 0) / 1048576, 1)     AS web_size_mb,
       t.created_at
FROM tenant t
LEFT JOIN (
    SELECT CONVERT(TABLE_SCHEMA USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS db_name,
           COUNT(*)                                   AS table_count,
           SUM(DATA_LENGTH + INDEX_LENGTH)            AS total_bytes
    FROM information_schema.TABLES
    GROUP BY TABLE_SCHEMA
) s ON s.db_name = t.web_db;
