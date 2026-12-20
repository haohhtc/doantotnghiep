# Quản lý tenant tập trung (SAAS) — góc nhìn nhà cung cấp phần mềm

Câu hỏi: *nếu em là người bán web này, em quản lý dữ liệu các công ty mua dịch vụ như thế nào?*

## Mô hình: sổ quản lý tập trung + mỗi công ty một database riêng (hybrid)

```
                 ┌──────────────────────────┐
                 │  SAAS  (control plane)   │   ← nhà cung cấp quản lý ở đây
                 │  tenant: tenant_id, code,│
                 │  name, status, plan,     │
                 │  web_db, dwh_db ...      │
                 └────────────┬─────────────┘
        tenant_id = 1         │ 2                    3
   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
   │ WEB_ORN      │   │ WEB_ACE      │   │ WEB_BEL      │   dữ liệu nghiệp vụ (OLTP)
   │ DWH_ORN      │   │ DWH_ACE      │   │ DWH_BEL      │   kho dữ liệu (báo cáo/AI)
   └──────────────┘   └──────────────┘   └──────────────┘
   mọi bảng có cột tenant_id = mã của công ty đó trong SAAS
```

| Việc của nhà cung cấp | Làm ở đâu |
|---|---|
| Danh sách khách hàng, gói dịch vụ, trạng thái | bảng `SAAS.tenant` |
| Tạm ngưng / mở lại một công ty | `UPDATE SAAS.tenant SET status = 'SUSPENDED' / 'ACTIVE'` (backend chặn 403, ẩn khỏi màn Login; áp dụng sau khi khởi động lại backend) |
| Xem số bảng + dung lượng từng công ty | view `SAAS.v_tenant_overview` |
| Thêm công ty mới | `scripts/provision-tenant.sh <MÃ> "<Tên>"` (tạo database + tự ghi vào SAAS) |
| Cô lập dữ liệu | database riêng từng công ty + token JWT gắn claim `tenant` |
| Sao lưu / khôi phục một công ty | `mysqldump` đúng database của công ty đó, không ảnh hưởng công ty khác |

## Cột `tenant_id` trong mọi bảng dùng để làm gì?

Trong mô hình mỗi công ty một database, **ranh giới cô lập đã là database** nên cột này không phải lớp bảo vệ chính. Nó có ba tác dụng:

1. **Truy vết nguồn gốc dữ liệu:** một dòng dữ liệu (dù bị xuất ra tệp, sao chép sang DWH, đưa vào báo cáo) luôn biết nó thuộc công ty nào.
2. **Sẵn sàng hợp nhất:** muốn làm báo cáo/BI tổng hợp nhiều công ty ở cấp nhà cung cấp, hoặc chuyển sang mô hình dùng chung một database khi số khách hàng quá lớn, thì dữ liệu đã có sẵn khóa tenant.
3. **Phòng thủ nhiều lớp:** thêm một khóa để đối chiếu, phát hiện dữ liệu sai chỗ (ví dụ sao lưu khôi phục nhầm database).

Cột được thêm **không đụng vào code nghiệp vụ**: `INT NOT NULL DEFAULT <mã tenant>`, nên mọi câu `INSERT` cũ vẫn chạy và MySQL tự điền mã. Backend (`TenantColumnEnsurer`) và ETL (`etl/config/tenant_catalog.py`) tự bảo đảm cột này ở mỗi lần khởi động/chạy, kể cả bảng tạo mới về sau.

## An toàn khi triển khai

- SAAS không tạo được / không đọc được → backend **tự dùng lại danh sách trong `application.yml`**, hệ thống chạy như cũ.
- Tắt việc thêm cột: `app.tenant-id-column-enabled=false`.
- Gỡ hoàn toàn cột: `ALTER TABLE <bảng> DROP COLUMN tenant_id` (code không phụ thuộc vào cột).

## Hạn chế cần nói thẳng

- Số tenant đọc từ SAAS **lúc backend khởi động**; đổi trạng thái/thêm tenant cần khởi động lại backend (chưa có màn quản trị trên web).
- DWH nằm ở MySQL server khác với SAAS nên `v_tenant_overview` chỉ thống kê dung lượng database Web.
- Chưa có bảng `subscription`/hóa đơn/giới hạn người dùng theo gói — hướng mở rộng khi thương mại hóa.
- Mô hình mỗi công ty một database tốn kết nối và migration chạy nhiều lần; với hàng trăm tenant nhỏ nên cân nhắc nhóm nhiều tenant vào một database (dùng chính cột `tenant_id` đã có).
