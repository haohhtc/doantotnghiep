"""Ma tenant_id (database quan ly SAAS) + dam bao MOI bang cua Data Warehouse co cot tenant_id.

Giong backend (TenantColumnEnsurer.java): cot NOT NULL co DEFAULT = ma tenant nen ETL/AI/Bao cao
dang INSERT khong liet ke cot nay van chay binh thuong, MySQL tu dien. Chay lai nhieu lan van an toan.
"""
import os

from sqlalchemy import create_engine, text

COLUMN = "tenant_id"
# Du phong khi chua tao SAAS (khop du lieu khoi tao trong SAAS.tenant).
FALLBACK_IDS = {"ORN": 1, "ACE": 2, "BEL": 3}


def get_tenant_id(code):
    """Doc SAAS.tenant (cung MySQL server voi database Web). Khong doc duoc -> bang du phong."""
    code = code.upper()
    url = "mysql+pymysql://{u}:{p}@{h}:{port}/{db}?charset=utf8mb4".format(
        u=os.getenv("OLTP_DB_USER", "erp_user"),
        p=os.getenv("OLTP_DB_PASSWORD", "erp_password"),
        h=os.getenv("OLTP_DB_HOST", "localhost"),
        port=os.getenv("OLTP_DB_PORT", "3306"),
        db=os.getenv("SAAS_DB_NAME", "SAAS"),
    )
    try:
        engine = create_engine(url)
        with engine.connect() as conn:
            row = conn.execute(text("SELECT tenant_id FROM tenant WHERE code = :c"), {"c": code}).first()
        engine.dispose()
        if row:
            return int(row[0])
    except Exception as exc:  # noqa: BLE001 - SAAS la tuy chon, khong duoc lam hong ETL
        print(f"   (khong doc duoc SAAS: {exc.__class__.__name__}) dung ma tenant_id du phong")
    return FALLBACK_IDS[code]


def ensure_tenant_id_columns(dw_engine, tenant_id):
    """Them cot tenant_id (DEFAULT = tenant_id) vao moi bang cua database DW dang ket noi."""
    added = fixed = 0
    with dw_engine.begin() as conn:
        tables = [r[0] for r in conn.execute(text(
            "SELECT TABLE_NAME FROM information_schema.TABLES "
            "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"))]
        defaults = {r[0]: r[1] for r in conn.execute(text(
            "SELECT TABLE_NAME, COLUMN_DEFAULT FROM information_schema.COLUMNS "
            "WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = :c"), {"c": COLUMN})}
        for table in tables:
            if table not in defaults:
                ddl = f"ALTER TABLE `{table}` ADD COLUMN {COLUMN} INT NOT NULL DEFAULT {tenant_id}"
                try:
                    conn.execute(text(ddl + ", ALGORITHM=INSTANT"))
                except Exception:  # noqa: BLE001 - bang khong ho tro INSTANT -> them cot kieu thuong
                    conn.execute(text(ddl))
                added += 1
            elif str(defaults[table]) != str(tenant_id):
                conn.execute(text(f"ALTER TABLE `{table}` ALTER COLUMN {COLUMN} SET DEFAULT {tenant_id}"))
                conn.execute(text(f"UPDATE `{table}` SET {COLUMN} = {tenant_id} WHERE {COLUMN} <> {tenant_id}"))
                fixed += 1
    if added or fixed:
        print(f"   tenant_id={tenant_id}: them cot vao {added} bang, chinh lai {fixed} bang")
    return added, fixed
