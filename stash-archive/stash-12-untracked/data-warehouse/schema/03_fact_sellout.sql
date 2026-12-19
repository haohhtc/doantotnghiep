-- Fact bán hàng dạng wide-denormalized, ánh xạ trực tiếp sang Power BI FACT_SellOut.
-- Grain: 1 dòng = 1 dòng chi tiết đơn bán (sales_order_detail).
-- Chạy SAU 01_dimensions.sql và 02_facts.sql.
-- Cập nhật: dim_product, dim_customer mở rộng thêm trường bên dưới.

-- ─────────────────────────────────────────────────────
-- Mở rộng dim_product (chỉ thêm cột chưa có)
-- ─────────────────────────────────────────────────────
ALTER TABLE dim_product
    ADD COLUMN parent_category_name VARCHAR(150),
    ADD COLUMN product_group_name   VARCHAR(150);

-- ─────────────────────────────────────────────────────
-- Mở rộng dim_customer (chỉ thêm cột chưa có)
-- ─────────────────────────────────────────────────────
ALTER TABLE dim_customer
    ADD COLUMN district_name VARCHAR(150),
    ADD COLUMN address       VARCHAR(500),
    ADD COLUMN group_code    VARCHAR(50),
    ADD COLUMN group_name    VARCHAR(150),
    ADD COLUMN branch_code   VARCHAR(50),
    ADD COLUMN branch_name   VARCHAR(150);

-- ─────────────────────────────────────────────────────
-- fact_sellout  (bảng chính cho Power BI)
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fact_sellout (
    id                          BIGINT AUTO_INCREMENT PRIMARY KEY,

    -- Surrogate keys (optional, dùng cho star-schema nếu cần)
    product_key                 BIGINT,
    customer_key                BIGINT,
    warehouse_key               BIGINT,
    time_key                    INT,

    -- ── Sales Order header ──
    so_id                       BIGINT NOT NULL,          -- sales_order.id (OLTP ref)
    so_detail_id                BIGINT NOT NULL,          -- sales_order_detail.id
    so_order_number             VARCHAR(50),              -- doc_number → FACT_SellOut.so_order_number
    so_order_date               DATE,                     -- doc_date   → order_date / sos_order_date
    so_order_year               SMALLINT,                 -- SO_ORDER_YEAR
    so_order_month              TINYINT,                  -- SO_ORDER_MONTH
    so_order_status             VARCHAR(20),              -- PENDING/CONFIRMED/CANCELLED
    so_order_status_vn          VARCHAR(50),              -- sos_order_status_VN
    sos_order_status_icon_vn    VARCHAR(10),              -- sos_order_status_icon_VN (emoji)
    sos_order_type_vn           VARCHAR(50),              -- 'Bán hàng'
    source_type                 VARCHAR(50),              -- 'SALES ORDER'

    -- ── Product (denormalized) ──
    product_code                VARCHAR(50),              -- product_code
    product_name                VARCHAR(255),             -- product_name
    product_uom_code            VARCHAR(50),              -- product_invuomcode
    category_code               VARCHAR(50),              -- product_attr_0
    category_name               VARCHAR(150),             -- product_attr_0_name
    parent_category_code        VARCHAR(50),              -- product_attr_1
    parent_category_name        VARCHAR(150),             -- product_attr_1_name
    product_group_code          VARCHAR(50),              -- product_attr_2
    product_group_name          VARCHAR(150),             -- product_attr_2_name

    -- ── Customer (denormalized) ──
    customer_code               VARCHAR(50),              -- customer_code
    customer_name               VARCHAR(255),             -- customer_name / customer_full_name
    customer_address            VARCHAR(500),             -- customer_address_1
    customer_province           VARCHAR(150),             -- customer_province_name
    customer_district           VARCHAR(150),             -- customer_district_name
    customer_ward               VARCHAR(150),             -- customer_ward_name
    customer_channel_code       VARCHAR(50),              -- customer_attr_0
    customer_channel_name       VARCHAR(150),             -- customer_attr_0_name
    customer_group_code         VARCHAR(50),              -- customer_attr_1
    customer_group_name         VARCHAR(150),             -- customer_attr_1_name

    -- ── Branch / Distributor (denormalized) ──
    branch_code                 VARCHAR(50),              -- distributor_branch_code
    branch_name                 VARCHAR(150),             -- distributor_branch_name

    -- ── Sales Territory (denormalized) ──
    region_name                 VARCHAR(150),             -- sales_territory_lvl_0_name
    selling_zone_name           VARCHAR(150),             -- sales_territory_lvl_1_name
    branch_territory_name       VARCHAR(150),             -- sales_territory_lvl_2_name (= branch_name)
    route_code                  VARCHAR(50),              -- sales_territory_lvl_3_code / route_code
    route_name                  VARCHAR(150),             -- sales_territory_lvl_3_name / route
    selling_category_code       VARCHAR(50),              -- SellingCategoryCode

    -- ── Salesman (denormalized) ──
    salesperson_code            VARCHAR(50),              -- salesperson_code
    salesperson_name            VARCHAR(150),             -- salesperson_name
    supervisor_code             VARCHAR(50),              -- supervisor_code
    supervisor_name             VARCHAR(150),             -- supervisor_name

    -- ── Warehouse ──
    warehouse_code              VARCHAR(50),              -- warehouse_code

    -- ── Quantity & Amount ──
    quantity                    DECIMAL(18,3),            -- base_uom_quantity
    unit_price                  DECIMAL(18,2),            -- unit_price
    line_amount                 DECIMAL(18,2),            -- = quantity * unit_price (trước thuế)
    tax_rate                    DECIMAL(5,2),             -- % VAT
    tax_amount                  DECIMAL(18,2),            -- thuế tính ra tiền
    line_amount_after_tax       DECIMAL(18,2),            -- so_line_amount_after_tax
    discount_amount             DECIMAL(18,2) DEFAULT 0,  -- so_line_discount_amount (hiện = 0)
    line_amount_before_discount DECIMAL(18,2),            -- so_line_amount_after_tax_before_discount

    -- ── Invoice info (khi tồn tại) ──
    invoice_number              VARCHAR(50),
    invoice_date                DATE,
    invoice_line_total          DECIMAL(18,2),            -- INV_amount ở mức dòng

    -- ── Delivery Order info (khi tồn tại) ──
    delivery_number             VARCHAR(50),
    delivery_date               DATE,
    delivery_quantity           DECIMAL(18,3),            -- DO_qty ở mức dòng

    -- ── Slicer helpers (concatenated cho filter Power BI) ──
    slicer_customer             VARCHAR(400),             -- slicer_Customer
    slicer_distributor          VARCHAR(300),             -- slicer_Distributor
    slicer_salesman             VARCHAR(300),             -- slicer_salesman
    slicer_supervisor           VARCHAR(300),             -- slicer_supervisor
    slicer_product              VARCHAR(400),             -- slicer_Product

    -- ── ETL metadata ──
    etl_loaded_at               DATETIME DEFAULT CURRENT_TIMESTAMP,
    etl_batch_date              DATE,

    FOREIGN KEY (product_key)   REFERENCES dim_product(product_key),
    FOREIGN KEY (customer_key)  REFERENCES dim_customer(customer_key),
    FOREIGN KEY (warehouse_key) REFERENCES dim_warehouse(warehouse_key),
    FOREIGN KEY (time_key)      REFERENCES dim_time(time_key),

    -- Tránh load trùng khi chạy ETL nhiều lần
    UNIQUE KEY uk_fact_sellout_detail (so_detail_id)
);

-- ─────────────────────────────────────────────────────
-- Bảng phụ: ngày refresh gần nhất (để Power BI hiển thị "Last date updated")
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS last_date_refresh (
    id              INT PRIMARY KEY DEFAULT 1,
    last_date_updated DATETIME NOT NULL
);
INSERT INTO last_date_refresh (id, last_date_updated) VALUES (1, NOW())
ON DUPLICATE KEY UPDATE last_date_updated = NOW();
