"""
Report Data API - port 8005
- /reports/sales       : BC ban hang tu DWH (port 3307)
- /reports/inventory   : BC ton kho tu DWH (port 3307)
- /reports/pivot/sales : Cube realtime tu OLTP (port 3306) cho react-pivottable
- /etl/status          : Trang thai ETL
- /etl/trigger         : Kick ETL thu cong
APScheduler tu dong chay ETL moi 10 phut.
"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'etl'))

from fastapi import FastAPI, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
import pymysql
import pymysql.cursors
import logging
from datetime import datetime
from decimal import Decimal
import datetime as dt

log = logging.getLogger(__name__)

app = FastAPI(title="Report Data API", version="4.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

DW = dict(
    host="localhost", port=3307,
    user="erp_user", password="erp_password",
    database="erp_qlkho_dw",
    charset="utf8mb4",
    cursorclass=pymysql.cursors.DictCursor,
)

OLTP = dict(
    host="localhost", port=3306,
    user="erp_user", password="erp_password",
    database="erp_qlkho_oltp",
    charset="utf8mb4",
    cursorclass=pymysql.cursors.DictCursor,
)

_etl_running = False
_last_etl_result: dict = {}


def q(sql, params=None):
    conn = pymysql.connect(**DW)
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params) if params else cur.execute(sql)
            return cur.fetchall()
    finally:
        conn.close()


def q_oltp(sql, params=None):
    conn = pymysql.connect(**OLTP)
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params) if params else cur.execute(sql)
            return cur.fetchall()
    finally:
        conn.close()


# ── ETL scheduler ──────────────────────────────────────────────────────────────

def _run_etl_job():
    global _etl_running, _last_etl_result
    if _etl_running:
        return
    _etl_running = True
    try:
        from run_etl import run_etl
        _last_etl_result = run_etl()
    except Exception as e:
        _last_etl_result = {"status": "error", "error": str(e)}
        log.error("ETL loi: %s", e)
    finally:
        _etl_running = False


@app.on_event("startup")
def start_scheduler():
    try:
        from apscheduler.schedulers.background import BackgroundScheduler
        scheduler = BackgroundScheduler()
        scheduler.add_job(_run_etl_job, "interval", minutes=10, id="etl_job",
                          next_run_time=datetime.now())
        scheduler.start()
        log.info("APScheduler: ETL se chay moi 10 phut.")
    except ImportError:
        log.warning("apscheduler chua cai.")


@app.get("/etl/status")
def etl_status():
    refresh = q("SELECT last_date_updated FROM last_date_refresh ORDER BY id DESC LIMIT 1")
    return {
        "running": _etl_running,
        "last_result": _last_etl_result,
        "last_refresh": refresh[0]["last_date_updated"].isoformat() if refresh else None,
    }


@app.post("/etl/trigger")
def etl_trigger(background_tasks: BackgroundTasks):
    if _etl_running:
        return {"status": "already_running"}
    background_tasks.add_task(_run_etl_job)
    return {"status": "triggered"}


# ── BC BAN HANG (DWH) ──────────────────────────────────────────────────────────

@app.get("/reports/sales")
def sales_report():
    monthly = q("""
        SELECT so_order_year AS nam, so_order_month AS thang,
               SUM(line_amount_after_tax) AS doanh_so,
               SUM(quantity) AS so_luong,
               COUNT(DISTINCT so_id) AS so_don
        FROM fact_sellout
        GROUP BY so_order_year, so_order_month
        ORDER BY nam, thang
    """)
    top_products = q("""
        SELECT product_code, product_name,
               SUM(line_amount_after_tax) AS doanh_so,
               SUM(quantity) AS so_luong
        FROM fact_sellout
        GROUP BY product_code, product_name
        ORDER BY doanh_so DESC LIMIT 10
    """)
    stages = q("""
        SELECT order_stage,
               COUNT(DISTINCT so_id) AS so_don,
               SUM(line_amount_after_tax) AS doanh_so
        FROM fact_sellout
        GROUP BY order_stage ORDER BY so_don DESC
    """)
    top_customers = q("""
        SELECT customer_code, customer_name,
               SUM(line_amount_after_tax) AS doanh_so,
               COUNT(DISTINCT so_id) AS so_don
        FROM fact_sellout
        GROUP BY customer_code, customer_name
        ORDER BY doanh_so DESC LIMIT 10
    """)
    summary_row = q("""
        SELECT SUM(line_amount_after_tax) AS tong_doanh_so,
               COUNT(DISTINCT so_id) AS tong_don,
               SUM(quantity) AS tong_sl,
               SUM(discount_amount) AS tong_chiet_khau
        FROM fact_sellout
    """)
    summary = dict(summary_row[0]) if summary_row else {}
    summary["tong_tra_hang"] = 0
    return {
        "monthly": [dict(r) for r in monthly],
        "top_products": [dict(r) for r in top_products],
        "stages": [dict(r) for r in stages],
        "top_customers": [dict(r) for r in top_customers],
        "summary": summary,
    }


# ── BC TON KHO (DWH) ───────────────────────────────────────────────────────────

@app.get("/reports/inventory")
def inventory_report():
    current_stock = q("""
        SELECT product_code, product_name, category_name,
               warehouse_code, warehouse_name, warehouse_type, branch_name,
               quantity_on_hand, avg_unit_price, inventory_value, stock_status
        FROM fact_tonkho ORDER BY inventory_value DESC
    """)
    by_category = q("""
        SELECT category_name,
               SUM(quantity_on_hand) AS tong_ton,
               SUM(inventory_value) AS gia_tri
        FROM fact_tonkho GROUP BY category_name ORDER BY gia_tri DESC
    """)
    by_warehouse = q("""
        SELECT warehouse_name, warehouse_type,
               SUM(quantity_on_hand) AS tong_ton,
               SUM(inventory_value) AS gia_tri
        FROM fact_tonkho GROUP BY warehouse_name, warehouse_type ORDER BY gia_tri DESC
    """)
    monthly_movement = q("""
        SELECT txn_year AS nam, txn_month AS thang,
               txn_type_vn AS loai, SUM(quantity) AS so_luong
        FROM fact_tonkho_movement
        GROUP BY txn_year, txn_month, txn_type_vn
        ORDER BY nam, thang, txn_type_vn
    """)
    stock_status_dist = q("""
        SELECT stock_status, COUNT(*) AS so_sku FROM fact_tonkho GROUP BY stock_status
    """)
    summary_row = q("""
        SELECT COUNT(DISTINCT product_code) AS so_sku,
               SUM(quantity_on_hand) AS tong_ton,
               SUM(inventory_value) AS tong_gia_tri,
               SUM(CASE WHEN stock_status = 'Het hang' THEN 1 ELSE 0 END) AS sku_het_hang,
               SUM(CASE WHEN stock_status = 'Ton thap' THEN 1 ELSE 0 END) AS sku_ton_thap
        FROM fact_tonkho
    """)
    return {
        "current_stock": [dict(r) for r in current_stock],
        "by_category": [dict(r) for r in by_category],
        "by_warehouse": [dict(r) for r in by_warehouse],
        "monthly_movement": [dict(r) for r in monthly_movement],
        "stock_status_dist": [dict(r) for r in stock_status_dist],
        "summary": dict(summary_row[0]) if summary_row else {},
    }


# ── CUBE / PIVOT — Realtime tu OLTP ────────────────────────────────────────────

@app.get("/reports/pivot/sales")
def pivot_sales():
    rows = q_oltp("""
        SELECT
            DATE_FORMAT(so.doc_date, '%Y-%m')       AS thang,
            YEAR(so.doc_date)                        AS nam,
            MONTH(so.doc_date)                       AS thang_so,
            so.doc_date                              AS ngay_dh,
            CASE so.status
                WHEN 'PENDING'   THEN 'Cho xu ly'
                WHEN 'CONFIRMED' THEN 'Da xac nhan'
                WHEN 'CLOSED'    THEN 'Hoan thanh'
                ELSE so.status
            END                                      AS trang_thai,
            p.code                                   AS ma_sp,
            p.name                                   AS ten_sp,
            pc.name                                  AS danh_muc,
            COALESCE(ppc.name, pc.name)              AS danh_muc_cha,
            c.code                                   AS ma_kh,
            c.name                                   AS ten_kh,
            COALESCE(ch.name, '')                    AS kenh_ban,
            COALESCE(b.name, '')                     AS chi_nhanh,
            COALESCE(sp.full_name, '')               AS nv_ban_hang,
            w.name                                   AS kho_xuat,
            CAST(sod.quantity AS DECIMAL(18,2))      AS so_luong,
            CAST(sod.unit_price AS DECIMAL(18,2))    AS don_gia,
            CAST(sod.amount AS DECIMAL(18,2))        AS doanh_so,
            CAST(sod.amount * (1 + COALESCE(tg.rate_percent,0)/100)
                 AS DECIMAL(18,2))                   AS ds_sau_thue
        FROM sales_order so
        JOIN sales_order_detail sod ON sod.sales_order_id = so.id
        JOIN product p              ON p.id = sod.product_id
        JOIN product_category pc    ON pc.id = p.category_id
        LEFT JOIN product_category ppc ON ppc.id = pc.parent_id
        JOIN customer c             ON c.id = so.customer_id
        LEFT JOIN customer_channel ch ON ch.id = c.channel_id
        JOIN warehouse w            ON w.id = so.warehouse_id
        LEFT JOIN branch b          ON b.id = w.branch_id
        LEFT JOIN employee sp       ON sp.id = so.salesman_id
        LEFT JOIN tax_group tg      ON tg.id = p.sale_tax_group_id
        WHERE so.status != 'CANCELLED'
        ORDER BY so.doc_date DESC
    """)

    rename = {
        'thang': 'Thang', 'nam': 'Nam', 'thang_so': 'Thang so',
        'ngay_dh': 'Ngay dat hang', 'trang_thai': 'Trang thai DH',
        'ma_sp': 'Ma san pham', 'ten_sp': 'Ten san pham',
        'danh_muc': 'Danh muc', 'danh_muc_cha': 'Danh muc cha',
        'ma_kh': 'Ma khach hang', 'ten_kh': 'Ten khach hang',
        'kenh_ban': 'Kenh ban', 'chi_nhanh': 'Chi nhanh NPP',
        'nv_ban_hang': 'Nhan vien ban hang', 'kho_xuat': 'Kho xuat',
        'so_luong': 'So luong', 'don_gia': 'Don gia',
        'doanh_so': 'Doanh so', 'ds_sau_thue': 'Doanh so sau thue',
    }

    result = []
    for r in rows:
        new_row = {}
        for k, v in r.items():
            vn_key = rename.get(k, k)
            if isinstance(v, (dt.date, dt.datetime)):
                new_row[vn_key] = v.isoformat()
            elif isinstance(v, Decimal):
                new_row[vn_key] = float(v)
            else:
                new_row[vn_key] = v
        result.append(new_row)

    return {"rows": result, "count": len(result)}


if __name__ == "__main__":
    import uvicorn
    logging.basicConfig(level=logging.INFO)
    uvicorn.run("main:app", host="0.0.0.0", port=8005)
