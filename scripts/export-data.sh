#!/usr/bin/env bash
# Xuat du lieu tu 2 container MySQL dev (erp-mysql-oltp, erp-mysql-dw) ra deploy/data/*.sql.gz de
# mang len server. Lan dau "docker compose -f deploy/docker-compose.prod.yml up" voi volume trong,
# MySQL tu nap 2 file nay (xem docker-compose.prod.yml). Chi DOC du lieu, khong sua gi tren may dev.
#
#   bash scripts/export-data.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/deploy/data"
ROOT_PW="${MYSQL_ROOT_PASSWORD:-root_password}"
mkdir -p "$OUT"

dump() {
  local container="$1" file="$2"; shift 2
  echo ">> $container: $* -> deploy/data/$file"
  # Bo DEFINER (user tao view/trigger tren may dev co the khong ton tai tren server).
  docker exec "$container" sh -c "mysqldump -uroot -p'$ROOT_PW' --databases $* \
      --single-transaction --routines --triggers --set-gtid-purged=OFF --skip-comments 2>/dev/null" \
    | sed -e 's/DEFINER=[^ ]* //g' \
    | gzip -9 > "$OUT/$file"
  ls -lh "$OUT/$file" | awk '{print "   " $5}'
}

dump erp-mysql-oltp oltp.sql.gz WEB_ORN WEB_ACE WEB_BEL
dump erp-mysql-dw   dw.sql.gz   erp_qlkho_dw DWH_ORN DWH_ACE DWH_BEL

echo ">> Xong. Chep thu muc deploy/data len server cung voi source code."
