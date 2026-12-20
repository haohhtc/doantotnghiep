#!/usr/bin/env bash
# Tao database QUAN LY tenant (SAAS) va cap quyen cho user ung dung. Chay 1 lan (idempotent).
# Bang tenant + view v_tenant_overview do backend tu tao luc khoi dong (Flyway, db/saas).
#
# Dung: bash scripts/provision-saas.sh
set -euo pipefail

CONTAINER="${OLTP_CONTAINER:-erp-mysql-oltp}"
ROOT_PW="${MYSQL_ROOT_PASSWORD:-root_password}"
APP_USER="${OLTP_DB_USER:-erp_user}"

docker exec -i "$CONTAINER" mysql -uroot -p"$ROOT_PW" 2>&1 <<SQL | grep -v "Using a password" || true
CREATE DATABASE IF NOT EXISTS SAAS CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON SAAS.* TO '${APP_USER}'@'%';
FLUSH PRIVILEGES;
SQL
echo ">> Da tao database SAAS va cap quyen cho ${APP_USER}. Khoi dong lai backend de nap bang tenant."
