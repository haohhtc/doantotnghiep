# Tổng hợp những gì đã làm

Đối chiếu theo file `NGHIEP-VU-DMS-THAM-CHIEU.html` (5 nhóm module trong phạm vi đồ án: MDM, Inventory, Sales Order, Purchase Order, Quản trị).

## 🧩 Đợt nâng cấp 3 bước: Đã đặt hàng / Loại đơn / Đơn vị tính (2026-09-25)

**Bước 1 — Tồn kho, cột "Đã đặt hàng"** (chỉ sửa frontend): = tổng SL các đơn **PENDING + CONFIRMED** mà Đơn giao hàng **chưa Xác nhận** (dùng số lượng quy đổi cơ sở). Trước đây chỉ cộng PENDING nên đơn đã duyệt chờ giao không được tính giữ chỗ. *Lưu ý:* các đơn test cũ (SO0001, SO0003, "34", SO0008-10) được duyệt từ thời "Xác nhận = trừ kho" và chưa có Đơn giao hàng nên đang bị tính "đã đặt" dù kho đã trừ từ trước — chỉ là dữ liệu test cũ, không phải lỗi logic.

**Bước 2 — Trường mới (V35)**: Đơn hàng bán có **Loại đơn** (`STANDARD` / `PRE_ORDER` / `SAMPLE`) + **Ngày giao hàng**. Pre-order bắt buộc có Ngày giao và xuất từ kho loại MAIN. Đơn mẫu: ép đơn giá = 0 ở backend (vẫn trừ kho, vẫn xuất hóa đơn 0đ). **Trả hàng** đổi sang gắn **Nhân viên bán hàng (NVBH)**, bỏ Khách hàng + Đơn hàng gốc khỏi form (2 cột cũ giữ ở DB, cho phép NULL).

**Bước 3 — Đơn vị tính (V36)**: tồn kho luôn lưu theo **đơn vị cơ sở (Gói)** của nhóm quy đổi; mọi chứng từ chọn Gói/Hộp/Thùng đều qua 1 hàm quy đổi chung (`UomConversionService`) và lưu thêm `base_quantity`.
- Áp dụng cho: Yêu cầu bán hàng, Đơn hàng bán, Đơn giao hàng (thừa hưởng ĐVT từ đơn), Hóa đơn (hiển thị ĐVT, đơn giá theo ĐVT giao), Trả hàng. Trừ/cộng kho và "Đã đặt hàng" đều dùng `base_quantity`.
- **Tra giá theo ĐVT**: bảng giá có giá đúng ĐVT thì lấy thẳng; không có thì tự suy ra từ dòng giá khác (giá cơ sở = giá / hệ số, nhân hệ số ĐVT cần). VD CP001 Hộp 40.000 → Gói 3.333,33 → Thùng 480.000.
- **Hóa đơn khi giao khác ĐVT với đơn** (VD đơn 1 Thùng 720.000, giao 5 Hộp): đơn giá quy đổi 720.000/96×6 = 45.000/Hộp (đã phát hiện và sửa lỗi lấy nhầm giá Thùng cho Hộp trong lúc test).
- **Dữ liệu demo đã seed**: 4 nhóm quy đổi mới (`QC-12X12` Chocopie hộp 12/thùng 144 gói; `QC-6X16` Custas hộp 6/thùng 96; `QC-COSY` hộp 10/thùng 240; `QC-SNACK` gói/thùng 30) + Swing dùng `NHOM-BANHKEO`; gán cho 12 sản phẩm Orion (bán theo Hộp — riêng snack bán theo Gói, mua theo Thùng, tồn kho theo Gói). Bổ sung giá bán cho các sản phẩm chưa có giá vào 2 bảng giá bán hiện có (`BG-DAILY-C1`, `BG-CHUAN-CTY`).
- **Lưu ý cho người test**: tồn kho demo (100 mỗi SP) giờ hiểu là **100 gói** — 1 hộp Chocopie = 12 gói nên đặt vài hộp là hết. Phiếu nhập hàng (Goods Receipt) **chưa** có ĐVT: số nhập vào được hiểu là đơn vị cơ sở. Đơn/dòng cũ (không có ĐVT) coi như hệ số 1.

**Đã test qua API**: Pre-order thiếu ngày giao / kho Van bị chặn; Đơn mẫu đi hết chuỗi đến hóa đơn 0đ; Trả hàng bắt buộc NVBH; ĐVT sai nhóm bị chặn; Đơn 2 Hộp → base 24, xác nhận giao trừ đúng 24 (90→66); Yêu cầu bán hàng 1 Thùng → chuyển đơn giữ ĐVT; sửa Đơn giao từ 1 Thùng xuống 5 Hộp → trừ 30; Trả hàng 1 Thùng CS001 → cộng 240 vào kho Van. Frontend build sạch (chưa test được bằng trình duyệt thật trong phiên này — cần bạn thao tác thử trên UI).

## 🧪 Dọn đơn cũ + bộ đơn test mới để nhìn cho dễ (2026-09-25) — *ghi chú cá nhân, chưa commit*

**Đã xóa hết** đơn bán, đơn giao, hóa đơn cũ (13 đơn / 10 đơn giao / 6 hóa đơn) trực tiếp trong DB; 4 Yêu cầu bán hàng từng "Đã chuyển" được trả về Nháp; bộ đếm số phiếu về 0 (đơn mới bắt đầu `SO0001`, `DO0001`, `HD0001`). Tồn kho không bị đảo vì đã nâng về mốc 10.000 gói từ trước. Bản sao lưu DB trước khi xóa nằm ở thư mục tạm của phiên làm việc (`oltp_truoc_khi_xoa_don_cu.sql`).

**Bộ đơn test mới đang có sẵn** (tạo đúng như người dùng thật, qua API; giá tự lấy từ bảng giá WinMart):
| Đơn | Loại | Trạng thái để bạn xem/thử tiếp | Nội dung |
|---|---|---|---|
| SO0001 | Thường | Chờ xác nhận → thử bấm ✓ | 2 Hộp CP001 (24 gói) × 40.000 |
| SO0002 | Thường | Đã duyệt, chưa có đơn giao → thử tạo Đơn giao | 3 Hộp CT001 |
| SO0003 | Thường | Đã duyệt + `DO0001` chờ giao → thử **Xác nhận giao hàng** | 1 Thùng CS001 (240 gói) |
| SO0004 | Thường | Đã giao xong (`DO0002`), **chờ xuất hóa đơn** | đặt 5 Hộp CP002, giao thiếu 4 Hộp |
| SO0005 | Thường | Xong cả chuỗi, hóa đơn `HD0001` | 10 gói OS001 |
| SO0006 | Pre-order | Chờ xác nhận, ngày giao 05/10 | 4 Hộp CT002 |
| SO0007 | Hàng mẫu | Xong cả chuỗi, hóa đơn `HD0002` = 0đ | 10 gói TN001 |
| SO0008 | Thường | Chờ xác nhận, sinh từ Yêu cầu `SR0003` | 2 Hộp SW001 |
| SO0009 | Thường (xuất từ **Kho Van**) | Đã giao (không chuyển kho), **chờ xuất hóa đơn** | 5 gói OS002 |
| Trả hàng `RT0001` | – | Đã duyệt, nhân viên bán hàng trả 3 Hộp CS002 vào Kho Van (+30 gói) | |

**Kết quả test: 18/18 đạt.** Kiểm tra được: giá tự lấy theo bảng giá + ĐVT; Pre-order/Hàng mẫu; Yêu cầu → đơn; giao thiếu chuyển đúng số gói Main → Van (CP002: Main −48, Van +48); hóa đơn trừ Kho Van (OS001, TN001 về lại 0 ở Van, Main −10); đơn xuất từ Kho Van không chuyển kho; trả hàng cộng đúng quy đổi Hộp → gói; chặn đặt 100 Thùng vượt tồn; chặn Pre-order thiếu ngày giao; chặn xuất hóa đơn khi chưa giao; chặn xác nhận giao 2 lần; cột "Đã đặt hàng" (CP001 24, CT001 18, CS001 240, CT002 24, SW001 24 gói) khớp. Ghi chú: 1 dòng ban đầu báo lỗi là do tôi tính nhầm kỳ vọng (CT002 nhóm Custas 1 Hộp = 6 gói → 4 Hộp = 24, hệ thống đúng).

**Tồn kho lệch mốc 10.000 sau bộ test:** CP002 Main 9.952 / Van 10.048; OS001 Main 9.990; TN001 Main 9.990; CS002 Van 10.030; CP001 ở Kho Van Hà Nội = 0 (kho mới tạo).

## 🚚 Mô hình kho 2 tầng Main → Van (V38, 2026-09-25)

**Quy tắc (mỗi chi nhánh 1 Kho Van):**
| Bước | Kho Main | Kho Van |
|---|---|---|
| Đặt đơn / Duyệt đơn | Tồn thực tế **giữ nguyên**; "Đã đặt hàng" tăng, "Sẵn sàng bán" giảm | – |
| **Xác nhận giao hàng** (DO) | Tồn thực tế **giảm**; "Đã đặt hàng" giảm theo (đơn hết giữ chỗ) nên "Sẵn sàng bán" không đổi | Tồn thực tế **tăng** |
| **Xuất hóa đơn** | không đổi | Tồn thực tế **giảm** (hàng giao tận tay khách) |

- Kho Van của DO là kho loại VAN thuộc **cùng chi nhánh** với kho xuất; lưu ở `delivery_order.van_warehouse_id`. Mỗi chi nhánh phải có Kho Van — V38 tự tạo cho chi nhánh chưa có (CN_HN → `CN_HNVWH01`).
- **Đơn xuất thẳng từ Kho Van** (bán tại xe): xác nhận giao không chuyển kho (hàng đã nằm sẵn ở Van), "Đã đặt hàng" của Van chỉ hết khi xuất hóa đơn.
- **Đơn giao cũ** (xác nhận theo mô hình 1 tầng, `van_warehouse_id` NULL, kể cả `DO-CU-*`): hóa đơn **không trừ thêm tồn** để không trừ 2 lần.
- Công thức "Đã đặt hàng"/"Sẵn sàng bán" (backend `AvailabilityService` + trang Tồn kho) cập nhật đúng quy tắc trên.
- Đơn giao hàng chặn nếu Kho Main không đủ tồn thực tế; hóa đơn chặn nếu Kho Van không đủ tồn (Kho Van là kho chung của chi nhánh, hàng của đơn nào cũng dùng chung).

**Đã test qua API (21/21 đạt)**: đặt/duyệt/tạo đơn giao không đổi tồn; xác nhận giao 5 Hộp → Main −30, Van +30, Sẵn sàng bán không đổi; xuất hóa đơn → Van −30 (về lại như đầu), xuất lần 2 bị chặn; giao thiếu 2/5 Hộp → chuyển đúng 12 gói; chi nhánh Hà Nội dùng đúng Kho Van HN; đơn xuất từ Kho Van không chuyển kho và giữ chỗ đến khi xuất hóa đơn; hóa đơn của đơn giao cũ không đổi tồn.

## 🛡️ Dọn dữ liệu cũ, nâng tồn kho demo, chặn đặt vượt "Sẵn sàng bán" (2026-09-25)

1. **Dọn dữ liệu cũ (V37)**: 6 đơn test cũ (SO0001, SO0003, "34", SO0008, SO0009, SO0010) được duyệt từ thời "Xác nhận = trừ kho" nên đang bị tính "Đã đặt hàng" lần 2. Migration nhận diện chính xác bằng dấu vết giao dịch kho kiểu cũ (`OUT` tham chiếu `SALES_ORDER`) và tạo cho mỗi đơn 1 Đơn giao hàng đã xác nhận (`DO-CU-<id>`), **không đụng tồn kho** (kho đã trừ đúng từ trước).
2. **Tồn kho demo**: 11 sản phẩm Orion × 3 kho (Chính BD, Xe tải BD, Chính HN) = **10.000 gói** mỗi dòng, thực hiện qua 3 phiếu Kiểm kê được duyệt (KK0005-KK0007) nên lịch sử giao dịch kho vẫn khớp. Không nâng 2 sản phẩm rác `TEST02`, `sssss`.
3. **Chặn vượt tồn** (`AvailabilityService`): `Sẵn sàng bán = Tồn thực tế − Đã đặt hàng` (đơn vị cơ sở, tại kho xuất của đơn; "Đã đặt hàng" = đơn PENDING/CONFIRMED mà Đơn giao hàng chưa Xác nhận — cùng công thức với trang Tồn kho). Nếu tổng SL đặt (cộng các dòng cùng sản phẩm, đã quy đổi) lớn hơn thì báo: *"Số lượng đặt vượt quá số lượng Sẵn sàng bán hiện có trong kho! (Sản phẩm X: cần A, sẵn sàng bán B)"*. Áp dụng khi **tạo, sửa, duyệt** Đơn hàng bán (loại trừ chính đơn đang sửa/duyệt để không tự cộng dồn) và khi **Chuyển Yêu cầu bán hàng thành đơn**. Mặc định đã chọn: Yêu cầu bán hàng chỉ kiểm tra lúc chuyển thành đơn (lúc tạo chưa có kho xuất nên không tính được); Pre-order và Hàng mẫu cũng bị chặn như đơn thường.
   - **Đã test qua API**: 100 Thùng vượt tồn bị chặn; 2 dòng cùng SP cộng lại vượt bị chặn; Pre-order/Hàng mẫu vượt bị chặn; đặt đúng bằng số sẵn sàng bán thì qua, thêm 1 gói bị chặn; sửa lên A+5 bị chặn, sửa xuống A−10 qua; duyệt đơn qua; Yêu cầu 20.000 gói tạo được nhưng chuyển thành đơn bị chặn, 50 gói chuyển được.

## ✅ [ĐÃ ĐẢO NGƯỢC - xem mục "Đổi quan hệ SO-DO-Invoice sang 1-nhiều" bên dưới, 2026-10-13] Giới hạn cũ: Đơn giao hàng chỉ hỗ trợ 1-1 với Đơn hàng bán

> Mục dưới đây chỉ giữ lại để lưu vết quyết định ban đầu — **không còn đúng nữa**, đã đảo ngược hẳn sau khi nhận feedback từ bạn của người dùng (xem mục "🔀 Đổi quan hệ SO-DO-Invoice..." ở cuối file).

`delivery_order.sales_order_id` lúc đó là **UNIQUE** — 1 Đơn hàng bán chỉ tạo được tối đa **1 Đơn giao hàng**. Sửa số lượng ở bước "Đơn giao hàng" chỉ cho phép "giao thiếu rồi thôi" (giao 1 lần, ít hơn số đặt), **không hỗ trợ** tạo thêm Đơn giao hàng thứ 2 cho phần còn thiếu của cùng đơn (giao nhiều đợt/multiple shipments). Lúc đó đã hỏi người dùng có cần sửa không — người dùng xác nhận không cần, giữ nguyên giới hạn này.

## 🔀 Chuyển icon "Người xác nhận" đúng chỗ: Đơn hàng bán hiện "Người yêu cầu", Xác nhận giao hàng hiện "Người xác nhận" (2026-09-18)

Icon người (giữa Làm mới/Xuất file) trước đây ở trang **Đơn hàng bán** hiện cột "Người xác nhận" (đọc `confirmedBy` của Đơn hàng bán - tức người bấm Duyệt đơn). Theo yêu cầu, đổi lại đúng ngữ nghĩa:
- **Đơn hàng bán**: icon đó giờ đổi thành **"Người yêu cầu / tạo đơn"** — đọc `createdBy` (ai đã tạo/yêu cầu đơn đó), không còn liên quan gì đến việc duyệt/xác nhận nữa.
- **Xác nhận giao hàng** (`/sales/delivery-confirm`): thêm icon người mới (cùng vị trí, giữa Làm mới/Xuất file) — mở Modal liệt kê **toàn bộ** Đơn giao hàng (cả đang chờ lẫn đã xác nhận) kèm cột "Người xác nhận" (đọc `confirmedBy` của Đơn giao hàng - dữ liệu này backend đã có sẵn từ V33, không cần sửa gì backend, chỉ thêm UI). Bảng chính của trang vẫn chỉ hiện các đơn giao hàng đang chờ như cũ (worklist), Modal mới là chỗ xem lại lịch sử ai đã xác nhận.

**Đã test qua API**: `sales-orders[].createdBy` và `delivery-orders[].confirmedBy` đều có dữ liệu đúng (VD đơn "test1" người dùng tự tạo qua UI cũng lên đúng `confirmedBy=admin`). Build frontend sạch, không cần đổi gì backend.

## 🔁 Dựng lại "Yêu cầu bán hàng" (Sales Request) thành module thật, đứng trước Đơn hàng bán (2026-09-18)

Sau khi tách Đơn giao hàng/Xác nhận giao hàng, tiếp tục dựng lại "Yêu cầu bán hàng" (đã xóa lúc đầu) thành module thật riêng, đúng chuỗi DMS gốc đầy đủ: **Yêu cầu bán hàng (SR) → Đơn hàng bán (SO) → Đơn giao hàng (DO) → Xác nhận giao hàng → Hóa đơn**.

**Khác biệt với Đơn hàng bán**: SR chưa có kho xuất (chưa chốt lúc ghi tạm), chưa đụng gì đến tồn kho. Có nút "Chuyển thành đơn hàng" — lúc bấm mới chọn kho xuất, tạo ra 1 Đơn hàng bán mới (PENDING), SR chuyển trạng thái CONVERTED (không sửa/xóa được nữa). Từ đó luồng tiếp tục y hệt như tạo đơn trực tiếp (Xác nhận → Đơn giao hàng → Xác nhận giao hàng → Hóa đơn).

**Backend**: migration `V34__sales_request.sql` (bảng `sales_request`, `sales_request_item`, cột `sales_order.sales_request_id` để truy vết, seed numbering config `SALES_REQUEST`/`SR`). Entity/DTO/Repository/Service/Controller mới `SalesRequest*`.

**Frontend**: trang mới `pages/sales/SalesRequest` (CRUD khi còn nháp + nút Chuyển thành đơn hàng chọn kho). Route `/sales/sales-request` và mục Sidebar "Yêu cầu bán hàng" (đứng đầu nhóm Bán hàng, trước Đơn hàng bán) được đưa lại — trước đó đã bị xóa hẳn.

**Đã test qua API (chuỗi đầy đủ)**: tạo Yêu cầu bán hàng (SR0001, CP002 x6) → Chuyển thành đơn hàng (chọn kho) → sinh đơn SO0012 trạng thái PENDING, SR chuyển CONVERTED (không xóa được nữa) → Xác nhận đơn (tồn kho không đổi, 59→59) → tạo Đơn giao hàng → Xác nhận giao hàng (tồn kho giảm đúng 6, 59→53) → Xuất hóa đơn (đúng số lượng 6, tổng 120.000đ). Build backend + frontend sạch, quét lại 27 API không lỗi.

**Cách test trên UI**: Sidebar > Bán hàng > **Yêu cầu bán hàng** (mục đầu tiên) → Thêm yêu cầu, chọn khách hàng + ít nhất 1 dòng sản phẩm (không cần chọn kho) → Lưu → bấm "Chuyển thành đơn hàng" → chọn kho xuất → OK → vào **Đơn hàng bán** kiểm tra đã có đơn mới trạng thái "Chờ xác nhận", đi tiếp luồng Xác nhận → Đơn giao hàng → Xác nhận giao hàng → Xuất hóa đơn như bình thường.

## ✅ Trạng thái tổng thể (đã rà soát lại toàn bộ)

**Tất cả các module ghi trong `tonghop.md` đều đã code xong** (8/8 mục, toàn bộ đánh dấu `[x]`). Vừa kiểm tra lại toàn hệ thống lần cuối (2026-09-18):
- Build backend (Maven) sạch, không lỗi.
- Build frontend (Vite) sạch, không lỗi.
- Database đã chạy đủ 31 migration (V1→V31), Hibernate `ddl-auto: validate` pass (nghĩa là toàn bộ entity Java khớp đúng với schema thật trong DB).
- Quét qua **~40 API chính** của mọi module (Danh mục, Tồn kho, Bán hàng, Mua hàng, Hệ thống) bằng lệnh gọi API thật sau khi đăng nhập — tất cả trả về đúng, không lỗi 500.
- Backend + Frontend đang chạy sẵn: backend `http://localhost:8080`, frontend `http://localhost:5173`.
- Code đã commit đủ vào git (nhánh `feature/backend-frontend`, **5 commit local chưa push** — xem bên dưới), chỉ còn `hinhanh/` (ảnh tham khảo) chưa track, không phải code.

## 🔧 Đã fix: trang Tồn kho báo "No data" (2026-09-18)

Người dùng test thật gặp trang Tồn kho trống ở cả 2 chi nhánh (CN-BD và CN_HN). Root cause (đã verify qua API, không phải bug code):
- Trang Tồn kho ghép `sản phẩm được gán cho chi nhánh` (Item-Branch Assignment) **×** `kho thuộc chi nhánh đó` — thiếu 1 trong 2 là ra bảng trống dù bảng `stock` thật vẫn có dữ liệu.
- Dữ liệu test lúc đó: chi nhánh CN-BD có 2 kho nhưng **0 sản phẩm được gán**; chi nhánh CN_HN có 1 sản phẩm gán nhưng **0 kho**.

Đã tự tạo dữ liệu test để fix (không sửa code, chỉ là thiếu bước setup dữ liệu):
- Gán toàn bộ 14 sản phẩm cho chi nhánh CN-BD.
- Tạo thêm 1 kho `KHO-CHINH-HN` cho chi nhánh CN_HN + gán 5 sản phẩm cho chi nhánh này.
- Verify lại: CN-BD giờ hiện đủ 28 dòng (14 SP × 2 kho), CN_HN hiện 6 dòng (6 SP × 1 kho).
- Test round-trip trực tiếp qua API: tạo đơn hàng bán CP001 x5 → Xác nhận → tồn giảm đúng 40→35; tạo phiếu nhập SP001 x20 → Duyệt → tồn tăng đúng 0→20. Cả 2 luồng trừ/cộng kho đều đúng.
- Quét lại toàn bộ ~40 API chính (đợt trước dùng nhầm vài path cũ như `/vendors`, `/sales/returns` — đã sửa lại đúng path thật `/suppliers`, `/sales-returns`,... tất cả đều OK, không có bug thật nào mới).

**Ghi nhớ cho lần tạo sản phẩm/chi nhánh mới sau này**: sau khi thêm sản phẩm hoặc chi nhánh mới, phải vào trang **Sản phẩm** (`/products`) → mở sản phẩm → tab **Phân bổ chi nhánh** → gán cho (các) chi nhánh sẽ bán, thì trang Tồn kho mới hiện ra được. Đây không phải bug, là bước nghiệp vụ bắt buộc (giống DMS thật: sản phẩm phải "active" tại chi nhánh mới bán được ở đó).

## 🗑️ Đã xóa hẳn sản phẩm Coca Cola (SP001) khỏi DB (2026-09-18)

Theo yêu cầu: công ty chỉ dùng hàng Orion, xóa hẳn Coca Cola (không phải chỉ gỡ khỏi chi nhánh). Sản phẩm này lúc đó đang bị tham chiếu bởi khá nhiều chứng từ thật đã phát sinh trong lúc test (không chỉ dữ liệu tôi mới tạo), nên xóa dây chuyền qua SQL trực tiếp (không sửa code):
- Xóa các dòng liên quan ở 9 bảng: `stock_transaction`, `stock`, `item_branch`, `invoice_item`, `purchase_return_item`, `sales_return_item`, `goods_receipt_detail`, `sales_order_detail`, `price_list_item`.
- Với chứng từ chỉ có Coca Cola là dòng duy nhất → xóa luôn cả chứng từ đó (1 phiếu nhập, 1 hóa đơn, 1 phiếu trả hàng bán, 1 phiếu trả hàng NCC, 3 đơn hàng bán rỗng).
- Với chứng từ có thêm sản phẩm khác (1 đơn hàng bán, 3 bảng giá) → chỉ xóa dòng Coca Cola, giữ nguyên phần còn lại.
- Cuối cùng xóa dòng `product` Coca Cola. Toàn bộ chạy trong 1 transaction SQL (`START TRANSACTION` → `COMMIT`).

**Test lại sau khi xóa** (yêu cầu tường minh của người dùng): quét lại đủ ~40 API chính — tất cả OK, số lượng bản ghi mỗi bảng đổi đúng như tính toán (vd `/products` 14→13, `/sales-orders` 8→5, `/invoices` 3→2...). Test round-trip thêm 1 lần nữa với sản phẩm Orion (CP001): tạo đơn hàng → Xác nhận → tồn kho giảm đúng 35→33. Không phát sinh lỗi nào sau khi xóa.

Danh sách 13 sản phẩm còn lại đều là hàng Orion, **trừ 2 dòng rác test cũ** không thuộc Orion: `TEST02` (tên bị lỗi encoding) và `sssss` (id=18, rõ ràng là dữ liệu test/rác) — chưa xóa vì người dùng chỉ yêu cầu xóa Coca Cola, để lại chờ quyết định riêng.

## 🆕 Thêm tính năng: lưu "Người xác nhận đơn hàng" (2026-09-18)

Yêu cầu: đơn hàng bán trước đây chỉ lưu `created_by` (ai tạo đơn), không lưu ai bấm Xác nhận (xuất kho). Đã thêm:

- **Backend**: migration `V32__sales_order_confirmed_by.sql` thêm cột `sales_order.confirmed_by` (FK → `user`, nullable). Entity `SalesOrder` thêm field `confirmedBy`. `SalesOrderService.confirm()` set `order.setConfirmedBy(currentUser())` ngay khi xác nhận — null khi đơn còn PENDING/CANCELLED.
- **Frontend**: `TableToolbar` thêm slot mới `betweenReloadExport` (nằm giữa nút Làm mới và Xuất file). Trang **Đơn hàng bán** dùng slot này để thêm 1 icon người (👤) — bấm vào mở Modal liệt kê toàn bộ đơn hàng kèm cột "Người xác nhận" (tên người bấm Xác nhận, "-" nếu chưa xác nhận).

**Đã test**: build backend + frontend sạch, restart backend (migration V32 áp dụng thành công, DB lên v32). Tạo đơn mới → xác nhận → gọi lại API thấy `confirmedBy` đúng là user đang đăng nhập (`admin`/`Test Admin`), trước khi xác nhận field này là `null`. Quét lại đủ 40 API chính, không có lỗi nào.

**Cách test trên UI**: vào Đơn hàng bán → tạo 1 đơn mới → bấm Xác nhận → bấm icon người (giữa Làm mới và Xuất file trên toolbar) → Modal hiện ra phải thấy đúng tên tài khoản đang đăng nhập ở cột "Người xác nhận" cho đơn vừa xác nhận, các đơn còn PENDING hiện "-".

## 📝 [ĐÃ SỬA LẠI - xem mục bên dưới] Quyết định thiết kế (2026-09-18, không còn hiệu lực)

> **Cập nhật ngay sau đó cùng ngày**: sau khi cân nhắc lại, đã quyết định **tách lại thật** thay vì giữ gộp — xem mục "🔀 Tách lại Đơn giao hàng + Xác nhận giao hàng thành module thật" bên dưới. Giữ đoạn dưới đây lại chỉ để lưu vết quá trình quyết định (đã KHÔNG áp dụng).

Có ý kiến phản biện (từ Nhi, dựa theo nghiệp vụ DMS thật): nếu gộp "Xác nhận giao hàng" thẳng vào nút "Xác nhận" của Đơn hàng bán thì mất khả năng xử lý các tình huống giao hàng thực tế — giao thiếu số lượng, hàng hư/vỡ trong quá trình vận chuyển, khách hàng từ chối nhận hàng. Đây là rủi ro thật khi bảo vệ đồ án nếu giám khảo hỏi sâu vào nghiệp vụ.

Ban đầu chọn hướng giữ gộp, dùng module Trả hàng xử lý ngoại lệ để đỡ tốn công. Sau đó xem lại và quyết định tách hẳn cho đúng bản chất nghiệp vụ, xem chi tiết bên dưới.

## 🔀 Tách lại "Đơn giao hàng" + "Xác nhận giao hàng" thành module thật, độc lập với Đơn hàng bán (2026-09-18)

Đảo ngược quyết định gộp ở trên theo yêu cầu — tách lại đúng theo chuỗi chứng từ gốc của DMS (đã ghi rõ trong `NGHIEP-VU-DMS-THAM-CHIEU.html` dòng 268: `Sales Request → Sale Orders → Delivery Orders → Invoices`, và chính file này cũng ghi nhận việc gộp trước đó là "đồ án rút gọn" có chủ đích chứ không phải lỗi).

**Thiết kế mới — 3 bước thật, tách bạch, dùng chung logic `StockService` như mọi module khác:**
1. **Đơn hàng bán** — bấm "Xác nhận": **chỉ duyệt đơn** (PENDING → CONFIRMED), **không trừ kho nữa**. Tag trạng thái đổi "Đã xuất kho" → "Đã duyệt".
2. **Đơn giao hàng** (`/sales/delivery-orders`, bảng mới `delivery_order` + `delivery_order_item`) — tạo từ 1 đơn hàng bán đã duyệt (mỗi đơn tối đa 1 Đơn giao hàng), số lượng mặc định copy từ số lượng đặt nhưng **cho sửa lại trước khi xác nhận** để phản ánh số lượng giao thực tế (đúng tình huống "giao thiếu" Nhi nêu). Sửa/xóa được khi còn ở trạng thái "Chờ giao" (DRAFT).
3. **Xác nhận giao hàng** (`/sales/delivery-confirm`) — màn hình riêng dạng worklist, chỉ hiện các Đơn giao hàng đang chờ, bấm "Xác nhận giao hàng" mới thực sự trừ tồn kho (`StockService.decrease`, referenceType `DELIVERY_ORDER`) đúng theo số lượng đã khai báo ở bước 2. Tách riêng màn hình này với "Đơn giao hàng" đúng theo đúng pattern 2-màn-hình-khác-vai mà chính DMS gốc dùng cho "Goods Receipt PO Confirmation" (người tạo lệnh và người xác nhận xuất kho là 2 vai khác nhau).
4. **Kết quả giao hàng** (`/sales/delivery-results`) — đổi nguồn dữ liệu từ Đơn hàng bán (CONFIRMED) sang Đơn giao hàng (CLOSED = đã xác nhận giao) — giờ đúng nghĩa "đã giao xong", kèm cột "Người xác nhận".
5. **Hóa đơn** — chặn xuất hóa đơn nếu đơn hàng **chưa có Đơn giao hàng đã xác nhận**; số lượng chốt trên hóa đơn lấy theo **số lượng giao thực tế** (Đơn giao hàng), không lấy theo số lượng đặt — nếu giao thiếu thì hóa đơn cũng chỉ tính đúng phần đã giao.

**Backend**: migration `V33__delivery_order.sql` (bảng `delivery_order`, `delivery_order_item`, seed numbering config `DELIVERY_ORDER`/`DO`). Entity/DTO/Repository/Service/Controller mới `DeliveryOrder*` (package `sales`). `SalesOrderService.confirm()` bỏ hết phần trừ kho. `InvoiceService.createFromSalesOrder()` đổi sang đọc `DeliveryOrder` (yêu cầu status CLOSED) và build `invoice_item` từ `DeliveryOrderItem` (số lượng thực giao) + đơn giá vẫn lấy từ `SalesOrderDetail` gốc.

**Frontend**: 2 trang mới `pages/sales/DeliveryOrder` (CRUD Đơn giao hàng, chọn Đơn hàng bán đã duyệt, sửa số lượng giao) và `pages/sales/DeliveryConfirm` (worklist xác nhận). `AppRoutes.jsx` thay 2 `PlaceholderPage` mock bằng 2 trang thật này. `SalesOrder/index.jsx` đổi tag trạng thái, nội dung Popconfirm, và điều kiện hiện nút "Xuất hóa đơn" (giờ theo Đơn giao hàng đã xác nhận thay vì theo trạng thái đơn hàng). `DeliveryResults/index.jsx` đổi nguồn dữ liệu như trên.

**Đã test thật (API, sau khi restart backend áp dụng V33)**:
- Tạo đơn hàng bán CP001 x4 → Xác nhận → tồn kho **không đổi** (32 → 32, đúng thiết kế mới).
- Thử xuất hóa đơn khi chưa có Đơn giao hàng → bị chặn đúng như kỳ vọng (409, thông báo rõ ràng).
- Tạo Đơn giao hàng từ đơn đó (tự copy số lượng đặt = 4) → sửa lại còn 3 (mô phỏng giao thiếu) → Xác nhận giao hàng → tồn kho giảm đúng 3 (32 → 29), không phải 4.
- Xuất hóa đơn sau khi đã xác nhận giao → thành công, số lượng trên hóa đơn đúng là 3 (số giao thực tế), tổng tiền đúng 45.000đ (3 × 15.000đ). Xuất hóa đơn lần 2 cho cùng đơn → bị chặn đúng như cũ.
- Build backend + frontend sạch, quét lại 26 API chính không lỗi.

**Cách test trên UI**: Đơn hàng bán → tạo đơn mới → Xác nhận (tag chuyển "Đã duyệt", tồn kho chưa đổi) → vào **Đơn giao hàng** → Tạo đơn giao hàng, chọn đúng đơn vừa duyệt, sửa thử 1 dòng số lượng ít hơn số đặt (mô phỏng giao thiếu) → Lưu → vào **Xác nhận giao hàng** → thấy đơn vừa tạo ở trạng thái "Chờ xác nhận" → bấm Xác nhận giao hàng → vào **Tồn kho** kiểm tra đã giảm đúng số lượng vừa khai (không phải số đặt ban đầu) → quay lại Đơn hàng bán bấm "Xuất hóa đơn" → kiểm tra số lượng trên hóa đơn đúng bằng số đã giao.

## 🧪 Hướng dẫn test toàn hệ thống (đi 1 lượt từ đầu đến cuối)

Thứ tự dưới đây đi theo đúng luồng nghiệp vụ thật (tạo danh mục → nhập/xuất kho → bán hàng → mua hàng → quản trị), mỗi bước chỉ vài phút. Đăng nhập bằng tài khoản ADMIN (`admin`/`admin123`) để thấy đủ mọi menu.

**Bước 0 — Đăng nhập**: mở `http://localhost:5173`, đăng nhập → phải thấy đủ nút Thêm/Sửa/Xóa ngay lần đầu (không cần F5) ở mọi trang danh mục.

**Bước 1 — Chọn chi nhánh**: góc trái Header có badge chi nhánh (Branch Selector) → bấm vào, thử tìm/chọn 1 chi nhánh khác. Vào Danh mục > Company Setup > Chi nhánh → thử **Thêm chi nhánh mới** → vào Tồn kho > Kho, lọc theo chi nhánh vừa tạo → phải thấy tự sinh đúng 3 kho (kho chính/kho xe tải/kho hàng lỗi).

**Bước 2 — Danh mục sản phẩm**: vào Sản phẩm → thêm/sửa 1 sản phẩm, kiểm tra đủ 3 tab Purchase/Sale/Inventory (mỗi tab 1 đơn vị tính + 1 nhóm thuế). Vào Bảng giá → thêm 1 bảng giá loại "Bán", gán giá cho sản phẩm đó.

**Bước 3 — Nhập hàng (Purchase Order)**: vào Tồn kho > Nhập hàng → tạo phiếu nhập, chọn nhà cung cấp + kho + sản phẩm → Xác nhận → tồn kho phải tăng đúng số lượng. Thử vào Purchase Order > Trả hàng NCC → tạo phiếu trả 1 phần hàng vừa nhập → Duyệt → tồn kho phải giảm lại đúng số lượng trả.

**Bước 4 — Bán hàng (Sales Order)**: vào Sales Order > Sale Orders → tạo đơn hàng, chọn khách hàng (đã gán tuyến) + kho + sản phẩm → hệ thống tự báo "Đúng tuyến/Trái tuyến" và tự tra giá bán → Xác nhận đơn → tồn kho phải giảm đúng số lượng đã bán. Thử tạo thêm vài đơn rồi dùng **"Xác nhận hàng loạt"** để duyệt nhiều đơn cùng lúc.

**Bước 5 — Sau bán hàng**: từ 1 đơn đã xác nhận → bấm **"Xuất hóa đơn"** (kiểm tra tiền thuế tính đúng) → vào Sales Order > Invoices xem lại. Vào Sales Order > Returns → tạo phiếu trả hàng của khách → Duyệt → tồn kho phải tăng lại. Vào Picking List → in thử 1 đơn.

**Bước 6 — Kiểm kê & điều chuyển kho**: vào Tồn kho > Kiểm kê kho, và Tồn kho > Chuyển hàng tồn kho (thử đủ 2 bước: kho nguồn xác nhận xuất → kho đích xác nhận nhận).

**Bước 7 — Quản trị (chỉ ADMIN thấy)**: vào Hệ thống > Nhật ký đăng nhập (xem lại các lần đăng nhập vừa test). Vào Quản lý thiết bị đăng nhập → thử thu hồi phiên hiện tại của mình → xác nhận bị đăng xuất ngay → đăng nhập lại bình thường (không bị khóa vĩnh viễn). Vào Cấu hình đánh số chứng từ xem số phiếu tự sinh cho từng loại.

**Bước 8 — Báo cáo**: vào Báo cáo → 4 trang chỉ có khung trống (đúng thiết kế, để dành cho bạn Nhi gắn PowerBI, không phải lỗi thiếu dữ liệu).

Chi tiết test từng module cụ thể hơn (kể cả các rule validate phức tạp như Route 2 timeline) xem các mục "Cách test..." bên dưới trong file này.

## 📋 Checklist test chi tiết TOÀN BỘ menu (Danh mục + Hệ thống + các nhóm khác)

Đi đúng theo thứ tự Sidebar hiện tại, từng mục một. Với các danh mục đơn giản (chỉ Thêm/Sửa/Xóa, không có nghiệp vụ đặc biệt) chỉ cần: **Thêm 1 dòng mới → Sửa lại → Xóa** — nếu cả 3 thao tác không báo lỗi và bảng cập nhật đúng là đạt, không cần lặp lại hướng dẫn cho từng mục.

### Nhóm "Danh mục"

**Vùng địa lý** (Vùng → Tỉnh/Thành phố → Quận/Huyện → Phường/Xã): test CRUD cơ bản từng cấp; khi thêm Tỉnh phải chọn được Vùng cha, thêm Quận phải chọn được Tỉnh cha (dropdown lọc theo cấp cha đã chọn) — xác nhận cascading đúng.

**Sales Organization > Vùng bán hàng**: CRUD cơ bản.

**Company Setup**:
- *Công ty*: chỉ 1 bản ghi duy nhất (singleton) — chỉ Sửa được, không có nút Thêm/Xóa.
- *Nhà cung cấp*: CRUD cơ bản, chú ý nhãn trạng thái đã đổi thành "Hoạt động" (không còn "Kích hoạt").
- *Chi nhánh*: Thêm chi nhánh mới → xác nhận **tự động sinh 3 kho** (vào Tồn kho > Kho kiểm tra); form có thêm 2 field "Quản lý mặc định"/"NVBH mặc định" (không bắt buộc).

**Sản phẩm**:
- *Sản phẩm*: Thêm/Sửa → phải thấy đủ 3 tab **Purchase/Sale/Inventory**, mỗi tab chọn Đơn vị tính + Nhóm thuế riêng (Đơn vị tính lọc theo Nhóm quy đổi đã chọn phía trên) — không còn field "Giá" hay "Đơn vị tính (cũ)".
- *Thuộc tính* (ProductCategory cũ, đã đổi tên hiển thị): CRUD cơ bản, có thể chọn Thuộc tính cha (phân cấp cha/con).
- *Nhóm sản phẩm* (mới, M:N): Thêm 1 nhóm → bấm nút "Sản phẩm" trên dòng vừa tạo → thêm/gỡ sản phẩm vào nhóm (Master-Detail).
- *Đơn vị tính*: có 2 tab con "Đơn vị tính" và "Nhóm quy đổi" — thêm 1 Nhóm quy đổi, thêm quy đổi (VD 1 Thùng = 24 Hộp) bên trong.
- *Nhóm thuế*: CRUD cơ bản, có field % thuế suất.

**Bảng giá**: Thêm bảng giá, Loại chọn "Bảng giá mua" hoặc "Bảng giá bán" → bấm "Giá sản phẩm" trên dòng vừa tạo → gán giá cho từng sản phẩm+đơn vị tính. Thử xóa 1 dòng giá của sản phẩm đang được phân bổ cho 1 chi nhánh nào đó (Item-Branch Assignment) → phải bị chặn xóa (chỉ cho sửa).

**Khách hàng**:
- *Khách hàng*: CRUD cơ bản, có chọn Kênh bán hàng + Bảng giá + địa chỉ theo Vùng địa lý.
- *Nhóm khách hàng* (M:N): giống Nhóm sản phẩm — thêm nhóm → bấm nút quản lý khách hàng trong nhóm.
- *Kênh bán hàng*: CRUD cơ bản.

**Nhân viên**:
- *Nhân viên*: 2 tab "Nhân viên bán hàng"/"Nhân viên quản lý" — mỗi tab CRUD riêng, đủ field hồ sơ (SĐT, CCCD, ngày sinh...). Tab NVBH có thêm checkbox "Kiêm giao hàng". Có thể gán tài khoản đăng nhập (không bắt buộc).
- *Chức vụ*, *Loại nhân viên bán hàng*: CRUD cơ bản.

**Route & MCP > Khung tuyến**: Thêm 1 khung tuyến (chọn Vùng bán hàng, Chi nhánh) → bấm nút **"Nhân sự"** → test kỹ 2 tab timeline độc lập NVBH/Quản lý (thêm phân bổ, đóng phân bổ để đổi người, thử chồng thời gian phải bị chặn) → bấm nút **"Khách hàng"** → thêm khách hàng vào tuyến kèm thứ tự ghé thăm + lịch thứ/tuần, thử thêm 1 khách đã có tuyến khác phải bị chặn.

### Nhóm "Bán hàng (Sales Order)"

- *Đơn hàng bán*: CRUD + Xác nhận (trừ tồn kho) + Hủy đơn. Thử chọn khách hàng đã gán tuyến → xem tag "Đúng tuyến"/"Trái tuyến" + cảnh báo sai chi nhánh. Tick chọn nhiều đơn "Chờ xác nhận" → nút "Xác nhận hàng loạt" xuất hiện, test xác nhận nhiều đơn cùng lúc.
- *Hóa đơn*: từ 1 đơn đã xác nhận, bấm nút xuất hóa đơn (ở trang Đơn hàng bán) → vào đây xem lại, kiểm tra tiền thuế đúng theo % Nhóm thuế của sản phẩm. Thử xuất hóa đơn 2 lần cho cùng 1 đơn → phải báo lỗi.
- *Trả hàng*: Thêm phiếu, Duyệt → tồn kho phải **tăng**.
- *Phiếu soạn hàng / In phiếu giao hàng*: chọn 1 đơn đã xác nhận → In thử (chỉ hiện nội dung phiếu, không có Sidebar/Header khi in).
- *Kết quả giao hàng*: chỉ xem danh sách đơn đã xác nhận, không có thao tác.
- Các mục còn lại (*Yêu cầu bán hàng, Đơn giao hàng, Xác nhận giao hàng, Phiếu ghi có, Tạo chứng từ, Phiếu in nhanh, In chứng từ, Yêu cầu trả hàng, Khai thuế TNCN hoa hồng*): chỉ là khung trống (đã gộp chức năng vào các mục trên hoặc chủ động không làm) — vào xem có hiện trang là đạt, không cần thao tác gì thêm.

### Nhóm "Tồn kho"

- *Tồn kho*: chỉ xem, tự lọc theo chi nhánh đang chọn ở Header — đổi chi nhánh xem danh sách có đổi theo không.
- *Kho*: CRUD, cũng tự lọc theo chi nhánh ở Header.
- *Nhập hàng*: CRUD + Xác nhận → tồn kho tăng.
- *Phiếu xuất kho*: CRUD + Xác nhận → tồn kho giảm. Thử xuất số lượng lớn hơn tồn kho hiện có → phải báo lỗi, không cho âm kho.
- *Chuyển hàng tồn kho* + *Xác nhận di chuyển hàng tồn kho*: tạo phiếu ở trang đầu (kho nguồn xác nhận xuất, tồn kho nguồn giảm ngay) → qua trang thứ 2 xác nhận nhận (tồn kho đích mới tăng).
- *Kiểm kê kho*: CRUD + Duyệt, kiểm tra chênh lệch ghi nhận đúng vào lịch sử tồn kho.

### Nhóm "Mua hàng (Purchase Order)"

- *Phiếu nhập hàng mua*: trỏ thẳng về trang Nhập hàng ở trên (không phải trang riêng, dữ liệu dùng chung).
- *Trả hàng NCC*: Thêm phiếu, Duyệt → tồn kho phải **giảm**. Chỉ ADMIN/Quản lý kho mới Thêm/Sửa/Xóa/Duyệt được (nhân viên bán hàng chỉ xem).
- *Yêu cầu mua hàng*, *Nhật ký tự động đặt hàng*: khung trống, không cần thao tác.

### Nhóm "Hệ thống" (chỉ ADMIN thấy)

- *Người dùng*, *Phân quyền*: CRUD tài khoản/role như bình thường.
- *Nhật ký đăng nhập*: chỉ xem, kiểm tra có ghi đủ các lần đăng nhập vừa test (cả đúng lẫn sai mật khẩu), không hiện mật khẩu.
- *Cấu hình đánh số chứng từ*: xem số hiện tại + số tiếp theo của 8 loại chứng từ, thử sửa 1 tiền tố rồi tạo phiếu mới kiểm tra số theo tiền tố mới.
- *Quản lý thiết bị đăng nhập*: xem danh sách phiên đang đăng nhập, thử **thu hồi phiên hiện tại của chính mình** → xác nhận bị đăng xuất ngay lập tức → đăng nhập lại bình thường (đây là bước quan trọng nhất, vì đụng vào hạ tầng xác thực dùng chung cho mọi request).
- *Quy trình duyệt*, *Cài đặt hệ thống*: CRUD cấu hình đơn giản, chỉ lưu trữ/hiển thị, chưa thực sự áp dụng vào luồng nghiệp vụ (đúng như thiết kế).
- *Cấu hình Email*: lưu thử cấu hình SMTP, dùng tab "Gửi thử" → chỉ tạo 1 dòng trong Nhật ký email bên dưới, không có email thật nào được gửi đi.

### Nhóm "Báo cáo"

4 trang (BC bán hàng/kho/mua hàng/danh mục): chỉ có tiêu đề + khung trống — đúng thiết kế dành cho khung PowerBI của Nhi, không phải thiếu sót.

## Lưu ý quan trọng
- Có 3 lỗi thật được tìm ra và sửa trong lúc test (không chỉ dựa vào code sạch/build sạch): 1 lỗi `LazyInitializationException` ở API tra tuyến khách hàng, và 2 lỗi liên quan transaction khi đăng nhập (xem chi tiết ở mục Quản trị bên dưới). Cả 3 đã test lại xác nhận hết lỗi.
- Nếu tắt/mở lại máy hoặc Docker, nhớ đảm bảo container MySQL (`erp-mysql-oltp`) đang chạy trước khi khởi động lại backend — Flyway sẽ tự áp migration còn thiếu, không cần thao tác tay.

## MDM (Danh mục)

| Nhóm (theo DMS) | Đã làm | Ghi chú |
|---|---|---|
| Geographical | ✅ | Region → Province → District → Ward, cascading dropdown, gắn vào SellingZone/Branch/Customer |
| Sales Organization | ✅ | Vùng bán hàng (Selling Zone). Sales Territory không tách bảng riêng — dùng chung Geography |
| Company Setup | ✅ | Công ty (singleton) → Chi nhánh → Kho, Nhà cung cấp |
| Product | ✅ | Sản phẩm tách **3 tab Purchase/Sale/Inventory** (mỗi tab 1 ĐVT + 1 Nhóm thuế riêng, dùng chung 1 Nhóm quy đổi) — đã bỏ cột `price` và ĐVT cũ (text tự do). "Nhóm sản phẩm" (ProductCategory) cũ đổi nhãn hiển thị thành **"Thuộc tính"**; có thêm module **"Nhóm sản phẩm"** thật (M:N) mới. Item-Branch Assignment (2 chiều) giữ nguyên |
| Price list | ✅ | Đổi hẳn sang hard-code 2 loại: **Mua (PURCHASE)** / **Bán (SALE)**, tra giá tự động theo đúng loại (Sales Order dùng SALE, **Goods Receipt dùng PURCHASE** — mới nối), **không còn fallback** về `product.price` (đã xóa cột) — thiếu giá sẽ báo lỗi rõ ràng chặn luôn |
| Customers | ✅ | Hồ sơ khách hàng, Nhóm khách hàng (đã chuyển sang **M:N**, quản lý tại trang Nhóm khách hàng), Kênh bán hàng |
| Employees | ✅ | **Tách hẳn bảng `employee` riêng khỏi `user`** (2 tab NVBH/NV, đủ field hồ sơ nhân sự + cờ "kiêm giao hàng" + tùy chọn gán tài khoản đăng nhập) |
| Route & MCP | ✅ | Khung tuyến (Route Master) + **2 timeline nhân sự độc lập** (NVBH/Quản lý qua `route_salesman_assignment`/`route_manager_assignment`, **thay thế hẳn** module "Giao tuyến vận hành" cũ) + outlet có thêm thứ tự ghé thăm + lịch ghé thăm theo thứ/tuần |

## Inventory (Kho)

| Nghiệp vụ | Đã làm | Ghi chú |
|---|---|---|
| Inventories (tồn kho hiện tại) | ✅ | |
| Goods Receipt (nhập kho, đã gộp Purchase Order) | ✅ | |
| Stock Counting (kiểm kê) | ✅ | |
| Stock Alerts (cảnh báo tồn thấp) | ✅ (backend) | Đã gỡ khỏi giao diện (chuông + menu) theo yêu cầu, backend/API/bảng DB vẫn giữ nguyên |
| Goods Issue (xuất kho) | ✅ | Màn hình thật riêng (không gộp vào Sales Order) — tạo phiếu → xác nhận → trừ tồn kho qua `StockService` |
| Inventory Transfer (điều chuyển kho) | ✅ | Tách 2 bước xác nhận thật giống DMS: "Chuyển hàng tồn kho" (kho nguồn xác nhận xuất, trừ tồn) → "Xác nhận di chuyển hàng tồn kho" (kho đích xác nhận nhận, cộng tồn). Trạng thái `DRAFT → IN_TRANSIT → CLOSED` |
| POSM Inventory | 🚫 Bỏ qua | Ngoài phạm vi — thuộc Trade Marketing, không phải nghiệp vụ tồn kho cốt lõi |

## Sales Order (Bán hàng)

✅ Đã gộp chuỗi Sales Request → Sale Order → Delivery Order thành 1 bảng `sales_order`, xác nhận đơn = xuất kho luôn. Tự động tra giá qua Price List khi chọn sản phẩm. Sidebar tái cấu trúc đủ 15 mục giống OMS thật. Đã thêm mới: **Returns** (trả hàng, cộng lại tồn kho), **Invoices** (xuất hóa đơn, chốt thuế), **Picking List/Delivery Note** (in phiếu), **Mass Process Delivery** (xác nhận hàng loạt), **Delivery Results**.

## Purchase Order (Mua hàng)

✅ Đã gộp Purchase Request + Goods Receipt PO vào Goods Receipt. Đã thêm mới: **Goods Return** (trả hàng NCC, trừ lại tồn kho, quyền riêng ADMIN+WAREHOUSE_MANAGER).

## Quản trị

✅ Users (kèm Chi nhánh/Chức vụ/Loại NVBH), Roles/Permissions. Đã thêm mới 6 mục: **Security Logs** (nhật ký đăng nhập), **Numbering Configs** (nơi duy nhất sinh số phiếu cho mọi loại chứng từ), **Login Device Management** (xem/thu hồi phiên đăng nhập), **Approval Process** (cấu hình tham khảo), **Settings**, **Email Config** (giả lập, không gửi thật).

## Hạ tầng chung

- RBAC 3 role: ADMIN, WAREHOUSE_MANAGER, SALES_STAFF — phân quyền theo từng nhóm API trong `SecurityConfig`.
- Hard-delete (xóa thật) thay cho soft-delete ở các danh mục chính (theo yêu cầu tạm thời).
- Sidebar tổ chức theo submenu bám sát cấu trúc module DMS: Vùng địa lý, Sales Organization, Company Setup, Sản phẩm, Bảng giá, Khách hàng, Route & MCP, Nhân viên, Tồn kho, Hệ thống.
- "Nhập hàng" đã chuyển từ mục riêng ngoài Sidebar vào trong nhánh "Tồn kho" (đứng ngay sau "Báo cáo tồn kho") — route `/goods-receipts` giữ nguyên.
- Đã xóa hẳn nút "Tạo yêu cầu mua hàng" (mock, không có API thật) khỏi trang Báo cáo tồn kho.

## Đợt yêu cầu lớn "Nhi đặt hàng" (Header/Branch/Kho/Product/PriceList/Employee/Route/Reports) — MỚI

Toàn bộ 7 nhóm trong file `tonghop.md` mục "Nhi đặt hàng lớn" — Migration V19, V20, V21. Đã chạy Flyway thật trên DB dev (không phải đoán), build backend + frontend sạch.

### Nhóm 1: Header & Layout
- Fix bug **mất nút Thêm/Sửa/Xóa lúc load đầu** (nghiêm trọng, ảnh hưởng 26 trang): nguyên nhân xác định qua code trace — `AppRoutes.jsx` import tĩnh mọi trang ngay từ đầu, mỗi trang khai báo `const canWrite = hasAnyRole(...)` ở **ngoài component** (module scope) nên chỉ tính 1 lần lúc bundle load (thường là trước khi đăng nhập), không tự tính lại sau khi đăng nhập xong (chỉ F5 mới đúng). Đã sửa cả 26 file: dời `canWrite` vào **trong** component, tính lại mỗi lần render.
- Header tách 2 hàng: hàng 1 = nút thu gọn Sidebar + **Branch Selector** (badge `{mã CN} - {tên CN}`, bấm mở popup tìm theo mã/tên/công ty) + Avatar/Đăng xuất; hàng 2 = Breadcrumb riêng.
- **Branch Context** toàn cục (`contexts/BranchContext.jsx`) — lưu chi nhánh đang chọn, làm nền cho Nhóm 2/6. Đặt `BranchProvider` bên trong `AppLayout` (không phải App.jsx) để tránh lặp lại đúng bug canWrite (nếu đặt bao cả trang Login, lần gọi `GET /branches` đầu sẽ 401 vì chưa có token và không tự thử lại).
- Sidebar: "Kho" dời từ "Company Setup" sang "Tồn kho".
- Nhà cung cấp: đổi nhãn "Kích hoạt" → "Hoạt động".

### Nhóm 2: Kho & Tồn kho theo Chi nhánh
- Tạo Chi nhánh mới → tự động sinh 3 Kho (MAIN/VAN/DAMAGE, mã `{mã CN}MWH01`/`VWH01`/`DWH01`).
- Trang "Kho" (`/warehouses`) và trang "Tồn kho" (đổi tên từ "Báo cáo tồn kho") đều tự lọc theo Branch Selector ở Header (đã bỏ bộ lọc Chi nhánh riêng ở trang Kho theo yêu cầu, đồng nhất UX). Trang Tồn kho: chỉ hiện SP thuộc chi nhánh đó × 3 kho của chi nhánh, luôn đủ 3 dòng/SP kể cả tồn = 0, cột "Kho" đổi thành "Loại kho".

### Nhóm 3: Product 3-tab + Nhóm sản phẩm (M:N)
- Product: bỏ `price`/ĐVT cũ, tách `purchase_uom/tax_group`, `sale_uom/tax_group`, `inventory_uom/tax_group` (dùng chung 1 `uom_group`).
- "Nhóm sản phẩm" (ProductCategory) cũ → đổi nhãn "Thuộc tính". Module **"Nhóm sản phẩm"** mới (M:N thật) tại `/product-groups`.

### Nhóm 4: Bảng giá Mua/Bán
- `price_list.type` hard-code PURCHASE/SALE. Goods Receipt giờ tự tra giá mua (giống Sales Order tra giá bán) — không tìm được giá sẽ báo lỗi, không cho lùi về `product.price` (đã xóa).
- Không cho xóa dòng giá của SP đang được phân bổ ở chi nhánh nào đó (chỉ sửa được).

### Nhóm 5: Employee tách bảng + Customer Group M:N + Route 2 timeline
- Bảng `employee` mới, độc lập với `user` (2 tab NVBH/NV tại `/employees`).
- Nhóm khách hàng chuyển M:N — quản lý tại trang Nhóm khách hàng (giống UI Nhóm sản phẩm).
- **Quyết định đã hỏi và được xác nhận**: 2 bảng mới `route_salesman_assignment`/`route_manager_assignment` **thay thế hẳn** module "Giao tuyến vận hành" (RouteSetting) cũ — không giữ song song. Dữ liệu cũ đã tự động migrate sang bảng mới trước khi xóa bảng cũ. Quản lý 2 timeline này ngay trong trang "Khung tuyến" (`/route-masters`, nút "Nhân sự").
- Validate: không chồng thời gian giữa 2 người cùng 1 timeline; dòng đang hoạt động bắt buộc khớp end_date với Route (nếu Route chưa kết thúc thì dòng hiện tại cũng không được có end_date, và ngược lại); khi đóng 1 dòng để đổi người, ngày kết thúc phải từ hôm nay trở đi.
- `route_master_outlet` thêm thứ tự ghé thăm + lịch ghé thăm theo thứ/tuần trong tháng; 1 khách hàng chỉ được thuộc 1 tuyến.
- Chi nhánh thêm Quản lý/NVBH mặc định (chỉ là gợi ý, không bắt buộc).

### Nhóm 6: Sales Order — Chi nhánh & Loại ghé thăm
- Chọn Khách hàng trong đơn hàng → tự tra chi nhánh + lịch ghé thăm của khách (suy ra từ tuyến đang gán) → cảnh báo nếu khác chi nhánh đang chọn ở Header (chặn Lưu), hiển thị tag "Đúng tuyến"/"Trái tuyến" theo ngày đặt hàng.

### Nhóm 7: Module Báo cáo (khung rỗng cho Nhi)
- Sidebar "Báo cáo": 4 trang trống (BC bán hàng/kho/mua hàng/danh mục) — chỉ tiêu đề + khung trống, không có API/dữ liệu, để Nhi gắn PowerBI vào sau.

## Chưa làm / ngoài phạm vi

Toàn bộ các module trong `tonghop.md` đã code xong (tính đến bản cập nhật này). Phần chủ động bỏ (không nằm trong phạm vi đồ án):

- POSM Inventory — thuộc Trade Marketing, chủ động bỏ.
- Batch Management, Promotions — chủ động bỏ theo bảng đối chiếu trong file DMS reference.
- Sales Order: Sales Request/Delivery Orders/Delivery Confirm/Document Generation/Printed Note (Express)/Document Printing/Van Sales Daily Payment/Upload VAT & PIT of Incentive — chỉ dựng khung Sidebar (PlaceholderPage) cho đủ hình thức 15 mục, không có logic thật (lý do chi tiết xem `tonghop.md`).
- Purchase Order: Auto RPO log/SKU Target Setup — chủ động bỏ (cần hạ tầng lập lịch riêng, "SKU Target Setup" trùng bản chất với Stock Alerts đã có).
- Quản trị: Numbering Configs chỉ áp dụng cho các module tự sinh số phiếu tự động hiện có, chưa mở rộng cho các module khác nếu phát sinh sau này. Approval Process/Email Config chỉ là cấu hình/giả lập, chưa thực sự chặn logic hay gửi email thật (đúng như quyết định đã chốt để giảm rủi ro).

## Cách test Goods Issue (Phiếu xuất kho) và Inventory Transfer (Điều chuyển kho)

**Goods Issue** (`/inventory/goods-issue`):
1. Bấm "+" tạo phiếu mới → chọn Kho xuất, Lý do xuất → thêm ít nhất 1 dòng sản phẩm (chọn sản phẩm đang có tồn kho + số lượng) → Lưu.
2. Phiếu hiện trạng thái "Nháp" → bấm nút dấu tích (✓) để Xác nhận.
3. Kiểm tra: trạng thái chuyển "Đã xuất", vào trang Tồn kho > Báo cáo tồn kho để thấy số lượng sản phẩm đó đã giảm đúng bằng số lượng vừa xuất.
4. Test chặn thiếu hàng: tạo phiếu xuất số lượng lớn hơn tồn kho hiện có → khi Xác nhận sẽ báo lỗi, không cho trừ âm.

**Inventory Transfer** (2 bước, 2 trang riêng):
1. Vào "Chuyển hàng tồn kho" (`/inventory/transfer`) → tạo phiếu mới, chọn Kho đi / Kho đến (khác nhau) + sản phẩm + số lượng → Lưu.
2. Bấm Xác nhận (✓) trên phiếu vừa tạo → trạng thái chuyển "Đang vận chuyển", tồn kho **nguồn** giảm ngay, kho đích **chưa** tăng (đúng như thật — hàng đang trên đường).
3. Vào "Xác nhận di chuyển hàng tồn kho" (`/inventory/transfer-confirmation`) → sẽ thấy phiếu vừa tạo ở trạng thái "Đang vận chuyển" → bấm "Xác nhận nhận hàng".
4. Kiểm tra: trạng thái chuyển "Đã nhận hàng", tồn kho **kho đích** tăng đúng số lượng, tổng tồn kho toàn công ty không đổi.

Đã test đủ 2 luồng trên qua API thật (không phải đoán) trước khi bàn giao — số liệu tồn kho và `stock_transaction` khớp chính xác ở mọi bước, kể cả trường hợp chặn xác nhận lại 1 phiếu đã đóng.

## Cách test đợt "Nhi đặt hàng lớn" (Nhóm 1-7)

**Trước khi test**: chạy lại backend 1 lần (`cd backend; .\mvnw.cmd spring-boot:run` với `OLTP_DB_PORT=3308` nếu chạy ngoài Docker) để Flyway tự áp V19→V20→V21 — đã tự kiểm tra migrate sạch, không cần thao tác tay gì thêm với DB.

**1. Bug mất nút Thêm/Sửa/Xóa (Nhóm 1)**: đăng nhập bằng tài khoản ADMIN/WAREHOUSE_MANAGER → vào bất kỳ trang danh mục nào (VD Chi nhánh, Sản phẩm) ngay sau khi đăng nhập (không F5) → nút "Thêm" và cột "Thao tác" phải hiện đầy đủ ngay từ lần render đầu tiên (trước đây phải F5 mới hiện).

**2. Branch Selector (Nhóm 1)**: nhìn góc trái Header — thấy badge xanh dạng "{mã CN} - {tên CN}". Bấm vào → popup mở ra, gõ tìm theo mã/tên chi nhánh/công ty → chọn 1 chi nhánh khác → badge đổi theo, đồng thời trang "Tồn kho" (nếu đang mở) sẽ tự lọc lại theo chi nhánh mới.

**3. Auto-tạo Kho + Tồn kho theo chi nhánh (Nhóm 2)**: vào Chi nhánh → Thêm chi nhánh mới, lưu → vào trang Kho (`/warehouses`), lọc theo chi nhánh vừa tạo → phải thấy đúng 3 kho (MAIN/VAN/DAMAGE) tự sinh. Vào trang "Tồn kho" (`/inventory/inventories`), chọn chi nhánh đó ở Branch Selector → nếu chưa gán sản phẩm nào cho chi nhánh (Item-Branch Assignment) thì bảng trống — vào trang Sản phẩm, dùng nút "Phân bổ theo chi nhánh" gán vài SP cho chi nhánh này → quay lại Tồn kho sẽ thấy mỗi SP đủ 3 dòng (3 loại kho), tồn = 0 nếu chưa nhập/xuất gì.

**4. Product 3-tab (Nhóm 3)**: vào Sản phẩm → Sửa 1 sản phẩm → thấy 3 tab Purchase/Sale/Inventory, mỗi tab chọn ĐVT + Nhóm thuế riêng (ĐVT lọc theo Nhóm quy đổi đã chọn phía trên) — không còn field "Giá" hay "Đơn vị tính (cũ)".

**5. Nhóm sản phẩm M:N (Nhóm 3)**: Sidebar > Danh mục > Sản phẩm > "Nhóm sản phẩm" (mục "Thuộc tính" là ProductCategory cũ, đã đổi tên) → Thêm 1 nhóm → bấm nút "Sản phẩm" trên dòng vừa tạo → thêm/gỡ sản phẩm vào nhóm.

**6. Bảng giá Mua/Bán (Nhóm 4)**: vào Bảng giá → Thêm mới, Loại chọn "Bảng giá mua" hoặc "Bảng giá bán" → thêm giá cho 1 sản phẩm. Vào Nhập hàng (Goods Receipt) → tạo phiếu mới → thêm dòng, chọn sản phẩm đã có giá mua → đơn giá tự điền theo bảng giá mua (không cần gõ tay). Nếu chọn sản phẩm chưa có giá mua nào → sẽ báo lỗi đỏ, phải tự nhập tay.

**7. Employee tách bảng (Nhóm 5)**: Sidebar > Danh mục > Nhân viên > "Nhân viên" → 2 tab NVBH/Quản lý, mỗi tab CRUD riêng với đủ field hồ sơ (SĐT, email, CMND, ngày sinh...). Tab NVBH có thêm checkbox "Kiêm giao hàng".

**8. Route 2 timeline (Nhóm 5) — quan trọng nhất, cần test kỹ**:
   - Vào Khung tuyến (`/route-masters`) → bấm "Nhân sự" trên 1 khung tuyến → thấy 2 tab "Nhân viên bán hàng"/"Quản lý", mỗi tab là 1 timeline độc lập.
   - Thêm 1 dòng phân bổ: chọn nhân viên + ngày hiệu lực → nếu khung tuyến **chưa có ngày kết thúc**, để trống "Ngày kết thúc" mới thêm được (điền vào sẽ báo lỗi); nếu khung tuyến **đã có ngày kết thúc**, bắt buộc phải điền ngày kết thúc (và không được vượt quá ngày kết thúc của khung tuyến).
   - Test đổi người: với dòng đang "Đang hoạt động", bấm "Đóng" → nhập ngày kết thúc (mặc định hôm nay) → chỉ chấp nhận ngày **từ hôm nay trở đi** (chọn ngày quá khứ sẽ báo lỗi) → sau khi đóng, thêm dòng mới cho người kế nhiệm với ngày hiệu lực sau ngày đóng — hệ thống chặn nếu 2 khoảng thời gian bị chồng lấn.
   - Vào tab "List Of Outlet" (nút "Khách hàng" trên khung tuyến) → thêm khách hàng vào tuyến kèm thứ tự ghé thăm + tick chọn thứ/tuần ghé thăm. Thử thêm cùng 1 khách hàng vào 1 khung tuyến khác → phải bị chặn ("1 khách hàng chỉ được thuộc 1 tuyến").

**9. Sales Order — Chi nhánh & Loại ghé thăm (Nhóm 6)**: mở đơn hàng mới, chọn 1 khách hàng đã được gán vào 1 tuyến (bước 8) → nếu chi nhánh của tuyến khách đó khác với Branch Selector đang chọn ở Header, sẽ hiện tag đỏ cảnh báo và bấm Lưu sẽ bị chặn — đổi Branch Selector về đúng chi nhánh của khách thì Lưu được. Đổi "Ngày đặt hàng" sang 1 ngày trùng lịch ghé thăm đã tick ở bước 8 → thấy tag xanh "Đúng tuyến"; đổi sang ngày không trùng → tag cam "Trái tuyến".

**10. Module Báo cáo (Nhóm 7)**: Sidebar > "Báo cáo" → 4 trang, mỗi trang chỉ có tiêu đề + khung trống (đúng như thiết kế, chưa có dữ liệu — dành cho Nhi gắn PowerBI).

**11. Kiểm tra hồi quy** (đảm bảo không phá vỡ tính năng cũ): Sales Order tạo/xác nhận đơn bình thường (dùng bảng giá bán) vẫn chạy đúng như trước; trang Khách hàng vẫn Thêm/Sửa được (không còn field Nhóm khách hàng, đã chuyển sang M:N); trang Chi nhánh Thêm/Sửa vẫn hoạt động bình thường kèm 2 field mới Quản lý/NVBH mặc định (không bắt buộc).

## Cách test đợt "Sales Order Returns/Invoices" + "Purchase Order Goods Return" + "Quản trị 6 mục"

**Trước khi test**: chạy lại backend 1 lần để Flyway tự áp V22→V31 (đã tự test migrate sạch, không cần thao tác tay với DB).

**1. Sales Order — Returns**: Sidebar > Sales Order > "Returns" → Thêm phiếu trả hàng, chọn khách hàng + kho nhận trả + ít nhất 1 dòng sản phẩm → Lưu → bấm nút dấu tích để Duyệt → vào trang Tồn kho kiểm tra số lượng sản phẩm đã **tăng** đúng bằng số lượng trả.

**2. Sales Order — Invoices**: mở 1 đơn hàng đã **CONFIRMED** (đã xuất kho) trên trang Sales Order → thấy nút hình tờ giấy (Xuất hóa đơn) ở cột Thao tác (chỉ hiện khi đơn CONFIRMED và chưa có hóa đơn) → bấm, xác nhận → vào Sidebar > Sales Order > "Invoices" xem lại, kiểm tra tiền thuế = tiền hàng × % thuế của sản phẩm (sản phẩm có Nhóm thuế 10% thì thuế phải đúng 10%). Thử bấm "Xuất hóa đơn" lần 2 cho cùng đơn đó → phải báo lỗi (không cho xuất trùng).

**3. Sales Order — Mass Process Delivery**: trang Sales Order, tick chọn nhiều đơn đang "Chờ xác nhận" (checkbox đầu dòng — đơn đã xong/đã hủy không tick được) → nút "Xác nhận hàng loạt (N)" hiện ra phía trên bảng → bấm → xác nhận → các đơn đủ tồn kho sẽ chuyển "Đã xuất kho", đơn nào thiếu tồn kho sẽ báo lỗi riêng (xem popup) mà không chặn các đơn còn lại.

**4. Sales Order — Picking List & Delivery Results**: "Picking List/Delivery Note Printing" → chọn 1 đơn CONFIRMED, bấm "In phiếu" → xem trước phiếu giao hàng, bấm "In" sẽ mở hộp thoại in của trình duyệt (chỉ có nội dung phiếu, không có Sidebar/Header). "Delivery Results" → chỉ hiển thị danh sách đơn đã CONFIRMED kèm ngày xác nhận.

**5. Purchase Order — Goods Return**: Sidebar > Purchase Order > "Trả hàng NCC" → Thêm phiếu, chọn NCC + kho xuất trả + sản phẩm → Lưu → Duyệt → vào Tồn kho kiểm tra số lượng đã **giảm** đúng bằng số lượng trả.

**6. Quản trị — Security Logs**: đăng xuất rồi đăng nhập lại (cả trường hợp đúng và sai mật khẩu) → vào Sidebar > Hệ thống > "Nhật ký đăng nhập" → phải thấy đủ các lần vừa thử, đúng cột Thành công/Thất bại, không có cột mật khẩu.

**7. Quản trị — Numbering Configs**: vào "Cấu hình đánh số chứng từ" → xem danh sách 8 loại chứng từ với số hiện tại + số tiếp theo dự kiến → sửa thử 1 tiền tố (VD đổi "SO" thành "DH") → Lưu → tạo 1 đơn hàng mới → số phiếu phải theo tiền tố mới, không trùng với các phiếu cũ.

**8. Quản trị — Login Device Management (quan trọng nhất, ảnh hưởng đăng nhập)**: vào "Quản lý thiết bị đăng nhập" → thấy danh sách phiên đang đăng nhập (thiết bị/IP/thời gian) → bấm "Đăng xuất" trên phiên hiện tại của chính bạn → **ngay lập tức các thao tác tiếp theo trong app sẽ báo lỗi hết hạn phiên** (đây là hành vi đúng — đã bị thu hồi) → đăng nhập lại bình thường → mọi chức năng khác hoạt động lại như cũ (không bị khóa vĩnh viễn).

**9. Quản trị — Approval Process/Settings/Email Config**: 3 trang CRUD đơn giản, thêm/sửa/xóa 1 dòng thử để xác nhận hoạt động. Riêng Email Config: vào tab "Gửi thử", điền người nhận rồi bấm "Gửi thử" → chỉ xuất hiện 1 dòng trong bảng "Nhật ký email" bên dưới (không có email thật nào được gửi đi, đúng như thiết kế).

**10. Kiểm tra hồi quy tổng thể** (bắt buộc sau khi sửa `JwtAuthFilter` — điểm rủi ro cao nhất session này): sau khi test xong mục 8, đăng nhập lại và thử qua 1 lượt các trang chính đã làm từ trước (Chi nhánh, Sản phẩm, Kho, Sales Order, Goods Receipt...) để chắc chắn không trang nào bị chặn nhầm.

**Lỗi thật đã tìm và sửa trong lúc test** (không chỉ dựa vào code sạch): API đăng nhập từng bị lỗi 500 "Transaction silently rolled back" sau khi thêm ghi log — nguyên nhân do transaction đang ở chế độ chỉ-đọc, đã sửa; và một lỗi hiếm khi đăng nhập liên tiếp trong cùng 1 giây (do JWT trùng token) — đã sửa bằng migration bổ sung. Cả hai đã test lại xác nhận hết lỗi.

## 🔍 Khóa Kho xuất ở Đơn giao hàng + quét lỗi "Kho chưa lọc theo Chi nhánh" toàn hệ thống + rà soát menu + check dữ liệu (2026-10-02)

**1. Đơn giao hàng — khóa cứng "Kho xuất"**: trước đây dropdown "Kho xuất" trong Modal tạo/sửa Đơn giao hàng hiện cả 4 kho (2 chi nhánh), cho chọn sai khác kho của Đơn hàng bán gốc. Đổi thành `disabled`, tự điền từ `warehouseId` của Đơn hàng bán đã chọn (tạo mới) hoặc từ `record.warehouse` (sửa đơn có sẵn) — không cho đổi tay nữa.

**2. Bug "hiện ID số thay vì tên"** ở form Sửa Đơn giao hàng (ô "Đơn hàng bán" hiện `51` thay vì `SO0010 - Bạch Hóa Xanh`): danh sách option của Select này cố tình loại các đơn đã có Đơn giao hàng (để Tạo mới không chọn trùng), nhưng khi Sửa chính đơn đó thì nó cũng bị loại theo, Select không tra được label. Sửa bằng cách luôn thêm riêng option của đơn đang sửa vào danh sách.

**3. Quét toàn bộ dropdown "Kho xuất/Kho nhập" chưa lọc theo Chi nhánh** (cùng dạng bug đã sửa trước đó ở Đơn hàng bán/Yêu cầu bán hàng) — phát hiện thêm ở **5 trang**: Phiếu nhập hàng, Trả hàng bán, Trả hàng NCC, Phiếu xuất kho, Kiểm kê. Đã lọc theo Chi nhánh đang chọn ở Header cho cả 5 trang + sửa luôn Đơn hàng bán (trước đó mới lọc lúc tạo, chưa xử lý khi Sửa đơn có kho khác chi nhánh đang chọn). Mỗi trang đều giữ riêng kho của bản ghi đang sửa (dù khác chi nhánh đang chọn) để không lặp lại bug mục 2. **Cố ý không đổi** Điều chuyển kho (Transfer — vốn là tính năng chuyển liên chi nhánh có chủ đích) và Cảnh báo tồn kho (StockAlerts — cấu hình ngưỡng toàn hệ thống, không gắn 1 chứng từ/chi nhánh).

**4. Sửa lỗ hổng "quên giữ chỗ ở Kho Van"** trong công thức "Đã đặt hàng": khi 1 đơn nguồn từ Kho Main đã có Đơn giao hàng CLOSED (hàng đã chuyển vật lý sang Kho Van, chờ xuất hóa đơn), cột "Đã đặt hàng" tại Kho Van vẫn hiện 0 — vì công thức chỉ tra theo `warehouse` gốc ghi trên đơn (vẫn là Main), không tự nhận ra hàng đã nằm ở Van. Hậu quả: Kho Van tưởng nhầm số đó là hàng rảnh, có thể bị bán tiếp cho đơn khác (van sale trực tiếp), đến lúc xuất hóa đơn cho đơn gốc mới phát hiện thiếu hàng (vẫn được `StockService.decrease` chặn không cho âm kho, chỉ là phát hiện trễ). Sửa cả backend (`SalesOrderRepository.sumCommittedBase`) và frontend (`Inventories/index.jsx`) — công thức giờ cộng thêm trường hợp "đã giao (DO CLOSED) nhưng đang nằm ở đúng kho Van đó, chưa xuất hóa đơn". **Đã test bằng dữ liệu thật**: SO0004 + SO0010 (CP002) trước sửa Đã đặt hàng tại Van = 0, sau sửa = đúng 84 (60+24); tại Main vẫn đúng 0.

**5. Dọn menu Sidebar**:
- Xóa mục **"Xử lý giao hàng hàng loạt"** — không có trang/route riêng, Link trỏ thẳng về `/sales-orders` (trùng mục "Đơn hàng bán" ngay bên trên), chỉ là mục trang trí theo menu DMS tham khảo.
- Chuyển mục **"Nhập hàng"** từ nhóm "Tồn kho" sang nhóm "Mua hàng" (đúng bản chất nghiệp vụ — là bước nhận hàng từ NCC, song song với "Đơn giao hàng" bên Bán hàng) — đồng bộ cả breadcrumb và parent-key mapping.
- Xóa mục **"Yêu cầu trả hàng"** — trang Placeholder của nó tự ghi rõ "(đã gộp vào Trả hàng)", tức đã lỗi thời từ trước, xóa cả menu lẫn route.
- **Câu hỏi còn để ngỏ, chưa quyết định**: mục "Nhà cung cấp" hiện đang nằm chung nhóm "Company Setup" với "Công ty"/"Chi nhánh" (cấu hình nội bộ), trong khi về bản chất nó là đối tác bên ngoài giống "Khách hàng" (đang có nhóm riêng) — đã hỏi người dùng có muốn tách ra không, **chưa có câu trả lời**, giữ nguyên như cũ.

**6. Rà soát toàn hệ thống theo yêu cầu "check hết bug, check dữ liệu"**:
- Đối chiếu toàn bộ menu ↔ route ↔ breadcrumb map — khớp 100%, không mục nào dẫn tới trang chết, không route nào mồ côi ngoài menu.
- Chạy 24 kiểm tra trực tiếp trên DB (tồn kho âm, FK thiếu, trùng mã, đơn thiếu chi tiết, hóa đơn thiếu DO CLOSED, sản phẩm thiếu nhóm quy đổi, bảng giá thiếu dòng giá, trùng dòng giá, v.v.) — **tất cả sạch (0 lỗi)**, chỉ có 1 dòng "khác thường nhưng bình thường": SO0002 đã CONFIRMED nhưng chưa có Đơn giao hàng (chỉ là đơn demo cũ chưa ai xử lý tiếp, không phải lỗi).
- Lúc đầu tưởng phát hiện bảng giá `BG-DAILY-C1` thiếu giá 11/11 sản phẩm — kiểm lại thì đó là **lỗi trong chính câu SQL kiểm tra** (sai độ ưu tiên AND/OR), không phải lỗi dữ liệu thật; bảng giá đó thực tế đủ giá cho cả 11 sản phẩm. Đã tự phát hiện và đính chính lại với người dùng trước khi kết luận.

**7. Lưu ý vận hành phát hiện trong lúc restart backend để load code mới**: nếu mở PowerShell mới gõ thẳng `.\mvnw.cmd spring-boot:run` mà **không set** `$env:OLTP_DB_PORT='3308'` trước, Spring sẽ tự nối nhầm cổng mặc định 3306 (có thể trúng 1 MySQL khác trên máy) và báo lỗi gây hiểu nhầm "Access denied for user 'erp_user'@'localhost'" (nghe như sai mật khẩu nhưng thực ra là sai cổng/sai server). Luôn khởi động qua `scripts\dev-start.ps1` (lệnh "chạy web") để script tự set đúng biến này, hoặc set tay `$env:OLTP_DB_PORT='3308'` trước khi gọi `mvnw spring-boot:run -Dspring-boot.run.profiles=dev` nếu chạy thủ công. Background process của backend cũng tự bị dừng sau 30 phút nếu không chỉ định timeout dài hơn khi chạy nền.

## 🚀 Xác nhận Đơn hàng bán tự tạo Đơn giao hàng + Lọc dữ liệu theo Chi nhánh toàn hệ thống (2026-10-04 → 2026-10-07)

**1. Xác nhận Đơn hàng bán tự động tạo luôn Đơn giao hàng (DRAFT)**: trước đây sau khi duyệt đơn (SO), phải qua riêng trang Đơn giao hàng bấm "+" chọn lại đúng đơn mới tạo được lệnh giao. Giờ `SalesOrderService.confirm()` sau khi duyệt đơn gọi luôn `DeliveryOrderService.create()` trong cùng 1 transaction, copy nguyên số lượng/ĐVT từ đơn — Đơn giao hàng hiện sẵn ngay, trạng thái DRAFT (chưa trừ kho). Áp dụng đồng nhất cho cả nút Xác nhận đơn lẻ lẫn "Xác nhận hàng loạt" (cùng gọi chung API `/confirm`). Icon nút Xác nhận đổi từ dấu tick sang xe tải (TruckOutlined). Đã test qua API: tạo SO → xác nhận → Đơn giao hàng tự động xuất hiện (DRAFT, đúng kho/số lượng/ĐVT), tồn kho không đổi.

**2. Sự cố dữ liệu từ nhánh Nhi (`feature/data-ai`) — đã rollback, không phải lỗi hệ thống của mình**: Nhi push 1 bản dump data (`database-dump/erp_qlkho_oltp_data.sql`) lên git để đồng bộ. Lúc nhập thử vào DB local, phát hiện bảng `user` trong dump chỉ còn 2 tài khoản (id 1, 8) nhưng hàng nghìn dòng ở `sales_order`/`delivery_order`/`goods_receipt`/`stock_take` lại tham chiếu tới user id 2-7 (không tồn tại) → sập hàng loạt trang (lỗi 500 ở `GET /sales-orders` và nhiều API khác). Đã backup DB trước khi nhập (`mysqldump` đầy đủ) nên rollback lại được ngay, không mất dữ liệu gì. Cần báo Nhi export lại dump đầy đủ bảng `user`.

**3. Lọc dữ liệu theo Chi nhánh toàn hệ thống (V39 + nhiều trang)** — yêu cầu: "tạo branch mới tự sinh 3 kho" đã có sẵn từ trước (test lại xác nhận đúng), nhưng phát hiện ra **phần lớn hệ thống chưa thực sự lọc theo Chi nhánh đang chọn ở Header** ngoài Kho/Tồn kho. Đã mở rộng thêm:
   - **Migration `V39__customer_branch.sql`**: thêm cột `branch_id` bắt buộc (NOT NULL) vào bảng `customer` — 1 Khách hàng thuộc đúng 1 Chi nhánh. Backfill dữ liệu thật: khách có `province_id` trùng tỉnh của 1 Chi nhánh thì tự gán vào chi nhánh đó, còn lại (không có tỉnh hoặc không khớp) gán mặc định về `CN-BD`.
   - **Khách hàng**: thêm cột/field "Chi nhánh" (bắt buộc), lọc bảng danh sách + dropdown Khách hàng (trong SO/SR) theo Chi nhánh đang chọn ở Header.
   - **Khung tuyến (Route Master)**: lọc theo Chi nhánh (cột `branch_id` đã có sẵn từ trước, chỉ thêm filter).
   - **Dropdown Sản phẩm** trong SO/SR: tái sử dụng API có sẵn `GET /api/branches/{id}/products` (Item-Branch Assignment) để chỉ hiện sản phẩm đã được "Phân bổ theo chi nhánh" đó — **lưu ý quan trọng**: chi nhánh nào chưa phân bổ sản phẩm nào thì dropdown này sẽ trống, không tạo đơn được cho tới khi vào trang Sản phẩm gán sản phẩm cho chi nhánh đó.
   - **7 trang chứng từ** lọc theo Chi nhánh (client-side, không đổi API): Đơn hàng bán, Đơn giao hàng, Hóa đơn, Trả hàng bán, Phiếu nhập hàng, Phiếu xuất kho đều lọc theo `warehouse.branch.id`; riêng **Yêu cầu bán hàng (SR)** lọc theo `customer.branch.id` vì SR chưa gắn kho (chưa chốt lúc ghi tạm).
   - Mọi chỗ filter Select đều giữ lại rõ ràng option của bản ghi đang sửa (customer/product) dù khác chi nhánh đang chọn, theo đúng pattern đã rút ra từ các lần sửa warehouse trước đó — tránh lặp lại bug "mất label hiện ID số".

**Dữ liệu thật sau backfill**: 3 khách hàng demo cũ (WinMart/BHX/Co.opmart, không có tỉnh) → `CN-BD`; khách hàng "abc" (tỉnh id=1) → chi nhánh `HCM` (người dùng tự tạo tay lúc test tính năng auto-sinh-kho).

**Đã test qua API**: GET /customers trả về đúng field `branch`; POST thiếu `branchId` bị chặn đúng thông báo lỗi; migration V39 chạy sạch; `GET /branches/{id}/products` xác nhận đúng CN-BD có 11 SP, CN_HN có 4 SP, HCM có 0 SP (đúng cảnh báo đã nêu trước khi code). Build backend + frontend đều sạch.

## 🚐 App Van-Sale (di động) — Backend Phase 1: Ứng hàng/Trả hàng + Hóa đơn thẳng (V51, 2026-10-17)

**Bối cảnh**: xem thêm mục "App Van-Sales (mobile, riêng)" phía trên — bạn của người dùng góp ý qua chat: đơn Van-Sale khác đơn Pre-order, KHÔNG có Đơn giao hàng ở giữa ("tiền trao cháo múc"), bán xong xuất hóa đơn luôn; "Kho NV" chỉ là chia nhỏ TRONG Kho Van theo từng nhân viên (tổng các Kho NV = đúng tồn Kho Van chi nhánh).

**Đã xây** (mới backend để app gọi API, app di động thật chưa code):
- Migration `V51__van_sale_employee_stock.sql`: bảng `employee_stock` (sổ phụ theo nhân viên, nằm TRONG Kho Van, không phải kho riêng), `van_sale_advance`/`van_sale_advance_item` (Ứng hàng Main→Van + cộng Kho NV), `van_sale_return`/`van_sale_return_item` (Trả hàng Van→Main + trừ Kho NV) — cả 2 phiếu theo mẫu 1 bước Nháp→Đã duyệt như Phiếu xuất kho (không có bước trung gian như Điều chuyển kho, vì chỉ có 1 NVBH liên quan).
- `InvoiceService.createVanSale()`: xuất hóa đơn THẲNG từ 1 Đơn hàng bán (phải đã CONFIRMED, loại STANDARD, kho = Kho Van chi nhánh, có gán NVBH) — không qua Đơn giao hàng, trừ thẳng Kho Van + trừ Kho NV của đúng NVBH trong cùng 1 giao dịch. Chặn vượt số lượng đặt (cộng dồn các hóa đơn Van-Sale khác đã xuất cho cùng đơn).
- `GET /api/employee-stocks/by-employee/{id}`: xem "Tồn NV" (chỉ xem, không sửa tay).

**Bug phát hiện khi test + đã sửa**: `InvoiceService.cancel()` (viết từ V49, chỉ biết hoàn kho qua `deliveryOrder.getVanWarehouse()`) không hoàn được kho cho hóa đơn Van-Sale vì hóa đơn này không có Đơn giao hàng (đúng thiết kế). Hậu quả nếu không sửa: hủy hóa đơn Van-Sale sẽ "mất" hàng — Kho Van và Kho NV không được cộng trả lại dù hóa đơn đã bị hủy. Đã thêm nhánh riêng: nếu hóa đơn không gắn Đơn giao hàng VÀ đơn hàng gốc chưa từng có Đơn giao hàng nào (`DeliveryOrderRepository.existsBySalesOrderId` mới) thì hoàn thẳng vào `order.getWarehouse()` (Kho Van) + cộng lại Kho NV của đúng NVBH.

**Đã test qua API** (Chi nhánh Bình Dương, NVBH "Nguyễn Văn Test"): Ứng hàng 100 gói CP002 → Main −100 / Van +100 / Kho NV +100; Trả hàng 40 → đúng ngược lại; chặn trả vượt tồn Kho NV (báo rõ đang có bao nhiêu, cần trả bao nhiêu); tạo Đơn hàng STANDARD tại Kho Van + gán NVBH → xuất hóa đơn Van-Sale 20 rồi 10 (đúng hết 30 đã đặt) → chặn xuất thêm (vượt/hết); chặn hóa đơn Van-Sale khi đơn chưa duyệt, sai loại đơn (Pre-order), sai kho (không phải Kho Van); hủy cả 2 hóa đơn Van-Sale → Kho Van + Kho NV được cộng trả đúng (xác nhận bug trên đã sửa đúng). Đã dọn sạch toàn bộ dữ liệu test, tồn kho/Kho NV/numbering_config về lại đúng mốc ban đầu.

**Còn lại cho app di động thật**: chưa viết dòng code nào ở `mobile/` (dự kiến React Native/Expo, build `.apk`) — phần Pre-order của app sẽ tái dùng nguyên API `/sales-orders` hiện có, không cần code backend mới.

## ✅ Rà soát toàn hệ thống sau đợt lọc theo Chi nhánh (2026-10-07)

Theo yêu cầu "kiểm lại toàn bộ xem có lỗi không" — chạy đủ 3 lớp kiểm tra, không chỉ dựa vào build sạch:

**1. 22 kiểm tra toàn vẹn dữ liệu trực tiếp trên DB** (tồn kho âm, Khách hàng thiếu/mồ côi `branch_id`, Kho thiếu chi nhánh/thiếu kho MAIN-VAN, Khung tuyến thiếu `branch_id`, Item-Branch Assignment mồ côi, trùng mã, trùng dòng giá, SO thiếu chi tiết, DO thiếu `van_warehouse_id`, Hóa đơn thiếu DO CLOSED, đối chiếu số dòng Đơn giao hàng tự động tạo khớp đúng số dòng Đơn hàng bán gốc...) — **21/22 sạch**. 1 dòng cảnh báo ("SO CONFIRMED nhưng chưa có DO") hóa ra là đơn "abca" do chính người dùng tự tạo+duyệt tay lúc 16:39 — **trước** thời điểm backend nạp xong code tính năng tự động tạo Đơn giao hàng (16:53), nên thuộc diện lịch sử bình thường, không phải lỗi, giống hệt trường hợp SO0002 trước đó.

**2. Quét trực tiếp 32 API chính** (Khách hàng, Chi nhánh, Kho, Sản phẩm, Bảng giá, Đơn hàng bán, Yêu cầu bán hàng, Đơn giao hàng, Hóa đơn, Trả hàng, Nhập/Xuất kho, Khung tuyến, Nhân viên, Tồn kho, Kiểm kê, Nhóm KH/SP, Danh mục...) — phát hiện 2 lỗi 500 ở `/units` và `/vendors`, nhưng kiểm lại thì đây là **lỗi trong chính danh sách endpoint tôi tự gõ** (API thật là `/uoms` và `/suppliers`, không phải `/units`/`/vendors`) — gọi đúng đường dẫn thì cả 2 đều trả về OK bình thường. **Không có lỗi 500 thật nào.**

**3. Build backend (Maven) + frontend (Vite)**: cả 2 đều sạch, không cảnh báo/lỗi.

**Kết luận: hệ thống hiện đang sạch**, không phát hiện lỗi thật nào sau toàn bộ các thay đổi của đợt "Xác nhận tự tạo Đơn giao hàng" + "Lọc theo Chi nhánh" hôm nay.

## 🔀 Gộp trang "Xác nhận giao hàng" vào trang "Đơn giao hàng" (2026-10-08)

Trước đây 2 trang riêng (mô phỏng đúng pattern DMS thật: người lập lệnh giao và người xác nhận xuất kho là 2 vai khác nhau) — theo yêu cầu người dùng, gộp lại thành 1 trang duy nhất cho gọn:

- Trang **"Đơn giao hàng"** giờ có thêm nút **Xác nhận giao hàng** (dấu tick) ngay trong cột Thao tác — chỉ hiện khi đơn còn "Chờ giao", tái sử dụng nguyên API `/delivery-orders/{id}/confirm` đã có sẵn (không đổi gì backend).
- Thêm nút xem lịch sử **"Người xác nhận giao hàng"** (icon người, mở Modal liệt kê toàn bộ đơn + ai đã xác nhận) vào thanh công cụ — chuyển nguyên từ trang cũ sang.
- **Xóa hẳn** trang/route/menu "Xác nhận giao hàng" (`/sales/delivery-confirm`) — menu Bán hàng còn 11 mục thay vì 12.

Build frontend sạch, compile-check qua dev server OK. Không có thay đổi backend/database nào trong đợt này.

## 🧭 4 cải tiến Khung tuyến + khóa Chi nhánh Khách hàng + dọn & dựng dữ liệu mẫu 2 khu vực (2026-10-08 → 2026-10-09)

**A. 4 cải tiến Khung tuyến (migration V40)**:
1. **Lọc Khách hàng theo Vùng bán hàng**: dropdown "Khách hàng" khi thêm vào tuyến chỉ hiện khách có địa chỉ khớp đúng Vùng bán hàng của tuyến (khớp đến cấp Vùng bán hàng ĐÃ khai báo — set tới Tỉnh thì khớp cả tỉnh, set thêm Huyện thì khớp đúng huyện). Dùng field FK `regionRef/provinceRef/districtRef/wardRef` của SellingZone so với `region/province/district/ward` của Customer.
2. **Lịch ghé thăm đổi từ "tuần 1-4 trong tháng" (4 cột boolean) sang "tuần cụ thể trong năm"** (cột mới `visit_weeks`, chuỗi số tuần 1-53 cách nhau dấu phẩy, tự reset mỗi năm vì không lưu năm). Sửa đồng bộ: `RouteMasterOutlet` entity/DTO, `CustomerRouteInfoDto`, công thức "Đúng tuyến/Trái tuyến" ở Đơn hàng bán (đổi sang tính ISO week number chuẩn thay vì `Math.ceil(ngày/7)`). Form đổi 4 checkbox thành 1 ô chọn nhiều (multi-select) tuần 1→53.
3. **Thêm nút Sửa lịch ghé thăm** cho khách hàng đã có trong tuyến (API `PUT /route-masters/{id}/outlets/{outletId}` mới) — đổi Thứ tự/Thứ/Tuần mà không cần gỡ rồi thêm lại, không cho đổi khách hàng lúc sửa.
4. **Sửa lỗi canh chỉnh nút "Thêm" ở tab Nhân sự bị lệch** — do dòng ghi chú dưới ô "Ngày kết thúc" làm ô đó cao hơn trong layout inline, đã chuyển ghi chú ra ngoài hàng.

**B. Khóa cứng "Chi nhánh" ở form Khách hàng** (giống Kho xuất/Chi nhánh quản lý Kho/Chi nhánh Khung tuyến trước đó) — không cho chọn tay sang chi nhánh khác, luôn đúng chi nhánh đang chọn ở Header (tạo mới) hoặc đúng chi nhánh hiện tại của khách (sửa).

**C. Dọn dữ liệu Vùng bán hàng + Chi nhánh rác, dựng lại 2 Vùng chuẩn**:
- Xóa Route rác "123" + Vùng bán hàng rác "ádas" (id=2).
- Sửa Vùng id=1 thành **"Vùng Miền Bắc"** (Chi nhánh Hà Nội, gán cấp Tỉnh = Hà Nội).
- Tạo mới **"Vùng Miền Nam"** (Chi nhánh Bình Dương, gán cấp Vùng = Miền Nam — bao TP.HCM + Bình Dương + Đồng Nai, vì 1 Vùng bán hàng chỉ gán được 1 cấp địa chỉ nên không tách riêng được 2 tỉnh).
- Chuyển **RT-001** ("Tuyến siêu thị Bình Dương") sang Vùng Miền Nam, giữ nguyên không xóa.
- Gán lại địa chỉ cho 2 khách hàng cũ **WinMart** (→ Bình Dương) và **Co.opmart** (→ TP.HCM, khớp đúng địa chỉ chữ cũ "Quận 3, TP.HCM") để khớp Vùng Miền Nam.
- **Xóa 3 chi nhánh rác** (HCM, MN-miennam, sada-ádsada, do người dùng tự tạo lúc test trước đó) cùng 9 kho tự sinh + 2 khách hàng test ("abc", "213") + 1 đơn hàng test ("abca", đơn CONFIRMED từ trước lúc tính năng tự tạo Đơn giao hàng chưa deploy).
- Sau dọn: hệ thống chỉ còn đúng 2 chi nhánh sạch (CN-BD, CN_HN).

**D. Dựng đầy đủ dữ liệu mẫu cho khu vực Hà Nội** (trước đó chỉ có Kho/Bảng giá/4 SP phân bổ/2 khách hàng, CHƯA có Khung tuyến):
- Tạo **Khung tuyến "RT-HN01"** (Tuyến nội thành Hà Nội), gán đúng Vùng Miền Bắc + Chi nhánh Hà Nội.
- Gán KH-HN01 (Thứ Hai, tuần 1-4) và KH-HN02 (Thứ Năm, tuần 1-4) vào tuyến.
- **Test trực tiếp toàn bộ chuỗi bán hàng thật tại Hà Nội**: SO0013 (KH-HN01, 2 Hộp CP001) → Xác nhận (tự tạo DO0008) → Xác nhận giao hàng (Kho Chính HN 10.000→9.976, Kho Van HN 0→24) → Xuất hóa đơn HD0004 (88.000đ gồm thuế, Kho Van về lại 0) — **chạy đúng 100%, 0 lỗi**.
- Tạo thêm **KH-HN03** (chưa gán tuyến nào) để minh họa dropdown "Khách hàng" trong tuyến load được khách mới (trước đó dropdown hiện "No data" vì cả 2 khách Hà Nội đã gán hết rồi — **không phải lỗi**, chỉ là hết khách khả dụng).
- Chạy lại 22 kiểm tra toàn vẹn dữ liệu cho toàn hệ thống sau tất cả thay đổi trên — **sạch 0 lỗi**.

**Lưu ý vận hành phát hiện lúc "chạy web" hôm 2026-10-08/09**: Docker Desktop đôi lúc khởi động rất chậm hoặc tự crash-rồi-tự-phục-hồi (quan sát thấy `com.docker.backend` chết rồi `wslrelay` tự khởi động lại sau ~3-6 phút) — không phải mất dữ liệu (container/volume vẫn giữ nguyên, đã xác minh dữ liệu còn đủ sau khi Docker lên lại). Nếu `docker ps` báo lỗi "failed to connect to the docker API", cứ đợi thêm (tới ~5-6 phút) thay vì nghi ngờ mất dữ liệu ngay — PowerShell script `dev-start.ps1` tự có bug nhỏ (lỗi `NativeCommandError` làm thoát sớm khi Docker còn đang khởi động) nên nhiều lúc phải tự chạy tay `docker compose up -d` + `mvnw spring-boot:run` + `npm run dev` thay vì chạy thẳng script.

## 💰 Chuyển hiệu lực giá từ Bảng giá xuống từng dòng giá sản phẩm (2026-10-09)

**Vấn đề phát hiện**: `PriceList` (bảng giá) có 2 trường "Ngày hiệu lực"/"Ngày hết hiệu lực" nhưng kiểm tra code thì `PriceListService.lookupPrice` **chưa bao giờ đọc 2 trường này** — chỉ mang tính trang trí, không có tác dụng lọc giá thật. Yêu cầu: hiệu lực phải nằm ở **từng dòng giá sản phẩm** (PriceListItem, tức SP + ĐVT) để 1 sản phẩm có thể có nhiều mức giá theo từng giai đoạn khác nhau (lịch sử giá), và `lookupPrice` phải thực sự lọc theo ngày chứng từ.

**Đã làm (V41)**:
- Thêm `start_date` (NOT NULL, backfill từ `price_list.start_date` hoặc `2026-01-01` nếu trống) + `end_date` vào `price_list_item`; bỏ ràng buộc UNIQUE (price_list_id, product_id, uom_id) — giờ 1 SP+ĐVT được phép có nhiều dòng giá miễn không chồng lặp hiệu lực. Bỏ 2 cột start_date/end_date khỏi `price_list`.
- *Lưu ý kỹ thuật*: migration suýt lỗi vì MySQL không cho xóa index đang làm chỗ dựa cho khóa ngoại (`FK price_list_id`) — phải tạo index thay thế trước khi xóa UNIQUE cũ.
- `addItem()`: chặn thêm dòng giá nếu khoảng hiệu lực chồng lặp với dòng giá khác cùng SP+ĐVT (tái dùng đúng pattern `validateNoOverlap` của Khung tuyến).
- `lookupPrice()`/`pickPrice()`: thêm tham số `date`, lọc dòng giá theo hiệu lực tại ngày đó trước khi chọn ĐVT — không tìm được dòng hợp lệ thì báo lỗi rõ ràng (không có giá fallback).
- 3 nơi gọi tra giá (Đơn hàng bán, Yêu cầu bán hàng, Phiếu nhập hàng) đều truyền thêm `date` = ngày chứng từ đang lập (docDate).
- Trang Bảng giá: bỏ 2 trường Ngày hiệu lực/hết hiệu lực ở form Bảng giá (header), thêm 2 trường đó vào form "Thêm giá sản phẩm" (dòng giá).

**Đã test qua API (sạch, dữ liệu demo cũ không bị ảnh hưởng)**: tạo 2 dòng giá nối tiếp cho 1 SP+ĐVT mới (100.000đ hiệu lực 01/01→30/06, 120.000đ từ 01/07 không giới hạn) → thêm dòng thứ 3 chồng lặp (01/03) bị từ chối đúng như kỳ vọng → tra giá ngày 02/2026 ra 100.000, ngày 08/2026 ra 120.000, ngày trước 01/01/2026 báo lỗi "không tìm thấy giá hợp lệ" → dòng giá cũ có sẵn (backfill start_date=2026-01-01, end_date=NULL) vẫn tra đúng giá cũ bình thường. Sau test đã xóa sạch 2 dòng giá test, bảng giá BG-DAILY-C1 về lại đúng 11 dòng ban đầu.

## ✏️ Thêm nút Sửa dòng giá sản phẩm (2026-10-09)

Trang Bảng giá, mục "Giá sản phẩm": thêm nút Sửa (bên cạnh nút Xóa cũ) cho mỗi dòng giá — sửa Giá/Ngày hiệu lực/Ngày hết hiệu lực, **không đổi được** Sản phẩm/ĐVT (đổi 2 trường đó coi như là dòng khác, phải xóa/thêm lại). Lý do cần: sản phẩm đã phân bổ chi nhánh thì không xóa được dòng giá (chỉ sửa) — trước đây chưa có cách sửa nên bị kẹt.
- Backend: `PriceListService.updateItem()` + `PUT /api/price-lists/{id}/items/{itemId}` — validate chồng lặp hiệu lực giống `addItem()`, trừ chính dòng đang sửa ra khỏi danh sách so sánh.
- Đã test qua API: sửa giá trong đúng khoảng hiệu lực cũ → thành công, tra giá xác nhận đổi đúng; sửa ngày để chồng lặp dòng khác → bị chặn; ngày hết hiệu lực trước ngày hiệu lực → bị chặn.

## 🚐 Loại đơn: Pre-order lên đầu + khóa Van-Sales; Kho xuất tự suy từ Khách hàng (2026-10-09)

**Loại đơn** (Đơn hàng bán): đổi thứ tự dropdown — Pre-order lên đầu (loại chính dùng trên web). **Van-Sales** (STANDARD, đặt-giao ngay) bị **disable** trên web, không tạo mới được nữa — loại này sẽ làm qua **App Van-Sales riêng** (mobile, CHƯA làm, xem mục "Việc đang treo" dưới nếu cần theo dõi tiếp). Đơn Van-Sales cũ vẫn xem/sửa bình thường, chỉ không chọn lại được khi tạo mới. Backend KHÔNG đổi — vẫn nhận `orderType=STANDARD` qua API như cũ (để dành cho App Van-Sales gọi tới sau này qua cùng API). Mặc định khi tạo đơn mới đổi từ STANDARD sang PRE_ORDER.

**Kho xuất**: bỏ hẳn việc chọn tay — tự suy từ Khách hàng: khách thuộc chi nhánh nào thì tự gán Kho **Main** của đúng chi nhánh đó (field hiện ở dạng khóa, chỉ hiện để biết đơn xuất từ kho nào). Đổi thứ tự field: Khách hàng lên trước Kho xuất. Chỉ áp dụng khi người dùng tự đổi Khách hàng (onChange) — mở lại đơn cũ để sửa vẫn giữ đúng kho đã lưu của đơn đó, không bị ghi đè. Khách hàng thuộc chi nhánh chưa có kho Main → báo lỗi, chặn lưu. Bỏ luôn đoạn code cũ "xóa kho đã chọn khi đổi sang Pre-order nếu không phải Main" (dư, vì giờ luôn là Main).

Đã test qua API: tạo đơn Pre-order cho khách Hà Nội (chi nhánh CN_HN) → đơn tự nhận đúng kho `KHO-CHINH-HN` (Main của CN_HN) như kỳ vọng. Lưu ý: backend hiện KHÔNG tự validate warehouse phải cùng chi nhánh với khách hàng (chỉ web khóa field) — nếu có ai gọi API trực tiếp với warehouseId sai chi nhánh thì vẫn tạo được, đây là rủi ro nhỏ đã biết, chưa xử lý ở backend.

Xác nhận lại 2 phần không cần sửa (đã đúng sẵn từ trước): dropdown Khách hàng ở "+Thêm đơn hàng bán" đã lọc đúng theo Chi nhánh đang chọn ở Header; tính "Đúng tuyến/Sai tuyến" theo tuần đã kiểm tra đúng cả ngày trong tuần + tuần ISO trong năm.

## 🧹 Xóa 5 trang Placeholder + Thêm "NVBH + Tuyến" vào Đơn hàng bán + Phiếu nhập kho mới (2026-10-09)

**A. Xóa 5 trang Placeholder rỗng khỏi Sidebar** (dọn tiếp các mục chỉ dựng khung chưa có logic thật, xem mục "Chưa làm / ngoài phạm vi"): Phiếu ghi có, Phiếu soạn hàng/In phiếu giao hàng, Kết quả giao hàng, Khai thuế TNCN hoa hồng (nhóm Bán hàng), Nhật ký tự động đặt hàng/Thiết lập chỉ tiêu SP (nhóm Mua hàng). Xóa luôn 3 file trang không còn dùng.

**B. "NVBH" + "Tuyến" trên Đơn hàng bán** — lưu lại Tuyến + NVBH đang phụ trách tuyến của khách hàng **tại đúng Ngày đặt hàng** (phục vụ báo cáo doanh số/hoa hồng sau này). Tự suy hoàn toàn, khóa cứng không cho chọn tay:
- V42: thêm `sales_order.route_master_id` + `salesman_id` (FK `employee`), cho phép NULL (khách hàng chưa gán tuyến, hoặc tuyến đang trống NVBH tại thời điểm đó thì không chặn tạo đơn).
- `GET /customers/{id}/route-info` thêm tham số `date` → trả thêm Tuyến + NVBH đang hiệu lực tại ngày đó (NVBH tra theo timeline `RouteSalesmanAssignment`, khác Tuyến là cố định theo khách hàng).
- Frontend: gọi lại API này cả khi đổi Khách hàng **và** khi đổi Ngày đặt hàng (vì NVBH phụ thuộc ngày). Mở lại đơn cũ để sửa thì giữ đúng Tuyến/NVBH đã lưu của đơn đó, không tự tính lại.
- Đã test qua API: thêm phân bổ NVBH cho tuyến RT-HN01 → route-info tra đúng; tạo đơn lưu đúng quan hệ; đổi ngày về trước khi NVBH có hiệu lực → NVBH trả null nhưng Tuyến giữ nguyên (đúng thiết kế, vì Tuyến cố định còn NVBH theo thời gian).

**C. "Phiếu nhập kho" mới (độc lập, KHÔNG qua Nhà cung cấp)** — đối xứng với "Phiếu xuất kho" đã có, dùng cho nhập kho không qua mua hàng (điều chỉnh tăng sau kiểm kê, phát hiện thừa, nhập nội bộ). Khác "Nhập hàng" (GoodsReceipt) hiện tại ở chỗ **có ĐVT** (Gói/Hộp/Thùng, quy đổi qua `UomConversionService`) + Đơn giá trên từng dòng — nhiều hơn "Nhập hàng" cũ (bên đó chưa có ĐVT).
- V43: bảng `stock_receipt` + `stock_receipt_item`, mã phiếu tự sinh prefix `NK` (vì `PN` đã dùng cho Nhập hàng).
- Trang mới trong menu Tồn kho, cạnh Phiếu xuất kho — Xác nhận sẽ cộng tồn kho, không sửa/xóa được khi đã đóng (CLOSED).
- Đã test qua API: tạo phiếu 2 Thùng CP001 → quy đổi đúng 288 Gói (hệ số 12×12×2) → DRAFT chưa đổi tồn → Xác nhận cộng đúng +288 vào tồn thực tế → sửa/xóa phiếu CLOSED bị chặn đúng.

## 🔎 Thêm ô tìm kiếm trong Bảng giá + Khóa Kho xuất trả = Kho hư cho Trả hàng NCC (2026-10-09)

**A. Bảng giá**: thêm tìm kiếm (showSearch) cho ô "Đơn vị" ở form "+Thêm giá sản phẩm" (ô "Chọn sản phẩm" đã có sẵn từ trước). Thêm 1 ô tìm riêng phía trên danh sách dòng giá trong Modal "Giá sản phẩm" để lọc theo mã/tên sản phẩm (lọc ở Frontend, không gọi lại API).

**B. Trả hàng NCC**: "Kho xuất trả" không còn cho chọn tay - tự động là **Kho hư (DAMAGE)** của chi nhánh đang chọn ở Header (hàng trả NCC thường là hàng lỗi/hư, không phải hàng tốt ở Main/Van). Không tìm được Kho hư thì báo lỗi, chặn tạo phiếu. Phát hiện thêm lỗ hổng khi đọc code: danh sách Trả hàng NCC trước đó **chưa lọc theo chi nhánh** (khác mọi trang chứng từ khác) - đã sửa cho đồng bộ.

**Dữ liệu phát hiện thiếu**: cả 2 chi nhánh hiện có (CN-BD, CN_HN) đều **chưa có Kho hư (DAMAGE)** - có lẽ được tạo trước khi logic tự sinh 3 kho/chi nhánh có Damage. Đã tạo bù qua API đúng mẫu mã `{mã CN}DWH01` (CN-BDDWH01, CN_HNDWH01) giống Chi nhánh mới tự sinh.

Đã test qua API: tạo phiếu trả hàng → tự nhận đúng Kho hư vừa tạo; xác nhận bị chặn đúng vì kho hư mới tạo chưa có tồn (guard có sẵn, không cần sửa thêm).

## 📦 Dữ liệu mua hàng cho Hà Nội + Test chuỗi Điều chuyển kho → Trả hàng NCC qua Kho hư (2026-10-10)

**A. Bổ sung dữ liệu mua hàng cho khu vực Hà Nội** (trước đó khu vực này có đủ bên Bán hàng nhưng thiếu hẳn bên Mua hàng): tạo Nhà cung cấp mới **NCC-HANOI** ("Công ty TNHH Phân phối Thực phẩm Miền Bắc"), 2 phiếu Nhập hàng vào Kho Chính Hà Nội: **PN0006** (đã xác nhận, 50 Gói CP001 + 30 Gói CP002) và **PN0007** (còn nháp, để test trạng thái "Nháp"). Đã test tồn kho cộng đúng: CP001 9976→10026, CP002 10000→10030, phiếu nháp không ảnh hưởng tồn. (Lưu ý: Nhà cung cấp là dữ liệu dùng chung toàn hệ thống, không ràng buộc theo chi nhánh trong thiết kế DB - chỉ đặt tên gợi ý vùng miền cho dễ hiểu.)

**B. Test đầy đủ chuỗi "Kho xuất trả = Kho hư" cho Trả hàng NCC** (tính năng đã làm trước đó, lần này test thật với dữ liệu thật chứ không chỉ test API suông): vì Kho hư 2 chi nhánh ban đầu trống (0 tồn) nên phải tạo chuỗi dữ liệu thật để xác nhận Duyệt phiếu thành công: Điều chuyển kho 10 Gói CP001 từ Kho Main → Kho hư (CN-BDDWH01, phiếu **DC0002**) → Trả hàng NCC 5 Gói từ đúng Kho hư đó (phiếu **PRT0004**, tự động khóa đúng kho, Duyệt thành công). Số liệu khớp đúng từng bước: Main 9976→9966, Kho hư 0→10→5. **Giữ lại chuỗi này làm dữ liệu demo minh họa, không xóa.**

## 🧰 Hoàn thiện Đơn giao hàng + dựng đơn hàng demo trải 10/10 → 30/10/2026 (2026-10-10)

**A. Trang Đơn giao hàng — làm giống hệt layout Đơn hàng bán**: bảng "Số lượng giao" thêm Đơn giá/Thành tiền/Thuế (ước tính) + dòng tổng kết đầy đủ (Tổng số lượng/Tiền hàng/Thuế ước tính/Tổng cộng ước tính) — chỉ hiển thị tham khảo (lấy từ Đơn hàng bán gốc), không lưu thêm cột DB. Form "+Tạo đơn giao hàng" thêm các trường tham khảo Loại đơn/Ngày đặt hàng/Ngày giao hàng/Khách hàng/Tuyến/NV bán hàng (đều khóa, lấy từ đơn gốc) — đã phân tích và quyết định **không** cho sửa các trường này vì chúng gắn chặt 1-1 với đúng 1 Đơn hàng bán, sửa ở đây sẽ gây lệch dữ liệu. Modal mở rộng 720→1000, xếp 3 cột/hàng cho đỡ cuộn.

**B. Hoàn thiện lịch ghé thăm + NVBH còn thiếu, dựng đơn demo trải dài 10/10-30/10/2026**: phát hiện WinMart/Co.opmart (RT-001) chưa từng có lịch ghé thăm (toàn bộ thứ + tuần đều trống) và tuyến RT-HN01 chưa có NVBH - bổ sung: WinMart → Thứ Ba, Co.opmart → Thứ Năm (tuần ISO 40-43, tháng 10/2026); KH-HN01/KH-HN02 mở rộng thêm tuần 40-43 (giữ nguyên tuần 1-4 cũ); gán NVBH "Nguyễn Văn Test" cho RT-HN01. Tạo 6 đơn hàng bán demo (SO0021-SO0026) trải từ 10/10 đến 30/10/2026, cố ý mix cả "Đúng tuyến" và "Trái tuyến", cả 2 chi nhánh - đã verify bằng cách tính lại y hệt công thức `computeVisitType` ở Frontend, khớp đúng 100% cả 6 đơn. Xác nhận Kho xuất/Tuyến/NVBH tự suy đúng cho tất cả.

## 🔍 Rà soát toàn hệ thống: lọc theo Chi nhánh còn thiếu ở 5 chỗ (2026-10-10)

Người dùng phát hiện bug trực tiếp trên web: đang xem Chi nhánh Hà Nội nhưng dropdown "Đơn hàng bán" ở "+Tạo đơn giao hàng" vẫn hiện đơn của Bình Dương (SO0002). Từ đó rà soát lại **toàn bộ** các trang có dùng `useBranch` (14 trang) + 2 trang Điều chuyển kho (vốn không dùng `useBranch`), tìm thấy tổng cộng **5 chỗ** thiếu lọc đúng Chi nhánh:

1. **Đơn giao hàng** - dropdown "Đơn hàng bán" trong "+Tạo đơn giao hàng" (đã sửa, xem mục trước).
2. **Trả hàng NCC** - dropdown "Phiếu nhập gốc" (`goodsReceiptOptions`) chưa lọc Chi nhánh.
3. **Kiểm kê kho** - danh sách chính (`filteredCounts`) chưa lọc Chi nhánh (riêng ô chọn Kho thì đã lọc sẵn từ trước, chỉ sót bảng danh sách).
4. **Chuyển hàng tồn kho** (bước 1, kho nguồn xác nhận xuất) - trang này **chưa từng dùng `useBranch`** - danh sách phiếu hiện hết, không lọc gì. Quyết định thiết kế: "Kho đi"/"Kho đến" vẫn giữ KHÔNG lọc (đúng bản chất là chuyển *giữa* 2 chi nhánh, cần thấy hết để chọn), nhưng **danh sách phiếu** thì lọc theo đúng **Kho đi** thuộc chi nhánh đang xem (vì đây là màn hình của kho nguồn).
5. **Xác nhận di chuyển hàng tồn kho** (bước 2, kho đích xác nhận nhận) - tương tự, lọc danh sách theo **Kho đến** (màn hình của kho đích).

Đã build sạch, kiểm tra lại dữ liệu qua API xác nhận đủ trường `warehouse.branch`/`fromWarehouse.branch`/`toWarehouse.branch` để bộ lọc hoạt động đúng. Các trang còn lại đã rà soát đều lọc đúng từ trước (Đơn hàng bán, Yêu cầu bán hàng, Trả hàng, Hóa đơn, Nhập hàng, Phiếu xuất/nhập kho, Khách hàng, Kho, Khung tuyến).

## ↩️ Hóa đơn: nút "Trả hàng" tạo nhanh Phiếu trả hàng (2026-10-10)

Thêm nút **Trả hàng** (icon, đầu tiên trong cột Thao tác) ở trang Hóa đơn. Bấm vào → popup nhập Lý do trả hàng → OK → tạo 1 Phiếu trả hàng (Nháp) copy nguyên dòng sản phẩm từ hóa đơn, **Kho luôn là Kho Main** của chi nhánh (không phải kho Van), NVBH lấy từ NVBH của Đơn hàng bán gốc. Không tự Duyệt — vẫn phải qua trang "Trả hàng" để Duyệt (cộng thật vào tồn kho), giữ đúng quy trình Nháp→Đã duyệt sẵn có. Tái dùng nguyên API `POST /sales-returns`, không sửa backend.

**Giới hạn đã biết**: nếu đơn hàng gốc của hóa đơn chưa có NVBH (đơn cũ, tạo trước V42) thì nút này báo lỗi và chặn — phải dùng "+Thêm phiếu trả hàng" thủ công thay thế (NVBH là trường bắt buộc ở Phiếu trả hàng).

Đã test qua API (mô phỏng đúng payload nút sẽ gửi): đẩy SO0022 qua hết chuỗi Xác nhận giao hàng → Xuất hóa đơn (HD0006) → tạo Phiếu trả hàng → Duyệt → tồn kho Main tăng đúng 24 Gói (2 Hộp × hệ số 12). Đã xóa phiếu trả hàng test, **giữ lại chuỗi SO0022→DO0011→HD0006** làm ví dụ demo hoàn chỉnh thêm. Đã xác nhận chặn đúng khi đơn gốc chưa có NVBH (HD0001).

## 🚫 Thêm nút "Hủy" cho Trả hàng / Đơn giao hàng / Hóa đơn + liên kết Hóa đơn gốc ở Trả hàng (2026-10-10)

**1. Trả hàng**: nút "Xóa" đổi thành **"Hủy"** (soft-cancel, giữ lại bản ghi) — dùng được cả khi còn Nháp và khi đã Duyệt (CLOSED): nếu đã Duyệt thì trừ lại đúng số đã cộng vào Kho chính trước khi chuyển CANCELLED; nếu còn Nháp thì không đụng gì đến kho. Nút ✓ Duyệt (ngoài danh sách) và nút Lưu (trong modal sửa) giữ nguyên như cũ, không đổi. Thêm trường **"Hóa đơn gốc"** (tùy chọn) khi tạo/sửa phiếu trả hàng — chọn 1 hóa đơn sẽ tự gợi ý Kho/NVBH/sản phẩm theo hóa đơn đó (không khóa cứng, vẫn sửa được).

**2. Đơn giao hàng**: thêm nút **"Hủy"** — mở lại Đơn hàng bán gốc về "Chờ xác nhận" (PENDING); nếu đơn giao đã Xác nhận (CLOSED, đã chuyển kho Main→Van) thì hoàn kho Van→Main trước khi chuyển CANCELLED. **Bị chặn** nếu đơn hàng đó đã có Hóa đơn còn hiệu lực (chưa bị Hủy) — phải Hủy Hóa đơn trước.

**3. Hóa đơn**: trước đây hoàn toàn không có trạng thái (không sửa/xóa được). Thêm cột `status` (migration **V44**, mặc định `ACTIVE`) + nút **"Hủy"** — hoàn lại kho Van (đúng số đã trừ lúc xuất hóa đơn), mở lại Đơn giao hàng về "Chờ giao" (DRAFT, gỡ `confirmedBy`/`vanWarehouse`). **Bị chặn** nếu khách đã tạo phiếu Trả hàng còn hiệu lực dựa trên hóa đơn này — phải Hủy phiếu Trả hàng trước. Hóa đơn cũng tự hiện tag **"Trả hàng"** (tím, chỉ tính ở frontend, không phải trạng thái lưu DB) khi có phiếu Trả hàng đã Duyệt (CLOSED) còn hiệu lực gắn với đúng đơn hàng gốc của hóa đơn đó — hủy phiếu trả thì tự quay lại "Đã duyệt".

**Lỗi phát hiện khi test trực tiếp (đã sửa ngay, migration V45)**: cột `invoice.sales_order_id` có khóa **UNIQUE** thật trong DB — nên sau khi Hủy 1 hóa đơn, không bao giờ xuất được hóa đơn **mới** cho đúng đơn hàng đó nữa (dù Đơn giao hàng đã mở lại để giao lại được), mâu thuẫn với đúng mục đích của tính năng Hủy. V45: bỏ UNIQUE đó (vẫn giữ index thường để FK hoạt động), đổi điều kiện kiểm tra "đơn hàng đã xuất hóa đơn chưa" từ `existsBySalesOrderId` sang `existsBySalesOrderIdAndStatusNot(id, "CANCELLED")` (bỏ qua các hóa đơn đã Hủy). Entity `Invoice.salesOrder` đổi từ `@OneToOne` sang `@ManyToOne` (1 đơn hàng giờ có thể có nhiều hóa đơn theo thời gian, nhưng chỉ tối đa 1 đang ACTIVE cùng lúc).

**Đã test trực tiếp đầy đủ (API thật, sau khi restart backend áp dụng V44+V45)**:
- Hủy hóa đơn HD0006 (chuỗi demo SO0022→DO0011) → kho Van hoàn đúng +24, Đơn giao hàng DO0011 mở lại về DRAFT.
- Tạo/Duyệt/Hủy 1 phiếu Trả hàng test (RT0005) → kho Main cộng đúng +12 khi Duyệt, trừ đúng lại −12 khi Hủy (về đúng số gốc) — đã xóa phiếu test sau khi xác nhận.
- Hủy Đơn giao hàng: thử Hủy DO0012 (có Hóa đơn HD0008 còn hiệu lực) → bị chặn đúng (409, không đụng gì đến dữ liệu); thử Hủy DO0011 thật (không còn hóa đơn chặn) → kho Main +24 / Van −24 đúng, Đơn hàng bán mở lại PENDING — sau đó khôi phục lại đúng trạng thái gốc (CLOSED/CONFIRMED) bằng tay vì API không có đường "un-cancel" cho Đơn giao hàng.
- Sau khi sửa V45: xuất hóa đơn **mới** (HD0010) cho đúng SO0022 vừa bị hủy hóa đơn trước đó → thành công, kho Van trừ đúng −24. **Giữ lại chuỗi SO0022→DO0011→HD0010 làm demo cho tính năng Hủy** (HD0006 cũ vẫn còn trong lịch sử ở trạng thái CANCELLED).

## 🔁 Lỗi song song y hệt V45 nhưng ở Đơn giao hàng, phát hiện khi tự tạo dữ liệu test chạy full chiều đi/về (V46, 2026-10-10)

Sau khi sửa V45 (Hóa đơn), người dùng yêu cầu tự tạo dữ liệu mới và tự test đủ **chiều đi** (SO→DO→Hóa đơn→Trả hàng) và **chiều về** (Hủy Trả hàng→Hủy Hóa đơn→Hủy Đơn giao hàng) để chắc toàn luồng chạy đúng cả 2 chiều. Tạo mới hẳn 1 đơn demo (SO0027, CP001 x3 Hộp) đi hết chuỗi — mọi bước số liệu kho đều khớp đúng (Main/Van cộng/trừ đúng từng bước, kể cả tag "Trả hàng" tự hiện/tự tắt ở Hóa đơn).

Khi test tiếp "làm lại từ đầu sau khi đã hủy" (xác nhận lại Đơn hàng bán để tạo Đơn giao hàng mới) thì lộ ra lỗi **giống hệt lỗi V45 nhưng ở `delivery_order`**: `SalesOrderService.confirm()` tự động gọi tạo Đơn giao hàng ngay khi duyệt đơn — nhưng `DeliveryOrderService.create()` kiểm tra "đơn đã có Đơn giao hàng chưa" bằng `existsBySalesOrderId` (không loại trừ bản ghi đã **Hủy**) + cột `delivery_order.sales_order_id` cũng có UNIQUE thật trong DB — nên sau khi Hủy 1 Đơn giao hàng, **không bao giờ xác nhận lại được Đơn hàng bán đó nữa** (bị chặn ngay từ bước đầu tiên, còn nặng hơn lỗi Hóa đơn vì chặn sớm hơn).

**V46**: áp đúng pattern đã dùng ở V45 — bỏ UNIQUE trên `delivery_order.sales_order_id` (giữ index thường cho FK), đổi `existsBySalesOrderId` → `existsBySalesOrderIdAndStatusNot(id, "CANCELLED")`, `DeliveryOrder.salesOrder` đổi `@OneToOne` → `@ManyToOne`. Hai chỗ `InvoiceService` tra `DeliveryOrder` theo `salesOrderId` cũng phải đổi sang bản `...AndStatusNot` tương ứng, nếu không sẽ lỗi "non-unique result" khi 1 đơn hàng có nhiều dòng Đơn giao hàng (1 đã Hủy + 1 đang hoạt động).

**Đã test lại đầy đủ cả 2 chiều trên chính SO0027** (sau khi sửa V46): Hủy Trả hàng → Hủy Hóa đơn → Hủy Đơn giao hàng (mở lại SO0027 về "Chờ xác nhận") → xác nhận lại SO0027 → **tự tạo đúng 1 Đơn giao hàng MỚI** (DO0018, còn DO0017 cũ vẫn giữ nguyên trạng thái Đã hủy trong lịch sử) → xác nhận giao → xuất hóa đơn mới (HD0012) — số liệu kho khớp đúng từng bước suốt cả 2 chiều. Đã xóa sạch toàn bộ dữ liệu test (SO0027, DO0017/DO0018, HD0011/HD0012, RT0006 + các dòng sổ kho liên quan), kho đã về đúng số gốc trước khi test (Main 9894, Van 10004).

**Tiện phát hiện thêm lỗi nhỏ không liên quan**: trang Trả hàng thiếu import icon `DeleteOutlined` (dùng trong bảng chi tiết dòng hàng ở modal Sửa) — gây crash khi bấm nút Sửa. Đã rà soát lại toàn bộ 61 file frontend, xác nhận đây là lỗi duy nhất loại này trong toàn hệ thống.

## 🐛 Lỗi thật: Xác nhận lại Đơn giao hàng sau khi Hủy Hóa đơn làm kho bị trừ/cộng trùng 2 lần + thêm nút Xem (2026-10-10)

Người dùng tự test trên UI (chi nhánh Bình Dương, đơn SO0026): Xuất hóa đơn → Hủy hóa đơn (Đơn giao hàng về "Chờ giao") → Xác nhận lại Đơn giao hàng đó để hiện lại nút "Xuất hóa đơn" — hỏi "nếu làm vậy nó có bị lỗi +/- kho không chính xác không". Kiểm tra kỹ phát hiện **đúng là có lỗi thật**: `InvoiceService.cancel()` xóa luôn `vanWarehouse` của Đơn giao hàng khi mở lại DRAFT, nên `DeliveryOrderService.confirm()` (vốn luôn chuyển kho Main→Van mỗi khi DRAFT→CLOSED, không phân biệt lần đầu hay xác nhận lại) chạy **lại từ đầu** dù hàng chưa từng thật sự quay về Main — tồn kho Main bị trừ dư, Van bị cộng dư đúng 1 lần (xác minh qua số liệu thật: Main dư −24, Van dư +24 trên đơn SO0026/DO0021/HD0013).

**Sửa**: `InvoiceService.cancel()` không còn xóa `vanWarehouse` (hàng vẫn đang thật sự nằm ở Van, chỉ là chưa xuất hóa đơn) → `DeliveryOrderService.confirm()` đổi điều kiện: chỉ chuyển kho thật khi `vanWarehouse` đang **null** (lần xác nhận đầu tiên); nếu đã có sẵn thì chỉ đổi trạng thái về CLOSED, không chuyển kho lần 2. `DeliveryOrderService.cancel()` cũng đổi điều kiện hoàn kho từ `status==CLOSED` sang `vanWarehouse != null` (tín hiệu đúng hơn, phòng trường hợp Hủy ngay lúc DO đang DRAFT nhưng vanWarehouse vẫn còn do vừa Hủy Hóa đơn trước đó).

Đã chỉnh lại đúng số liệu kho Bình Dương bị lệch do lỗi này trước khi sửa (Main 9846→9870, Van 10052→10028) và test lại đúng kịch bản gây lỗi (Xuất hóa đơn → Hủy → Xác nhận lại → kho giữ nguyên không đổi → Xuất hóa đơn lại lần nữa → OK).

**Tiện thể thêm nút Xem (👁️, chỉ đọc, dùng được mọi trạng thái)** ở trang Trả hàng và Đơn giao hàng — trước đây nút Sửa bị khóa khi không còn Nháp/Chờ giao nên không có cách nào xem lại nội dung chứng từ đã Duyệt/Đã hủy.

## 🐛 Nút "Xuất hóa đơn" bị ẩn vĩnh viễn sau khi Hủy hóa đơn cũ (2026-10-10)

Sau khi sửa lỗi chuyển kho trùng (mục trên), người dùng tiếp tục tự test trên UI: đi hết 1 vòng Xuất hóa đơn → Hủy → Xác nhận lại Đơn giao hàng cho SO0026, rồi hỏi "nút xuất hóa đơn đâu" — vào đúng trang Đơn hàng bán nhưng **không thấy nút** dù đơn đã đủ điều kiện (đã giao xong, không còn hóa đơn hiệu lực). Kiểm tra lộ ra lỗi thật ở **3 chỗ cùng 1 gốc**: biến `invoicedOrderIds`/điều kiện `not exists (Invoice...)` được xây dựng từ **toàn bộ hóa đơn kể cả đã Hủy**, nên hễ 1 đơn hàng từng có hóa đơn bị Hủy thì bị coi là "đã có hóa đơn" **vĩnh viễn**, không bao giờ cho xuất lại được nữa (dù V45/V46 đã cho phép ở tầng backend) — lỗi mới phát sinh từ chính tính năng Hủy hóa đơn, các trang sau chưa được cập nhật theo:

1. `SalesOrder/index.jsx` — nút "Xuất hóa đơn" không hiện lại được.
2. `Inventories/index.jsx` (trang Tồn kho, cột "Đã đặt hàng") — đơn có hóa đơn đã Hủy bị loại oan khỏi tính "đang giữ chỗ", có thể làm tròn sai "Sẵn sàng bán" cao hơn thực tế.
3. `SalesOrderRepository.sumCommittedBase` (**backend**, dùng để CHẶN đặt vượt tồn khi tạo/duyệt đơn) — lỗi nặng nhất vì ảnh hưởng thẳng vào validation, không chỉ hiển thị.

**Sửa cả 3 chỗ**: đổi điều kiện từ "có hóa đơn nào đó" sang "có hóa đơn **còn hiệu lực** (status != CANCELLED)". Đã test lại: SO0026 sau khi Hủy hóa đơn và xác nhận lại Đơn giao hàng, nút Xuất hóa đơn hiện lại đúng.

## 🧑‍🔧 Kiểm kê kho: thêm trường "Nhân viên kiểm kê" (V47, 2026-10-10)

Thêm trường **Nhân viên kiểm kê** (tùy chọn) vào form Thêm/Sửa đợt kiểm kê, load danh sách từ trang Nhân viên (`/employees`, không giới hạn NVBH hay NV quản lý). Migration V47 thêm cột `stock_take.employee_id` (nullable, FK) — khác với `created_by` sẵn có (tài khoản đăng nhập tạo chứng từ), đây là người **thật sự thực hiện kiểm đếm**, có thể khác tài khoản. Thêm cột "Nhân viên" vào bảng danh sách. Đã test tạo qua API có gán nhân viên thành công, đã xóa dữ liệu test.

## 🆕 Module mới: Yêu cầu mua hàng (Purchase Request), đứng trước Nhập hàng (V48, 2026-10-13)

Theo ảnh tham chiếu DMSpro (Phiếu Yêu Cầu Mua Hàng) người dùng gửi, dựng module thật điền vào đúng chỗ "Yêu cầu mua hàng" trước giờ là khung trống trong nhóm Mua hàng — dùng đúng pattern đã có của **Yêu cầu bán hàng** bên Sales: `OPEN` (đang sửa) → bấm **"Gửi duyệt"** → `PENDING_APPROVAL` (khóa sửa) → bấm **"Tạo phiếu nhập hàng"** → `CLOSED`, tự sinh 1 **Phiếu nhập hàng (Nháp)** thật ở đúng trang Nhập hàng sẵn có (`purchase_request.goods_receipt_id` truy vết lại được). Không đụng tồn kho ở bước này — chỉ khi Phiếu nhập hàng đó được Xác nhận (riêng, như quy trình sẵn có) mới thật sự cộng kho.

**3 quyết định thu gọn so với ảnh tham chiếu** (đã thống nhất qua phân tích trước khi code): (1) bỏ 4 trường không có nghiệp vụ tương ứng trong phạm vi đồ án (ERP Sales Organization, Mã IO number, Công nợ hiện tại, Kho hàng đề xuất lấy hàng — trùng ý "Kho nhà phân phối"); (2) **Chi nhánh** và **Người yêu cầu** hiển thị read-only (tự lấy từ Chi nhánh đang chọn ở Header / tài khoản đăng nhập), không cho chọn tay; (3) không có ĐVT quy đổi — số lượng là đơn vị cơ sở, giống hệt Nhập hàng hiện tại (Nhập hàng vốn cũng không có ĐVT), để không lệch khi chuyển sang Phiếu nhập hàng thật.

**Chiết khấu + VAT** (khái niệm hoàn toàn mới, trước đây không có ở module Mua hàng nào): chốt tại thời điểm Lưu (giống cách Hóa đơn chốt thuế) — % Chiết khấu/dòng → Tiền chiết khấu → Giá sau chiết khấu → VAT (theo `product.purchaseTaxGroup`) → Tổng tiền. Khi "Tạo phiếu nhập hàng", đơn giá được **"nén"** gộp chiết khấu vào (Giá sau CK ÷ Số lượng) vì `GoodsReceiptDetail` không có cột chiết khấu/thuế riêng.

**Đã test qua API (chuỗi đầy đủ)**: tạo YCM0001 (10 Gói CP001, giá 40.000, chiết khấu 5%) → đúng 380.000 → Gửi duyệt (PENDING_APPROVAL) → Tạo phiếu nhập hàng → sinh **PN0008** (Nháp, đơn giá 38.000 = 380.000/10 đúng) → YCM0001 chuyển CLOSED, chặn sửa đúng. Build frontend production sạch (`npm run build`, 1 cảnh báo chunk-size không liên quan). Đã xóa dữ liệu test.

## 🔀 Đổi quan hệ SO→DO→Invoice từ 1-1 sang 1-nhiều: giao nhiều đợt, xuất hóa đơn từng phần (V49, 2026-10-13)

Bạn của người dùng (review code) góp ý: "1 đơn bán hàng có thể tách ra làm nhiều đơn giao hàng, 1 đơn giao hàng cũng có thể tách ra làm nhiều invoice". Đây là **đảo ngược trực tiếp** quyết định "1-1, không giao nhiều đợt" đã chốt trước đó (xem mục cũ ở trên) — người dùng xác nhận muốn đổi theo hướng này. Trước khi làm đã **push code lên git làm điểm an toàn** (`b784ce4`) để có thể quay lại nếu lỗi.

**Thiết kế mới:**
- `SalesOrderService.confirm()`: bỏ hẳn việc tự động tạo Đơn giao hàng — giờ là hành động riêng, chủ động, người dùng tự bấm "+" bao nhiêu lần tùy ý (mỗi lần giao 1 phần, tự tính "còn lại chưa giao").
- `DeliveryOrderService.create()/update()`: bỏ chặn "đã có Đơn giao hàng rồi", thay bằng validate **từng dòng sản phẩm** không được vượt quá số **còn lại** (= đã đặt − tổng đã giao ở các đợt khác đang hoạt động).
- `DeliveryOrderService.cancel()`: bỏ hẳn việc đụng vào trạng thái Đơn hàng bán (đơn có thể còn các đợt giao khác) — rule chặn "đã có Hóa đơn" giờ chỉ xét **đúng đợt giao đang hủy**, không phải cả đơn.
- `Invoice` thêm cột `delivery_order_id` (V49) — hóa đơn giờ gắn với **đúng 1 đợt giao cụ thể**, không chỉ đơn hàng chung chung. `InvoiceItem` thêm `base_quantity` để trừ kho đúng phần đã chọn (trước đây luôn lấy *nguyên* cả đợt giao).
- `InvoiceService`: API tạo hóa đơn đổi từ `salesOrderId` (query param) sang `POST` body chọn **đúng 1 Đơn giao hàng + danh sách dòng/số lượng muốn xuất** (≤ còn lại chưa xuất hóa đơn của đợt đó). `cancel()` đơn giản hơn hẳn: Đơn giao hàng giữ nguyên "Đã giao" (không còn bị đưa về "Chờ giao" như thiết kế cũ), chỉ hoàn đúng số của hóa đơn bị hủy — bỏ được hẳn cơ chế `vanWarehouse` giữ lại phức tạp trước đây (không còn cần nữa với thiết kế mới).
- Frontend: nút "Xuất hóa đơn" **chuyển từ trang Đơn hàng bán sang trang Đơn giao hàng** (vì giờ xuất theo đúng 1 đợt giao cụ thể, có popup chọn số lượng từng dòng). Trang Đơn giao hàng đổi cột "Số lượng đặt" → "Còn lại chưa giao", dropdown "Đơn hàng bán" không còn loại bỏ đơn đã có DO.

**Đã test trực tiếp qua API (7 kịch bản, dữ liệu tự tạo, đã dọn sau test)**: 1 đơn 48 Gói tách 2 đợt giao 20+28 (đợt 3 vượt bị chặn đúng); xác nhận 1 đợt → kho đúng; tách 2 hóa đơn từ cùng 1 đợt giao 12+8 (hóa đơn 3 vượt bị chặn đúng); hủy 1 hóa đơn → kho hoàn đúng, **Đơn giao hàng giữ nguyên "Đã giao"** (khác hẳn hành vi cũ); xuất lại hóa đơn mới cho phần vừa giải phóng → OK; hủy 1 đợt giao có hóa đơn → bị chặn đúng (chỉ xét đúng đợt đó); hủy đợt giao khác CHƯA có hóa đơn (cùng đơn hàng) → hủy được bình thường; tạo lại đợt giao mới cho phần vừa giải phóng → OK.

**⚠️ Còn thiếu, CHƯA làm**: công thức "Đã đặt hàng"/"Sẵn sàng bán" (`SalesOrderRepository.sumCommittedBase` + bản sao ở frontend `Inventories/index.jsx`) **vẫn còn theo giả định 1 đợt giao/1 đơn** — sẽ tính **thiếu** số đang giữ chỗ trong kịch bản giao nhiều đợt thật (đơn đã giao 1 phần, phần còn lại lẽ ra vẫn phải tính là "đang giữ chỗ" nhưng công thức cũ sẽ không còn tính nữa vì chỉ kiểm tra "có Đơn giao hàng CLOSED nào không" dạng boolean, không phải số học thật). Không ảnh hưởng đến tồn kho thật (stock_transaction vẫn đúng tuyệt đối, đã test kỹ) — chỉ ảnh hưởng cảnh báo "vượt tồn" lúc đặt/duyệt đơn mới. Cần viết lại riêng ở phiên sau.

## 🧪 Test regression toàn hệ thống sau V49 + sửa lỗi tag "Trả hàng" bị lan (V50, 2026-10-13)

Sau khi đổi quan hệ SO→DO→Invoice sang 1-nhiều (V49), quét lại **toàn bộ 41 API chính** (Danh mục, Mua hàng, Bán hàng, Tồn kho, Hệ thống) — không có lỗi 500 nào. Test sâu chuỗi Bán hàng với dữ liệu mới cho **cả 2 chi nhánh**:

- **Bình Dương**: 1 đơn 60 Gói → tách 2 đợt giao (36+24) → tách 3 hóa đơn (24+12 từ đợt 1, 24 từ đợt 2) → tạo phiếu Trả hàng gắn đúng 1 hóa đơn cụ thể → Duyệt → Hủy Hóa đơn bị chặn đúng khi còn phiếu trả hiệu lực → Hủy phiếu trả → Hủy Hóa đơn thành công → Đơn giao hàng vẫn giữ "Đã giao" → Hủy Đơn giao hàng bị chặn đúng khi còn Hóa đơn khác hiệu lực.
- **Hà Nội**: chuỗi đầy đủ tương tự (rút gọn) — xác nhận đúng chi nhánh, không lẫn dữ liệu.

**Phát hiện 1 lỗi thật qua test**: tag "Trả hàng" tự động ở trang Hóa đơn so khớp theo **cả đơn hàng** (`salesOrder.id`) — nên khi 1 đơn có nhiều hóa đơn (do V49), tạo 1 phiếu trả gắn với 1 hóa đơn cụ thể làm **cả 3 hóa đơn** của đơn đó hiện sai "Trả hàng", dù phiếu chỉ gắn với 1 hóa đơn. Nguyên nhân: `SalesReturn` trước đây chỉ lưu `sales_order_id` (suy ra từ hóa đơn lúc tạo), không giữ lại chính hóa đơn đó.

**Sửa (V50)**: thêm cột `sales_return.invoice_id` (lưu đúng hóa đơn gốc), tag giờ so khớp theo `invoice.id` chính xác (fallback về cách cũ chỉ khi phiếu không có `invoice` — dữ liệu rất cũ trước V50). Test lại: tạo phiếu trả gắn đúng 1 trong 3 hóa đơn → **chỉ đúng 1 hóa đơn đó** hiện "Trả hàng", 2 hóa đơn còn lại đúng "Đã duyệt" (trước khi sửa cả 3 đều sai).

Đã dọn sạch toàn bộ dữ liệu test (cả 2 chi nhánh), kho khôi phục đúng số gốc.

## ⏳ Việc đang treo, CHƯA làm (nhớ làm sau khi xong hết việc hiện tại)

**Phân trang (pagination) cho các trang danh sách** — nguyên nhân: Nhi (thành viên 2, làm ETL/DW/AI/BI nhánh `feature/data-ai`) đẩy lên 1 bộ dữ liệu khá lớn, làm các trang danh sách (Đơn hàng bán...) load chậm hẳn mỗi lần bấm, vì hiện tại mọi trang đều gọi API tải **toàn bộ** bảng 1 lần (không giới hạn số dòng, JSON lồng sâu), lọc/tìm kiếm làm phía trình duyệt. Đã phân tích trong phiên và người dùng **xác nhận hoãn lại**, đợi làm xong hết các yêu cầu hiện tại mới quay lại làm. Hướng giải quyết đã thống nhất: phân trang phía Server (Spring Data `Pageable` + AntD `Table` pagination gọi lại API theo trang), làm thí điểm ở trang Đơn hàng bán trước — nhớ vẫn cần hỏi xác nhận lại trước khi code theo đúng quy tắc chung.

**App Van-Sales (mobile, riêng)** — Loại đơn "Van-Sales" (đặt-giao ngay, STANDARD) đã bị disable trên web (xem mục "Loại đơn: Pre-order lên đầu..." ở trên) vì nghiệp vụ này sẽ chuyển qua 1 App di động riêng cho NVBH/van-sales, hiện **chưa làm gì cả** (không nằm trong phạm vi web hiện tại của đồ án). Backend vẫn giữ nguyên hỗ trợ `orderType=STANDARD` qua API để app này gọi tới sau. Chưa có yêu cầu cụ thể nào về app này ngoài việc biết nó sẽ tồn tại.

## 📱 App Van-Sale (di động) — Dựng khung Expo Router + màn hình đầu tiên (2026-10-17)

**Cập nhật tiếp mục V51 ở trên** (backend Ứng/Trả hàng + Hóa đơn thẳng) — giờ bắt đầu code app di động thật ở `mobile/` (xem `mobile/README.md`).

**Đã xây**: Expo SDK 58 (JS thuần, giống `frontend/`), Expo Router (file-based, routes ở `src/app/`). `SessionContext` giữ token + thông tin đăng nhập (gọi thêm `/api/employees/me` để biết Nhân viên đang gán), bảo vệ các màn hình chính bằng `Stack.Protected` (chưa đăng nhập chỉ thấy màn hình Đăng nhập). 5 màn hình: Đăng nhập, Tổng quan (xem Kho NV), Đặt hàng Pre-order (danh sách lọc theo đúng NVBH + tạo + xác nhận), Bán hàng Van Sale (danh sách + tạo + xác nhận + nút Xuất hóa đơn gọi thẳng `/api/invoices/van-sale`), Ứng/Trả hàng (1 màn hình, chọn tab).

**Backend thêm 1 API nhỏ**: `GET /api/employees/me` (`EmployeeController`/`EmployeeService`/`EmployeeRepository.findByUser_Username`) — app cần biết đúng Nhân viên đang đăng nhập (qua username trong JWT) để tự suy ra Kho Main/Kho Van/Kho NV của mình, trước đây chưa có endpoint nào trả về "nhân viên của tôi".

**2 lỗi phát hiện khi tự verify bằng API thật (trước khi thử trên điện thoại) + đã sửa**: (1) `GET /api/branches/{id}/products` trả về danh sách "phân bổ" dạng `{id, product, branch}`, không phải Product thẳng như code app ban đầu tưởng — sửa lại lấy `.product` ở 3 màn hình dùng API này (Ứng/Trả hàng, tạo đơn Pre-order, tạo đơn Van Sale). (2) `price-lists/lookup` tự động điền giá bị gọi thiếu tiền tố `/api` — web dùng chung axios instance đã có sẵn baseURL `.../api` nên gọi tắt được, app mobile baseURL không có `/api` nên phải viết đủ đường dẫn — sửa ở 2 màn hình tạo đơn.

**Đã verify qua API thật** (chưa có máy/điện thoại thật trong môi trường này để bấm tay): đăng nhập + `/me` trả đúng nhân viên gắn với tài khoản; đúng tên field `customer.branch.id`, `warehouse.branch.id`+`warehouseType`, `salesOrder.salesman.id`+`orderType` mà các màn hình lọc theo; tạo+xác nhận 1 đơn Pre-order thật qua đúng request mà màn hình gửi; `npx expo export` build thành công (1153 module, 0 lỗi) sau khi sửa 2 lỗi trên. Đã dọn sạch dữ liệu test.

**Còn thiếu (ghi rõ trong `mobile/README.md`)**: chưa làm màn hình xác nhận giao hàng + xuất hóa đơn cho chuỗi Pre-order (Đơn giao hàng/Hóa đơn) — tạm thời phần này vẫn phải làm trên web; Van Sale mới xuất hóa đơn full 1 lần/đơn (chưa hỗ trợ xuất từng phần như web); chọn khách hàng/sản phẩm còn là danh sách chạm chọn, chưa có ô tìm kiếm; **chưa chạy thử trên máy/điện thoại thật** vì môi trường này không có emulator/thiết bị - cần người dùng tự `npx expo start` + quét QR bằng Expo Go để kiểm tra UI thật.

## 📱 App Van-Sale (di động) — Hoàn thiện chuỗi Pre-order + xuất hóa đơn Van Sale từng phần (2026-10-17, tiếp)

**Làm tiếp 2 việc "còn thiếu" ghi ở mục trên** (môi trường này không có Android SDK/emulator nên không tự chạy thử trên máy/điện thoại thật được, nhưng mọi phần code còn lại thì làm tiếp):

- **Chuỗi Pre-order đầy đủ trên app**: thêm màn hình chi tiết `preorder/[id].js` — từ đơn đã duyệt (CONFIRMED), bấm vào đơn sẽ tự biết đang ở bước nào (chưa có Đơn giao hàng / đã có nhưng chưa giao / đã giao chờ xuất hóa đơn) và hiện đúng 1 nút cho bước đó: Tạo đơn giao hàng → Xác nhận đã giao hàng → Xuất hóa đơn. Áp dụng cho trường hợp phổ biến 1 đơn = 1 lần giao (NVBH giao tay); giao nhiều đợt/xuất hóa đơn từng phần của 1 đợt giao vẫn phải làm trên web.
- **Xuất hóa đơn Van Sale từng phần**: thêm màn hình `vansale/[id].js` — tự tính số lượng còn lại chưa xuất hóa đơn cho từng sản phẩm (cộng dồn các hóa đơn Van Sale đã xuất trước đó cho đơn này), cho sửa số lượng trước khi xuất (vd bán ít hơn đặt vì hết hàng). Màn hình danh sách Van Sale giờ chỉ ẩn nút "Xuất hóa đơn" khi đơn đã xuất **đủ** hết số lượng đặt (trước đây ẩn ngay sau hóa đơn đầu tiên, dù chưa xuất hết).

**Đã test qua API thật** (đúng request mà 2 màn hình mới gửi): chuỗi Pre-order đầy đủ — tạo đơn → duyệt → tạo Đơn giao hàng → xác nhận giao → xuất hóa đơn, cả 5 bước đều đúng field backend trả về (`salesOrder.id`, `deliveryOrder.items[].product.id`...). Van Sale từng phần — đặt 10, xuất hóa đơn 6 rồi 4 (cộng đủ 10) → xuất thêm bị chặn đúng "còn lại 0"; test riêng case nhân viên ứng hàng trước (Ứng 10) mới bán được, bán khi chưa ứng bị chặn đúng "không đủ hàng". `npx expo export` build sạch sau khi sửa. Đã dọn sạch dữ liệu test, tồn kho/Kho NV/số phiếu về đúng mốc ban đầu.

**Còn thiếu thật** (không tự làm được từ môi trường này, cần người dùng): chạy thử trên máy/điện thoại thật (`npx expo start` + Expo Go); build ra file `.apk` (`eas build`, cần tài khoản Expo miễn phí). Ô tìm kiếm cho danh sách sản phẩm/khách hàng vẫn chưa làm (ít quan trọng hơn, danh mục hiện còn ngắn).

## 📱 App Van-Sale (di động) — Người dùng tự test thật lần đầu, 4 lỗi phát hiện + sửa (2026-10-17 → 2026-10-18)

**Đợt test thật đầu tiên** (Expo Go trên điện thoại + web qua trình duyệt), phát hiện lần lượt:

**1. Expo Go tải từ CH Play báo "Project is incompatible" (SDK 58 quá mới, CH Play chỉ tới SDK 57).** Hạ hẳn project xuống SDK 57 (`npx expo install expo@57` + `--fix`) để khớp đúng Expo Go người dùng cài từ CH Play, không cần sideload. Thêm `mobile/.npmrc` (`legacy-peer-deps=true`) vì lúc cài lại gặp xung đột peer-dependency react/react-dom không liên quan gì SDK (do npm tự resolve ra bản react-dom mới hơn react đang pin).

**2. Thử chạy app ở chế độ web (`npx expo start --web`) để test nhanh không cần điện thoại** — login báo "Lỗi không xác định, kiểm tra lại kết nối mạng". Nguyên nhân: CORS - backend mặc định chỉ cho phép origin `localhost:5173` (web quản lý), chưa cho origin của Expo web (`localhost:8090`). Thêm `CORS_ALLOWED_ORIGINS` khi chạy backend. Gặp tiếp: dù đã sửa, trình duyệt vẫn báo lỗi y hệt vì **tự cache kết quả CORS cũ 30 phút** (mặc định của Spring) - phải tải lại cứng trang mới hết. Đã sửa `CorsConfig.java` rút `maxAge` xuống 60s để tránh bất ngờ này khi dev về sau.

**3. Test thật trên Expo Go (điện thoại): màn hình Tổng quan xoay vòng tải mãi không ra Kho NV, đồng thời báo "Cannot connect to Expo CLI".** Người dùng đoán do sai `BASE_URL`/sai endpoint - kiểm tra lại thì `.env` đã đúng IP LAN, endpoint `/api/employee-stocks/by-employee/{id}` cũng đúng (đã test kỹ từ trước), không phải lỗi code. Nguyên nhân thật: **mạng Wi-Fi của máy dev bị Windows xếp loại "Public"**, tường lửa mặc định chặn gần hết kết nối đến từ thiết bị khác (điện thoại) vào cổng 8080 (backend) lẫn 8081/8082 (Metro) - 2 lỗi tưởng khác nhau nhưng cùng 1 gốc. Cần người dùng tự mở PowerShell Admin thêm rule `New-NetFirewallRule` cho các cổng này (môi trường làm việc không có quyền Admin để tự làm).

**4. Icon ở thanh Bottom Tab (Tổng quan/Đặt hàng/Bán hàng/Ứng-Trả) hiện thành ô vuông gạch chéo.** Đúng như người dùng mô tả - đây là icon "MissingIcon" mặc định của React Navigation khi quên khai báo `tabBarIcon` (lúc dựng khung ban đầu chỉ đặt `title`, chưa thêm icon). Thêm `@expo/vector-icons` (Ionicons) cho cả 4 tab.

**Ghi nhận cách làm việc**: ở mục 1, 3, 4 người dùng tự đoán nguyên nhân (sai BASE_URL/endpoint, thiếu import Ionicons "chuẩn") - đã tự kiểm tra lại code/cấu hình thật trước khi sửa, không sửa mù theo đúng nguyên nhân người dùng đoán, vì cả 2 chỗ đoán đó thực ra đã đúng sẵn/không phải gốc rễ thật (gốc rễ là tường lửa + quên 1 dòng code, không phải sai cấu hình).

**5. Bản web vẫn không đăng nhập được dù đã sửa CORS - lỗi thật khác hẳn.** Nhờ người dùng mở DevTools (Console rồi Network) mới thấy: tab Network **trống trơn**, chưa từng gửi request nào tới server - lỗi xảy ra ngay trong JS trước khi kịp gọi mạng. Nguyên nhân: `expo-secure-store` (dùng để lưu token) **không hỗ trợ nền tảng web** (chỉ Android/iOS theo docs chính thức), nhưng code gọi thẳng `SecureStore.getItemAsync('token')` trong interceptor của `apiClient` (chạy trước MỌI request) mà không kiểm tra `Platform.OS` - lỗi ngay từ cú gọi đầu tiên (chính là login). Sửa: tạo `src/api/tokenStorage.js` bọc get/set/clear token, tren web dùng `localStorage` (giống pattern đã có sẵn ở `useStorageState.js`), native vẫn dùng SecureStore như cũ - dùng chung cho cả `client.js` (interceptor) lẫn `SessionContext.js` (signIn/signOut). Lỗi này **chỉ ảnh hưởng bản web** - bản Android/iOS thật (Expo Go) không dính vì SecureStore hoạt động bình thường trên 2 nền tảng đó.

**Bài học quy trình**: 5 lỗi ở trên đều được định vị đúng gốc rễ bằng cách nhìn bằng chứng thật (Console/Network tab, log backend, test API trực tiếp) thay vì đoán rồi sửa đại - 2 lần đầu (CORS origin, CORS maxAge) đoán đúng hướng nhưng chưa đủ, phải đào thêm; lần cuối cùng (SecureStore) nếu không có ảnh chụp Network tab trống thì rất dễ sửa nhầm hướng tiếp (lại nghi CORS/firewall).

## 🔁 Test lại toàn bộ luồng trừ/cộng kho của App Van-Sale sau đợt sửa lỗi (2026-10-18)

Sau khi sửa xong 5 lỗi ở mục trên, test lại 1 lượt đầy đủ qua đúng API mà cả web lẫn app cùng gọi (2 bên dùng chung 1 bộ code JS nên test API là đại diện cho cả hai): Ứng hàng 50 → Trả hàng 20 → chuỗi Pre-order đầy đủ (đặt 5 → duyệt → tạo Đơn giao → xác nhận giao → xuất hóa đơn) → Van Sale xuất hóa đơn từng phần (đặt 10, xuất 6 rồi 4, xuất thêm bị chặn đúng). **4/4 luồng đúng kho 100%** ở từng bước (xem số liệu chi tiết trong lịch sử chat). Đã dọn sạch dữ liệu test, tồn kho/số phiếu về đúng mốc ban đầu.

## ⏳ Yêu cầu "Realtime" từ giảng viên - đã phân tích, CHƯA LÀM (2026-10-18)

Giảng viên yêu cầu 3 việc cụ thể cho App Van-Sale: (1) API app gọi thẳng backend + ghi DB ngay - **đã đạt sẵn**, không cần làm gì thêm (đã verify kỹ, không có cache/hàng đợi trung gian). (2) Tích hợp Spring WebSocket (STOMP) ở backend, phát broadcast event mỗi khi có giao dịch Van Sale/Ứng/Trả hàng thành công. (3) Web ERP tự nhận sự kiện, hiện thông báo + tự tải lại Tồn kho không cần F5.

**Thiết kế đã thống nhất (chưa code)**:
- Backend: thêm `spring-boot-starter-websocket`, endpoint `/ws` (SockJS), kênh `/topic/inventory`. Bắn message ở 3 chỗ: `VanSaleAdvanceService.confirm()`, `VanSaleReturnService.confirm()`, `InvoiceService.createVanSale()` sau khi commit xong.
- **Đơn giản hoá quan trọng**: kênh WebSocket chỉ phát tín hiệu "có gì vừa đổi, tự tải lại" - KHÔNG gửi kèm dữ liệu tồn kho thật trong message, nên không cần tích hợp JWT vào STOMP handshake (phần phức tạp nhất nếu làm đủ) - dữ liệu thật vẫn phải gọi lại API REST có JWT như cũ.
- Frontend web: cài `@stomp/stompjs` + `sockjs-client`, ở trang Tồn kho (`Inventories/index.jsx`) lắng nghe `/topic/inventory`, nhận được thì gọi lại `loadData()` sẵn có + hiện `notification.open()`.

**Quy mô**: tính năng mới cỡ vừa, đụng cả backend lẫn frontend web - ước tính cần riêng 1 buổi làm tập trung. Người dùng đã xác nhận **lưu lại phân tích, chưa làm** - đợi quyết định sau.

## 📱 App Van-Sale (di động) — Đối chiếu 20 ảnh tham khảo của tv2 (SFA) + làm theo 3 việc đã chốt (2026-10-19)

**Bối cảnh**: người dùng gửi lại bộ 20 ảnh chụp 1 app SFA tham khảo (thư mục `anhapp/`, không commit - ảnh cá nhân) + yêu cầu chữ của tv2 (thành viên nhóm, qua chat). Đã xem đủ 20 ảnh đúng thứ tự + đối chiếu: nghiệp vụ cốt lõi (PreOrder trừ Main, VanSale trừ Kho NV, Ứng/Trả = Main↔Van) **khớp đúng sẵn** với code đã có - verify lại bằng kịch bản thật "3 NVBH cùng 1 chi nhánh, mỗi người ứng 100" (tv2 gửi bảng số) → kết quả khớp 100% (Kho Main −300, Kho Van +300, mỗi Kho NV riêng đúng 100, không lẫn nhau).

**3 việc người dùng chốt làm tiếp (theo đúng ảnh tham khảo)**:

**1. Nâng cấp Ứng/Trả hàng**:
- Backend: thêm bảng `employee_stock_transaction` (V52) - sổ nhật ký cho Kho NV (giống `stock_transaction` cho kho thật), ghi lại ở `EmployeeStockService.increase()/decrease()`. Thêm `GET /api/employee-stocks/by-employee/{id}/summary?date=` tính "Đầu ngày/Đã nhận/Đã xuất/Còn lại" theo ngày (Đầu ngày = Còn lại − Đã nhận + Đã xuất, tính ngược, không lưu riêng).
- App: màn Tổng quan đổi sang bảng 4 cột (Đầu ngày/Đã nhận/Đã xuất/Còn lại) thay vì chỉ 1 số. Tách `advance-return.js` (1 file) thành nhóm 2 màn: `advance-return/index.js` (lịch sử phiếu, tab Ứng hàng/Trả hàng riêng, trạng thái Chờ xác nhận/Đã duyệt) + `advance-return/new.js` (tạo phiếu, hiện thêm cột "Tồn NPP" bên cạnh "Kho NV" - đúng yêu cầu tv2 "hiển thị số lượng npp").

**2. Giỏ hàng + Xem lại cho Đặt hàng/Bán hàng**: `preorder/new.js`/`vansale/new.js` đổi từ danh sách dài nhập tay sang stepper +/- (giống ảnh tham khảo), có thanh "Giỏ hàng: N sản phẩm — Tổng tiền" nổi ở đáy màn hình, bấm vào mở màn `review.js` mới (xem lại từng dòng, sửa ngày giao/ghi chú, "Hoàn tất & Gửi dữ liệu"). Thêm cột `remarks` vào `sales_order` (V53, trước đây chưa có trường ghi chú nào) để lưu được "Ghi chú đơn hàng".

**3. Màn Ghé thăm điểm bán (đơn giản)**: thêm tab "Khách hàng" mới (`customers/index.js`) + màn `customers/visit.js` (2 tác vụ PreOrder/VanSale, điều hướng sang đúng màn tạo đơn với khách hàng đã chọn sẵn). Theo đúng quyết định đã phân tích trước: **không thêm bảng DB mới** cho bước này (không lưu "đã ghé thăm lúc nào"), chỉ điều hướng thuần ở app.

**Đã test qua API thật**: Đầu ngày/Đã nhận/Đã xuất/Còn lại tính đúng (Ứng 50 → daNhan=50 conLai=50; Trả tiếp 20 → daXuat=20 conLai=30, dauNgay=0 cả 2 lần vì cùng trong ngày); lịch sử phiếu lọc đúng theo nhân viên; tạo đơn Pre-order kèm `remarks` lưu + trả về đúng. Build mobile (`npx expo export`) sạch. Đã dọn sạch dữ liệu test, tồn kho về đúng mốc ban đầu.

## 📱 App Van-Sale (di động) — Thêm nút Xem/Sửa/Xóa cho mọi đơn + phiếu (2026-10-20)

**Lý do**: người dùng tự test, phát hiện tạo xong Ứng hàng/Pre-order/Van Sale thì chỉ thấy mã đơn trong danh sách, bấm vào không có phản ứng gì - với nhiều đơn thì không xem lại được thông tin đã nhập.

**Đã làm**:
- `advance-return/[id].js` (mới) - xem chi tiết phiếu Ứng/Trả hàng (chỉ xem, không sửa được - API backend chỉ cho sửa/xoá khi phiếu còn ở trạng thái DRAFT, nhưng app tự xác nhận luôn nên phiếu đã "Đã duyệt" (CLOSED) ngay từ lúc tạo, giống mọi chứng từ khác trong hệ thống khi đã duyệt là khoá lại).
- `preorder/[id].js` và `vansale/[id].js` viết lại thành màn chi tiết đầy đủ (khách hàng, sản phẩm, đơn giá, thành tiền, ghi chú) thay vì chỉ lo mỗi chuỗi giao hàng/xuất hóa đơn như trước:
  - Đơn còn **Chờ xác nhận (PENDING)**: hiện 3 nút **Sửa đơn / Xóa đơn / Xác nhận** - dùng đúng API `PUT`/`DELETE` đã có sẵn (chỉ cho phép khi còn PENDING - `SalesOrderService.requirePending()`).
  - Đơn **Đã xác nhận (CONFIRMED)**: giữ nguyên luồng cũ (Pre-order: tạo Đơn giao hàng → xác nhận giao → xuất hóa đơn; Van Sale: xuất hóa đơn, tách riêng ra `vansale/invoice.js`).
- `preorder/edit.js` và `vansale/edit.js` (mới) - màn sửa đơn, nạp sẵn dữ liệu cũ, gửi `PUT` thay vì `POST`.
- Danh sách (`preorder/index.js`, `vansale/index.js`): bỏ hết nút hành động trực tiếp trên card, giờ **cả đơn bấm vào đều mở màn chi tiết** (trước đây chỉ đơn CONFIRMED mới bấm được).

**Đã test qua API thật** (đúng request mà `edit.js` gửi): tạo đơn Pre-order PENDING → sửa (đổi số lượng, ngày giao, ghi chú) → xác nhận đúng dữ liệu mới → xóa → xác nhận đã mất. Lặp lại y hệt cho Van Sale. Build mobile sạch. Đã dọn sạch dữ liệu test.

## 📱 App Van-Sale (di động) — Gộp tab Đặt hàng + Bán hàng thành 1 tab "Đơn hàng" (2026-10-21)

**Yêu cầu tv2**: không làm tab Bán hàng/Đặt hàng riêng nữa, thay bằng 1 tab "Đơn hàng" chung. Đặt hàng/Bán hàng chỉ còn là 2 tác vụ khi bấm "Ghé thăm khách hàng". Tab "Đơn hàng" hiển thị toàn bộ đơn đã thực hiện (cả Pre-order + Van Sale) của đúng NVBH đó.

**Đã làm**:
- `orders/index.js` (mới) — gộp danh sách 2 loại đơn (`GET /api/sales-orders` lọc `salesman.id` + `orderType` PRE_ORDER hoặc STANDARD), có nhãn phân biệt loại (Đặt hàng/Bán hàng), bấm vào điều hướng đúng màn chi tiết cũ (`/preorder/{id}` hoặc `/vansale/{id}`) tùy loại đơn.
- `_layout.js` (tab dưới cùng): bỏ 2 tab "Đặt hàng"/"Bán hàng", thêm tab "Đơn hàng"; 2 route `preorder`/`vansale` dùng `options={{ href: null }}` để vẫn điều hướng được (từ `customers/visit.js` → `/preorder/new`, `/vansale/new`) nhưng không hiện nút tab riêng.
- Xóa `preorder/index.js` và `vansale/index.js` (không còn ai điều hướng tới, thay hẳn bằng `orders/index.js`); bỏ `Stack.Screen name="index"` tương ứng trong 2 file `_layout.js` con.
- Không đổi code backend — thuần điều hướng/giao diện mobile.

**Đã kiểm tra**: build `npx expo export` sạch; rà soát toàn repo không còn chỗ nào điều hướng tới route gốc `/preorder` hoặc `/vansale` (bare, không kèm id/new/edit) — tránh vỡ do xóa 2 file index.js.

## 🔄 Đồng bộ dữ liệu mới của tv2 + 3 lỗi phát hiện khi setup lại từ đầu (2026-11-03)

**Lý do**: tv2 làm dữ liệu demo lúc hệ thống chưa lọc đúng chi nhánh (đơn Hà Nội hiện lẫn qua chi nhánh HCM, bị báo "sai tuyến") — tv2 đã tự sửa + dump lại dữ liệu đúng (push `data-warehouse/schema/03_seed_data.sql`, `etl/seed/01_oltp_dump.sql` mới). Theo yêu cầu: kéo code mới, xóa sạch dữ liệu local, nạp lại dump của tv2, rồi tiếp tục soát lỗi.

**Quy trình đã làm**: `git pull --ff-only` (fast-forward sạch, không conflict) → `docker compose down -v` + `up -d` (xóa sạch volume MySQL local) → nạp `etl/seed/01_oltp_dump.sql` vào OLTP (thủ công, DW thì tự nạp qua `docker-entrypoint-initdb.d`).

**3 lỗi phát hiện + đã sửa khi nạp lại**:
1. **2 dòng rác đầu file dump** (`etl/seed/01_oltp_dump.sql` và `data-warehouse/schema/03_seed_data.sql`): tv2 dump bằng `mysqldump ... > file 2>&1` nên dính cả 2 dòng cảnh báo/lỗi của lệnh `mysqldump` vào đầu file SQL, làm MySQL nạp lỗi cú pháp ngay dòng 1 → DW **không tự nạp được** dù mount đúng `docker-entrypoint-initdb.d`. Đã xóa 2 dòng đó ở cả 2 file.
2. **Lệch schema `data-warehouse/schema/01_dimensions.sql`**: dữ liệu thật của tv2 trong `03_seed_data.sql` có nhiều cột hơn schema đang commit (`dim_customer` thiếu 10 cột: channel_code/channel_name/region/province/ward + 6 cột chưa rõ mục đích luôn NULL; `dim_product` thiếu 4 cột: unit_code/tax_rate + 2 cột chưa rõ mục đích; `dim_warehouse` thiếu branch_code/branch_name). Đã thêm đúng cột (kiểu NULL-able, an toàn) vào `01_dimensions.sql` — tv2 xác nhận lại ý nghĩa 8 cột "extra" (luôn NULL, chưa dùng ở đâu) nếu cần dùng sau này.
3. **`03_seed_data.sql` tham chiếu ~40 bảng chưa từng commit schema** (`fact_sellout` 71 cột, `fact_tonkho`, `fact_tonkho_movement`, `last_date_refresh`, toàn bộ nhóm `raw_*`) — rõ ràng tv2 đã xây 1 tầng raw-staging + fact phẳng riêng cho BI/Power BI nhưng chưa commit CREATE TABLE nào. Không đoán mò type cho 71 cột — đã **bỏ các bảng này khỏi file seed commit** (giữ nguyên 5 dim + 4 fact đã thiết kế trong `erd-dw.md`) để `docker compose up` sạch chạy được hết, không bị đứt giữa chừng. **Cần tv2 commit schema CREATE TABLE cho nhóm bảng này** rồi add lại data sau.
4. Bổ sung hướng dẫn nạp `etl/seed/01_oltp_dump.sql` vào README (trước đây không ai ghi bước này).

**Lỗi lớn hơn phát hiện SAU khi nạp xong**: dữ liệu mới của tv2 đổi hẳn cách xác định "NVBH thuộc chi nhánh nào" — tất cả tài khoản `sale01..sale35` đều có `user.branch_id = NULL`, chi nhánh giờ suy ra qua **tuyến bán hàng** (`route_salesman_assignment` → `route_master.branch_id`), không còn gán thẳng vào `user` nữa. Toàn bộ backend App Van-Sale (`VanSaleAdvanceService`, `VanSaleReturnService`) đang dùng thẳng `employee.getUser().getBranch()` để suy Kho Main/Kho Van → **mọi NVBH mới đều lỗi "chưa gắn tài khoản/chi nhánh"**.

**Đã sửa**: `EmployeeService.resolveCurrentBranch(employee)` (mới) — ưu tiên `user.branch` (NV kho/quản lý vẫn gán thẳng), nếu rỗng thì tự tra `route_salesman_assignment` lấy tuyến đang phụ trách **tại ngày hôm nay** (effective_date/end_date) → branch của route đó. `findByCurrentUser()` (API `/api/employees/me`, app mobile gọi sau khi đăng nhập) gán tạm chi nhánh suy ra được vào `employee.user.branch` của object trả về (KHÔNG lưu xuống DB) — nhờ vậy **mobile không cần sửa code gì cả**, vẫn đọc đúng `employee.user.branch.id` như trước giờ. `VanSaleAdvanceService`/`VanSaleReturnService.resolveWarehouse()` đổi sang gọi hàm dùng chung này thay vì tự kiểm tra `user.getBranch()`.

**Đã test qua API thật**: tạo tài khoản NVBH test không gán `user.branch_id`, gán vào tuyến `R-HCM-20` (Chi nhánh TP.HCM) qua `route_salesman_assignment` → gọi `/api/employees/me` trả đúng `user.branch` = Chi nhánh TP.HCM → tạo + xác nhận phiếu Ứng hàng thành công, tồn kho đúng (Main −5, Van +5, Kho NV +5). Đã dọn sạch tài khoản/dữ liệu test.

## 🔍 Đối chiếu toàn bộ quy tắc đã sửa với 6.211 đơn hàng thật của tv2 (2026-11-03)

Soát lại từng quy tắc nghiệp vụ đã từng sửa (sai tuyến, chiều kho đi/về, tồn âm...) trên toàn bộ dữ liệu lớn của tv2 bằng SQL đối chiếu trực tiếp (không phải test API đơn lẻ):

| Quy tắc | Kết quả |
|---|---|
| Kho xuất cùng chi nhánh khách hàng | 0/6.211 đơn sai |
| Loại đơn đúng loại kho (Pre-order→Main, Van Sale→Van) | Đúng 100% |
| Tồn kho âm (`stock`, `employee_stock`) | 0 dòng |
| Sổ cái `stock_transaction` khớp tồn kho hiện tại (mọi product × mọi kho) | Khớp tuyệt đối, 0 lệch |
| Xuất hóa đơn vượt số đã giao/đã đặt | 0 dòng vượt |
| 1 đơn nhiều đợt giao (lỗi cũ `sumCommittedBase`) | Dữ liệu này không có đơn nào >1 đợt giao → chưa phát sinh |
| Trả hàng bắt buộc gắn NVBH | 0/24 phiếu thiếu |

**Lưu ý**: dữ liệu lớn của tv2 sinh thẳng bằng script (không qua API), nên `van_sale_advance`/`van_sale_return`/`employee_stock` đều rỗng — không kiểm tra được App Van-Sale trên data này (đã test riêng bằng API thật ở mục trên).

**1 lỗi dữ liệu thật phát hiện + đã sửa**: quy tắc "Đơn mẫu (SAMPLE) giá = 0" bị vi phạm — 1.125 dòng chi tiết đơn + 411 hóa đơn bị tính tiền thật (tổng ~41,2 triệu đ), do dữ liệu được tạo thẳng bằng SQL nên bỏ qua rule chỉ enforce ở tầng API (`SalesOrderService.applyDto()`). Đã sửa trực tiếp `sales_order_detail`/`invoice_item`/`invoice` của các đơn SAMPLE về đúng 0đ, dump lại `etl/seed/01_oltp_dump.sql` (giữ nguyên format, không dính lại lỗi dòng cảnh báo mysqldump) để lần setup sau không bị lỗi lại.

## 🔍 Test tiếp toàn hệ thống (mở rộng) trên dữ liệu thật của tv2 (2026-11-04)

Theo yêu cầu "test hết toàn bộ hệ thống", mở rộng soát thêm ngoài phần đã làm ở trên:

**Thêm các quy tắc nghiệp vụ đã kiểm (tất cả sạch)**:
- Giao hàng vượt số đã đặt (over-delivery): 0 vi phạm.
- Hủy Hóa đơn/Đơn giao hàng rồi xác nhận lại gây trừ/cộng kho trùng (V45/V46): không áp dụng được — data này không có bản ghi nào ở trạng thái CANCELLED (invoice/delivery_order/sales_order).
- Tag "Trả hàng" lan sang hóa đơn khác (V50): sạch, cả 20 phiếu trả đã duyệt đều gắn đúng `invoice_id` riêng, code frontend (`invoiceStatusTag()`) vẫn match đúng theo `invoice.id`.
- Tuyến bán hàng chồng ngày hiệu lực (`route_salesman_assignment`): 0 chồng chéo.
- Tuyến của Khách hàng (`route_master_outlet`) khác chi nhánh khách hàng: 0 vi phạm.
- NVBH không có tuyến đang hoạt động: có 1 (`sale02`) nhưng tài khoản này chưa từng tạo đơn nào — vô hại, chỉ là dữ liệu seed thừa.
- Điều chuyển kho / Trả hàng NCC / Phiếu xuất kho: bảng rỗng hoàn toàn trong data này, không có gì để kiểm.
- Phiếu nhập hàng (Goods Receipt): 60/287 phiếu nhập thẳng vào Kho Van (đúng theo "bổ sung phiếu nhập vốn đầu kỳ" của tv2, không phải lỗi); không có số lượng/đơn giá âm.
- Cột `base_quantity` (quy đổi ĐVT) ở `sales_order_detail`: 10.379 dòng lịch sử = 0 dù `quantity` > 0 — đối chiếu `delivery_order_item` cùng đơn thì đúng, và toàn bộ 10.379 dòng này đều thuộc đơn **đã xuất hóa đơn xong** nên không ảnh hưởng gì tới "Đã đặt hàng"/"Sẵn sàng bán" đang chạy (0/10.379 dòng còn "sống"). Chỉ là lỗ hổng hiển thị dữ liệu lịch sử, không sửa vì không ảnh hưởng thực tế.

**Phát hiện đáng chú ý**: trang Báo cáo Bán hàng/Tồn kho mới (`ai-services/reports/main.py`, cổng 8005) đọc từ 3 bảng `fact_sellout`/`fact_tonkho`/`fact_tonkho_movement` — đúng 3 bảng đã loại khỏi file seed commit (vì chưa có schema, xem mục trên). Tuy nhiên kiểm lại kỹ thì **2 trang Báo cáo thực tế trên web (`SalesReport`, `InventoryReport`) chỉ là khung nhúng Power BI** (`<iframe>`, hiện hướng dẫn "Chưa có URL nhúng Power BI" khi chưa cấu hình) — **không gọi** `reportsClient.js`/service port 8005 ở đâu cả. Service Python đó + hàm `fetchSalesReport()/fetchInventoryReport()` hiện là code thừa, chưa được gắn vào UI. → Không phải lỗi chặn đường, đã báo nhưng theo yêu cầu người dùng để tv2 tự commit schema sau, không tự đoán.

**AI Chatbot widget** (`AiChatWidget.jsx`, trang chủ, chỉ hiện cho ADMIN/WAREHOUSE_MANAGER): service `ai-services/chatbot/main.py` (cổng 8004) mới là file TODO, chưa có `FastAPI app` nào — nhưng widget code đã bắt lỗi kết nối đúng cách (hiện "Dịch vụ AI Chatbot hiện không phản hồi", không crash trang chủ). Không phải lỗi, chỉ là tính năng chưa code xong (đúng như README ghi).

**Login trả về `branchCode`/`branchName`** (phục vụ AI Chatbot phân quyền): đã test qua API thật, null đúng cho ADMIN, code null-safe. ADMIN/WAREHOUSE_MANAGER (đối tượng duy nhất thấy chatbot) đều có `user.branch_id` gán thẳng nên không dính lỗi "chi nhánh qua tuyến" như App Van-Sale.

**Quét toàn bộ ~30 API GET chính** (danh mục, kho, bán hàng, mua hàng, hệ thống): tất cả phản hồi 200 OK, không có lỗi 500 ẩn.

**Test phân trang server-side mới** (`/search` của Đơn bán, Phiếu nhập kho, Khách hàng, Hóa đơn, Đơn giao hàng): tất cả hoạt động đúng — lọc theo `branchId` (4.895 + 786 + 530 = 6.211, khớp tổng), tìm theo tên khách hàng thật đều ra đúng kết quả.

## 🐛 Lỗi thật phát hiện: App Van-Sale tải TOÀN BỘ đơn/hóa đơn/đơn giao hàng, rất nặng với data lớn (2026-11-04)

**Người dùng hỏi**: "app đã load nhanh dữ liệu khi có quá nhiều dữ liệu mới không" — đúng là chưa, có lỗi thật.

**Nguyên nhân**: 4 màn hình App Van-Sale gọi API KHÔNG lọc, tải nguyên bảng rồi mới lọc ở client:
- `orders/index.js`: `GET /api/sales-orders` (toàn bộ) rồi lọc `salesman.id` ở client.
- `preorder/[id].js`: `GET /api/delivery-orders` (toàn bộ) để tìm 1 đơn giao.
- `vansale/[id].js`, `vansale/invoice.js`: `GET /api/invoices` (toàn bộ) để tìm hóa đơn của 1 đơn.

**Đo thực tế trên data 6.211 đơn của tv2**: `GET /api/sales-orders` trả về **76,24 MB**, mất **2,2 giây** chỉ trên localhost (không tính độ trễ mạng thật của điện thoại) — hoàn toàn không ổn cho mobile.

**Đã sửa**:
- `SalesOrderRepository/Service/Controller.search()`: thêm filter `salesmanId` (bên cạnh `branchId`/`search` có sẵn).
- `InvoiceRepository/Service/Controller`: thêm `findBySalesOrderId()` + filter `?salesOrderId=` cho `GET /api/invoices` (giữ nguyên `?deliveryOrderIds=` cũ).
- `DeliveryOrderRepository/Service/Controller`: thêm `findBySalesOrderId()` + filter `?salesOrderId=` cho `GET /api/delivery-orders`.
- Mobile: `orders/index.js` đổi sang gọi `/api/sales-orders/search?salesmanId={id}&size=500`; `preorder/[id].js` → `/api/delivery-orders?salesOrderId={id}`; `vansale/[id].js` + `vansale/invoice.js` → `/api/invoices?salesOrderId={id}`.
- Không đổi endpoint `GET /api/sales-orders`/`GET /api/delivery-orders` mặc định (vẫn trả toàn bộ) vì trang Tồn kho/Đơn giao hàng web cần tính toán tổng hợp trên toàn bộ danh sách — chỉ thêm tham số lọc tùy chọn, không phá trang nào đang dùng.

**Đã test qua API thật**: NVBH bận nhất trong data (`sale03`, 409 đơn) — trước: 76,24 MB/2,2s cho TOÀN BỘ; sau: **5 MB/0,54s, đúng 409/409 đơn**. Filter Đơn giao hàng + Hóa đơn theo `salesOrderId` test với đơn thật đều trả đúng kết quả (1 đơn giao, 1 hóa đơn). Build mobile (`npx expo export`) sạch.

## 🌐 App tự nhận diện IP máy khi đổi mạng Wi-Fi (nhà/trường...) — không cần sửa tay nữa (2026-11-04)

**Lý do**: người dùng test App Van-Sale ở nhiều nơi (nhà, trường) — mỗi lần đổi Wi-Fi là đổi IP LAN của máy chạy backend, phải sửa tay `EXPO_PUBLIC_API_URL` trong `mobile/.env` + restart Expo, dễ quên dẫn tới lỗi "kiểm tra lại kết nối mạng".

**Đã sửa**:
- `mobile/src/api/client.js`: thêm `resolveBaseUrl()` — tự suy ra địa chỉ backend thay vì đọc cố định từ `.env`:
  - Web preview (`Platform.OS === 'web'`): lấy thẳng `window.location.hostname` (đúng dù mở bằng `localhost` hay mở bằng IP LAN từ điện thoại khác).
  - App thật (Expo Go/dev build): đọc `Constants.expoConfig.hostUri` — chuỗi `"LAN_IP:cổng_metro"` Expo tự dò ra đúng mỗi lần chạy `npx expo start`, bất kể đang ở mạng nào.
  - `EXPO_PUBLIC_API_URL` trong `.env` vẫn ưu tiên nếu có (dùng khi muốn ép trỏ cứng tới 1 backend khác, vd đã triển khai thật) — để trống thì tự nhận diện.
- Backend `CorsConfig.java`: đổi `setAllowedOrigins()` → `setAllowedOriginPatterns()` (cho phép dùng dấu `*`), mặc định trong `application.yml` mở cho mọi IP LAN phổ biến (`192.168.*.*`, `10.*.*.*`) + `localhost`, mọi cổng — không cần sửa biến `CORS_ALLOWED_ORIGINS` + restart backend mỗi lần đổi mạng nữa (chỉ ảnh hưởng bản web preview mở qua trình duyệt, app thật qua Expo Go không bị CORS chặn).

**Đã test**: giả lập preflight CORS từ 2 origin ngẫu nhiên chưa từng cấu hình (`192.168.77.123:8090`, `10.0.2.55:8090`) — backend đều trả `Access-Control-Allow-Origin` đúng, không cần khai báo trước. Build mobile sạch.

## 🐛 Lỗi thật: "Ghé thăm" → bấm Đặt hàng/Bán hàng bị bật về Tổng quan (2026-11-04)

**Người dùng báo**: "bấm vào khách hàng ghé thăm rồi vào mục 1 và 2 thì nó load ra tổng quan" — đúng là lỗi thật, do chính đợt "Gộp tab Đặt hàng + Bán hàng" (2026-10-21) gây ra.

**Nguyên nhân**: đợt gộp tab trước dùng `options={{ href: null }}` trên `Tabs.Screen name="preorder"`/`"vansale"` để ẩn khỏi thanh tab nhưng vẫn giữ điều hướng được (đúng theo tài liệu Expo Router). Nhưng khi `customers/visit.js` gọi `router.push('/preorder/new')` — điều hướng **sang tab khác** đang bị `href: null` — trên bản web preview việc này không resolve được route (vì `href: null` nghĩa là "không có URL hợp lệ"), Router rơi về tab mặc định (Tổng quan).

**Đã sửa (cách chắc chắn hơn hẳn `href: null`)**: chuyển hẳn `preorder/` và `vansale/` ra **NGOÀI** thư mục `(app)` (không còn là tab, dù ẩn hay hiện) — đưa lên ngang hàng với `(app)` ở `src/app/_layout.js`, đăng ký làm 2 `Stack.Screen` cấp cao nhất (vẫn trong `Stack.Protected guard={!!session}` như `(app)`). Nhờ vậy `router.push('/preorder/new')` là điều hướng tới 1 route cấp cao bình thường, không còn phụ thuộc gì vào cơ chế tab/href nữa — không thể bị lỗi tương tự.
- Xóa 2 dòng `Tabs.Screen ... options={{ href: null }}` khỏi `(app)/_layout.js` (không cần nữa).
- Sửa lại import tương đối trong 11 file vừa chuyển (giảm 1 cấp `../`).
- Tác dụng phụ (không phải lỗi): màn tạo đơn giờ **không còn hiện thanh tab dưới cùng** trong lúc tạo đơn (trước đây do cùng nằm trong Tabs nên tab vẫn hiện) — hợp lý hơn cho luồng tạo mới, không cần sửa gì thêm.

**Ghi chú cho lần sau**: `router.dismissAll()` ở cuối `review.js` (sau khi "Hoàn tất & Gửi dữ liệu") chỉ quay về màn **đầu tiên của chính Stack `preorder`/`vansale`** (tức `new.js`, màn tạo đơn trống) chứ KHÔNG thoát hẳn về `(app)` — không phải lỗi mới (có từ đợt bỏ `index.js` 2026-10-21), chỉ là chưa tối ưu UX, chưa sửa vì không phải lỗi chặn đường và chưa được yêu cầu.

**Chưa test được bằng trình duyệt thật trong phiên này** (không có công cụ browser) — build mobile sạch, cấu trúc route đã xác nhận đúng qua code, nhưng cần bạn bấm thử lại trên web/app để xác nhận hết lỗi.

## 🐛 Lỗi do chính mình gây ra: chữ tiếng Việt bị vỡ (mojibake) ở 7 file vừa chuyển thư mục (2026-11-04)

**Người dùng báo** (kèm ảnh): màn "Tạo đơn Pre-order" (và Van Sale tương tự) hiện "KhÃ¡ch hÃ ng", "Sá°£n phá°©m" thay vì "Khách hàng", "Sản phẩm".

**Nguyên nhân (lỗi của tôi)**: lúc sửa đường dẫn import sau khi chuyển `preorder/`+`vansale/` ra khỏi `(app)` (mục ngay trên), tôi dùng vòng lặp PowerShell `Get-Content $f.FullName -Raw | ... -replace ... | Set-Content -Encoding UTF8` cho 7 file (`edit.js`, `new.js`, `review.js` của cả 2 thư mục, `invoice.js`). PowerShell 5.1 mặc định **đọc** file không có BOM bằng codepage ANSI của máy (không phải UTF-8), nên các ký tự tiếng Việt nhiều byte bị đọc sai thành nhiều ký tự Latin-1 riêng lẻ — rồi lại bị **ghi** ra dưới dạng UTF-8 (đóng cứng lỗi vào file). 2 file `[id].js` không bị dính vì được sửa riêng bằng công cụ Edit (không qua PowerShell) — đúng là chỉ lỗi ở các file qua vòng lặp đó, khớp với ảnh người dùng gửi.

**Đã sửa**: lấy lại đúng nội dung gốc (tiếng Việt chuẩn) từ commit trước khi chuyển thư mục (`git show <commit cu>:<duong dan cu>`), dùng **Node.js** (đọc/ghi UTF-8 mặc định, không dính lỗi codepage như PowerShell) để áp lại đúng 1 thay đổi cần thiết (sửa `../../../ ` → `../../`) rồi ghi đè vào vị trí mới. Đã quét lại toàn bộ `mobile/src/app` tìm dấu hiệu lỗi encoding (`Ã`, `â€`...) — sạch hoàn toàn. Build mobile sạch.

**Bài học rút ra cho các lần sau**: KHÔNG dùng PowerShell `Get-Content`/`Set-Content` để sửa nội dung file có tiếng Việt mà không chỉ định rõ `-Encoding UTF8` ở **cả 2 đầu đọc và ghi** (ngay cả vậy vẫn có rủi ro với file không-BOM) — ưu tiên dùng công cụ Edit (xử lý đúng UTF-8 tự động) hoặc Node.js cho các thao tác hàng loạt trên nhiều file.

## 🔄 Thêm nút "Làm mới" (RefreshControl) + phát hiện lỗi NGHIÊM TRỌNG: giá/số lượng lệch đơn vị tính (2026-11-04)

**Theo yêu cầu**: thêm nút reload cho App Van-Sale, kiểm tra lại luồng lấy dữ liệu/xuất dữ liệu (tạo đơn) rồi push git.

**1. Thêm "kéo để làm mới" (pull-to-refresh)** cho 3 màn danh sách còn thiếu (Tổng quan đã có sẵn từ trước): `orders/index.js`, `customers/index.js`, `advance-return/index.js` — dùng `RefreshControl` chuẩn của React Native, chỉ hiện spinner toàn màn ở lần tải đầu, các lần sau kéo xuống là tự tải lại mà không mất danh sách đang xem.

**2. 🐛 LỖI NGHIÊM TRỌNG phát hiện khi test lại luồng tạo đơn**: giá tra về từ `/api/price-lists/lookup` là giá theo **đơn vị bán mặc định của sản phẩm (vd Hộp)**, nhưng số lượng bấm +/- trên app lại được gửi lên **KHÔNG kèm `uomId`** — backend hiểu "không chọn ĐVT" = số lượng đó tính theo **đơn vị cơ sở (Gói)** (quy ước có chủ đích, xem `UomConversionService`). Hậu quả: 1 đơn "bấm 3" bị tính tiền như 3 Hộp (135.000đ) nhưng tồn kho chỉ bị trừ như 3 Gói thay vì 36 Gói (3 Hộp × 12) — **sai lệch tới 12 lần** tùy sản phẩm (6 lần với nhóm Custas). Lỗi này tồn tại từ khi xây app (không phải do session trước), chỉ lộ ra khi test với sản phẩm có hệ số quy đổi ≠ 1.

**Đã sửa**: gửi kèm `uomId: product.saleUom.id` ở tất cả các điểm tạo/sửa/xuất hóa đơn:
- `preorder/new.js`, `preorder/review.js`, `preorder/edit.js` (Pre-order).
- `vansale/new.js`, `vansale/review.js`, `vansale/edit.js` (Van Sale).
- `vansale/invoice.js` (xuất hóa đơn Van Sale) — lấy đúng `uom` đã lưu trong đơn hàng gốc (không phải `saleUom` mặc định) để khớp đơn vị với số "còn lại" đang hiển thị.
- `preorder/[id].js` (xuất hóa đơn Pre-order) đã đúng từ trước (lấy `uom` từ Đơn giao hàng).

**Đã test lại toàn bộ chuỗi với bản đã sửa** (sản phẩm CP001, hệ số 12): tạo đơn 3 Hộp → `base_quantity` đúng = 36 gói, thành tiền 135.000đ (= 3×45.000) → xác nhận giao: Main −36 gói, Van +36 gói (đúng) → xuất hóa đơn: Van về lại mốc cũ, tổng tiền 145.800đ (135.000 + 8% thuế, khớp). Lặp lại test cho Van Sale (CP002, hệ số 6, 1 Hộp): base_quantity=6, Kho NV + Kho Van trừ đúng, tổng tiền hóa đơn khớp thuế. Đã dọn sạch dữ liệu test.

**2 lỗi dữ liệu phát hiện thêm trong lúc test (đã sửa)**:
- 4 sản phẩm (CP001/CP002/CT001/CT002) ở 2/3 bảng giá chỉ có duy nhất 1 dòng giá theo đơn vị "Cái" — **không hợp lệ** vì nhóm quy đổi của các sản phẩm này chỉ có Gói/Hộp/Thùng, làm tra giá lỗi 409 hoàn toàn (không tạo được đơn). Đã sửa 8 dòng giá "Cái" ở 2 bảng còn thiếu thành đúng giá Hộp (suy từ giá Hộp đã có ở bảng giá còn lại), xóa 4 dòng "Cái" vô dụng còn sót ở bảng giá gốc.
- Sản phẩm `SW001` (Kẹo Swing) chưa được gán nhóm quy đổi (`uom_group_id` NULL) dù đã có giá theo Gói/Thùng — đã gán vào nhóm `QC-SNACK` (Gói/Thùng) sẵn có, sửa luôn đơn vị bán mặc định về Gói.

**Ghi nhận, CHƯA sửa (ngoài phạm vi hôm nay)**: phát hiện cột "Sẵn sàng bán" ở Kho Van Hà Nội đang âm rất lớn (vd −638, −752) cho một số sản phẩm — do khối lượng đơn hàng lịch sử rất lớn của tv2 vượt xa tồn kho demo tại kho này, chặn không tạo được đơn Van Sale mới cho các sản phẩm đó. Đây là đặc điểm dữ liệu lịch sử (không phải lỗi logic — đã test riêng bằng cách tăng tạm tồn kho), cần tv2 xem lại cân đối tồn kho demo nếu muốn test Van Sale rộng hơn ở kho này.

## 📡 Realtime WebSocket cho Web ERP (yêu cầu giảng viên, V51 Realtime) — đã code xong (2026-11-05)

Triển khai đúng thiết kế đã chốt (xem mục "Yêu cầu Realtime" trước đó), có bổ sung theo yêu cầu cụ thể của người dùng: **thông báo phải nêu rõ loại giao dịch** (không chỉ tín hiệu rỗng như bản chốt gốc).

**Backend**:
- Thêm `spring-boot-starter-websocket`, `WebSocketConfig.java` (endpoint `/ws` SockJS, broker `/topic`).
- `SecurityConfig.java`: thêm `/ws/**` vào `permitAll` — kênh chỉ phát `{eventType, employeeName}`, KHÔNG có số liệu tồn kho thật, nên chấp nhận không xác thực để tránh phải tích hợp JWT vào STOMP handshake (đúng đơn giản hóa đã chốt).
- `InventoryEventPublisher.java` (mới, package `inventory.service`): bắn `{eventType: VAN_SALE|ADVANCE|RETURN, employeeName}` lên `/topic/inventory`.
- Gọi ở 3 chỗ: `VanSaleAdvanceService.confirm()`, `VanSaleReturnService.confirm()`, `InvoiceService.createVanSale()` — ngay sau khi lưu thành công.

**Frontend web** (`pages/inventory/Inventories/index.jsx`): cài `@stomp/stompjs` + `sockjs-client`, kết nối 1 lần khi mở trang, nhận tin hiệu thì `notification.open()` góc màn hình (nội dung: "[Tên NVBH] vừa tạo đơn Van Sale/phiếu Ứng hàng/phiếu Trả hàng") + tự gọi lại `loadData()` — không cần F5.

**Đã test qua API thật** (viết 1 script Node dùng `@stomp/stompjs` đóng vai "web" lắng nghe `/topic/inventory`, kích hoạt giao dịch thật qua API trong lúc lắng nghe): cả 3 loại sự kiện đều bắn tín hiệu đúng và nhận được trong vài trăm ms —
- Xác nhận Ứng hàng → nhận `{"eventType":"ADVANCE","employeeName":"Hoang Minh Binh (R-HN-01)"}`.
- Xác nhận Trả hàng → nhận đúng `{"eventType":"RETURN",...}`.
- Xuất hóa đơn Van Sale → nhận đúng `{"eventType":"VAN_SALE",...}`.

**Đối chiếu tồn kho sau mỗi giao dịch** (đúng yêu cầu "test từ app sang web xem đã trừ đúng kho chưa"): dùng cách đối chiếu sổ cái (`stock_transaction`) — tất cả khớp tuyệt đối, không lệch 1 gói nào ở cả 2 kho (Main/Van) lẫn Kho NV của nhân viên, cho cả 3 sản phẩm test với hệ số quy đổi khác nhau.

**Build**: backend `mvnw clean compile` sạch, frontend `npm run build` sạch (chỉ cảnh báo chunk lớn, không phải lỗi). Đã dọn sạch toàn bộ dữ liệu test (kể cả 1.000 gói dư sót lại từ lượt test trước chưa dọn hết, phát hiện qua đối chiếu sổ cái).

**Phạm vi (đúng thiết kế đã chốt)**: chỉ trang Tồn kho tự cập nhật — các trang khác (Đơn hàng, Khách hàng...) vẫn cần F5 như cũ, trừ khi được yêu cầu mở rộng thêm.

## 🐛 Lỗi thật: trang web trắng/đen hoàn toàn sau khi thêm Realtime (2026-11-05)

**Người dùng báo** (kèm ảnh Console): mở `localhost:5173` bị trắng/đen hoàn toàn, không lên giao diện gì — xảy ra ở cả Cốc Cốc lẫn trình duyệt nhúng VS Code (loại trừ được giả thuyết "do extension Cốc Cốc" từng nghi vấn trước đây).

**Nguyên nhân (lỗi của tôi, do mục Realtime ngay trên)**: Console báo `Uncaught ReferenceError: global is not defined` từ `sockjs-client.js`. Thư viện `sockjs-client` được viết cho môi trường Node.js, cần biến toàn cục `global` — trình duyệt không có biến này. Vite (khác Webpack) **không tự polyfill** `global`, nên lỗi này xảy ra ngay khi tải trang, **trước khi React kịp render gì cả** → toàn bộ trang trắng/đen, không chỉ riêng trang Tồn kho.

**Đã sửa**: `frontend/vite.config.js` thêm `define: { global: 'globalThis' }` — cách polyfill chuẩn, phổ biến cho đúng lỗi `sockjs-client` + Vite này. Restart lại Vite dev server (bắt buộc, thay đổi `vite.config.js` không tự áp dụng như sửa code thường). Build `npm run build` lại sạch.

**Bài học**: mọi thư viện mới thêm vào (đặc biệt loại vốn viết cho Node.js như `sockjs-client`) cần build/chạy thử thật trên trình duyệt trước khi báo xong — không chỉ dựa vào `npm run build` thành công (build không phát hiện được lỗi runtime kiểu này, lỗi chỉ lộ ra khi trang thực sự chạy trong trình duyệt).

## 🔄 Thêm nút "Làm mới" hiện rõ trên App + bỏ thao tác kéo xuống (2026-11-05)

**Phát hiện lúc kiểm tra nút reload**: trang Tồn kho + Xuất kho **bên web đã có sẵn** nút Làm mới (component `TableToolbar` dùng chung, đã gắn `onReload` từ trước) — không phải việc đang treo như ghi nhầm trước đó. Yêu cầu "thêm nút reload" thực ra chỉ còn thiếu bên **App**.

**Đã làm**:
- Thêm nút icon 🔄 (Ionicons `refresh`) hiện rõ ràng trên 4 màn: Tổng quan (`index.js`), Đơn hàng (`orders/index.js`), Khách hàng (`customers/index.js`), Ứng/Trả hàng (`advance-return/index.js`) — bấm vào gọi lại đúng hàm `load()` sẵn có của từng màn.
- Theo yêu cầu tiếp theo: **bỏ thao tác kéo xuống để làm mới** (`RefreshControl`) đã thêm trước đó ở 2026-11-04 — chỉ giữ lại nút bấm tường minh, tránh trùng lặp/gây nhầm lẫn.

## 🐛 tv2 báo lỗi: mở đơn giao hàng đã xong không thấy popup (2026-11-10)

**tv2 báo**: mở lại 1 đơn giao hàng đã tạo xong thì không thấy hiển thị gì, trong khi bên Đơn hàng bán bấm vào luôn ra popup xem lại.

**Nguyên nhân**: trang Đơn giao hàng (`frontend/src/pages/sales/DeliveryOrder/index.jsx`) tách riêng 2 nút — bút chì (Sửa) chỉ bấm được khi đơn còn `DRAFT` (`disabled={!isDraft}`), con mắt (Xem) thì luôn bấm được. Bên Đơn hàng bán chỉ có 1 nút bút chì, luôn bấm được (không DRAFT thì tự khóa form lại, không phải khóa cả nút). Tv2 quen thao tác kiểu Đơn hàng bán nên bấm nhầm vào bút chì đang bị khóa mờ của đơn đã CLOSED/CANCELLED → không có gì hiện ra.

**Đã sửa**: bỏ `disabled={!isDraft}` ở nút bút chì. Bấm vào bút chì: nếu còn DRAFT thì mở modal Sửa như cũ; nếu không còn DRAFT thì tự động mở popup Xem sẵn có (`openViewModal`) thay vì không làm gì. Nút con mắt giữ nguyên, không mất chức năng gì. Không đụng tới trang Hóa đơn (kiểm tra lại: chỉ có 1 nút Xem, luôn bấm được ở mọi trạng thái, không có lỗi tương tự).

## 🛡️ Lỗi thiết kế: chặn nhầm NVBH bán hàng dù đang cầm đủ tồn kho NV (2026-11-14)

**Người dùng báo** (kèm số liệu cụ thể): tồn kho nhân viên (Kho NV, sổ phụ riêng của từng NVBH trong Kho Van — xem `EmployeeStock.java`) đang có 20, nhưng đặt bán 1 hoặc 10 đều bị chặn "vượt Sẵn sàng bán". Truy ngược mới phát hiện đây là lỗi logic thật, không phải dữ liệu test cũ: `AvailabilityService.assertAvailable()` trước đây luôn kiểm tra đơn Van-Sales (loại `STANDARD`, xuất từ Kho Van) theo công thức "Sẵn sàng bán" **dùng chung cho cả kho** = Tồn thực tế Kho Van − tổng SL đang "Đã đặt hàng" của **mọi khách/mọi NVBH khác** tại kho đó — trong khi Kho NV chỉ là sổ phụ ghi riêng hàng của 1 NVBH, không liên quan gì đến đơn hàng của NVBH khác đang giữ chỗ chung ở Kho Van. Kiểm tra thực tế: 49 đơn PENDING/CONFIRMED lịch sử (không liên quan gì đến NVBH đang test) đã giữ chỗ tổng cộng 858 đơn vị cơ sở CP001 tại Kho Vận Hà Nội, khiến "Sẵn sàng bán" âm rất sâu dù NVBH đang cầm hàng thật trong tay.

**Đã sửa** (`AvailabilityService.assertAvailable`): thêm tham số `salesman` (Employee). Khi đơn là Van-Sales (`salesman != null` và kho xuất là loại `VAN`): kiểm tra đúng số lượng NVBH đó đang cầm (`EmployeeStockService.currentQuantity`) thay vì công thức tồn kho chung, thông báo lỗi riêng ("NVBH ... đang cầm ..."). Các luồng khác (Pre-order, Yêu cầu bán hàng — chỉ xuất từ Kho chính) giữ nguyên công thức cũ, truyền `salesman = null`. Đã cập nhật đủ 4 điểm gọi: `SalesOrderService.create/update/confirm` (truyền `order.getSalesman()`), `SalesRequestService.convert` (truyền `null`, vì Yêu cầu bán hàng chưa có khái niệm NVBH).

**Đã test qua API thật**: đặt 100 cái trong khi NVBH chỉ cầm 7 → bị chặn đúng với thông báo mới; đặt 5 cái → tạo thành công (SO7453), sau đó xóa dọn dữ liệu test. Build backend sạch (`mvnw -q compile -o`), đã restart backend và test trực tiếp qua curl.

**Bù tồn kho demo tạm thời (không phải sửa code, không commit)**: cộng thêm 3.000 đơn vị/sản phẩm vào `stock` tại Kho Vận Hà Nội cho cả 13 sản phẩm (ghi đúng qua `stock_transaction`, `type=IN`, `reference_type=SEED_ADJUSTMENT`) để vượt qua khoản 858 đơn vị tồn đọng lịch sử, phục vụ test rộng hơn. Lưu ý: việc này không thay thế việc sửa logic trên — logic chỉ áp dụng cho kiểm tra Van-Sales, các luồng khác (Pre-order...) vẫn dùng tồn kho theo kho như cũ nên vẫn hưởng lợi từ khoản bù này khi test.

## 🐛 3 lỗi nhỏ phát hiện khi rà lại App Van-Sale/Pre-order (2026-11-14)

**1. Ngày không hợp lệ làm lộ lỗi hệ thống**: ô ngày giao hàng Pre-order trên app chấp nhận chuỗi ngày sai (vd `2026-14-11`), backend ném thẳng lỗi parse `LocalDate` của Jackson ra cho người dùng (dạng exception thô, không phải thông báo tiếng Việt). Đã sửa 2 phía: thêm `mobile/src/utils/date.js` (`isValidDateString`) validate trước khi gửi ở `preorder/new.js`, `preorder/edit.js`, `preorder/review.js`; thêm `@ExceptionHandler(HttpMessageNotReadableException.class)` vào `GlobalExceptionHandler.java` trả thông báo tiếng Việt thân thiện thay vì lộ exception (áp dụng cho mọi API, không riêng Pre-order). Đã test qua curl xác nhận thông báo sạch.

**2. Tạo đơn xong tưởng như không có gì xảy ra**: `preorder/review.js` và `vansale/review.js` dùng `router.dismissAll()` sau khi tạo đơn thành công — hàm này chỉ lùi về màn đầu tiên của Stack lồng nhau (`new`), không thoát hẳn ra ngoài, nên đơn mới tạo xong không thấy hiển thị ở đâu. Đã sửa sang `router.dismissTo('/orders')` — về thẳng tab Đơn hàng, thấy ngay đơn vừa tạo trong danh sách.

**3. Tên khách hàng dài bị cắt mất ở danh sách chip chọn khách hàng**: `preorder/new.js`, `preorder/edit.js`, `vansale/new.js`, `vansale/edit.js` dùng `FlatList` cuộn ngang, tên dài bị tràn ra ngoài màn hình mà không rõ là có thể cuộn tiếp. Đã sửa cả 4 file: thay bằng `View` tự xuống dòng (`chipWrap`: `flexDirection:'row', flexWrap:'wrap'`) để luôn thấy đủ tên.

**Ngoài ra** (trang Tồn kho web, `pages/inventory/Inventories/index.jsx`): tín hiệu Realtime WebSocket gọi `loadDataRef.current()` nhưng bị cache GET phía client (`axiosClient.js`, TTL 2 phút, chỉ tự xóa khi chính tab đó tự sửa dữ liệu — không biết được giao dịch từ App trên máy khác) trả về dữ liệu cũ. Đã thêm `{ skipCache: true }` vào cả 6 lệnh gọi `axiosClient.get(...)` trong `loadData()` của trang này.

Build mobile (`npx expo export`) sạch.

## 🔐 Hệ thống Phân quyền chi tiết (trang × hành động) theo từng người dùng (2026-11-23 → 2026-11-24)

Trước đây phân quyền chỉ thô theo Role (ADMIN/SALES_STAFF/WAREHOUSE_MANAGER), không chỉnh được riêng từng người. Đã xây hẳn 1 lớp phân quyền chi tiết đè lên trên, không bỏ Role cũ:

**Backend**:
- `PermissionCatalog.java` (mới) — nguồn duy nhất định nghĩa **~24 trang × hành động = 171 quyền**, chia 7 nhóm ưu tiên (Bán hàng, Giao hàng, Hóa đơn, Trả hàng, Kho, Danh mục, Hệ thống), expose qua `GET /api/permissions/catalog`.
- `user` thêm cột `permissions` (danh sách mã, phân cách dấu phẩy). **ADMIN luôn tự động có toàn bộ quyền** (không đọc cột này). User mới (không phải ADMIN) mặc định được cấp quyền **đúng theo phạm vi công việc của Role**: `SALES_STAFF` toàn quyền nhóm Bán hàng (gồm cả Giao hàng/Hóa đơn/Trả hàng khách) + chỉ xem Danh mục; `WAREHOUSE_MANAGER` toàn quyền nhóm Kho + riêng Giao hàng + chỉ xem Danh mục — không ai được tự động đụng vào nhóm không thuộc phạm vi của mình. Riêng nhóm Hệ thống vẫn luôn là sân riêng của ADMIN.
- `CustomUserDetailsService` nạp thêm `GrantedAuthority "PERM_xxx"` từ quyền của user; `SecurityConfig` viết lại từ kiểm tra theo Role (thô) sang kiểm tra đúng từng hành động cụ thể cho 24 trang thuộc 7 nhóm trên — các trang khác giữ nguyên hành vi Role cũ.
- `PUT /api/users/{id}/permissions` (chỉ ADMIN) để admin tự tay cấp thêm/bớt riêng từng người ngoài phạm vi mặc định. Migration `V57`-`V60` (thêm cột + backfill toàn bộ user hiện có, không ai bị mất quyền đang dùng).

**Frontend**: `PermissionsModal.jsx` (cây checkbox 2 cột, cạnh nút Sửa ở trang Người dùng) + `hasPermission()` trong `utils/auth.js`, gắn vào nút Thêm/Sửa/Duyệt/Hủy/Xóa thật của toàn bộ 24 trang thuộc 7 nhóm (thay các chỗ dùng `hasAnyRole`/`canWrite` thô trước đó). Đổi tên menu "Phân quyền" (`/roles`, chỉ là CRUD tên 3 Role) thành **"Vai trò (Role)"** để không nhầm với nút "Phân quyền" thật ở trang Người dùng.

**Đã test qua API thật**: đăng nhập 3 Role, gọi trực tiếp từng endpoint đúng/sai quyền; tạo user mới theo từng Role kiểm tra đúng bộ quyền cấp ra (`SALES_STAFF` 49 mã, `WAREHOUSE_MANAGER` 56 mã). Build sạch cả Backend lẫn Frontend.

**Lưu ý vận hành**: phiên đăng nhập cũ trên trình duyệt cần đăng xuất/đăng nhập lại để có dữ liệu quyền mới (token cũ không tự có `PERM_xxx` mới cấp).

## 🐛 Lỗi thật nghiêm trọng: race condition "lost update" khi 2 giao dịch cùng lúc trừ/cộng tồn kho (2026-11-24)

**Phát hiện qua test thật** (không phải suy đoán): mô phỏng 2 nhân viên cùng lúc xác nhận xuất kho khi kho chỉ còn đúng 1 đơn vị tồn → **cả 2 đều báo "thành công"**, phá vỡ bất biến bắt buộc "tồn kho = tổng `stock_transaction`". Nguyên nhân: `StockService`/`EmployeeStockService` đọc-rồi-ghi (`increase`/`decrease`/`adjust`) không khóa dòng đang sửa — 2 giao dịch cùng đọc trúng 1 giá trị cũ, giao dịch ghi sau đè mất tác dụng của giao dịch trước (lost update).

**Đã sửa**: đổi sang đọc có khóa `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE` qua `@Lock` của Spring Data JPA) — thêm `StockRepository.findWithLockByProductIdAndWarehouseId()` và `EmployeeStockRepository.findWithLockByEmployeeIdAndProductId()`, dùng trong `findOrCreateStock()`/`findOrCreate()`/`decrease()` của cả 2 service. Giao dịch sau phải đợi giao dịch trước commit xong mới được đọc, nên luôn thấy đúng số liệu mới nhất và bị chặn đúng nếu không đủ tồn. Áp dụng cho cả `EmployeeStockService` ("Kho NVBH") vì có cùng lỗ hổng y hệt (2 thao tác App Van-Sale của cùng 1 NVBH chạm vào nhau gần như cùng lúc, vd Ứng hàng + xuất Hóa đơn Van-Sale chồng lắp).

**Đã test lại qua API thật**: lặp lại đúng kịch bản trên sau khi sửa → đúng 1 request "thành công", request còn lại bị từ chối `409 "Không đủ tồn kho..."`. Dọn sạch dữ liệu test (GoodsIssue tạo để test + khôi phục tồn kho) ngay sau khi xác nhận.

## 🔔 Thêm icon chuông thông báo lưu lịch sử trên Header (web) (2026-11-24)

**Yêu cầu**: trước đây tín hiệu Realtime WebSocket chỉ hiện toast rồi mất, không xem lại được. Cần 1 icon chuông cạnh Avatar, lưu lại thông báo đã hiện, có ngày giờ, **không được xóa**.

**Đã làm** (`AppLayout.jsx`, chỉ frontend — không đổi backend): nghe cùng topic WebSocket `/topic/inventory` như `Inventories/index.jsx` nhưng gắn ở Header (luôn mount mọi trang, không chỉ riêng trang Tồn kho) — mỗi tín hiệu Realtime vừa hiện toast vừa lưu vào danh sách (tối đa 30 tin, kèm ngày giờ tạo `toLocaleString('vi-VN')`), có Badge đếm số chưa xem (tự đánh dấu đã đọc khi mở Popover), lưu `localStorage` để sống sót qua F5. **Không có nút xóa** theo đúng yêu cầu.

## 🧮 Kiểm kê kho: hết NaN cột Chênh lệch + đồng bộ Kho NVBH + sắp xếp phiếu mới lên trang 1 (2026-11-24)

**3 lỗi người dùng báo, đã sửa cả 3**:
1. **NaN ở cột "Chênh lệch"** khi bấm "Thêm sản phẩm" vào phiếu kiểm kê đang tạo — modal thêm dòng trước đây thiếu `systemQuantity` nên không tính được. Đã sửa: Frontend đọc thêm `/stock` để hiển thị đúng "Tồn hệ thống" ngay khi thêm dòng.
2. **Duyệt phiếu kiểm kê ở kho loại VAN có gán "Nhân viên kiểm kê" không đồng bộ sang App Van-Sale**: `StockTakeService.approve()` trước đây chỉ cập nhật `Stock` (đúng cho Web) nhưng không đụng gì `EmployeeStock` ("Kho NVBH") của nhân viên đó, làm App Van-Sale bị lệch tồn so với Web. Đã sửa: thêm `EmployeeStockService.adjustDelta()` (áp dụng đúng phần **chênh lệch** — khác `increase`/`decrease` vốn chặn âm tồn, ở đây được phép giảm vì là điều chỉnh theo kiểm đếm thực tế) — gọi song song với `StockService.adjust()` trong cùng `approve()`, giữ đúng bất biến tổng Kho NVBH cùng chi nhánh = Stock của Kho Van.
3. **Phiếu kiểm kê mới tạo/sửa nằm cuối trang 2 thay vì lên ngay trang 1**: backend trả về theo thứ tự `id` tăng dần (đúng thứ tự tạo) — đã sắp lại mới nhất lên đầu danh sách ở Frontend (`sort((a,b) => b.id - a.id)`) để phiếu vừa Lưu xuất hiện ngay trang 1. Nhân tiện format số (`toLocaleString('vi-VN')`) cho 3 cột Tồn hệ thống/Tồn thực tế/Chênh lệch trong modal (trước đó hiện số thô, dễ nhầm dấu `.` ngăn cách hàng nghìn).

**Đã test qua API thật**: phiếu kiểm kê kho Van có gán nhân viên → duyệt → cả `Stock` lẫn `EmployeeStock` cùng tăng đúng delta kỳ vọng (+7 trong lần test). Dọn sạch dữ liệu test ngay sau khi xác nhận.

## 🖥️ Đơn hàng bán: fix bảng bị cột Trạng thái che khuất (2026-11-24)

**Người dùng báo** (kèm ảnh): bảng đơn hàng bán hiển thị không đầy đủ, cột "Trạng thái" bị panel "Thao tác" (cột `fixed: 'right'`) đè/cắt mất 1 phần.

**Nguyên nhân**: `scroll={{ x: 'max-content' }}` kết hợp cột `fixed: 'right'` tính sai độ rộng vùng cuộn trong AntD Table, khiến panel fixed đè lên cột ngay trước nó. **Đã sửa**: đổi sang số cụ thể `scroll={{ x: 1250 }}` (tổng width các cột khai báo + dư) — đúng cách `PrintedNote/index.jsx` đã xử lý từ trước, không phải lỗi mới phát sinh riêng ở trang này.

## 🗺️ Route Master: điền dữ liệu "Tuần trong tháng" còn thiếu (2026-11-24, chỉ sửa dữ liệu, không sửa code)

**tv2 báo qua Zalo**: cột "Tuần trong tháng" (`visit_weeks`, lịch ghé thăm khách hàng theo tuyến) không load lên cho phần lớn khách hàng. Kiểm tra DB: **499/500 dòng `route_master_outlet` có `visit_weeks` = NULL** — không phải lỗi code (tính năng chọn tuần bằng checkbox đã code đúng từ commit `30ce290`), chỉ là dữ liệu demo chưa được nhập đầy đủ.

**Đã làm**: viết script tái hiện đúng thuật toán ISO-week-of-month mà Frontend dùng, gán `visit_weeks` (dạng CSV số tuần ISO, vd `"2,6,10,15,..."`) cho 499 dòng còn thiếu bằng UPDATE SQL trực tiếp theo quy luật xác định (theo `id`) — không đổi code gì. Verify lại qua API thật: khách hàng đúng tuyến/trái tuyến hiển thị đúng khi tạo Đơn hàng bán (`CustomerRouteInfoDto`/`computeVisitType()`).

## 📦 Ứng hàng: đổi sang luồng "App gửi yêu cầu → Web xác nhận mới chuyển tồn kho" (2026-11-28, **CHƯA COMMIT**)

**Yêu cầu**: trước đây App Van-Sale bấm "Ứng" là tự tạo + tự xác nhận luôn trong 1 lần gọi API (`VanSaleAdvanceService.confirm()` chạy ngay sau `create()`), không ai xét duyệt ở giữa. Cần đổi: App chỉ **gửi yêu cầu**, phải có người xác nhận di chuyển tồn kho (thủ kho trên Web) mới thực sự chuyển tồn, và màn xác nhận phải thấy đầy đủ nhân viên/đơn hàng/ngày giờ ứng hàng.

**Phát hiện quan trọng trước khi sửa**: backend **đã sẵn** status `DRAFT`/`CLOSED` + endpoint `/confirm` riêng (không cần đổi gì backend nghiệp vụ) — chỉ là Mobile đang tự chuỗi gọi `create` rồi `confirm` ngay lập tức, và Web chưa có trang quản lý nào cho luồng này cả (chỉ có toast thoáng qua).

**Đã sửa**:
- **Mobile** (`advance-return/new.js`): bỏ bước tự gọi `/confirm` ngay sau `create` — **chỉ áp dụng cho mode Ứng hàng** (Trả hàng giữ nguyên tự xác nhận như cũ, theo đúng yêu cầu). Đổi nút thành "Gửi yêu cầu Ứng hàng", báo `Alert` "Đã gửi yêu cầu, chờ kho xác nhận" thay vì quay lại ngay không có thông báo gì. Cập nhật lại comment ở `index.js`/`[id].js` cho đúng hành vi mới (2 mode giờ khác nhau).
- **Backend**: thêm quyền mới `van_sale_advance:confirm` (`PermissionCatalog.java`) + ràng buộc riêng endpoint `POST /api/van-sale-advances/*/confirm` trong `SecurityConfig.java` (chỉ chặn riêng `/confirm`, **không** đụng GET/POST/PUT/DELETE khác để không phá luồng App đang gọi không cần quyền riêng).
- **Web**: trang mới **"Ứng hàng"** (`pages/inventory/VanSaleAdvance/index.jsx`, route `/inventory/van-sale-advance`, menu nhóm Tồn kho — bàn với người dùng trước, chốt **tách trang riêng** giống mẫu Phiếu xuất kho thay vì gộp vào trang "Xác nhận di chuyển hàng tồn kho" sẵn có, vì 2 loại phiếu khác cột dữ liệu). Bảng hiển thị: Số phiếu, **Nhân viên**, **Ngày giờ tạo** (`createdAt` đầy đủ, không chỉ ngày), số sản phẩm (xem chi tiết qua expandable row), trạng thái (Chờ xác nhận/Đã duyệt), nút **"Xác nhận"** (có `Popconfirm`) → gọi `/van-sale-advances/{id}/confirm`.

**Đã test qua API thật** (mô phỏng đúng luồng App → Web): tạo phiếu Ứng hàng → đúng `DRAFT`, **tồn kho chưa đổi gì**; list hiển thị đủ nhân viên/ngày giờ/sản phẩm; bấm Xác nhận (mô phỏng thủ kho) → đúng `CLOSED`, tồn kho Main −1 / Van +1, Kho NVBH +1 — khớp đúng bất biến nghiệp vụ. Dọn sạch dữ liệu test ngay sau khi xác nhận (xóa phiếu test + transaction liên quan, khôi phục đúng tồn kho gốc).

## 🐛 Ứng hàng: sửa tiếp 2 lỗi phát sinh ngay sau khi làm xong + phân quyền SALES_STAFF thiếu `stock:view` (2026-11-28, CHƯA COMMIT)

Sau khi làm xong mục "Ứng hàng" ở trên, người dùng test thật bằng tài khoản `sale01` phát hiện thêm 3 lỗi, sửa luôn trong cùng phiên:

**1. `sale01` (Role `SALES_STAFF`) bị 403 "Ban khong co quyen thuc hien thao tac nay" khi mở màn Ứng/Trả trên App** — màn này gọi `GET /api/stock` để hiện cột "Tồn NPP", nhưng hệ thống phân quyền chi tiết (đợt 23-24/11) chỉ cấp `stock:view` cho `WAREHOUSE_MANAGER`, không cấp cho `SALES_STAFF` (lỗ hổng thiết kế: lúc làm phân quyền chỉ tính cho Web, quên App cũng cần xem tồn để tham khảo). **Đã sửa**: `PermissionCatalog.defaultCodesForRole()` thêm `stock:view` vào bộ mặc định của `SALES_STAFF`; migration `V61__sales_staff_stock_view.sql` backfill cho user `SALES_STAFF` hiện có (chỉ THÊM nếu chưa có, không ghi đè quyền admin đã tùy chỉnh tay).

**2. Tạo phiếu Ứng hàng xong không thấy thông báo về Web, phiếu cũng không hiện trong danh sách Web** — 2 nguyên nhân riêng biệt: (a) `InventoryEventPublisher.publish()` chỉ được gọi ở `confirm()` (vô nghĩa vì giờ chính thủ kho tự bấm, không cần tự báo cho mình) — **đã dời sang gọi ở `create()`** (đúng lúc "có yêu cầu mới cần xác nhận"); (b) trang Web lọc theo chi nhánh dựa vào `employee.user.branch` — nhưng field này **luôn NULL** với NVBH thật (chi nhánh suy động từ Tuyến bán hàng, không lưu cố định) nên bộ lọc luôn loại hết dữ liệu. **Đã sửa đúng gốc** (không phải bỏ lọc): `VanSaleAdvanceService.findAll()/findById()` tự "patch" `employee.user.branch` bằng chi nhánh suy ra được (giống `EmployeeService.findByCurrentUser()` đã làm cho App) trước khi trả JSON — phải thêm `@Transactional(readOnly = true)` vì việc suy chi nhánh có thể lazy-load `RouteSalesmanAssignment.routeMaster`, nếu không có session đang mở sẽ ném `LazyInitializationException` (gặp thật lúc test). Thêm `branchId` vào mọi tín hiệu Realtime (`InventoryEventPublisher`) để Web/App lọc đúng chi nhánh, không hiện thông báo/đơn của chi nhánh khác (yêu cầu rõ của người dùng).

**3. Trang Ứng hàng Web không tự tải lại khi có phiếu mới** — thiếu kết nối WebSocket lắng nghe `eventType=ADVANCE` để tự `loadData()` (trang Tồn kho đã có từ trước, trang Ứng hàng mới tạo quên thêm) — đã bổ sung, cùng `skipCache: true` cho GET (tránh cache 2 phút của `axiosClient.js` trả dữ liệu cũ khi giao dịch đến từ thiết bị khác).

**Đã test qua API thật** (gồm cả kết nối WebSocket thật bằng script Node): tạo phiếu → nhận đúng tín hiệu kèm `branchId`; xác nhận → `GET /van-sale-advances` trả đúng `employee.user.branch` khác nhau theo từng nhân viên (NV Hà Nội → "Chi nhánh Hà Nội", NV TP.HCM → "Chi nhánh TP.HCM"). **Lỗi thao tác của tôi**: lúc dọn dữ liệu test đã lỡ tay xóa nhầm 1 phiếu thật người dùng tự tạo để test (`UH0014`) thay vì phiếu test của chính mình — phiếu đó còn DRAFT nên không ảnh hưởng tồn kho, nhưng đã mất, người dùng cần tạo lại nếu muốn xem lại đúng phiếu đó.

## 🔔 App Van-Sale: thông báo hệ thống (kiểu Android) + icon chuông ở "Tổng quan" khi Ứng hàng được xác nhận (2026-11-28, CHƯA COMMIT)

**Yêu cầu**: khi thủ kho xác nhận phiếu Ứng hàng trên Web, App của đúng NVBH đó phải tự báo (không cần F5/mở lại màn), kiểu thông báo hệ thống Android thật, kèm icon chuông góc trên-phải màn "Tổng quan".

**Quyết định kỹ thuật quan trọng (đã hỏi người dùng trước khi làm)**: danh sách thông báo trên App **chỉ lưu trong bộ nhớ** (mất khi tắt hẳn app) — người dùng chọn phương án này để **tránh phải thêm `AsyncStorage`** (thư viện có native code, sẽ bắt buộc phải dùng dev build thay vì Expo Go để test từ nay về sau). Nhờ vậy toàn bộ tính năng vẫn test được qua Expo Go bình thường.

**Đã làm**:
- Backend: thêm endpoint WebSocket thứ 2 **`/ws-native`** (KHÔNG qua SockJS — `sockjs-client` phụ thuộc API trình duyệt, không chạy được trong React Native; `/ws-native` là native WebSocket thuần, dùng chung broker `/topic/inventory` với Web). `InventoryEventPublisher` thêm `employeeId` + `docNumber` vào mọi tín hiệu. Thêm eventType mới **`ADVANCE_CONFIRMED`** (phát ở `confirm()`, nhắm đúng NVBH có phiếu vừa duyệt).
- App: cài `expo-notifications` + `@stomp/stompjs`. `ctx/NotificationContext.js` (mới) — kết nối `/ws-native`, lọc đúng `ADVANCE_CONFIRMED` của chính mình, hiện thông báo hệ thống (`Notifications.scheduleNotificationAsync`) + lưu danh sách trong Context. Icon chuông + badge đếm chưa đọc ở `(app)/index.js` (Tổng quan), bấm vào mở Modal xem lại lịch sử.
- **Bug đã biết của Expo Go SDK 58 gặp phải** (`expo/expo#53907`, Expo chưa fix): `Notifications.setNotificationChannelAsync()` ném `NullPointerException` khi chạy trong Expo Go (local notification thì vẫn chạy được bình thường, chỉ riêng API đọc/ghi channel bị lỗi) — đã bọc try/catch, để thư viện tự dùng channel dự phòng "Miscellaneous" khi gửi thông báo.

**Đã test qua API/WebSocket thật** (script Node dùng `@stomp/stompjs` nối thẳng `/ws-native` không qua SockJS, y hệt cách App sẽ làm): tạo phiếu → nhận `eventType=ADVANCE`; xác nhận → nhận đúng `eventType=ADVANCE_CONFIRMED` kèm đúng `employeeId`/`docNumber`. Verify bundle Android build sạch qua Metro sau mỗi lần sửa.

## 👁️ Ứng hàng: thêm nút "Xem" chi tiết đầy đủ 1 phiếu (2026-11-28, CHƯA COMMIT)

**Yêu cầu**: trang Ứng hàng Web cần 1 nút "Xem" rõ ràng (thay vì phải bấm mở rộng dòng) để biết chính xác NVBH đã tạo phiếu với sản phẩm/số lượng nào.

**Đã làm**: thêm icon "Xem" (con mắt) cạnh nút "Xác nhận" ở cột Thao tác, mở Modal hiển thị đầy đủ: Số phiếu, Trạng thái, Nhân viên, Chi nhánh, Ngày giờ tạo, Ngày chứng từ, Lý do, Ghi chú, và bảng chi tiết sản phẩm (Sản phẩm/Số lượng/ĐVT) kèm tổng số lượng. Bỏ hẳn cách "bấm vào dòng để mở rộng" cũ (gộp luôn vào Modal mới, tránh 2 cách xem trùng nhau gây rối).

## 💰 App Van-Sale: hiện đúng tiền thuế ở các màn tạo/xem đơn hàng (2026-11-28, CHƯA COMMIT)

**Người dùng báo**: App chỉ hiện giá gốc chưa tính thuế (đúng - xác nhận qua khảo sát code: `vansale/new.js`, `preorder/new.js`, `vansale/review.js`, `preorder/review.js`, `vansale/[id].js`, `preorder/[id].js` đều tính tổng tiền kiểu `quantity * unitPrice` thuần, không có field thuế nào — trong khi backend `InvoiceService.java` đã tính thuế đầy đủ từ trước, chỉ App không hiển thị theo).

**Đã sửa**: thêm `mobile/src/utils/pricing.js` (dùng chung) - `taxRateOf(product)` đọc `product.saleTaxGroup.ratePercent` (đã xác nhận field này có sẵn trong mọi API response App đang dùng, không cần gọi thêm API nào), `computeLine()` tính đúng công thức y hệt backend (`subtotal = qty*unitPrice`, `tax = subtotal*rate/100`, `total = subtotal+tax`). Áp dụng cho cả 6 màn: giỏ hàng (tổng tiền đã gồm thuế), màn Xem lại (thêm cột Thuế % + 3 dòng tổng Tiền hàng/Tiền thuế/Tổng cộng, đúng cách trang Hóa đơn Web đang hiển thị), màn chi tiết đơn (tương tự).

**Đã test qua API thật** (dữ liệu thật của `sale01`): CP001 (VAT 8%), đơn giá 45.000đ/Hộp × 2 → Tiền hàng 90.000đ + Tiền thuế 7.200đ = Tổng cộng 97.200đ - khớp đúng công thức. Lưu ý: Đơn hàng bán (SalesOrder) **không lưu thuế** (`totalAmount` vẫn là tiền trước thuế, đúng thiết kế sẵn có) - thuế chỉ thật sự được tính và lưu khi xuất Hóa đơn; con số App hiển thị ở màn tạo/xem đơn chỉ là **xem trước** số tiền sẽ bị tính khi xuất hóa đơn sau này, không phải số lưu trên chính đơn hàng.

## 🐛 Lỗi thật nghiêm trọng phát hiện khi test thuế: tạo Đơn hàng bán cho khách ĐÚNG TUYẾN trả về JSON hỏng dù đơn đã tạo thành công (2026-11-28, CHƯA COMMIT)

**Phát hiện khi test tính thuế trên App** (không liên quan gì thuế): `POST /api/sales-orders` cho khách hàng có khớp Tuyến bán hàng trả lỗi `"Loi he thong: Type definition error: [simple type, class org.hibernate.proxy.pojo.bytebuddy.ByteBuddyInterceptor]"` - nhưng kiểm tra lại bằng `GET /api/sales-orders/{id}` thì **đơn đã được tạo thành công thật sự** trong DB (status PENDING, dữ liệu đầy đủ, serialize bình thường). Hậu quả thực tế nếu không phát hiện: NVBH bấm "Hoàn tất & Gửi dữ liệu" trên App sẽ thấy báo lỗi như chưa gửi được, dễ bấm lại gây tạo trùng đơn - dù đơn đầu đã tạo xong.

**Nguyên nhân** (xác định rõ qua điều tra kỹ): `RouteMasterOutlet.routeMaster` là quan hệ **`FetchType.LAZY` DUY NHẤT** trỏ về `RouteMaster` trong toàn bộ dự án (mọi quan hệ khác đều cố ý để `EAGER`, đúng quy ước bắt buộc của dự án vì `open-in-view: false`). Khi `CustomerService.findRouteInfo()` (gọi từ trong `SalesOrderService.create()`, cùng 1 transaction/Hibernate Session) chạm vào `outlet.getRouteMaster()`, nó tạo ra 1 proxy Hibernate cho `RouteMaster` - proxy này bị "dính" vào bộ nhớ đệm (identity map) của session đó, nên lệnh `routeMasterRepository.findById()` gọi ngay sau đó (trong `SalesOrderService.applyDto()`) trả về lại CHÍNH proxy đó thay vì load entity thật, rồi gán thẳng vào `SalesOrder.routeMaster`. Sau khi transaction đóng (`open-in-view: false`), Jackson cố serialize response thì gặp đúng cái proxy chưa được xử lý này và báo lỗi - dù dữ liệu đã lưu DB thành công từ trước đó rồi (lỗi chỉ xảy ra ở bước serialize response trả về, không phải ở bước lưu).

**Đã sửa**: đổi `RouteMasterOutlet.routeMaster` từ `FetchType.LAZY` sang `FetchType.EAGER` (khớp đúng quy ước của toàn bộ phần còn lại trong dự án) - loại bỏ hẳn nguồn gốc proxy này.

**Đã test lại đúng y hệt kịch bản gây lỗi ban đầu** (tạo đơn Van Sale cho khách `Do Van Nam` - đúng Tuyến `R-HCM-01` - với NVBH `sale01`): JSON trả về hợp lệ hoàn toàn, `routeMaster` lên đúng `R-HCM-01`. Dọn sạch đơn test ngay sau khi xác nhận.

## 📌 Tổng kết các việc CHƯA COMMIT trong phiên 2026-11-28 (cần push sau khi xác nhận ổn định)

1. Ứng hàng: luồng xác nhận riêng (App gửi yêu cầu → Web xác nhận), kèm 3 lỗi sửa tiếp + phân quyền `stock:view` cho `SALES_STAFF` (V61).
2. App Van-Sale: thông báo hệ thống + icon chuông "Tổng quan" khi Ứng hàng được xác nhận.
3. Trang Ứng hàng Web: thêm nút "Xem" chi tiết.
4. App Van-Sale: hiện đúng tiền thuế ở các màn tạo/xem đơn.
5. Fix lỗi JSON hỏng khi tạo Đơn hàng bán cho khách đúng tuyến (`RouteMasterOutlet` LAZY→EAGER).

Tất cả đã test qua API/WebSocket thật, build backend + bundle mobile đều sạch - **chưa chạy `git commit`/`push` nào trong phiên này**, cần người dùng xác nhận trước khi đẩy lên.

## 📱 App Van-Sale: bỏ tiêu đề bị lặp đôi + icon menu (3 gạch) thay nút Đăng xuất (2026-11-28, CHƯA COMMIT)

**Người dùng báo** (kèm ảnh): 3/4 tab chính (Khách hàng, Đơn hàng, Ứng/Trả) hiện **2 dòng tiêu đề giống nhau** (vd "Khách hàng" rồi lại "Khách hàng"). Nguyên nhân: `(app)/_layout.js` dùng `Tabs` với `title` cho mỗi tab → tự tạo 1 header gốc, trong khi chính màn hình (hoặc Stack con của `advance-return`) LẠI tự vẽ thêm 1 tiêu đề riêng trong nội dung - thành ra lặp đôi. Tổng quan không bị lặp (không có tiêu đề phụ) nhưng người dùng vẫn muốn bỏ luôn dòng tiêu đề gốc của Tab cho gọn.

**Đã sửa**: `(app)/_layout.js` thêm `headerShown: false` vào `screenOptions` - tắt hẳn header tự động của Tab, giữ lại đúng 1 tiêu đề (của chính màn hình, hoặc của Stack con `advance-return/_layout.js`). Thêm `SafeAreaView` (từ `react-native-safe-area-context`, đã có sẵn trong dependency, không cần cài thêm) cho 3 màn Tổng quan/Khách hàng/Đơn hàng để nội dung không bị tràn lên sát status bar khi mất header gốc.

**Đồng thời theo yêu cầu**: đổi nút "Đăng xuất" (chữ, luôn hiện) ở màn Tổng quan thành **icon 3 gạch (☰)** - bấm vào mở menu nhỏ góc trên-phải (kiểu app hiện nay) chứa mục "Đăng xuất", thay vì hiện chữ thẳng ngoài Header.

## 🔍 App Van-Sale: hiện "đang ở bước nào" + thêm bộ lọc cho Đơn hàng và Khách hàng (2026-11-28, CHƯA COMMIT)

**Yêu cầu nối tiếp cuộc trao đổi về đơn `SO007206`**: người dùng hỏi tại sao đơn "Đã xác nhận" (chỉ là trạng thái Đơn hàng bán) vẫn còn nút "Xác nhận giao hàng" - giải thích đây là 2 bước khác nhau trong chuỗi SO→DO→Hóa đơn (không phải lỗi). Người dùng sau đó hỏi tiếp: "làm sao biết đơn nào đang ở bước nào" mà không cần bấm vào từng đơn - yêu cầu thêm hiển thị + bộ lọc.

**Đã làm**:
- Backend: thêm 1 API nhẹ `GET /api/delivery-orders/status-by-sales-order` (`DeliveryOrderRepository.StatusBySalesOrder` - chỉ 2 cột `salesOrderId`+`status`, loại trừ CANCELLED) - không tải toàn bộ Đơn giao hàng (tránh lặp lại lỗi hiệu năng từng gặp trước đây).
- App, `orders/index.js`: gộp 3 nguồn dữ liệu (Đơn hàng bán + trạng thái Đơn giao hàng (API mới) + danh sách đơn đã có Hóa đơn (`/invoices/active-sales-order-ids` có sẵn)) để tính **"bước hiện tại"** cho từng đơn, hiện dòng màu riêng: Chờ xác nhận / Đã duyệt - chờ tạo đơn giao hàng / Đang chờ giao hàng / Đã giao - chờ xuất hóa đơn / Hoàn tất (đã xuất hóa đơn) / Đã hủy. Thêm ô tìm kiếm (số đơn/tên khách hàng) + hàng chip lọc nhanh theo bước.
- App, `customers/index.js`: thêm ô tìm kiếm theo tên/mã/địa chỉ (danh sách có tới 480 khách hàng, trước đó phải cuộn tay).

**Phát hiện thêm 1 lỗi dữ liệu + 1 lỗ hổng logic khi test tính năng trên**: đơn `SO006438` (Sáp Di Bình) bị bộ lọc xếp vào "Hoàn tất" dù màn Chi tiết đơn vẫn hiện "Bước tiếp: tạo Đơn giao hàng" - kiểm tra DB thấy đơn này **đã có Hóa đơn hiệu lực** (`HD003887`) nhưng **không hề có Đơn giao hàng nào** (`delivery_order_id = NULL`, không có dòng `delivery_order` tương ứng) - đây là dữ liệu cũ/bất thường (có thể từ thời trước khi tách riêng bước Đơn giao hàng), không phải lỗi logic mới. Nhưng từ đó lộ ra 1 lỗ hổng thật: màn Chi tiết đơn Pre-order (`preorder/[id].js`) **chỉ kiểm tra "có Đơn giao hàng chưa"** để quyết định hiện nút gì, quên kiểm tra "đã có Hóa đơn chưa" - nên vẫn mời tạo Đơn giao hàng dù hóa đơn đã xuất (vô nghĩa). **Đã sửa**: `load()` gọi thêm `GET /api/invoices?salesOrderId=` (endpoint có sẵn), nếu phát hiện có Hóa đơn hiệu lực VÀ không có Đơn giao hàng nào thì hiện "Đã hoàn tất - Hóa đơn HD..." thay vì mời tạo Đơn giao hàng (chỉ xử lý đúng trường hợp đã gặp, không đụng tới luồng nhiều đợt giao hàng (V49) đang hoạt động bình thường).

**Đã test qua API thật**: xác nhận đúng `GET /invoices?salesOrderId=6438` trả về `HD003887` khớp dữ liệu DB. Build bundle Android qua Metro sạch sau mỗi lần sửa.

## 🐛 Lỗi thật nghiêm trọng: màn chọn Khách hàng (Pre-order/Van Sale) bị đơ, không lướt/bấm được (2026-11-28, CHƯA COMMIT)

**Người dùng báo** (kèm ảnh): ở màn "Tạo đơn Pre-order"/"Tạo đơn Van Sale", bấm vào khách hàng nào thì màn hình **bị đứng - không lướt được, không bấm được** nữa.

**Nguyên nhân**: `vansale/new.js`, `preorder/new.js`, `vansale/edit.js`, `preorder/edit.js` đều render **TOÀN BỘ ~480 khách hàng cùng lúc** bằng `customers.map()` lồng trong 1 `View` xuống dòng (`flexWrap`) - **không ảo hóa** (không phải FlatList) và **không có gì bao ngoài cho cuộn** (`container` là `View` thường, không phải `ScrollView`). Với dữ liệu thật lớn (480 khách hàng = rất nhiều `Pressable` dựng cùng lúc), máy thật bị quá tải/giật đứng, và vì không có `ScrollView` bao ngoài nên phần `FlatList` sản phẩm bên dưới cũng không lướt/bấm được - khớp đúng mô tả "bấm vào khách hàng nào thì nó chỉ hiện khách hàng đó" (màn bị kẹt/đứng đúng tại vị trí đó, không di chuyển được tới phần khác nữa).

**Đã sửa cả 4 file**: bỏ hẳn kiểu `flexWrap` render-hết-cùng-lúc, đổi sang **1 nút "Chọn khách hàng"** (hiện tên đã chọn hoặc placeholder) → bấm mở **Modal riêng toàn màn hình** chứa ô tìm kiếm (theo tên) + `FlatList` khách hàng **CÓ ẢO HÓA** thật sự (chỉ dựng các dòng đang hiển thị trên màn hình) - chọn xong tự đóng Modal. Màn chính (chọn sản phẩm) không còn bị ảnh hưởng, cuộn/bấm bình thường trở lại.

**Đã test**: build bundle Android qua Metro sạch cho cả 4 file sau khi sửa.

## 🔀 Gộp hẳn "Ứng hàng" vào trang "Xác nhận di chuyển hàng tồn kho" - bỏ trang riêng (2026-11-29, CHƯA COMMIT)

**Yêu cầu**: ban đầu tách 2 Tab (Điều chuyển kho / Ứng hàng) trong cùng 1 trang Xác nhận, nhưng người dùng sau đó yêu cầu bỏ hẳn Tab, gộp thành **1 bảng duy nhất** (có cột "Loại" phân biệt nguồn gốc dữ liệu).

**Đã làm**: xóa hẳn trang `inventory/VanSaleAdvance` (route, menu, breadcrumb). `TransferConfirmation/index.jsx` viết lại hoàn toàn: 1 bảng gộp `InventoryTransfer` (IN_TRANSIT) + `VanSaleAdvance` (DRAFT), cột "Loại" (Tag màu khác nhau), cột "Thông tin"/"Ngày tạo"/"Trạng thái"/"Thao tác" tự đổi nội dung theo đúng Loại của từng dòng. Vẫn giữ WebSocket tự tải lại khi có Ứng hàng mới.

## 🏭 Điều chuyển kho: lọc Kho đi VÀ Kho đến đúng theo Chi nhánh đang chọn (2026-11-29, CHƯA COMMIT)

**Người dùng báo** (2 lần, qua ảnh): dropdown "Kho đi" rồi tới "Kho đến" ở form tạo/sửa phiếu Điều chuyển đều hiện kho của MỌI chi nhánh, không lọc theo Chi nhánh đang chọn ở Header - thiết kế gốc cho phép điều chuyển liên chi nhánh, nhưng người dùng muốn giới hạn chỉ điều chuyển GIỮA các kho trong CÙNG 1 chi nhánh.

**Đã sửa**: `Transfer/index.jsx` - cả `fromWarehouseOptions` và `toWarehouseOptions` đều lọc theo `selectedBranchId`, giữ lại kho đang chọn sẵn khi sửa phiếu (tránh mất option nếu đổi Chi nhánh khác sau đó) - theo đúng cách `GoodsIssue/index.jsx` đã làm trước đây.

## 📦 Bổ sung Kho hư hỏng còn thiếu + thêm lý do "Hàng lỗi/hư hỏng" cho Điều chuyển kho (2026-11-29, CHƯA COMMIT)

**Xác nhận**: tạo Chi nhánh mới tự sinh đúng 3 kho (Main/Van/Hư hỏng) - tính năng có sẵn từ trước (`BranchService.createDefaultWarehouses()`), không phải lỗi. Nhưng 2/3 chi nhánh hiện tại của người dùng được tạo từ TRƯỚC khi tính năng này có Kho hư hỏng, nên thiếu - đã bổ sung thủ công Kho hư hỏng (loại DAMAGE) cho đủ 3 chi nhánh.

**Đã thêm**: option `DAMAGE` ("Hàng lỗi/hư hỏng") vào `REASON_OPTIONS` của `Transfer/index.jsx` (dropdown "Lý do" khi tạo phiếu điều chuyển).

## 🔒 Sidebar không ẩn mục menu theo đúng quyền chi tiết của từng người dùng (2026-11-29, CHƯA COMMIT)

**Người dùng báo** (2 ảnh): tắt quyền truy cập 1 danh mục cho 1 tài khoản qua modal "Phân quyền", nhưng Sidebar của tài khoản đó **vẫn hiện** mục đó như bình thường - chỉ báo lỗi 403 SAU KHI bấm vào, thay vì ẩn hẳn mục đi từ đầu.

**Nguyên nhân**: `AppLayout.jsx` - hàm `buildMenuItems()` dựng cây menu hoàn toàn dựa theo *Role* (ADMIN/SALES_STAFF/WAREHOUSE_MANAGER...), chưa từng gọi `hasPermission()` để kiểm tra quyền chi tiết (`PERM_<page>:<action>`) của riêng từng người dùng.

**Đã sửa**: thêm `ROUTE_PERMISSION_MAP` (route → danh sách mã quyền, khớp 1 trong các mã là đủ hiện) phủ toàn bộ route CATALOG/SALES/INVENTORY/PURCHASE/SYSTEM, cùng `filterMenuByPermission()` (đệ quy, tự bỏ luôn cả nhóm cha nếu rỗng hết con) - áp dụng ở cuối `buildMenuItems()`. **Hệ quả cần biết**: với tài khoản không có sẵn quyền Mua hàng mặc định (vd `WAREHOUSE_MANAGER` theo `PermissionCatalog.defaultCodesForRole()`), cả nhóm menu "Mua hàng" sẽ tự ẩn luôn (không phải lỗi mới phát sinh, mà là hệ quả đúng của việc sửa lần này).

## ❌ Thêm "Từ chối" cho trang Xác nhận di chuyển tồn kho + trang này chỉ còn hàng chờ xử lý (2026-11-29, CHƯA COMMIT)

**Yêu cầu**: trang "Xác nhận di chuyển hàng tồn kho" chỉ nên cho Xem thông tin + Xác nhận/Từ chối; sau khi xử lý xong thì kết quả (Điều chuyển kho) xem lại ở trang "Chuyển hàng tồn kho" chứ không còn nằm ở trang Xác nhận nữa. Kiểm tra lại thấy cả `InventoryTransferController` lẫn `VanSaleAdvanceController` đều CHƯA có endpoint Từ chối/Hủy nào - hỏi rõ phạm vi trước khi làm (áp dụng cho cả 2 loại phiếu hay chỉ Ứng hàng? Tồn kho kho nguồn xử lý sao khi Từ chối phiếu Điều chuyển đang "Đang vận chuyển" - lúc này kho nguồn ĐÃ bị trừ thật từ bước Xác nhận xuất trước đó).

**Đã làm (backend)**:
- `InventoryTransferService.reject()` + `POST /api/inventory-transfers/{id}/reject`: chỉ cho Từ chối khi đang `IN_TRANSIT`, **hoàn trả lại đúng số lượng vào Kho nguồn** (coi như chưa từng xuất), chuyển trạng thái sang `REJECTED` (giữ lịch sử, không xóa).
- `VanSaleAdvanceService.reject()` + `POST /api/van-sale-advances/{id}/reject`: chỉ cho Từ chối khi còn `DRAFT` (chưa đụng tới tồn kho, `confirm()` mới là bước chuyển kho thật) nên không cần hoàn trả gì, chỉ đổi trạng thái sang `REJECTED` + bắn realtime `ADVANCE_REJECTED` báo App NVBH (đối xứng với `ADVANCE_CONFIRMED` đã có).
- Quyền: dùng CHUNG quyền với Xác nhận (`inventory_transfer:confirm_receive` / `van_sale_advance:confirm`) - cùng 1 người/bước quyết định, không tách quyền riêng cho Từ chối.

**Đã làm (frontend)**: `TransferConfirmation/index.jsx` - chỉ còn hiện dòng đang CHỜ xử lý (Điều chuyển: `IN_TRANSIT`; Ứng hàng: `DRAFT`); mỗi dòng có nút **Xem** (cả 2 loại, Modal hiện đúng cột theo Loại) + cặp **Xác nhận/Từ chối**. `Transfer/index.jsx` (trang "Chuyển hàng tồn kho") đã sẵn hiện đủ lịch sử mọi trạng thái từ trước - chỉ cần thêm tag + filter cho `REJECTED`.

**Đã làm (mobile)**: `NotificationContext.js` thêm xử lý `ADVANCE_REJECTED` (thông báo hệ thống "Ứng hàng đã bị từ chối"), đối xứng với `ADVANCE_CONFIRMED`.

**Đã build thử**: backend `mvnw compile` sạch, frontend `npm run build` sạch. Chưa test qua API/giao diện thật, chưa commit/push.

## 🔄 Backend đang chạy chưa nạp endpoint mới - phát hiện qua test thật + sửa root cause (2026-11-29)

**Người dùng báo** (2 ảnh): bấm "Từ chối" báo `Loi he thong: No static resource api/inventory-transfers/3/reject` và tương tự cho `van-sale-advances/27/reject` - dù code đã thêm endpoint. Nguyên nhân: backend đang chạy là tiến trình CŨ (khởi động từ trước lúc thêm code), chưa restart nên chưa nạp 2 endpoint mới - lỗi "No static resource" là cách Spring Boot báo khi route không khớp bất kỳ Controller nào.

**Thêm 1 lỗi phát sinh khi restart**: lần đầu restart báo `Communications link failure` (MySQL connection refused) dù container Docker `erp-mysql-oltp`/`erp-mysql-dw` vẫn đang chạy bình thường - do `application-dev.yml` đọc `OLTP_DB_PORT`/`DW_DB_PORT` từ biến môi trường (mặc định fallback **3306**), nhưng 2 container that su publish ra port **3308**/**3307** (khai theo file `.env` ở thư mục gốc, chỉ `docker compose` tự đọc, KHÔNG tự có sẵn trong 1 phiên shell mới chạy `mvnw` riêng lẻ). Phải `source ../.env` (export biến) trước khi `mvnw spring-boot:run` thì mới kết nối đúng port.

**Đã xác nhận lại**: `POST /api/inventory-transfers/{id}/reject` và `POST /api/van-sale-advances/{id}/reject` trả về 401 (yêu cầu đăng nhập) thay vì lỗi "No static resource" - đã nạp đúng route.

## 🔁 Ứng hàng Xác nhận/Từ chối xong: hiện lại ở trang "Chuyển hàng tồn kho" + App hiện đúng trạng thái (2026-11-29, CHƯA COMMIT)

**Yêu cầu**: "Ứng hàng từ chối hoặc xác nhận thành công thì trả về Chuyển hàng tồn kho và App, và thông báo trên App."

**Đã làm (Web)**: `Transfer/index.jsx` ("Chuyển hàng tồn kho") giờ gộp thêm Ứng hàng đã xử lý XONG (chỉ `CLOSED`/`REJECTED`, KHÔNG gồm `DRAFT` - "Chờ xác nhận" vẫn chỉ nằm ở trang "Xác nhận di chuyển" như hàng đợi xử lý, tránh trùng 2 nơi) - thêm cột "Loại", nút "Xem" dùng chung Modal kiểu TransferConfirmation (Descriptions + bảng chi tiết riêng theo từng Loại). Thêm WebSocket nghe `ADVANCE_CONFIRMED`/`ADVANCE_REJECTED` để tự tải lại ngay khi trang "Xác nhận di chuyển" (tab/thiết bị khác) vừa xử lý xong, không cần F5. `statusTag()` đổi thành nhận cả `record` (không chỉ `status`) vì cùng mã `CLOSED` nhưng Điều chuyển kho ý nghĩa là "Đã nhận hàng" còn Ứng hàng là "Đã duyệt".

**Đã làm (App)**: `advance-return/index.js` + `[id].js` - thêm nhãn "Đã từ chối" (màu đỏ) cho trạng thái `REJECTED` (trước đó rơi vào nhánh mặc định, hiện nguyên chữ "REJECTED" tiếng Anh và tô màu vàng giống "Chờ xác nhận" - sai). Danh sách lịch sử phiếu trên App (`/api/van-sale-advances` lọc theo đúng nhân viên đang đăng nhập) vốn đã không lọc theo trạng thái nên tự động hiện kết quả mới nhất khi vào lại màn - không cần sửa gì thêm phần tải dữ liệu. Thông báo hệ thống `ADVANCE_REJECTED`/`ADVANCE_CONFIRMED` đã làm ở mục "Thêm Từ chối" phía trên.

**Đã build thử**: backend compile sạch, frontend `npm run build` sạch. Chưa test qua giao diện thật, chưa commit/push.

## ⬆️ "Chuyển hàng tồn kho" + "Xác nhận di chuyển": phiếu mới tạo nằm cuối thay vì đầu danh sách (2026-11-29)

**Người dùng báo**: phiếu mới tạo/mới gửi luôn rơi xuống CUỐI danh sách thay vì lên đầu (đúng như ảnh chụp trước đó: UH0020 cũ nhất nằm trên, UH0023 mới nhất nằm dưới cùng) - cùng nguyên nhân với lỗi Kiểm kê kho đã sửa trước đây (2026-11-24): backend `findAll()` trả theo thứ tự id tăng dần, Frontend không tự sắp lại.

**Đã sửa**: cả `Transfer/index.jsx` và `TransferConfirmation/index.jsx` - sắp lại `[...data].sort((a, b) => b.id - a.id)` ngay sau khi tải dữ liệu, đúng theo cách đã làm ở trang Kiểm kê kho.

**Phát hiện thêm 1 lỗi sau khi người dùng test lại**: cách sửa trên CHƯA đủ cho 2 trang này - vì 2 trang gộp CHUNG 2 loại dữ liệu khác bảng (Điều chuyển kho + Ứng hàng) thành 1 danh sách (`combined = [...transfers, ...advances]`), sắp xếp riêng TỪNG mảng theo `id` rồi mới nối lại thành 2 khối tách biệt (hết khối Điều chuyển kho mới tới khối Ứng hàng) - nên 1 phiếu Ứng hàng vừa tạo vẫn bị "kẹt" ở dưới mọi phiếu Điều chuyển kho, dù cũ hơn thật. Lý do: `id` của 2 bảng khác nhau hoàn toàn độc lập, so sánh `id` giữa 2 loại không phản ánh đúng thời gian tạo thực tế.

**Đã sửa lại cho đúng**: bỏ sắp theo `id` riêng từng mảng, chuyển sang sắp XUYÊN SUỐT cả danh sách đã gộp theo đúng `createdAt` (mốc thời gian tạo thực - trường có sẵn ở mọi entity qua `BaseEntity` + `@EnableJpaAuditing`, không cần thêm cột DB nào): `combined.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))` - lúc này phiếu nào mới tạo nhất (bất kể Loại) luôn đứng đầu tiên.

## 🔁 Trả hàng (App Van-Sale) đổi sang luồng Web xác nhận/từ chối - giống hệt Ứng hàng (2026-11-29, CHƯA COMMIT)

**Yêu cầu**: "Trả hàng bên App luồng trừ kho đã đúng, giờ tôi cần nó xác nhận như cái Ứng hàng" - tức đổi Trả hàng từ chỗ App tự tạo + tự xác nhận ngay trong 1 lần (chỉ 1 NVBH thao tác), sang App CHỈ gửi yêu cầu (DRAFT), phải chờ Web (thủ kho) Xác nhận/Từ chối mới thực sự chuyển tồn kho.

**Phát hiện may mắn**: `VanSaleReturnService` BACKEND đã sẵn có đúng cấu trúc 2 bước (`create()` → DRAFT, `confirm()` → mới thực sự chuyển kho Van→Main + trừ Kho NV) giống hệt `VanSaleAdvanceService` từ trước - chỉ là App đang tự gọi `/confirm` ngay sau `/create` trong `new.js`, không có bước chờ Web nào cả. Việc cần làm chủ yếu là: (1) bỏ App tự gọi confirm, (2) thêm quyền + thêm nút Xác nhận/Từ chối trên Web.

**Đã làm (backend)**:
- `VanSaleReturnService`: `create()` giờ bắn realtime `"RETURN"` (báo Web có yêu cầu mới, giống `"ADVANCE"`); `confirm()` đổi tên event bắn ra từ `"RETURN"` sang `"RETURN_CONFIRMED"` (báo riêng App chủ phiếu); thêm `reject()` (chỉ khi DRAFT, không cần hoàn trả gì vì chưa đụng tồn kho, bắn `"RETURN_REJECTED"`); `findAll()/findById()` thêm `enrichResolvedBranch()` + `@Transactional(readOnly = true)` để Web lọc đúng theo Chi nhánh (y hệt Ứng hàng).
- `VanSaleReturnController`: thêm `POST /{id}/reject`.
- `PermissionCatalog`: thêm trang mới `van_sale_return` (actions `view`,`confirm`) vào nhóm Kho - tự động cấp cho `WAREHOUSE_MANAGER` (qua `fullActionsOfGroup("INVENTORY")`).
- **Migration `V62`**: backfill `van_sale_return:view,van_sale_return:confirm` cho user `WAREHOUSE_MANAGER` đã tạo TRƯỚC khi thêm trang này (giống cách V61 đã làm cho `stock:view`) - chỉ THÊM nếu chưa có, không ghi đè tùy chỉnh riêng của Admin.
- `SecurityConfig`: rang buộc riêng 2 endpoint `/confirm` và `/reject` theo quyền `van_sale_return:confirm` (dùng chung 1 quyền cho cả 2 hành động, giống Ứng hàng) - các endpoint còn lại (GET/POST tạo/PUT/DELETE) vẫn mở cho App tự gọi không cần quyền riêng, như thiết kế gốc.

**Đã làm (frontend Web)**: thêm "Trả hàng" làm Loại thứ 3 ở cả 2 trang:
- "Xác nhận di chuyển hàng tồn kho" (`TransferConfirmation/index.jsx`): hiện phiếu Trả hàng đang DRAFT, có Xem + Xác nhận/Từ chối riêng (gọi `/van-sale-returns/{id}/confirm|reject`).
- "Chuyển hàng tồn kho" (`Transfer/index.jsx`): hiện phiếu Trả hàng đã xử lý xong (CLOSED/REJECTED), dùng chung Modal Xem với Ứng hàng (cấu trúc dữ liệu giống hệt nhau).
- `AppLayout.jsx`: thêm `van_sale_return:view` vào `ROUTE_PERMISSION_MAP` của trang Xác nhận.

**Đã làm (App mobile)**: `advance-return/new.js` bỏ hẳn việc tự gọi `/confirm` ngay sau tạo phiếu Trả hàng - giờ cả Ứng hàng lẫn Trả hàng đều chỉ hiện "Đã gửi yêu cầu, đang chờ kho xác nhận". `NotificationContext.js` thêm xử lý `RETURN_CONFIRMED`/`RETURN_REJECTED` (đối xứng với Ứng hàng).

**Đã build + test**: backend compile sạch, restart lại xác nhận migration V62 chạy thành công (`DbMigrate: Successfully applied 1 migration ... now at version v62`) và 2 endpoint `/van-sale-returns/{id}/confirm|reject` trả về 401 (đã nạp đúng route, chưa đăng nhập). Frontend `npm run build` sạch. Chưa test qua giao diện thật, chưa commit/push.

## 🔔 App: có thông báo nhưng màn hình đang mở không tự cập nhật trạng thái realtime (2026-11-29)

**Người dùng báo** (sau khi test thật luồng Trả hàng mới): bên App sau khi Web Xác nhận/Từ chối thì chỉ nhận được thông báo hệ thống (banner), còn màn hình danh sách/chi tiết phiếu đang mở sẵn thì KHÔNG tự cập nhật lại trạng thái - phải thoát ra vào lại mới thấy đúng.

**Nguyên nhân**: `NotificationContext.js` nhận đúng sự kiện WebSocket (`ADVANCE_CONFIRMED`/`ADVANCE_REJECTED`/`RETURN_CONFIRMED`/`RETURN_REJECTED`) và bắn thông báo hệ thống, nhưng KHÔNG hề báo lại cho các màn hình khác biết để tự gọi lại API - `advance-return/index.js` chỉ tải lại khi MỚI VÀO màn (`useFocusEffect`), `[id].js` chỉ tải 1 lần lúc mount - cả 2 đều không hay biết gì khi đang đứng yên tại màn và sự kiện tới.

**Đã sửa**: `NotificationContext` thêm `lastInventoryEvent` (object `{eventType, docNumber, at}`, đổi giá trị mỗi lần có sự kiện hợp lệ cho đúng nhân viên) và đưa vào `value` của Provider. `advance-return/index.js` + `[id].js` dùng `useNotifications()` lấy `lastInventoryEvent`, thêm `useEffect` gọi lại tải dữ liệu mỗi khi giá trị này đổi - không cần thoát màn ra vào lại nữa.

**Đã kiểm tra**: xác nhận `NotificationProvider` đã bọc toàn bộ app ở `_layout.js` gốc nên `useNotifications()` gọi được an toàn từ 2 màn trên. Chưa test qua app thật (chỉ đọc code xác nhận logic đúng), do mobile không có cách build/lint độc lập dễ dàng trong môi trường hiện tại.

## ✅ Xác nhận lại: dữ liệu Ứng/Trả hàng KHÔNG mất sau khi xử lý, chỉ chuyển trang (2026-11-29)

**Người dùng hỏi** (kèm ảnh trang "Xác nhận di chuyển" rỗng "No data" sau khi xử lý xong phiếu cuối): lo dữ liệu có bị mất không. Đã kiểm tra trực tiếp trong DB: `TH0006` (REJECTED), `TH0007`/`TH0008` (CLOSED) đều còn nguyên vẹn - **không mất gì cả**, chỉ đúng như thiết kế: trang "Xác nhận di chuyển" CHỈ hiện phiếu đang chờ xử lý nên rỗng là đúng khi không còn phiếu nào pending; 3 phiếu trên giờ hiện đầy đủ ở trang "Chuyển hàng tồn kho" (mục Loại "Trả hàng").

## 🔄 Trang "Xác nhận di chuyển" đổi lại: giữ FULL lịch sử thay vì lọc mất phiếu đã xử lý (2026-11-29)

**Người dùng làm rõ** (sau câu hỏi ở mục trên): KHÔNG phải chỉ hỏi dữ liệu có mất không - mà muốn đổi lại thiết kế: sau khi Xác nhận/Từ chối, phiếu đó **VẪN hiện ở trang "Xác nhận di chuyển"** (với đúng trạng thái mới) **ĐỒNG THỜI** cũng hiện ở trang "Chuyển hàng tồn kho" - chứ không biến mất khỏi trang Xác nhận như thiết kế đã làm lúc trước (lúc đó hiểu lầm ý "trả thông tin về trang Chuyển hàng" là "CHỈ còn ở trang Chuyển hàng, không còn ở trang Xác nhận nữa").

**Đã sửa**: `TransferConfirmationPage` - bỏ hẳn việc lọc trạng thái lúc tải dữ liệu (`loadData()` giờ lấy FULL, không `.filter()` theo status nữa, giống `Transfer/index.jsx`). Thêm hàm `isPending(record)` (Điều chuyển kho: `IN_TRANSIT`; Ứng/Trả hàng: `DRAFT`) - nút Xác nhận/Từ chối CHỈ hiện khi phiếu đang ở đúng trạng thái này, phiếu đã xử lý xong vẫn hiện đầy đủ thông tin + trạng thái mới nhưng không còn 2 nút đó nữa (tránh bấm lại/làm lại). `statusTag()` thêm nhánh `REJECTED` còn thiếu cho Ứng/Trả hàng (trước đó dead code vì trang luôn lọc hết REJECTED, giờ cần hiện đúng). WebSocket nghe thêm `ADVANCE_CONFIRMED/REJECTED`, `RETURN_CONFIRMED/REJECTED` để tự cập nhật trạng thái mới ngay khi xử lý xong ở tab/thiết bị khác.

**Lưu ý hệ quả**: trang "Xác nhận di chuyển" và "Chuyển hàng tồn kho" giờ CÓ THỂ trùng nhau 1 phần dữ liệu (phiếu đã xử lý xong hiện ở cả 2 trang) - đúng theo yêu cầu người dùng, không phải lỗi.

## ☑️ Xác nhận/Từ chối HÀNG LOẠT ở trang "Xác nhận di chuyển" + test tải 100 đơn (2026-11-29)

**Yêu cầu**: 1 ngày có thể cả ngàn đơn hàng, cần chọn checkbox nhiều dòng cùng lúc rồi Xác nhận/Từ chối 1 lượt thay vì từng dòng - sau khi làm xong test thử 100 đơn (xác nhận + từ chối) xem tồn kho tính đúng không.

**Đã làm (backend)**: thêm `BulkActionResult` (record dùng chung: `successCount`, `failCount`, `errors`) + 6 endpoint mới (`bulk-confirm-receive`/`bulk-reject` cho Điều chuyển kho, `bulk-confirm`/`bulk-reject` cho Ứng hàng và Trả hàng). Mỗi endpoint chỉ là 1 vòng lặp gọi LẠI đúng service method đơn lẻ đã có sẵn (`confirmReceive()`, `confirm()`, `reject()`...) qua Controller - KHÔNG viết logic nghiệp vụ mới, không tự gọi nội bộ trong Service (tránh lỗi self-invocation làm mất `@Transactional` của Spring AOP proxy) - mỗi phiếu vẫn được xử lý trong transaction riêng, 1 phiếu lỗi (vd hết tồn kho) chỉ bị bỏ qua (ghi vào `errors`), không làm hỏng cả loạt. Quyền dùng chung với bản đơn lẻ (không tách quyền riêng cho bulk).

**Đã làm (frontend)**: `TransferConfirmationPage` thêm `rowSelection` (checkbox, nằm kế cột "Loại" - tự động do AntD Table chèn cột checkbox trước cột đầu tiên) - chỉ cho chọn dòng nào `canDecide()` đúng (đang pending + đủ quyền theo Loại). Thêm 2 nút "Xác nhận (n)"/"Từ chối (n)" ở khu vực `extra` của `TableToolbar` (nằm kế nút Làm mới/Reload). Bấm sẽ gom các dòng đã chọn theo Loại, gọi riêng từng endpoint bulk tương ứng (có thể chọn lẫn cả 3 Loại cùng lúc), gộp kết quả báo 1 lần.

**Đã test tải thật qua API** (không qua giao diện, do không có sẵn tài khoản test có đủ quyền đăng nhập Web - dùng tài khoản `warehouse01`/mật khẩu demo gốc `admin123`, bổ sung tạm quyền `van_sale_advance:*` còn thiếu so với mặc định Role để đủ test cả 3 loại):
- **100 phiếu Ứng hàng** (50 Xác nhận hàng loạt + 50 Từ chối hàng loạt, sản phẩm OS001 x1 mỗi phiếu): `successCount=50/50`, `failCount=0` cả 2 lượt. Tồn kho Main giảm đúng 50, Kho Van tăng đúng 50, Kho NV (nhân viên) tăng đúng 50 - khớp 100% công thức.
- **6 phiếu Điều chuyển kho** (3 Xác nhận nhận hàng + 3 Từ chối, sau khi đã Xác nhận xuất kho nguồn trước): tồn kho nguồn giảm đúng 6 lúc xuất, sau đó hoàn trả đúng 3 (từ chối) + kho đích tăng đúng 3 (xác nhận nhận) - khớp công thức.
- **10 phiếu Trả hàng** (5 Xác nhận + 5 Từ chối): Kho Main tăng đúng 5, Kho Van giảm đúng 5, Kho NV giảm đúng 5 - khớp công thức.
- **Đã dọn sạch toàn bộ dữ liệu test** sau khi xác nhận đúng: xóa hết 116 phiếu test (kèm dòng chi tiết + nhật ký giao dịch tồn kho liên quan), khôi phục lại ĐÚNG số tồn kho gốc trước khi test (đã xác minh lại bằng query - khớp 100% số ban đầu, không còn phiếu test nào sót lại).

**Kết luận**: tính năng Xác nhận/Từ chối hàng loạt hoạt động đúng, tồn kho tính chính xác kể cả khi xử lý số lượng lớn cùng lúc.

## 🏢 User gán được NHIỀU Chi nhánh thay vì chỉ 1 + giới hạn truy cập (2026-11-29)

**Yêu cầu**: 1 user quyền cao (vd Quản lý vùng) có thể quản lý 2-3 chi nhánh cùng lúc, không chỉ 1 - form "Chi nhánh" ở trang Người dùng cần cho chọn nhiều. Làm rõ thêm: user nào được gán chi nhánh nào thì CHỈ được xem/chuyển trong đúng tập đó ở dropdown Header - không bấm chuyển sang chi nhánh khác được, trừ khi là ADMIN (ADMIN luôn xem/chuyển được hết, không đổi).

**Phát hiện quan trọng khi khảo sát**: dropdown "Chi nhánh" ở Header hiện tại (trước khi sửa) **hoàn toàn không giới hạn** - bất kỳ ai đăng nhập (kể cả NVBH) đều chọn được bất kỳ chi nhánh nào, không liên quan gì đến chi nhánh được gán cho tài khoản đó. Đây là lần đầu tiên tính năng này có giới hạn truy cập thật.

**Đã làm (backend)**:
- `User.branch` (1-1 qua cột `branch_id`) đổi thành `User.branches` (nhiều-nhiều qua bảng mới `user_branch`) - migration `V63` tạo bảng, di chuyển dữ liệu cũ từ `branch_id` sang, rồi xóa hẳn cột `branch_id` (đã xác nhận dữ liệu cũ của `kho01`/`sale01`/`warehouse01` chuyển đúng).
- **Giữ tương thích ngược thông minh**: thêm 2 hàm `getBranch()`/`setBranch()` trên `User` (lấy/đặt chi nhánh ĐẦU TIÊN trong danh sách) - nhờ vậy TOÀN BỘ code cũ đang đọc `employee.user.branch` (số ít) như `EmployeeService.resolveCurrentBranch()`, `VanSaleAdvanceService`/`VanSaleReturnService.enrichResolvedBranch()`, và mọi nơi ở App/Web đọc `employee.user.branch.id/.name` **không cần sửa gì cả** - vẫn chạy đúng y như trước (vì 1 Nhân viên bán hàng (NVBH) vẫn chỉ cần ĐÚNG 1 chi nhánh làm việc tại 1 thời điểm, khái niệm nhiều chi nhánh chỉ dành cho tài khoản QUẢN LÝ cấp cao hơn).
- `UserDto.branchId` (Long) → `branchIds` (List\<Long\>); `UserService` lưu toàn bộ danh sách thay vì 1 giá trị.
- `LoginResponse` thêm field mới `branches` (mảng đầy đủ {id, code, name}) - vẫn giữ `branchCode`/`branchName` cũ (chi nhánh đầu tiên) để không phá AI Chatbot (chỉ hỗ trợ lọc theo 1 chi nhánh).
- `UserRepository.findByBranchIdAndRole_Code` → `findByBranches_IdAndRole_Code` (query qua bảng trung gian, dùng cho màn chọn salesman của Khung tuyến).

**Đã làm (frontend)**:
- `Users/index.jsx`: Select "Chi nhánh" đổi sang `mode="multiple"`, cột bảng hiện Tag cho từng chi nhánh.
- `BranchContext.jsx`: sau khi tải `/branches`, nếu tài khoản đang đăng nhập KHÔNG phải ADMIN thì lọc lại chỉ còn đúng những chi nhánh có trong `user.branches` (lấy từ lúc đăng nhập) - ADMIN vẫn thấy/chọn được hết như cũ. Dropdown Header (`BranchSelector.jsx`) không cần sửa gì vì nó chỉ hiện đúng mảng `branches` từ Context này.
- `Login/index.jsx` lưu thêm `branches` vào localStorage; `utils/auth.js` thêm `getCurrentUserBranches()`.

**Đã test qua API thật**: login `warehouse01` xác nhận `branches` trả đúng `[{id:2, code:"CN-HN", ...}]`; thử thêm tạm 1 dòng `user_branch` thứ 2 (CN-HCM) rồi login lại - xác nhận JPA `@ManyToMany` load đúng CẢ 2 chi nhánh cùng lúc - đã xóa dòng test ngay sau khi xác nhận, khôi phục lại đúng 1 chi nhánh ban đầu. Build backend + frontend đều sạch, migration V63 chạy thành công trên DB thật (đã xác nhận cột `branch_id` đã bị xóa, bảng `user_branch` có đủ 3 dòng cũ được giữ nguyên).

**Lưu ý phạm vi**: chỉ giới hạn ở dropdown Chi nhánh Header (nơi người dùng trực tiếp chuyển đổi ngữ cảnh xem dữ liệu) - CHƯA chặn thêm ở tầng Backend cho các API khác (vd ai đó vẫn có thể gọi thẳng API với branchId khác nếu cố tình) vì đây là thay đổi lớn hơn nhiều, nằm ngoài yêu cầu hiện tại.

## 🔍 tv2 báo lỗi "Đơn vị tính Cái không thuộc nhóm quy đổi" khi tạo Đơn hàng bán cho CT002 (2026-11-29)

**Người dùng báo**: tv2 gặp lỗi khi chọn ĐVT "Cái" cho sản phẩm CT002 lúc Thêm dòng sản phẩm, còn người dùng (chủ máy) test cùng sản phẩm thì không gặp - hỏi tại sao.

**Đã điều tra và xác nhận KHÔNG phải lỗi code**: CT002 hiện thuộc nhóm quy đổi "Custas: hộp 6 gói, thùng 16 hộp" - nhóm này chỉ có đúng 3 ĐVT Gói/Hộp/Thùng, không có "Cái". `UomConversionService.factorOf()` validate đúng theo dữ liệu thật trong DB lúc Lưu đơn - báo lỗi là chính xác.

**Nguyên nhân thật sự gây khác biệt giữa 2 người**: `frontend/src/utils/uom.js` cache danh sách ĐVT hợp lệ của mỗi nhóm quy đổi (`groupCache`) theo kiểu "chỉ gọi API 1 lần/tab, giữ MÃI MÃI không bao giờ hết hạn". Nếu tab của tv2 đã mở từ trước lúc CT002 được gán lại nhóm quy đổi (hoặc nhóm bị sửa bớt ĐVT), dropdown bên đó vẫn hiện "Cái" như dữ liệu cũ đã cache - trong khi tab của người dùng mở mới hơn nên chỉ thấy đúng 3 ĐVT hiện tại. Server luôn là nguồn sự thật cuối (nên dù dropdown Frontend sai, Backend vẫn chặn đúng lúc Lưu) - nhưng trải nghiệm gây khó hiểu.

**Đã sửa**: thêm TTL 2 phút cho `groupCache` (giống `axiosClient.js` đã làm cho cache GET chung) - tự làm mới sau 2 phút thay vì giữ mãi mãi, không cần người dùng tự F5 lại trang. Dùng chung 1 file nên tự động áp dụng cho cả 4 trang đang gọi `fetchUomOptions()`: Đơn hàng bán, Yêu cầu bán hàng, Trả hàng khách, Phiếu nhập kho khác.

**Cách xử lý ngay cho tv2** (không cần đợi deploy lại): F5 tải lại tab đang mở là đủ, cache chỉ nằm trong bộ nhớ JS của tab đó.

## 🏗️ tv2 push kiến trúc Multi-tenant + Microservice (Eureka/Gateway) - thiết lập lại local dev (2026-12-05)

**tv2 push 1 thay đổi rất lớn** (151 file, +8222/-764 dòng): tách hệ thống thành nhiều Công ty (tenant) dùng chung code - 3 mã **ORN** (Orion), **ACE** (Acecook), **BEL** (Bel), mỗi Công ty 1 bộ database vật lý riêng (`WEB_ORN`/`WEB_ACE`/`WEB_BEL`). Thêm `discovery-server` (Eureka, cổng 8761) + `api-gateway` (cổng 8000) chuẩn bị cho deploy thật lên Oracle Cloud (`deploy/docker-compose.prod.yml`) - cục bộ (local dev) KHÔNG cần 2 cái này, Backend tự chạy binh thường, chỉ log cảnh báo nếu Eureka chưa bật.

**Phải làm lại môi trường local để chạy được**:
1. Backend đổi hẳn sang multi-tenant: `spring.flyway.enabled=false`, thay bằng vòng lặp tự migrate TỪNG database tenant lúc khởi động (`TenantDataSourceConfig`) - **nếu thiếu 1 trong 3 database `WEB_ORN/WEB_ACE/WEB_BEL` thì Backend không khởi động được** (báo lỗi ngay, không tự tạo database).
2. Đã tạo `WEB_ORN` = bản sao TOÀN BỘ dữ liệu cũ (`erp_qlkho_oltp`, giữ nguyên không xóa bản gốc) - coi `WEB_ORN` là "Orion", công ty chính đang test từ trước giờ. `WEB_ACE`/`WEB_BEL` tạo mới bằng script có sẵn `scripts/provision-tenant.sh` (chỉ chép cấu trúc + dữ liệu dùng chung như Tài khoản/Chi nhánh/Khách hàng..., KHÔNG chép Sản phẩm/Tồn kho/Đơn hàng - 2 công ty này tự vận hành độc lập từ đầu).
3. Phát hiện thêm 1 lỗi phải sửa: user MySQL `erp_user` ban đầu KHÔNG có quyền trên 3 database mới - phải `GRANT ALL ON WEB_%.*` theo đúng pattern tv2 đã viết sẵn ở `deploy/mysql-init/oltp-grants.sql`.
4. Backend sau khi sửa quyền: khởi động sạch, tự migrate cả 3 tenant lên V66 (mới nhất) thành công.

**Lưu ý QUAN TRỌNG về tài khoản**: migration mới `V65` đổi **MẬT KHẨU TẤT CẢ tài khoản** thành `Test@123` (comment ghi rõ theo yêu cầu người dùng ngày 2026-12-05) và đổi tên `manager` → **`adminHO`**. Mật khẩu demo cũ (`admin123`) không còn dùng được. Thêm mô hình quản trị 2 cấp: `adminHO` (ADMIN, xem hết mọi Chi nhánh) và `adminNPP_<mã chi nhánh>` (role mới `NPP_ADMIN`, chỉ 1 Chi nhánh) - tự sinh 3 tài khoản `adminNPP_CN-HCM`/`adminNPP_CN-HN`/`adminNPP_CN_DN` cho 3 chi nhánh hiện có.

## 🔒 Nhân viên trên App chỉ được TẠO đơn Pre-order, Sửa/Xóa/Xác nhận phải làm trên Web (2026-12-05)

**Yêu cầu**: NVBH dùng App chỉ có quyền đặt hàng (tạo đơn Pre-order) - sau đó phải đợi phía Web xác nhận/sửa/xóa, không được tự làm trên App (trước đó màn "Chi tiết đơn" Pre-order trên App vẫn hiện đủ 3 nút Sửa đơn/Xóa đơn/Xác nhận khi đơn còn "Chờ xác nhận").

**Đã sửa (backend, chặn THẬT chứ không chỉ ẩn nút)**: `SalesOrderService` thêm `requireWebForPreOrder()` - áp dụng cho `update()`/`delete()`/`confirm()`: nếu đơn là `PRE_ORDER` VÀ request đến từ App (`TenantContext.getSource() == APP`, do `TenantRoutingFilter` đọc header `X-Client: APP` mà tv2 vừa thêm) thì từ chối thẳng, dù ai đó cố gọi thẳng API cũng không lách được. Đơn Van-Sales (`STANDARD`) không cần chặn thêm vì đã tự động CONFIRMED ngay lúc tạo (tính năng mới của tv2) nên `requirePending()` sẵn có đã tự chặn sửa/xóa lại.

**Phía mobile**: tv2 đã tự làm song song gần như cùng lúc (commit `6041401` "bo nut Sua/Xoa/Xac nhan o chi tiet don Pre-order va Van Sale") - bỏ hẳn 3 nút ở CẢ `preorder/[id].js` lẫn `vansale/[id].js`. Đã kéo về dùng bản của tv2 (bỏ bản mình tự sửa trùng ý để tránh conflict), chỉ bổ sung thêm: xóa luôn 2 file giờ không còn ai trỏ tới (`preorder/edit.js`, `vansale/edit.js` - dead code do nút "Sửa đơn" dẫn tới đã bị gỡ).

**Đã test qua API thật**: tạo 1 đơn Pre-order test, gọi `/confirm` và `/{id}` (DELETE) kèm header `X-Client: APP` → đều bị từ chối đúng thông báo; gọi lại KHÔNG kèm header (= Web) → thành công bình thường. Đã dọn đơn test sau khi xác nhận. Build backend + frontend đều sạch.

**Lưu ý**: trong lúc làm, tv2 còn push thêm 1 đợt (build APK qua EAS, deploy Web lên Vercel, script `start-all`/`stop-all` bật/tắt toàn bộ hệ thống 1 lần bấm) - không liên quan trực tiếp phần đang làm, chỉ ghi nhận đã kéo về đầy đủ, không conflict gì thêm.

## 🔔 Thêm thông báo cho App khi Web xác nhận đơn Pre-order (2026-12-05)

**Người dùng hỏi**: sau khi Web xác nhận đơn Pre-order, NVBH có nhận được thông báo trên App không? Kiểm tra thấy `SalesOrderService.confirm()` (tv2 thêm) đã bắn sự kiện `ORDER_CONFIRMED` qua WebSocket, nhưng `NotificationContext.js` bên App chỉ đang lắng nghe 4 loại sự kiện của Ứng/Trả hàng - chưa xử lý `ORDER_CONFIRMED` nên chưa có thông báo nào cả.

**Đã sửa**: `NotificationContext.js` thêm nhóm `ORDER_EVENTS = ['ORDER_CONFIRMED']` vào danh sách lắng nghe, hiện thông báo "Đơn hàng đã được xác nhận" kèm số đơn - cùng cơ chế banner hệ thống + cập nhật `lastInventoryEvent` (để màn hình đang mở tự tải lại) y hệt Ứng/Trả hàng đã có.

**Xác nhận đường đi dữ liệu đúng**: lúc đầu lo App tạo đơn Pre-order không gửi kèm `salesmanId` (NVBH nào) thì thông báo sẽ không biết gửi cho ai - kiểm tra lại `SalesOrderService.applyDto()` thấy Backend đã tự suy ra đúng NVBH từ Tuyến bán hàng gán cho Khách hàng (`customerService.findRouteInfo()`) nếu client không gửi kèm - không cần sửa gì thêm, đường đi dữ liệu đã đúng sẵn.

## 📍 "Khách hàng hôm nay" theo Tuyến + Tuần + nút "Kết thúc ghé thăm" thật (2026-12-05)

**Yêu cầu**: NVBH đăng nhập chỉ thấy Khách hàng thuộc đúng Tuyến mình đang được gán, VÀ đúng lịch ghé thăm (Thứ + Tuần cụ thể trong năm) của tuần hiện tại - sai Tuyến hoặc sai lịch thì không hiện. Bấm "Kết thúc ghé thăm" (màn `customers/visit.js`) thì khách đó ẩn luôn trong ngày.

**Phát hiện quan trọng**: dữ liệu lịch ghé thăm (Thứ trong tuần + các Tuần cụ thể trong năm - `RouteMasterOutlet.monday..sunday` + `visit_weeks`, migration V40 từ trước) **đã có sẵn và đầy đủ cho cả 500 khách hàng** - đang được dùng để hiện tag "Đúng tuyến/Trái tuyến" (cảnh báo nhẹ) lúc tạo Đơn hàng, nhưng CHƯA từng dùng để lọc/ẩn khách hàng ở đâu cả. Nút "Kết thúc ghé thăm" ở `customers/visit.js` cũng đã có sẵn giao diện (yêu cầu tv2 từ trước) nhưng chỉ là `router.back()` thuần - comment ghi rõ "chưa cần lưu ngày giờ ghé thăm ở v1 này" - khớp đúng với việc người dùng nhớ "lúc trước có làm" nhưng chưa xong.

**Đã làm (backend)**:
- Entity mới `RouteVisitLog` (migration V67) - ghi nhận "NVBH X đã kết thúc ghé thăm Khách hàng Y vào ngày Z" (unique 3 cột, bấm lại trong ngày không lỗi, coi như đã ghi).
- `RouteVisibilityService.visibleCustomerIdsForCurrentUser()` - chỉ áp dụng cho Nhân viên loại NVBH: lấy (các) Tuyến đang được gán HÔM NAY (`RouteSalesmanAssignment`, lọc theo effectiveDate/endDate như đã làm cho Chi nhánh trước đây) → lọc khách hàng theo đúng Thứ trong tuần + đúng Tuần ISO hiện tại (**dùng CHUNG công thức với `computeVisitType()` ở Frontend** để khớp đúng tag "Đúng tuyến/Trái tuyến" đã có, không lệch 2 nơi) → trừ đi khách đã "Kết thúc ghé thăm" hôm nay.
- `RouteVisitController`: `POST /api/route-visits` ghi nhận kết thúc ghé thăm.
- **Quan trọng - giới hạn phạm vi lọc để không phá tính năng cũ**: `GET /api/customers` mặc định vẫn trả FULL danh sách như trước (dùng cho mọi nơi CHỌN khách hàng, vd lúc Tạo đơn hàng - vẫn tạo được đơn cho khách "trái tuyến/trái tuần" như thiết kế gốc, chỉ cảnh báo bằng tag, không chặn). CHỈ khi gọi kèm `?todayOnly=true` (đúng param App dùng ở màn "Khách hàng") mới áp dụng lọc trên - tránh vô tình chặn luôn cả việc tạo đơn bán hàng đột xuất ngoài lịch.

**Đã làm (mobile)**: `customers/index.js` gọi `GET /customers?todayOnly=true`; `customers/visit.js` nút "Kết thúc ghé thăm" giờ gọi thật `POST /api/route-visits` rồi mới quay lại màn danh sách (tự tải lại nhờ `useFocusEffect` sẵn có, không cần code thêm).

**Đã test qua API thật**: xác nhận EMP-sale01 (Tuyến R-HCM-01) hôm nay (Thứ 7, tuần ISO 49) đúng là KHÔNG có khách hàng nào lên lịch (đã kiểm tra chéo bằng SQL trực tiếp - dữ liệu mẫu hiện tại không có dòng nào lên lịch đúng tuần 49, không phải lỗi code). Test riêng API "Kết thúc ghé thăm": gọi 2 lần liên tiếp cho cùng khách hàng trong ngày - chỉ tạo đúng 1 dòng ghi nhận (không lỗi trùng, đã dọn dữ liệu test). Xác nhận `GET /customers` (không kèm `todayOnly`) vẫn trả đủ 480 khách như cũ. Build backend sạch.

## 📅 Nạp dữ liệu lịch ghé thăm cho 15 ngày tới (2026-12-05 → 2026-12-19) (2026-12-05)

**Yêu cầu**: vì test thấy hôm nay (tuần 49) đang trống hoàn toàn (không phải lỗi, chỉ là dữ liệu mẫu cũ không phủ tới tuần này), người dùng muốn nạp thêm dữ liệu để các NVBH có khách hàng hiện ra trong 15 ngày tới, phục vụ test/demo tính năng "Khách hàng hôm nay" vừa làm.

**Đã làm**: 15 ngày tới (2026-12-05 → 2026-12-19) rơi vào đúng 3 Tuần ISO: **49, 50, 51**. Với cả 500 dòng `route_master_outlet` thuộc 33 Tuyến đang có NVBH hoạt động (áp dụng cho `WEB_ORN` - chưa làm cho `WEB_ACE`/`WEB_BEL` vì 2 tenant đó hiện chỉ dùng để test, chưa ai thao tác thật), **gộp thêm 3 tuần 49/50/51** vào cột `visit_weeks` sẵn có của từng dòng (giữ nguyên lịch Thứ trong tuần đã có sẵn, chỉ thêm tuần - không đổi/xóa dữ liệu lịch gốc nào). Đã backup `visit_weeks` gốc vào bảng `route_master_outlet_backup_20261205` trước khi sửa, phòng khi cần khôi phục lại.

**Đã xác nhận qua API thật**: `sale01` giờ thấy đúng **10 khách hàng** cho hôm nay (trước đó là 0); tổng toàn hệ thống có **233 khách hàng** khớp lịch hôm nay (Thứ 7, tuần 49) - trải đều hợp lý trên 33 Tuyến đang hoạt động. Dữ liệu các ngày còn lại trong 15 ngày tới cũng đã được phủ tương tự (mọi tổ hợp Thứ trong tuần của mỗi khách hàng đều rơi vào ít nhất 1 ngày trong khoảng tuần 49-51).

## 🔒 Chỉ được ghé thăm 1 Khách hàng tại 1 thời điểm (2026-12-05)

**Yêu cầu**: sau khi bấm "Ghé thăm" 1 khách hàng, phải bấm "Kết thúc ghé thăm" cho khách đó xong mới được ghé khách hàng khác.

**Đã làm**: thêm `VisitContext.js` (Context mới, CHỈ lưu trong bộ nhớ - giống quyết định đã chốt cho `NotificationContext` trước đây, không dùng AsyncStorage) theo dõi "đang ghé thăm khách hàng nào" (`activeVisit`). `customers/index.js`: nút "→ Ghé thăm" của MỌI khách hàng khác bị khóa (xám, không bấm được) khi đang có 1 lượt ghé thăm dở dang; thêm 1 banner vàng ở đầu danh sách "Đang ghé thăm: [tên khách]" - bấm vào quay lại đúng màn Visit đang dở; khách đang ghé đổi chữ nút thành "→ Tiếp tục ghé thăm". `customers/visit.js`: bấm "Kết thúc ghé thăm" (sau khi gọi API thành công) mới gọi `endVisit()` mở khóa lại.

**Lưu ý**: đây là ràng buộc ở tầng Frontend (điều hướng/UX), không phải chặn ở Backend - nếu app bị tắt giữa chừng 1 lượt ghé thăm thì mở lại app sẽ tự do (không bị kẹt khóa mãi), khớp đúng quyết định "không cần lưu bền" đã chốt trước đây cho phần thông báo.

## 🔧 Sửa 3 lỗi hạ tầng khi chạy `scripts/start-all.ps1` (2026-12-06)

**Bối cảnh**: chạy `start-all.ps1` (script tv2 viết) để mở Web + App + Public thì Eureka/Gateway/cả 5 AI service đều không lên. Đã dò ra 3 nguyên nhân riêng biệt (không phải 1 bug duy nhất):

1. **Thiếu RAM làm Eureka + API Gateway chết lúc khởi động** (máy chỉ còn ~2.5-3GB trống/16GB lúc đó) - 2 tiến trình Java chết hẳn (cả tiến trình lẫn cửa sổ đều biến mất, không phải treo). Đã tắt 2 tiến trình JRE phụ trợ của Java Language Server (VS Code, không phải code của dự án - đúng kiểu đã tắt 1 lần trước đây) để lấy lại RAM, rồi mở lại Eureka + API Gateway thủ công (`java -jar ...`, có redirect log ra file để xem lỗi thật thay vì đoán) - cả 2 lên sạch, không còn lỗi.
2. **5 AI service (Forecasting/Stock-risk/Anomaly/Chatbot/Report) không lên được vì venv là venv Linux** (`ai-services/.venv/bin/...`, không phải `Scripts/...` của Windows) - đúng quy ước cũ là 4 AI service chạy trong WSL, nhưng `start-all.ps1` lại gọi thẳng `uvicorn` trên PowerShell Windows (không có uvicorn global, mà có thì cũng không chạy được venv Linux). Đã tự chạy lại cả 5 service trong WSL (`source .venv/bin/activate` rồi `uvicorn main:app --app-dir <service> --port <port>`).
3. **AI service chạy trong WSL không đăng ký được vào Eureka** (`Chua ket noi duoc Service Registry... Connection refused`) dù Eureka đã lên - do mặc định dùng `EUREKA_SERVER_URL=http://localhost:8761/eureka`, mà WSL2 gọi ra Windows qua `localhost` KHÔNG tự forward được (chiều ngược - Windows gọi vào WSL qua `localhost` thì được, đây là lý do MySQL/Docker vẫn gọi được bình thường vì Docker Desktop tự lo phần đó). Đã trỏ `EUREKA_SERVER_URL=http://172.20.176.1:8761/eureka` (IP gateway của WSL thấy Windows, lấy từ `ip route show`) khi chạy 5 service - cả 5 đăng ký được vào Eureka ngay.
4. **Phát hiện thêm, không liên quan start-all.ps1**: `DWH_ORN` (database Data Warehouse cho tenant ORN) **chưa từng được tạo** trên máy này kể từ đợt tv2 đổi sang kiến trúc multi-tenant - AI Anomaly-detection lỗi `Access denied ... DWH_ORN` vì database không tồn tại, không phải lỗi quyền. Đã chạy `scripts/provision-dwh.sh ORN` (sao chép cấu trúc + dữ liệu từ `erp_qlkho_dw` gốc, script có sẵn của tv2) rồi `GRANT ALL ON \`DWH_%\`.* TO erp_user` (bổ sung quyền theo pattern tên, giống đã làm cho `WEB_%`/`APP_%` trước đây nhưng quên `DWH_%`). Chưa làm cho `DWH_ACE`/`DWH_BEL` (2 tenant đó chưa ai dùng thật).

**Kết quả cuối**: đã verify từng port bằng gọi API/HTTP thật (không chỉ xem cổng mở): Backend `/actuator/health` → UP, Frontend → 200, cả 5 AI service `/health` → ok và đã thấy "Da dang ky ... vao Service Registry", gọi qua Gateway (`/api/forecast/health`, `/api/anomaly/health`) → route đúng (401 vì chưa đăng nhập, đúng hành vi). Link Cloudflare Tunnel mới: xem log `scripts/logs/cloudflared.log`. **Chưa làm được**: bước tự cập nhật link lên Vercel (`erpqlkho.vercel.app`) bị lỗi "No existing credentials found" - phiên đăng nhập `vercel` trên máy đã hết hạn, cần `vercel login` (xác thực qua trình duyệt) mới cập nhật được link mới cho App di động.

## 🔧 Sửa tiếp: Data Warehouse `DWH_ORN` cũ lệch schema rất nhiều so với code ETL hiện tại (2026-12-06)

**Phát hiện khi test lại trang chủ Web**: "Dự báo hết hàng (AI)" vẫn báo lỗi dù Forecasting service đã chạy. Soi log thật thì không phải lỗi kết nối - mà `DWH_ORN` (database vừa tạo bằng `provision-dwh.sh`, chép nguyên schema cũ từ `erp_qlkho_dw`) **lệch rất nhiều cột** so với những gì code ETL (`etl/transform/*.py`) hiện đang cần - rõ ràng code ETL đã được nâng cấp nhiều đợt (thêm ĐVT, slicer cho PowerBI, chuỗi liên kết SO-DO-HĐ...) nhưng **chưa ai từng chạy lại `run_etl.py` để áp dụng các cột mới vào DB thật** - kể cả `erp_qlkho_dw` gốc cũng bị lệch tương tự, không phải lỗi do tôi tạo `DWH_ORN`.

**Đã sửa (chỉ trên `DWH_ORN` - database đang dùng thật, không đụng `erp_qlkho_dw` gốc vì không còn ai dùng nữa)**:
- `dim_product`: đổi tên cột `unit_code` → `uom_code` (khớp đúng tên code ETL dùng).
- `dim_customer`: đổi tên cột `region/province/ward` → `region_name/province_name/ward_name`.
- `fact_sellout`: thêm 26 cột còn thiếu (`base_quantity`, `customer_key`, `warehouse_key`, `slicer_*`, chuỗi `delivery_*`/`invoice_*`, nhóm sản phẩm/khách hàng...).
- `fact_tonkho`: thêm 8 cột còn thiếu (`snapshot_year/month`, `category_code`, `branch_code`, `slicer_*`, `etl_batch_date`).
- `fact_tonkho_movement`: thêm 8 cột còn thiếu (`txn_id`, `category_code`, `branch_code`, `txn_type`, `reference_type`, `slicer_*`, `etl_batch_date`).
- Tạo thêm bảng `last_date_refresh` (ETL dùng để ghi "lần cập nhật gần nhất" cho PowerBI) - chưa từng được tạo.

**Đã chạy lại `python etl/run_etl.py --tenant ORN`** (trong WSL, dùng venv có sẵn của AI service) sau khi sửa - chạy xong sạch cả 8 bước, đối chiếu OLTP ↔ DW khớp 100% (`fact_sellout` 13.076 dòng, `fact_inbound` 1.445 dòng, tồn kho khớp trên cả 79 cặp sản phẩm×kho). Verify Forecasting bằng log thật: liên tục `POST /forecast` trả `200 OK` (frontend tự gọi khi mở trang chủ).

**Lưu ý cho lần sau**: nếu sửa thêm cột mới trong `etl/transform/*.py`, nhớ chạy lại `run_etl.py` ngay (có báo lỗi rõ ràng "Unknown column..." nếu quên - không âm thầm sai dữ liệu). `data-warehouse/schema/*.sql` (file SQL mô tả cấu trúc DW) **đã lỗi thời rất nhiều so với DB thật** (không có `fact_sellout`/`fact_tonkho`/`fact_tonkho_movement` nào cả) - đừng dùng file đó làm tài liệu tham chiếu nữa, chỉ nên tin vào `DESCRIBE` trực tiếp trên DB.

**Sửa thêm 1 lỗi cùng gốc rễ**: trang "BC bán hàng" (`frontend/src/pages/reports/SalesReport`) gọi `GET /reports/sellout` - báo 500 (không phải "Failed to fetch" thật, do lỗi server không có CORS header nên trình duyệt hiện nhầm thành "Failed to fetch"). Log thật: `Unknown column 'dc.district_name'` - cột `dim_customer.district_name` chưa từng tồn tại (ETL hiện chưa nạp cấp Quận/Huyện cho dimension này, chỉ có ở `fact_sellout.customer_district` trực tiếp). Đã thêm cột `district_name` (NULL - chỉ là cột dự phòng cho COALESCE, không ảnh hưởng vì cột chính `fs.customer_district` vẫn có dữ liệu đúng). Đã test đủ cả 5 endpoint của Report service (`/reports/sales`, `/reports/inventory`, `/reports/sellout`, `/reports/tonkho`, `/reports/tonkho-movement`) đều trả `200`.

**Xác nhận cho người dùng**: không phải thiếu code của tv2 (đã `git fetch` kiểm tra, 100% khớp remote) - toàn bộ các lỗi "BC bán hàng"/"Dự báo hết hàng" hôm nay đều do cùng 1 nguồn: dữ liệu `DWH_ORN` tạo hôm qua bị lệch schema so với code, không phải do thiếu file hay thiếu tính năng.
