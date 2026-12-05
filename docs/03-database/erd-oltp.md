# Thiết kế CSDL OLTP (`erp_qlkho_oltp`)

DDL chạy thật (Flyway, nguồn sự thật duy nhất): `backend/src/main/resources/db/migration/V1__*.sql` .. `V63__*.sql` (63 migration, tính đến thời điểm viết tài liệu này).

> [`full-schema-oltp.sql`](full-schema-oltp.sql) chỉ gộp **V1..V5** (bản chụp ban đầu, giữ lại để tham khảo nhanh phần lõi) — **không** phản ánh đầy đủ schema hiện tại. Tài liệu này được viết lại bằng cách đọc tuần tự toàn bộ V1..V63 (CREATE TABLE + mọi ALTER TABLE ADD/DROP COLUMN sau đó) để mô tả đúng cấu trúc **hiện hành**.

Toàn bộ **77 bảng** hiện có (78 bảng từng được tạo, trừ 1 bảng `route_setting` đã bị `DROP TABLE` ở V21 sau khi thay bằng 2 bảng assignment riêng).

## Sơ đồ quan hệ (rút gọn — các thực thể và quan hệ chính)

```mermaid
erDiagram
    ROLE ||--o{ "USER" : has
    "USER" }o--o{ BRANCH : "user_branch (nhiều chi nhánh)"
    "USER" ||--o{ EMPLOYEE : "liên kết (user_id, có thể NULL)"

    COMPANY ||--o{ BRANCH : has
    BRANCH ||--o{ WAREHOUSE : has
    BRANCH ||--o{ CUSTOMER : manages
    BRANCH ||--o{ SELLING_ZONE : has
    SELLING_ZONE ||--o{ ROUTE_MASTER : has
    ROUTE_MASTER ||--o{ ROUTE_MASTER_OUTLET : lists
    CUSTOMER ||--o{ ROUTE_MASTER_OUTLET : "được ghé tuyến"
    ROUTE_MASTER ||--o{ ROUTE_SALESMAN_ASSIGNMENT : assigns
    EMPLOYEE ||--o{ ROUTE_SALESMAN_ASSIGNMENT : "được phân công"

    PRODUCT_CATEGORY ||--o{ PRODUCT : contains
    PRODUCT ||--o{ GOODS_RECEIPT_DETAIL : "được nhập"
    PRODUCT ||--o{ SALES_ORDER_DETAIL : "được bán"
    PRODUCT ||--o{ STOCK : "tracked in"
    UOM_GROUP ||--o{ UOM_CONVERSION : defines
    PRICE_LIST ||--o{ PRICE_LIST_ITEM : contains

    SUPPLIER ||--o{ GOODS_RECEIPT : supplies
    SUPPLIER ||--o{ PURCHASE_REQUEST : "được yêu cầu mua"
    PURCHASE_REQUEST ||--o| GOODS_RECEIPT : "chuyển thành"
    GOODS_RECEIPT ||--o{ GOODS_RECEIPT_DETAIL : contains
    GOODS_RECEIPT ||--o{ PURCHASE_RETURN : "bị trả"

    WAREHOUSE ||--o{ STOCK : holds
    WAREHOUSE ||--o{ STOCK_TRANSACTION : "biến động tại"

    CUSTOMER ||--o{ SALES_REQUEST : places
    SALES_REQUEST ||--o| SALES_ORDER : "chuyển thành"
    CUSTOMER ||--o{ SALES_ORDER : places
    SALES_ORDER ||--o{ SALES_ORDER_DETAIL : contains
    SALES_ORDER ||--o{ DELIVERY_ORDER : "giao thành nhiều đợt (1-N)"
    DELIVERY_ORDER ||--o{ INVOICE : "xuất hóa đơn từng phần (1-N)"
    SALES_ORDER ||--o{ SALES_RETURN : "bị trả hàng"
    INVOICE ||--o{ SALES_RETURN : "gắn đúng hóa đơn (tùy chọn)"

    EMPLOYEE ||--o{ EMPLOYEE_STOCK : "giữ (Kho NV trong Kho Van)"
    EMPLOYEE ||--o{ VAN_SALE_ADVANCE : "ứng hàng"
    EMPLOYEE ||--o{ VAN_SALE_RETURN : "trả hàng cuối ngày"
```

*(Sơ đồ chỉ nêu các quan hệ trọng tâm để dễ đọc — danh sách đầy đủ 77 bảng và FK nằm ở các bảng bên dưới.)*

## 1. Hệ thống / Xác thực & phân quyền

| Bảng | Mô tả | Khóa & quan hệ chính |
|---|---|---|
| `role` | Vai trò (ADMIN / WAREHOUSE_MANAGER / SALES_STAFF) | `code` UNIQUE |
| `permission`, `role_permission` | Danh mục quyền kiểu cũ (role ↔ permission N:N) — còn trong schema nhưng **không còn là cơ chế phân quyền chính**, xem `user.permissions` | `role_permission(role_id, permission_id)` FK → `role`, `permission` |
| `user` | Tài khoản đăng nhập | `role_id` FK → `role`; `position_id` FK → `employee_position`; `salesman_type_id` FK → `salesman_type`; `permissions` TEXT (V57) = CSV mã quyền chi tiết "trang:hành_động" (nguồn: `PermissionCatalog.java`, thay thế dần `role_permission`). **Không còn** cột `branch_id` đơn (bị DROP ở V63) |
| `user_branch` | User ↔ nhiều Chi nhánh (thay `user.branch_id` cũ, V63) | PK ghép `(user_id, branch_id)`, FK → `user`, `branch` |
| `active_session` | Thiết bị đang đăng nhập (JWT), dùng để revoke token | `user_id` FK → `user`; `token_hash` (không UNIQUE từ V31, tránh đụng độ JWT cùng giây) |
| `login_log` | Nhật ký đăng nhập thành công/thất bại | không FK (lưu `username` thô) |
| `system_setting` | Cấu hình hệ thống dạng key-value | `setting_key` UNIQUE |
| `approval_config` | Cấu hình "có cần duyệt" theo loại chứng từ (mô tả, chưa chặn logic Service) | `doc_type` UNIQUE |
| `email_config`, `email_log` | Cấu hình SMTP (demo) + log email giả lập (không gửi thật) | — |
| `numbering_config` | Bộ sinh số chứng từ tập trung theo `doc_type` (SO/PN/PX/DC/RT/PRT/HD/KK/DO/SR/NK/YCM/UH/TH...) | `doc_type` UNIQUE |
| `printed_note` | Nhật ký "đã tải phiếu in xuống" (Delivery Note / Stock Issue) | `printed_by` FK → `user` |

## 2. Danh mục / Dữ liệu chủ (Catalog / Master Data)

| Bảng | Mô tả | Khóa & quan hệ chính |
|---|---|---|
| `region`, `province`, `district`, `ward` | Phân cấp địa lý (theo đơn vị hành chính mới sau sáp nhập 2025, dữ liệu demo Miền Nam) | `province.region_id` → `region`; `district.province_id` → `province`; `ward.district_id` → `district` |
| `company` | Công ty (cấp tổ chức cao nhất) | — |
| `branch` | Chi nhánh | `company_id` FK → `company`; `region_id/province_id/district_id/ward_id` FK địa lý (nullable); `price_list_id` FK → `price_list`; `default_manager_id`/`default_salesman_id` FK → `employee` |
| `selling_zone` | Vùng bán hàng | `branch_id` FK → `branch`; có cả cột text cũ (`region`/`province`/`ward`) và FK địa lý mới (V11, nullable) |
| `route_master` | Tuyến bán hàng (Code/Name/Type/Channel) | `selling_zone_id` → `selling_zone`; `branch_id` → `branch`; cột `manage_by_id`/`salesman_id` (FK → `user`, từ V10, vẫn còn nhưng việc phân công thực tế theo thời gian nay dùng 2 bảng assignment bên dưới) |
| `route_master_outlet` | Danh sách khách hàng thuộc tuyến + lịch ghé thăm | `route_master_id` → `route_master`; `customer_id` → `customer`; `visit_order`, `monday..sunday`, `visit_weeks` (tuần cụ thể trong năm, thay "tuần 1-4 lặp lại" cũ từ V40) |
| `route_salesman_assignment`, `route_manager_assignment` | Phân công NVBH / người quản lý cho tuyến theo mốc thời gian (thay thế bảng `route_setting` cũ, đã DROP ở V21) | `route_master_id` → `route_master`; `employee_id` → `employee`; `effective_date`/`end_date` |
| `product_category` | Danh mục sản phẩm (cây cha/con) | `parent_id` tự tham chiếu |
| `product` | Sản phẩm | `category_id` → `product_category`; `uom_group_id` → `uom_group`; 3 cặp UOM/thuế riêng theo tab Mua/Bán/Tồn kho: `purchase_uom_id`/`purchase_tax_group_id`, `sale_uom_id`/`sale_tax_group_id`, `inventory_uom_id`/`inventory_tax_group_id` (V19). **Đã xoá** cột `price`, `unit`, `uom_id`, `tax_group_id` đơn (giá chuyển hết sang `price_list_item`) |
| `supplier` | Nhà cung cấp | — |
| `uom` | Đơn vị tính (Gói/Hộp/Thùng...) | — |
| `uom_group` | Nhóm quy đổi, có 1 đơn vị gốc | `base_uom_id` → `uom` |
| `uom_conversion` | Hệ số quy đổi mỗi UOM trong nhóm về đơn vị gốc | `uom_group_id` → `uom_group`; `uom_id` → `uom` |
| `tax_group` | Nhóm thuế suất | — |
| `item_branch` | Sản phẩm áp dụng ở chi nhánh nào (N:N) | `product_id` → `product`; `branch_id` → `branch` |
| `product_group` , `product_group_item` | Nhóm sản phẩm tuỳ ý (N:N, khác `product_category` là cây 1:N) | `product_group_item` FK → `product_group`, `product` |
| `price_list` | Bảng giá (STANDARD/CHANNEL/CONTRACT, hoặc PURCHASE/SALE) | — |
| `price_list_item` | Giá theo (bảng giá, sản phẩm, UOM) + hiệu lực `start_date`/`end_date` (V41, chuyển từ cấp `price_list` xuống từng dòng) | FK → `price_list`, `product`, `uom` |
| `customer_group`, `customer_group_member` | Nhóm khách hàng (N:N, thay cột `customer.group_id` đơn đã DROP ở V21) | `customer_group_member` FK → `customer_group`, `customer` |
| `customer_channel` | Kênh bán hàng (GT/MT/HORECA) | — |

## 3. HR / Nhân sự (Employee)

| Bảng | Mô tả | Khóa & quan hệ chính |
|---|---|---|
| `employee_position` | Chức vụ (Salesman/Sales Supervisor/Area Sales Manager...) | — |
| `salesman_type` | Loại nhân viên bán hàng (Presell/Van Sales/Delivery) | — |
| `employee` | Nhân viên (dùng chung 1 bảng cho cả NVBH và NV văn phòng, lọc theo `type`), tách khỏi `user` từ V21 | `position_id` → `employee_position`; `user_id` FK → `user` (nullable — không phải nhân viên nào cũng có tài khoản đăng nhập) |

## 4. Bán hàng (Sales)

| Bảng | Mô tả | Khóa & quan hệ chính |
|---|---|---|
| `customer` | Khách hàng | `branch_id` FK → `branch` (NOT NULL từ V39); `price_list_id` → `price_list`; `channel_id` → `customer_channel`; `region_id/province_id/district_id/ward_id` FK địa lý |
| `sales_request` , `sales_request_item` | Yêu cầu bán hàng (NVBH ghi tạm ngoài tuyến, chưa chốt kho xuất) | `sales_request` FK `customer_id` → `customer`; item có `uom_id`/`base_quantity` (V36) |
| `sales_order` , `sales_order_detail` | Đơn hàng bán (chứng từ chốt chính thức) | `customer_id`, `warehouse_id`, `confirmed_by`/`created_by` → `user`, `sales_request_id` → `sales_request` (nullable), `route_master_id` → `route_master`, `salesman_id` → `employee` (V42, lưu lại tuyến/NVBH phụ trách tại đúng ngày đặt), `order_type` (PRE_ORDER/SAMPLE/STANDARD), `delivery_date`, `source` (MANUAL/APP), `remarks` |
| `delivery_order` , `delivery_order_item` | Đơn giao hàng — **tách riêng khỏi Sales Order từ V33**: xác nhận Đơn giao hàng (không phải xác nhận Đơn hàng bán) mới thực sự trừ kho | `sales_order_id` → `sales_order` (1 đơn hàng có thể có **nhiều** đợt giao từ V49, bỏ UNIQUE ở V46); `van_warehouse_id` → `warehouse` (Kho Van đã nhận hàng, mô hình kho 2 tầng V38); `source` |
| `invoice` , `invoice_item` | Hóa đơn — xuất từ 1 đợt giao hàng, có thể xuất **từng phần** (V49) | `sales_order_id`, `delivery_order_id` (V49) → tương ứng; `status` (ACTIVE/CANCELLED, V44); `item.base_quantity` lưu riêng phần đã xuất (không còn lấy nguyên số lượng DO) |
| `sales_return` , `sales_return_item` | Trả hàng của khách | `customer_id` (nullable từ V35), `sales_order_id` (nullable), `salesman_id` → `employee` (V35, gắn theo NVBH thay vì khách), `invoice_id` → `invoice` (V50, xác định đúng hóa đơn gốc khi 1 đơn có nhiều hóa đơn) |

## 5. Kho / Tồn kho (Inventory)

| Bảng | Mô tả | Khóa & quan hệ chính |
|---|---|---|
| `warehouse` | Kho (loại MAIN/VAN/DAMAGE/CONSIGNMENT) | `branch_id` FK → `branch`; `manager_id` → `user`. Mỗi chi nhánh có đúng 1 Kho Main + 1 Kho Van (auto-seed ở V38) |
| `stock` | Tồn kho hiện tại theo (product × warehouse) | UNIQUE `(product_id, warehouse_id)`; FK `product`, `warehouse` |
| `stock_transaction` | Lịch sử mọi biến động tồn kho (IN/OUT/ADJUST) | `reference_type` + `reference_id` trỏ về chứng từ nguồn (GOODS_RECEIPT, DELIVERY_ORDER, STOCK_TAKE, STOCK_RECEIPT, GOODS_ISSUE, INVENTORY_TRANSFER...) |
| `stock_take` , `stock_take_detail` | Phiếu kiểm kê & chênh lệch | `warehouse_id`, `employee_id` → `employee` (V47) |
| `stock_alert` | Ngưỡng cảnh báo sắp hết hàng | UNIQUE `(product_id, warehouse_id)` |
| `stock_receipt` , `stock_receipt_item` | Phiếu nhập kho **không qua NCC** (nhập nội bộ/điều chỉnh tăng) — đối xứng với `goods_issue` | item có `uom_id`/`base_quantity`/`unit_price`/`amount` |
| `goods_issue` , `goods_issue_item` | Phiếu xuất kho (SALE/DAMAGE/INTERNAL/ADJUST) — màn hình độc lập, không gộp vào Sales Order | — |
| `inventory_transfer` , `inventory_transfer_item` | Điều chuyển kho giữa 2 kho (2 bước xác nhận: kho nguồn xuất → `IN_TRANSIT` → kho đích nhận → `CLOSED`) | `from_warehouse_id`/`to_warehouse_id` → `warehouse` |
| `employee_stock` | "Kho NV" — sổ phụ chia nhỏ tồn kho Van theo từng NVBH (app Van-Sale), **không phải kho song song** | UNIQUE `(employee_id, product_id)` |
| `employee_stock_transaction` | Nhật ký biến động Kho NV (giống `stock_transaction` nhưng cho `employee_stock`) | `reference_type` + `reference_id` |
| `van_sale_advance` , `van_sale_advance_item` | Ứng hàng — NVBH nhận hàng từ Kho Main nạp lên Kho Van + cộng `employee_stock` | `employee_id` → `employee` |
| `van_sale_return` , `van_sale_return_item` | Trả hàng cuối ngày — chiều ngược lại Ứng hàng | `employee_id` → `employee` |

## 6. Mua hàng (Purchasing)

| Bảng | Mô tả | Khóa & quan hệ chính |
|---|---|---|
| `goods_receipt` , `goods_receipt_detail` | Phiếu nhập hàng (từ NCC) & chi tiết | `supplier_id` → `supplier`; `warehouse_id` → `warehouse` |
| `purchase_request` , `purchase_request_item` | Yêu cầu mua hàng — bước ghi trước Phiếu nhập hàng (OPEN → PENDING_APPROVAL → CLOSED, chuyển thành `goods_receipt`) | `goods_receipt_id` → `goods_receipt` (nullable, chỉ có sau khi convert); item có chiết khấu + thuế chốt sẵn |
| `purchase_return` , `purchase_return_item` | Trả hàng cho NCC (gộp Request + Confirm thành 1 bước, giống `goods_issue`) | `goods_receipt_id` → `goods_receipt` (nullable) |

## Quy tắc nghiệp vụ quan trọng cần đảm bảo trong code (không chỉ ở DB)

1. **Luồng chứng từ bán hàng hiện tại (khác bản gốc V1-V5):** `sales_request` (tuỳ chọn, chưa chốt kho) → `sales_order` (xác nhận = chỉ **duyệt đơn**, **không còn trừ kho** từ V33) → `delivery_order` (xác nhận = chuyển kho Main → kho Van **cùng chi nhánh**, đây mới là lúc trừ tồn thật — mô hình kho 2 tầng V38) → `invoice` (xuất hóa đơn, trừ tiếp tồn kho Van theo đúng phần đã xuất, có thể xuất **nhiều hóa đơn từng phần** cho 1 đợt giao từ V49).
2. **`stock.quantity` luôn phải bằng tổng các `stock_transaction` liên quan** — bất biến (invariant), nên viết test kiểm tra định kỳ. Tương tự `employee_stock.quantity` với `employee_stock_transaction`.
3. **Nhập hàng (NCC):** `goods_receipt` xác nhận → cộng `stock.quantity` → ghi `stock_transaction` (IN). `purchase_request` chỉ là bước yêu cầu/duyệt trước đó, chưa đụng tồn kho.
4. **Kiểm kê:** duyệt `stock_take` có chênh lệch → ghi `stock_transaction` (ADJUST), không sửa `stock` trực tiếp ngoài transaction log.
5. **Giá bán:** từ V19, `product` không còn cột `price` — giá luôn tra qua `price_list_item` (theo `customer.price_list_id` hoặc `branch.price_list_id`), mỗi dòng giá có hiệu lực theo `start_date`/`end_date` riêng (V41).
6. **Quy đổi đơn vị tính:** mỗi dòng chứng từ bán/mua/kho (sales_order_detail, sales_request_item, delivery_order_item, sales_return_item, stock_receipt_item, van_sale_*_item...) lưu `uom_id` + `base_quantity` (số lượng đã quy đổi về đơn vị gốc của nhóm quy đổi) — tồn kho (`stock`) luôn lưu theo đơn vị gốc.
7. **Phân quyền:** `role` chỉ còn là nhãn phân loại (ADMIN/WAREHOUSE_MANAGER/SALES_STAFF); quyền chi tiết theo "trang:hành_động" lưu dạng CSV ở `user.permissions` (từ V57, mặc định cấp theo phạm vi công việc thật của từng role — xem `PermissionCatalog.java`). ADMIN luôn có toàn quyền, không đọc cột này. Từ V63, phạm vi chi nhánh của user không-ADMIN được giới hạn qua `user_branch` (N:N) thay vì 1 `branch_id` duy nhất.
