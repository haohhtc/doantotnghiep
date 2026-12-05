-- V67: Ghi nhan NVBH da "Ket thuc ghe tham" 1 Khach hang trong ngay - dung de an khach hang do
-- khoi danh sach "Khach hang hom nay" cua chinh NVBH do (xem RouteVisibilityService). Nhieu lan
-- bam trong cung 1 ngay cho CUNG 1 khach hang chi tinh 1 lan (UNIQUE 3 cot).

CREATE TABLE route_visit_log (
    id BIGINT NOT NULL AUTO_INCREMENT,
    employee_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,
    visit_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_route_visit_log (employee_id, customer_id, visit_date),
    FOREIGN KEY (employee_id) REFERENCES employee(id),
    FOREIGN KEY (customer_id) REFERENCES customer(id)
);
