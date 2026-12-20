-- Goi dich vu + do muc su dung + tinh phi hang thang cho tung Cong ty (tenant).
--
-- Nguyen tac dinh gia: dung luong luu tru RAT RE (do thuc te ~8,6 KB/don hang) nen KHONG tinh tien theo GB la chinh.
-- Tinh theo cac "dong luc tang truong" that su tao chi phi van hanh va gia tri cho khach:
--   (1) so chi nhanh/khu vuc (mo rong dia ban), (2) so nguoi dung, (3) so don hang moi thang,
--   (4) dung luong vuot muc kem theo (phu tro nho).
-- Cac muc gia duoi day la GIA MINH HOA cho do an, can khao sat thi truong truoc khi ap dung that.

CREATE TABLE service_plan (
    plan_code              VARCHAR(30)  NOT NULL,
    name                   VARCHAR(100) NOT NULL,
    base_price             BIGINT       NOT NULL COMMENT 'Phi co ban moi thang (VND)',
    included_branches      INT          NOT NULL COMMENT 'So chi nhanh/khu vuc da gom trong goi',
    included_users         INT          NOT NULL COMMENT 'So nguoi dung ACTIVE da gom trong goi',
    included_orders_month  INT          NOT NULL COMMENT 'So don ban/30 ngay da gom trong goi',
    included_storage_mb    INT          NOT NULL COMMENT 'Dung luong database Web da gom (MB)',
    ai_enabled             TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'Co dung AI du bao/canh bao ton',
    price_extra_branch     BIGINT       NOT NULL COMMENT 'Phi moi chi nhanh vuot goi / thang',
    price_extra_user       BIGINT       NOT NULL COMMENT 'Phi moi nguoi dung vuot goi / thang',
    price_per_1000_orders  BIGINT       NOT NULL COMMENT 'Phi moi 1.000 don vuot goi / thang',
    price_extra_gb         BIGINT       NOT NULL COMMENT 'Phi moi GB vuot goi / thang',
    setup_fee              BIGINT       NOT NULL DEFAULT 0 COMMENT 'Phi khoi tao 1 lan (nhap danh muc, dao tao)',
    PRIMARY KEY (plan_code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO service_plan VALUES
    ('BASIC',      'Cơ bản',       3000000,  2,  15,  1000,   2048, 0, 1500000, 100000, 200000, 50000,  5000000),
    ('STANDARD',   'Chuẩn',        8000000,  5,  50,  5000,  10240, 1, 1200000, 100000, 150000, 50000, 10000000),
    ('ENTERPRISE', 'Doanh nghiệp', 20000000, 20, 200, 30000, 51200, 1, 1000000,  80000, 100000, 40000, 30000000);

ALTER TABLE tenant ADD CONSTRAINT fk_tenant_plan FOREIGN KEY (plan) REFERENCES service_plan (plan_code);

-- Anh chup muc su dung theo thoi gian (backend thu thap moi dem + moi lan khoi dong) -> thay duoc toc do tang du lieu.
CREATE TABLE tenant_usage (
    id            BIGINT        NOT NULL AUTO_INCREMENT,
    tenant_id     INT           NOT NULL,
    collected_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active_users  INT           NOT NULL,
    branches      INT           NOT NULL,
    warehouses    INT           NOT NULL,
    customers     INT           NOT NULL,
    orders_30d    INT           NOT NULL,
    orders_total  INT           NOT NULL,
    web_size_mb   DECIMAL(12,1) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_usage_tenant_time (tenant_id, collected_at),
    CONSTRAINT fk_usage_tenant FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE VIEW v_tenant_usage_latest AS
SELECT u.*
FROM tenant_usage u
JOIN (SELECT tenant_id, MAX(id) AS max_id FROM tenant_usage GROUP BY tenant_id) m ON m.max_id = u.id;

-- Tien phai thu thang nay cua tung cong ty = phi co ban + cac khoan vuot goi (theo anh chup moi nhat).
CREATE VIEW v_tenant_billing AS
SELECT t.tenant_id,
       t.code,
       t.name,
       t.status,
       p.plan_code,
       u.collected_at,
       COALESCE(u.active_users, 0)  AS active_users,
       COALESCE(u.branches, 0)      AS branches,
       COALESCE(u.orders_30d, 0)    AS orders_30d,
       COALESCE(u.web_size_mb, 0)   AS web_size_mb,
       p.base_price,
       GREATEST(COALESCE(u.active_users, 0) - p.included_users, 0) * p.price_extra_user          AS fee_extra_users,
       GREATEST(COALESCE(u.branches, 0) - p.included_branches, 0) * p.price_extra_branch         AS fee_extra_branches,
       CEIL(GREATEST(COALESCE(u.orders_30d, 0) - p.included_orders_month, 0) / 1000) * p.price_per_1000_orders AS fee_extra_orders,
       CEIL(GREATEST(COALESCE(u.web_size_mb, 0) - p.included_storage_mb, 0) / 1024) * p.price_extra_gb        AS fee_extra_storage,
       p.base_price
         + GREATEST(COALESCE(u.active_users, 0) - p.included_users, 0) * p.price_extra_user
         + GREATEST(COALESCE(u.branches, 0) - p.included_branches, 0) * p.price_extra_branch
         + CEIL(GREATEST(COALESCE(u.orders_30d, 0) - p.included_orders_month, 0) / 1000) * p.price_per_1000_orders
         + CEIL(GREATEST(COALESCE(u.web_size_mb, 0) - p.included_storage_mb, 0) / 1024) * p.price_extra_gb
         AS total_monthly
FROM tenant t
JOIN service_plan p ON p.plan_code = t.plan
LEFT JOIN v_tenant_usage_latest u ON u.tenant_id = t.tenant_id;
