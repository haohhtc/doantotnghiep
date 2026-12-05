-- V62: them trang "van_sale_return" (Tra hang App) vao PermissionCatalog - Tra hang doi sang mo
-- hinh App gui yeu cau, Web xac nhan/tu choi (giong Ung hang), can quyen "van_sale_return:confirm"
-- cho WAREHOUSE_MANAGER thi moi bam Xac nhan/Tu choi duoc. User cu da tao TRUOC khi them trang nay
-- vao catalog se khong tu co quyen moi (permissions da luu co dinh trong DB luc tao user) - chi
-- THEM neu chua co (giu nguyen moi tuy chinh rieng Admin da cap tay), khong ghi de toan bo.

UPDATE user u JOIN role r ON r.id = u.role_id
SET u.permissions = CASE
    WHEN u.permissions IS NULL OR u.permissions = '' THEN 'van_sale_return:view,van_sale_return:confirm'
    ELSE CONCAT(u.permissions, ',van_sale_return:view,van_sale_return:confirm')
END
WHERE r.code = 'WAREHOUSE_MANAGER'
  AND (u.permissions IS NULL OR u.permissions = '' OR FIND_IN_SET('van_sale_return:confirm', u.permissions) = 0);
