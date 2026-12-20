"""Entry point: chay toan bo pipeline ELT - (E)xtract+(L)oad raw -> Transform -> Load fact/dim -> validate.
Buoc 0 copy nguyen ban OLTP vao bang raw_* trong DW; tu buoc 1 tro di, MOI THU doc tu raw_*
(khong con truy van truc tiep OLTP nua) - dung engine OLTP that su chi con lai o buoc 0 va
o validate.py (doi chieu OLTP that voi DW cho chac chan khong lech khi copy raw).

Multi-tenant: moi Cong ty chay rieng WEB_<ma> -> DWH_<ma>.
  python etl/run_etl.py --tenant ACE
  python etl/run_etl.py --all"""
import argparse
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent))

import pandas as pd
from sqlalchemy import text

from config.db_config import get_oltp_engine, get_dw_engine, TENANTS, DEFAULT_TENANT
from config.tenant_catalog import get_tenant_id, ensure_tenant_id_columns
from load.load_raw import load_all_raw
from extract.extract_raw import (
    extract_products, extract_suppliers, extract_warehouses, extract_customers,
    extract_goods_receipts, extract_sellout, extract_stock_transactions, extract_stock_snapshot,
)
from transform.transform_sellout import transform_sellout
from transform.transform_inbound import transform_inbound
from transform.transform_inventory import transform_stock_movement, transform_inventory_snapshot
from load.load_dw import load_dimension, load_facts, upsert_snapshot, touch_last_refresh, generate_dim_time
import validate


def _ensure_fact_columns(dw):
    """Cot base_quantity (so luong theo DVT goc) them sau - tu bo sung vao DW cu (dump cu/tenant moi)
    de khong ai phai sua tay schema."""
    with dw.begin() as conn:
        has_col = conn.execute(text(
            "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() "
            "AND table_name = 'fact_sellout' AND column_name = 'base_quantity'")).scalar()
        if not has_col:
            conn.execute(text("ALTER TABLE fact_sellout ADD COLUMN base_quantity DECIMAL(18,3) NULL AFTER quantity"))
            print("Da them cot fact_sellout.base_quantity")


def run_tenant(tenant):
    oltp = get_oltp_engine(tenant)
    dw = get_dw_engine(tenant)
    print(f"\n######## TENANT {tenant}: WEB_{tenant} -> DWH_{tenant} ########")
    _ensure_fact_columns(dw)
    ensure_tenant_id_columns(dw, get_tenant_id(tenant))

    print("== 0. Copy raw (OLTP -> raw_* trong DW, nguyen ban khong bien doi) ==")
    raw_counts = load_all_raw(oltp, dw)
    for t, n in raw_counts.items():
        print(f"  raw_{t}: {n} dong")

    print("\n== 1. Load dimensions (doc tu raw_*) ==")
    load_dimension(dw, extract_products(dw), "dim_product")
    load_dimension(dw, extract_suppliers(dw), "dim_supplier")
    load_dimension(dw, extract_warehouses(dw), "dim_warehouse")
    load_dimension(dw, extract_customers(dw), "dim_customer")

    # dim_time phai phu dung khoang ngay THAT cua du lieu (goods_receipt/sales_order), khong phai
    # "hom nay +-N ngay" - vi du lieu mau co moc ngay co dinh, con "hom nay" troi theo thoi gian
    # chay script => cua so truot se rot mat du lieu cu (gay loi FK time_key khi load fact).
    date_bounds = pd.read_sql("""
        SELECT MIN(d) AS min_d, MAX(d) AS max_d FROM (
            SELECT doc_date AS d FROM raw_sales_order
            UNION ALL SELECT doc_date FROM raw_goods_receipt
        ) x
    """, dw)
    if pd.isna(date_bounds["min_d"].iloc[0]):
        print(f"[SKIP] {tenant} chua co don ban / phieu nhap nao - bo qua nap fact.")
        return
    min_d = date_bounds["min_d"].iloc[0] - timedelta(days=30)
    max_d = max(date_bounds["max_d"].iloc[0], date.today()) + timedelta(days=30)
    load_dimension(dw, generate_dim_time(min_d, max_d), "dim_time")

    dim_product = pd.read_sql("SELECT product_id, product_code, product_key FROM dim_product", dw)
    dim_supplier = pd.read_sql("SELECT supplier_id, supplier_key FROM dim_supplier", dw)
    dim_warehouse = pd.read_sql("SELECT warehouse_id, warehouse_code, warehouse_key FROM dim_warehouse", dw)
    dim_customer = pd.read_sql("SELECT customer_id, customer_code, customer_key FROM dim_customer", dw)

    print("\n== 2. fact_sellout (thay the fact_sales - bang rong cho Power BI) ==")
    fact_sellout = transform_sellout(extract_sellout(dw), dim_product, dim_customer, dim_warehouse)
    load_facts(dw, fact_sellout, "fact_sellout")
    touch_last_refresh(dw)
    print(f"Da nap {len(fact_sellout)} dong")

    print("\n== 3. fact_inbound ==")
    fact_inbound = transform_inbound(extract_goods_receipts(dw), dim_product, dim_supplier, dim_warehouse)
    load_facts(dw, fact_inbound, "fact_inbound")
    print(f"Da nap {len(fact_inbound)} dong")

    print("\n== 4. fact_stock_movement ==")
    fact_stock_movement = transform_stock_movement(extract_stock_transactions(dw), dim_product, dim_warehouse)
    load_facts(dw, fact_stock_movement, "fact_stock_movement")
    print(f"Da nap {len(fact_stock_movement)} dong")

    print("\n== 5. fact_inventory_snapshot (hom nay) ==")
    fact_snapshot = transform_inventory_snapshot(extract_stock_snapshot(dw), dim_product, dim_warehouse, date.today())
    upsert_snapshot(dw, fact_snapshot)
    print(f"Da upsert {len(fact_snapshot)} dong")

    print("\n== 6. Doi chieu OLTP that vs DW (dam bao copy raw khong bi lech) ==")
    validate.reconcile_sales(oltp, dw)
    validate.reconcile_inbound(oltp, dw)
    validate.reconcile_stock(oltp, dw, date.today())
    validate.check_monthly_sales(dw)

    from extract.extract_raw import extract_stock_enriched, extract_movement_enriched
    from transform.transform_tonkho import transform_tonkho, transform_tonkho_movement

    print("\n== 7. fact_tonkho (wide snapshot hom nay) ==")
    fact_tk = transform_tonkho(extract_stock_enriched(dw))
    load_facts(dw, fact_tk, "fact_tonkho")
    print(f"Da nap {len(fact_tk)} dong")

    print("\n== 8. fact_tonkho_movement (wide movement history) ==")
    fact_mv = transform_tonkho_movement(extract_movement_enriched(dw))
    load_facts(dw, fact_mv, "fact_tonkho_movement")
    print(f"Da nap {len(fact_mv)} dong")


def main():
    parser = argparse.ArgumentParser(description="ETL OLTP -> Data Warehouse theo tung Cong ty")
    parser.add_argument("--tenant", default=DEFAULT_TENANT, help=f"Ma Cong ty: {', '.join(TENANTS)}")
    parser.add_argument("--all", action="store_true", help="Chay lan luot cho tat ca Cong ty")
    args = parser.parse_args()
    for tenant in (TENANTS if args.all else [args.tenant.upper()]):
        run_tenant(tenant)


if __name__ == "__main__":
    main()
