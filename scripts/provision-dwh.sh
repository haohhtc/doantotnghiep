#!/usr/bin/env bash
# Cap phat Data Warehouse cho 1 Cong ty (tenant): DWH_<ma>, nhan ban cau truc tu DW Orion goc
# (erp_qlkho_dw - cau truc 5 dim + 6 fact + raw_* + 2 view dang chay that).
#   bash scripts/provision-dwh.sh ORN   -> chep CA du lieu (giu nguyen DW Orion dang co)
#   bash scripts/provision-dwh.sh ACE   -> chi chep cau truc, du lieu do ETL nap (etl/run_etl.py --tenant ACE)
#
# 2 view (v_pbi_sellout, v_inventory_value) trong DW goc ghi CUNG ten database `erp_qlkho_dw`
# trong dinh nghia - chep nguyen van thi view cua DWH_ACE se doc nham bang cua Orion. Bo tien to
# ten database de view luon tro vao bang CUA CHINH database chua no.
set -euo pipefail

CODE="${1:?Thieu ma tenant, vd: bash scripts/provision-dwh.sh ACE}"
TARGET="DWH_${CODE}"
SOURCE="erp_qlkho_dw"
CONTAINER="erp-mysql-dw"
ROOT_PW="${MYSQL_ROOT_PASSWORD:-root_password}"

exists=$(docker exec "$CONTAINER" mysql -uroot -p"$ROOT_PW" -N -e \
  "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='${TARGET}'" 2>/dev/null)
if [ "$exists" != "0" ]; then
  echo "Database ${TARGET} da ton tai - dung lai (khong ghi de du lieu dang co)."
  exit 1
fi

if [ "$CODE" = "ORN" ]; then DATA_FLAG=""; else DATA_FLAG="--no-data"; fi

echo ">> Tao ${TARGET} tu ${SOURCE} ${DATA_FLAG:+(chi cau truc)}"
docker exec "$CONTAINER" sh -c "mysql -uroot -p'$ROOT_PW' -e 'CREATE DATABASE ${TARGET} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci' 2>/dev/null \
  && mysqldump -uroot -p'$ROOT_PW' ${DATA_FLAG} --skip-comments --set-gtid-purged=OFF ${SOURCE} 2>/dev/null \
   | sed -e 's/\`${SOURCE}\`\.//g' -e 's/ AUTO_INCREMENT=[0-9]*//' -e 's/DEFINER=[^ ]* //g' \
   | mysql -uroot -p'$ROOT_PW' ${TARGET} 2>&1" | grep -v "Using a password" || true

docker exec "$CONTAINER" mysql -uroot -p"$ROOT_PW" -N -e "
SELECT 'bang', COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='${TARGET}';
SELECT 'view tro sai DB', COUNT(*) FROM information_schema.VIEWS WHERE TABLE_SCHEMA='${TARGET}' AND VIEW_DEFINITION LIKE '%${SOURCE}%';
SELECT 'fact_sellout', COUNT(*) FROM ${TARGET}.fact_sellout;" 2>&1 | grep -v "Using a password"
echo ">> Xong ${TARGET}"
