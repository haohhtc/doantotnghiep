# Kiến trúc hệ thống

Hệ thống theo **kiến trúc microservice**: mỗi dịch vụ chạy độc lập và tự đăng ký vào **Service Registry (Eureka)**. Web và App đi qua **một cổng vào duy nhất là API Gateway**. Lõi nghiệp vụ (bán hàng, kho, mua hàng) được giữ trong một service, vì các nghiệp vụ này cần chung một transaction. Phần phân tích được tách thành các AI service riêng, đọc từ Data Warehouse.

## Sơ đồ tổng quát

```mermaid
flowchart LR
    subgraph Client
        WEB[React Web :5173 / Nginx :80]
        APP[Expo Mobile App]
    end

    WEB -->|/api, /ws| GW
    APP -->|/api, /ws| GW

    subgraph Infra["Hạ tầng microservice"]
        GW[API Gateway :8000<br/>Spring Cloud Gateway<br/>JWT ở biên · X-Request-Id · Circuit breaker]
        REG[(Service Registry :8761<br/>Netflix Eureka)]
    end

    GW -. tra cứu theo tên .-> REG

    subgraph Services
        BE[erp-qlkho-backend :8080<br/>Spring Boot - bán hàng/kho/mua hàng]
        FC[ai-forecasting :8001]
        SR[ai-stock-risk :8002]
        AN[ai-anomaly :8003]
        CB[ai-chatbot :8004]
        RP[ai-reports :8005]
    end

    GW -->|/api/**| BE
    GW -->|/api/forecast| FC
    GW -->|/api/stock-risk| SR
    GW -->|/api/anomalies| AN
    GW -->|/api/chat, /api/suggestions| CB
    GW -->|/api/reports| RP
    SR -->|REST| FC

    BE -. đăng ký .-> REG
    FC & SR & AN & CB & RP -. đăng ký .-> REG

    BE --> OLTP[(MySQL OLTP<br/>WEB_ORN / WEB_ACE / WEB_BEL)]
    OLTP -->|ETL Python| DW[(MySQL Data Warehouse<br/>DWH_ORN / DWH_ACE / DWH_BEL)]
    FC & SR & AN & CB & RP --> DW
    DW --> BI[Power BI]
```

## Các thành phần

| Service | Cổng | Công nghệ | Vai trò |
|---|---|---|---|
| `discovery-server` | 8761 | Spring Cloud Netflix Eureka | Service Registry. Mọi service tự đăng ký tên, địa chỉ và trạng thái. Dashboard: http://localhost:8761 |
| `api-gateway` | 8000 | Spring Cloud Gateway (WebFlux), Resilience4j | Cổng vào duy nhất, định tuyến theo tên service (`lb://...`). Xem bảng route: `GET /actuator/gateway/routes` |
| `erp-qlkho-backend` | 8080 | Spring Boot 3, JPA, Security (JWT), Flyway, WebSocket | Nghiệp vụ: danh mục, bán hàng, kho, mua hàng, phân quyền, multi-tenant |
| `ai-forecasting` | 8001 | FastAPI, statsmodels (Holt-Winters) | AI-01: dự báo nhu cầu theo sản phẩm / chi nhánh |
| `ai-stock-risk` | 8002 | FastAPI | AI-02: tồn kho kết hợp dự báo → nguy cơ thiếu hàng, đề xuất nhập |
| `ai-anomaly` | 8003 | FastAPI, pandas (IQR / Tukey) | AI-03: phát hiện biến động nhập/xuất bất thường |
| `ai-chatbot` | 8004 | FastAPI, scikit-learn (TF-IDF + Logistic Regression tự huấn luyện) | AI-04: hỏi đáp trên dữ liệu thật. Không gọi LLM/API bên thứ ba |
| `ai-reports` | 8005 | FastAPI, PyMySQL | Dữ liệu tổng hợp cho trang Báo cáo |
| ETL | — | Python (pandas, SQLAlchemy) | OLTP → raw → transform → dim/fact trong DW, kèm đối chiếu (`etl/run_etl.py --tenant ORN`) |

## API Gateway làm gì

1. **Định tuyến theo tên service:** Gateway tra Eureka để tìm địa chỉ thật. Đổi host/cổng hay chạy thêm instance (load balancing) không phải sửa Gateway. Đường dẫn giữ nguyên như Frontend đang gọi (`/api/...`).
2. **Xác thực ở biên:** request `/api/**` không có JWT hợp lệ bị trả 401 ngay tại Gateway (`JwtEdgeFilter`), không tới được service phía sau. Ngoại lệ là các đường dẫn công khai: `/api/auth/**`, `GET /api/tenants`, `/ws`. Backend và AI service **vẫn tự kiểm tra token và phân quyền chi tiết** (vai trò, chi nhánh): phòng thủ nhiều lớp.
3. **Truy vết:** mỗi request được gắn `X-Request-Id`, chuyển xuống service đích và trả lại cho client. Log Gateway ghi route, mã trạng thái, thời gian và công ty.
4. **Cô lập lỗi (circuit breaker):** khi AI service tắt, lỗi liên tục hoặc chậm quá 30 giây, Gateway trả ngay 503 kèm thông báo rõ ràng (`FallbackController`). Nghiệp vụ bán hàng/kho không bị ảnh hưởng.

## Multi-tenant (mỗi công ty một database)

Mỗi công ty có bộ database riêng: `WEB_<mã>` (OLTP), `DWH_<mã>` (kho dữ liệu), `APP_<mã>`. Mã công ty: **ORN** (Orion), **ACE** (Acecook), **BEL**. Client gửi header `X-Tenant`; Gateway chuyển nguyên header này xuống. Backend chọn database qua `AbstractRoutingDataSource`, còn AI service chọn `DWH_<mã>`. JWT mang claim `tenant`, nên token của công ty này bị từ chối ở công ty khác.

## Phân quyền dữ liệu theo chi nhánh

- **adminHO:** xem mọi chi nhánh.
- **adminNPP_<mã chi nhánh>:** chỉ đọc/ghi dữ liệu chi nhánh của mình.
  - Backend chặn qua `BranchAccessFilter` và `BranchScopeResponseAdvice`.
  - AI service và báo cáo tự ép phạm vi theo claim `branches` trong JWT đã ký (`ai-services/common/auth_scope.py`), không tin tham số do client gửi.

## Nguyên tắc tách biệt OLTP / Data Warehouse

- **OLTP** tối ưu cho giao dịch, chuẩn hóa 3NF, do backend sở hữu; schema quản lý bằng Flyway.
- **Data Warehouse** tối ưu cho phân tích, mô hình star schema / bảng rộng, do pipeline ETL sở hữu.
- AI service chỉ đọc Data Warehouse, không đọc OLTP, để không ảnh hưởng hiệu năng giao dịch.

## Chạy hệ thống

**Dev (từng tiến trình):** thứ tự khởi động là `discovery-server` → `backend` và 5 AI service → `api-gateway` → `frontend` (`npm run dev`). Vite chuyển toàn bộ `/api`, `/ws` sang Gateway.

```bash
cd discovery-server && ./mvnw spring-boot:run     # :8761
cd backend          && ./mvnw spring-boot:run     # :8080
cd ai-services/forecasting && uvicorn main:app --port 8001   # tương tự 8002-8005
cd api-gateway      && ./mvnw spring-boot:run     # :8000
cd frontend         && npm run dev                # :5173
```

- Nếu Registry chưa chạy, các service vẫn hoạt động (chỉ ghi cảnh báo). Tắt hẳn việc đăng ký bằng `EUREKA_ENABLED=false`.
- Chạy không qua Gateway: `API_GATEWAY_URL=off npm run dev`.

**Docker (toàn hệ thống):** `deploy/docker-compose.prod.yml` gồm 11 service (2 MySQL, discovery-server, api-gateway, backend, 5 AI, frontend/Nginx), xem [deploy/README.md](../../deploy/README.md).
