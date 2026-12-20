#!/usr/bin/env bash
# Cap phat database Web (OLTP) cho 1 Cong ty (tenant) moi, nhan ban tu WEB_ORN.
#
# Vi sao KHONG chay lai 63 migration Flyway tu dau: lich su migration duoc viet dan theo du lieu
# that cua Orion (vd V39 gan khach hang ve chi nhanh 'CN-BD' - chi nhanh nay tao tay qua giao dien,
# khong migration nao seed) -> chay tren database rong se loi giua chung. Cach chuan cua multi-tenant
# la cap phat tu 1 database mau: chep NGUYEN cau truc + lich su Flyway (de Flyway coi la da o V63,
# cac migration MOI ve sau van tu ap dung cho moi tenant luc khoi dong - xem TenantDataSourceConfig).
#
# Du lieu chep sang (DUNG CHUNG vi cung 1 NPP van hanh ca 3 nhan hang): tai khoan/vai tro/quyen,
# thong tin cong ty NPP, chi nhanh/kho/khu vuc/tuyen/nhan vien, khach hang (diem ban), dia gioi hanh
# chinh, don vi tinh, nhom thue, cau hinh he thong.
# KHONG chep (rieng tung nhan hang, de trong cho script sinh du lieu): san pham, danh muc SP, nha
# cung cap, bang gia, ton kho va TOAN BO chung tu giao dich.
#
# Dung: bash scripts/provision-tenant.sh ACE "Acecook Viet Nam"   (ten cong ty - tuy chon)
#
# Dong thoi dang ky Cong ty vao database quan ly SAAS (bang tenant) neu SAAS da duoc tao
# (scripts/provision-saas.sh). Cot tenant_id cua moi bang trong database moi se do backend tu dat
# dung ma tenant luc khoi dong ke tiep.
set -euo pipefail

CODE="${1:?Thieu ma tenant, vd: bash scripts/provision-tenant.sh ACE}"
NAME="${2:-$CODE}"
TARGET="WEB_${CODE}"
SOURCE="WEB_ORN"
CONTAINER="erp-mysql-oltp"
ROOT_PW="${MYSQL_ROOT_PASSWORD:-root_password}"

SHARED_TABLES="flyway_schema_history role role_permission permission user user_branch company \
numbering_config system_setting email_config approval_config \
region province district ward \
uom uom_group uom_conversion tax_group \
customer_channel customer_group customer customer_group_member \
employee_position salesman_type employee \
branch warehouse selling_zone route_master route_master_outlet \
route_manager_assignment route_salesman_assignment"

mysql_root() {
  docker exec -i "$CONTAINER" mysql -uroot -p"$ROOT_PW" "$@" 2>&1 | grep -v "Using a password" || true
}

exists=$(docker exec "$CONTAINER" mysql -uroot -p"$ROOT_PW" -N -e \
  "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='${TARGET}'" 2>/dev/null)
if [ "$exists" != "0" ]; then
  echo "Database ${TARGET} da ton tai - dung lai (khong ghi de du lieu dang co)."
  exit 1
fi

echo ">> Tao database ${TARGET}"
mysql_root -e "CREATE DATABASE ${TARGET} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"

echo ">> Chep cau truc (khong du lieu) tu ${SOURCE}"
# Bo AUTO_INCREMENT=N de bang rieng cua tenant moi danh so tu 1.
docker exec "$CONTAINER" sh -c \
  "mysqldump -uroot -p'$ROOT_PW' --no-data --skip-comments --set-gtid-purged=OFF ${SOURCE} 2>/dev/null \
   | sed 's/ AUTO_INCREMENT=[0-9]*//' \
   | mysql -uroot -p'$ROOT_PW' ${TARGET} 2>&1" | grep -v "Using a password" || true

echo ">> Chep du lieu dung chung"
docker exec "$CONTAINER" sh -c \
  "mysqldump -uroot -p'$ROOT_PW' --no-create-info --skip-comments --set-gtid-purged=OFF ${SOURCE} ${SHARED_TABLES} 2>/dev/null \
   | mysql -uroot -p'$ROOT_PW' ${TARGET} 2>&1" | grep -v "Using a password" || true

echo ">> Kiem tra"
mysql_root -N -e "SELECT 'bang', COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='${TARGET}';
SELECT 'user', COUNT(*) FROM ${TARGET}.user;
SELECT 'customer', COUNT(*) FROM ${TARGET}.customer;
SELECT 'product', COUNT(*) FROM ${TARGET}.product;
SELECT 'flyway_max', MAX(CAST(version AS UNSIGNED)) FROM ${TARGET}.flyway_schema_history;"
saas=$(docker exec "$CONTAINER" mysql -uroot -p"$ROOT_PW" -N -e \
  "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='SAAS'" 2>/dev/null)
if [ "$saas" = "1" ]; then
  echo ">> Dang ky ${CODE} vao database quan ly SAAS"
  mysql_root -e "INSERT INTO SAAS.tenant (code, name, web_db, dwh_db, app_db) VALUES ('${CODE}', '${NAME}', 'WEB_${CODE}', 'DWH_${CODE}', 'APP_${CODE}') ON DUPLICATE KEY UPDATE name = VALUES(name);"
else
  echo ">> (Chua co database SAAS - chay scripts/provision-saas.sh de quan ly tenant tap trung; tam thoi khai bao trong application.yml)"
fi
echo ">> Xong ${TARGET}"
