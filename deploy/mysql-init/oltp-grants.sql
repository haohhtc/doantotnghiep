-- Image MySQL chi cap quyen cho user ung dung tren MYSQL_DATABASE. Backend can them toan bo
-- database Web cua cac Cong ty (WEB_ORN/WEB_ACE/WEB_BEL) - cap theo mau ten de tenant moi cung co quyen.
GRANT ALL PRIVILEGES ON `WEB\_%`.* TO 'erp_user'@'%';
GRANT ALL PRIVILEGES ON `APP\_%`.* TO 'erp_user'@'%';
FLUSH PRIVILEGES;
