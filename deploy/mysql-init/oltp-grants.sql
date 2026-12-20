-- Image MySQL chi cap quyen cho user ung dung tren MYSQL_DATABASE. Backend can them toan bo
-- database Web cua cac Cong ty (WEB_ORN/WEB_ACE/WEB_BEL) - cap theo mau ten de tenant moi cung co quyen.
GRANT ALL PRIVILEGES ON `WEB\_%`.* TO 'erp_user'@'%';
GRANT ALL PRIVILEGES ON `APP\_%`.* TO 'erp_user'@'%';
-- SAAS: database QUAN LY danh sach Cong ty (tenant) cua nguoi ban phan mem.
CREATE DATABASE IF NOT EXISTS SAAS CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON `SAAS`.* TO 'erp_user'@'%';
FLUSH PRIVILEGES;
