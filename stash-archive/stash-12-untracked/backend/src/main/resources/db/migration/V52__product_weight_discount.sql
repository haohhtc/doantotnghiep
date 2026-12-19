-- V52: Bổ sung trọng lượng sản phẩm + chiết khấu dòng đơn hàng
-- để hỗ trợ báo cáo Power BI (phân tích weight, discount).
-- Cả hai trường đều nullable / default 0 → không phá dữ liệu hiện có.

-- Thêm trọng lượng tịnh / trọng lượng tổng vào product (phục vụ phân tích vận chuyển)
ALTER TABLE product
    ADD COLUMN IF NOT EXISTS net_weight   DECIMAL(10,3) NULL COMMENT 'Trọng lượng tịnh (kg)',
    ADD COLUMN IF NOT EXISTS gross_weight DECIMAL(10,3) NULL COMMENT 'Trọng lượng tổng (kg)';

-- Thêm chiết khấu vào dòng đơn hàng (cho tương lai khi có chương trình KM)
ALTER TABLE sales_order_detail
    ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0
        COMMENT 'Chiết khấu % trên dòng (0 = không chiết khấu)',
    ADD COLUMN IF NOT EXISTS discount_amount  DECIMAL(18,2) NOT NULL DEFAULT 0
        COMMENT 'Số tiền chiết khấu = amount * discount_percent / 100';
