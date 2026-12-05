# Thiết kế Data Warehouse — Star Schema (`erp_qlkho_dw`)

DDL gốc trên nhánh này (`feature/backend-frontend`): [`data-warehouse/schema/01_dimensions.sql`](../../data-warehouse/schema/01_dimensions.sql) và [`02_facts.sql`](../../data-warehouse/schema/02_facts.sql) — 2 file này chỉ còn giữ **4 fact** (`fact_inbound`, `fact_sales`, `fact_stock_movement`, `fact_inventory_snapshot`), là thiết kế star-schema ban đầu.

> **Lưu ý quan trọng:** DW thực tế đang chạy (và được `ai-services/reports`, `ai-services/chatbot`, `ai-services/forecasting` truy vấn trực tiếp) đã tiến hoá thêm trên nhánh `feature/data-ai` — nơi team Data/AI (tv2) làm việc — qua 2 file bổ sung chưa merge vào nhánh này: `data-warehouse/schema/04_fact_sellout.sql` (thay `fact_sales` bằng bảng **wide/denormalized `fact_sellout`**, khớp 1 template Power BI "FACT_SellOut" có sẵn) và `06_fact_tonkho.sql` (thêm cặp bảng wide `fact_tonkho` / `fact_tonkho_movement` phục vụ báo cáo BC_TONKHO). Tài liệu này mô tả đúng cấu trúc **5 dimension + 6 fact** đó — tức là schema thật đang được dùng để phân tích, không phải bản 4-fact còn nằm trên nhánh backend/frontend.

## Sơ đồ (quan hệ có FK surrogate key)

```mermaid
erDiagram
    DIM_PRODUCT ||--o{ FACT_INBOUND : ""
    DIM_SUPPLIER ||--o{ FACT_INBOUND : ""
    DIM_WAREHOUSE ||--o{ FACT_INBOUND : ""
    DIM_TIME ||--o{ FACT_INBOUND : ""

    DIM_PRODUCT ||--o{ FACT_SELLOUT : ""
    DIM_CUSTOMER ||--o{ FACT_SELLOUT : ""
    DIM_WAREHOUSE ||--o{ FACT_SELLOUT : ""
    DIM_TIME ||--o{ FACT_SELLOUT : ""

    DIM_PRODUCT ||--o{ FACT_STOCK_MOVEMENT : ""
    DIM_WAREHOUSE ||--o{ FACT_STOCK_MOVEMENT : ""
    DIM_TIME ||--o{ FACT_STOCK_MOVEMENT : ""

    DIM_PRODUCT ||--o{ FACT_INVENTORY_SNAPSHOT : ""
    DIM_WAREHOUSE ||--o{ FACT_INVENTORY_SNAPSHOT : ""
    DIM_TIME ||--o{ FACT_INVENTORY_SNAPSHOT : ""
```

`fact_tonkho` và `fact_tonkho_movement` **không** tham gia sơ đồ trên vì được thiết kế hoàn toàn denormalized — không có surrogate FK nào tới `dim_*`, chỉ dùng trực tiếp mã tự nhiên (`product_code`, `warehouse_code`, `branch_code`...) để Power BI import được 1 bảng duy nhất không cần Data Model/quan hệ thủ công (cùng triết lý với `fact_sellout`, nhưng `fact_sellout` vẫn giữ thêm các cột surrogate key song song — xem bên dưới).

## Dimension tables (5 bảng)

| Bảng | Nguồn OLTP | Cột chính |
|---|---|---|
| `dim_product` | `product` + `product_category` (bao gồm `parent_category_name` qua cây cha/con, `product_group_name` qua `product_group`) | `product_key` (surrogate, PK), `product_id` (UNIQUE, đối chiếu OLTP), `product_code`, `product_name`, `category_name`, `parent_category_name`, `product_group_name`, `unit` (= tên UOM bán), `uom_code`, `tax_rate` |
| `dim_supplier` | `supplier` | `supplier_key`, `supplier_id` (UNIQUE), `supplier_code`, `supplier_name` |
| `dim_warehouse` | `warehouse` + `branch` | `warehouse_key`, `warehouse_id` (UNIQUE), `warehouse_code`, `warehouse_name`, `warehouse_type`, `branch_code`, `branch_name` |
| `dim_customer` | `customer` + `customer_channel` + `customer_group` + `branch` + địa lý | `customer_key`, `customer_id` (UNIQUE), `customer_code`, `customer_name`, `channel_code`/`channel_name`, `region_name`/`province_name`/`district_name`/`ward_name`, `address`, `group_code`/`group_name`, `branch_code`/`branch_name` |
| `dim_time` | sinh tự động (date spine, theo đúng khoảng MIN/MAX ngày chứng từ thực tế, không phải "hôm nay ± N ngày") | `time_key` (PK, format `yyyyMMdd`), `full_date`, `day`, `month`, `quarter`, `year`, `day_of_week` (1=Mon..7=Sun), `is_weekend` |

## Fact tables (6 bảng)

| Bảng | Grain (1 dòng =) | Kiểu thiết kế | Measures chính |
|---|---|---|---|
| `fact_inbound` | 1 dòng chi tiết phiếu nhập (`goods_receipt` + `goods_receipt_detail`) | Star schema chuẩn (FK surrogate tới `dim_product`/`dim_supplier`/`dim_warehouse`/`dim_time`) | `quantity`, `unit_price`, `amount` |
| `fact_sellout` | 1 dòng chi tiết đơn bán đã **CONFIRMED** (`sales_order_detail`) | **Wide/denormalized** — thay thế hoàn toàn `fact_sales` (star schema cũ, nay chỉ còn comment trong `02_facts.sql`) để khớp 1 template Power BI "FACT_SellOut" có sẵn: Power BI chỉ cần Import 1 bảng, không cần dựng Data Model/quan hệ thủ công. Vẫn giữ `product_key`/`customer_key`/`warehouse_key`/`time_key` (nullable) song song với toàn bộ cột mô tả đã denormalize sẵn (thông tin đơn hàng, sản phẩm, khách hàng, chi nhánh, vùng/tuyến/salesman, hóa đơn, đợt giao, cột `slicer_*` hỗ trợ filter Power BI) | `quantity`, `unit_price`, `line_amount`, `tax_amount`, `line_amount_after_tax`, `discount_amount`. UNIQUE theo `so_detail_id` |
| `fact_stock_movement` | 1 dòng `stock_transaction` (IN/OUT/ADJUST) | Star schema chuẩn | `movement_type`, `quantity` |
| `fact_inventory_snapshot` | Tồn kho cuối ngày theo product × warehouse (append mỗi ngày, không ghi đè) | Star schema chuẩn, UNIQUE `(product_key, warehouse_key, time_key)` | `quantity_on_hand` |
| `fact_tonkho` | 1 dòng = 1 product × warehouse, snapshot tồn kho **hôm nay** | Wide/denormalized, không FK — chỉ mã tự nhiên, phục vụ riêng báo cáo Power BI "BC_TONKHO" | `quantity_on_hand`, `avg_unit_price`, `inventory_value`, `stock_status` |
| `fact_tonkho_movement` | 1 dòng `stock_transaction` (cùng nguồn với `fact_stock_movement` nhưng denormalized cho BC_TONKHO) | Wide/denormalized, không FK | `quantity`, `txn_type`/`txn_type_vn`, `reference_type`/`reference_type_vn` |

Cả `fact_tonkho` và `fact_tonkho_movement` đều có các cột `*_code`/`*_name` (product/category/parent_category/warehouse/branch), `etl_batch_date`, và cột `slicer_product`/`slicer_warehouse` hỗ trợ filter Power BI — cùng triết lý wide table với `fact_sellout`.

## Bảng tiện ích khác

- `last_date_refresh` (1 dòng, `id` cố định = 1): lưu `last_date_updated` để Power BI hiển thị "Last date updated" sau mỗi lần chạy ETL.
- View `v_inventory_value` (trong `03_views.sql`, nhánh `feature/data-ai`): tính sẵn giá trị tồn kho = `fact_inventory_snapshot` mới nhất × giá nhập bình quân từ `fact_inbound`, tránh phải viết DAX phức tạp trong Power BI.

## Quy ước ETL

- `fact_inbound`, `fact_stock_movement`, `fact_inventory_snapshot` dùng **surrogate key** chuẩn star schema (không dùng ID gốc OLTP), map qua `dim_*` khi transform.
- `fact_sellout`, `fact_tonkho`, `fact_tonkho_movement` là **lớp wide/denormalized** dựng riêng cho Power BI import trực tiếp (không cần quan hệ) — không dùng ID gốc OLTP nhưng cũng không phụ thuộc surrogate key của `dim_*` (trừ `fact_sellout` vẫn giữ song song cho tương thích truy vấn SQL từ `ai-services`).
- Kiến trúc ETL hiện tại là **ELT có lớp Raw** (`raw_*`, trích gần như nguyên trạng từ OLTP) rồi mới transform ra `dim_*`/`fact_*` — khác bản đầu "transform thẳng từ OLTP" mô tả ở `etl/README.md` gốc.
- `fact_inventory_snapshot` chạy **incremental theo ngày** (append 1 snapshot/ngày); `fact_tonkho` ghi đè mỗi lần chạy (chỉ giữ snapshot mới nhất, không phải lịch sử).
- `fact_inbound`, `fact_sellout`, `fact_stock_movement`, `fact_tonkho_movement` chạy **incremental theo lần ETL** (lấy bản ghi mới kể từ lần chạy trước).
- Chi tiết logic: xem `etl/transform/` (nhánh hiện tại) hoặc `etl/extract/extract_raw.py` + `etl/transform/transform_sellout.py` (nhánh `feature/data-ai`).
