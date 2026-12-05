-- V64: Chi nhanh HO (Head Office - Tru so chinh). Moi Cong ty (tenant) co DUNG 1 chi nhanh HO;
-- HO chi de hien thi + la chi nhanh duoc chon MAC DINH khi vao he thong; HO khong co kho, khong gop
-- du lieu - muon xem chi nhanh nao thi chon chi nhanh do (xem frontend BranchContext.jsx).

ALTER TABLE branch ADD COLUMN is_ho TINYINT(1) NOT NULL DEFAULT 0;

-- Chan o muc DB (khong chi o code): cot sinh ho_flag = 1 khi la HO, NULL khi khong -> UNIQUE chi cho
-- phep TOI DA 1 dong co gia tri 1 (MySQL cho phep nhieu NULL trong UNIQUE).
ALTER TABLE branch
    ADD COLUMN ho_flag TINYINT GENERATED ALWAYS AS (IF(is_ho = 1, 1, NULL)) STORED,
    ADD UNIQUE KEY uk_branch_single_ho (ho_flag);

-- Tao chi nhanh HO cho tenant chua co (HO khong giu hang - khong tao kho mac dinh nhu chi nhanh thuong).
INSERT INTO branch (code, name, address, active, created_at, company_id, is_ho)
SELECT 'HO', 'Trụ sở chính (HO)', (SELECT address FROM company ORDER BY id LIMIT 1), 1, NOW(),
       (SELECT id FROM company ORDER BY id LIMIT 1), 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM branch WHERE is_ho = 1)
  AND NOT EXISTS (SELECT 1 FROM branch WHERE code = 'HO');
