"""
Report Data API - port 8005
Cung cap du lieu tong hop tu DW cho Frontend bao cao.
Chay: uvicorn main:app --reload --port 8005
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import pymysql
import pymysql.cursors

app = FastAPI(title="Report Data API", version="1.0.0")

# Microservice: tu dang ky vao Service Registry de API Gateway tim theo ten (common/discovery.py).
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent.parent))
from common.discovery import register_with_eureka  # noqa: E402
register_with_eureka(app, "ai-reports", 8005)


@app.get("/health")
def health():
    return {"status": "ok", "service": "reports"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["GET"],
    allow_credentials=False,
    allow_headers=["*"],
)

import os as _os

# Doc tu bien moi truong (giong cac AI service khac - xem forecasting/db.py) de chay duoc trong
# Docker / tren server: mac dinh van la localhost:3307 khi chay tay tren may dev.
DW_CONFIG = dict(
    host=_os.getenv("DW_DB_HOST", "localhost"), port=int(_os.getenv("DW_DB_PORT", "3307")),
    user=_os.getenv("DW_DB_USER", "erp_user"), password=_os.getenv("DW_DB_PASSWORD", "erp_password"),
    charset="utf8mb4",
    init_command="SET NAMES 'utf8mb4' COLLATE 'utf8mb4_0900_ai_ci'",
    cursorclass=pymysql.cursors.DictCursor,
)

# Multi-tenant: moi Cong ty 1 Data Warehouse rieng (DWH_ORN/DWH_ACE/DWH_BEL), chon theo header
# X-Tenant Frontend gui kem (giong cac AI service - xem ai-services/forecasting/db.py).
import contextvars
from fastapi.responses import JSONResponse

TENANTS = ("ORN", "ACE", "BEL")
DEFAULT_TENANT = "ORN"
current_tenant = contextvars.ContextVar("current_tenant", default=DEFAULT_TENANT)


@app.middleware("http")
async def tenant_middleware(request, call_next):
    tenant = (request.headers.get("x-tenant") or DEFAULT_TENANT).strip().upper()
    if tenant not in TENANTS:
        return JSONResponse(status_code=400, content={"detail": f"Ma cong ty khong hop le: {tenant}"})
    token = current_tenant.set(tenant)
    try:
        return await call_next(request)
    finally:
        current_tenant.reset(token)


# ===================== Pham vi chi nhanh (phan quyen du lieu) =====================
# Token JWT do Backend cap (HS256, cung secret app.jwt.secret) mang claim "ho" (cap HO = xem toan
# Cong ty) + "branches" (ma chi nhanh duoc gan). Service tu KIEM CHU KY roi ep loc theo claim -
# adminNPP_xx chi thay so lieu NPP minh du co sua tham so tren URL. Khong dung thu vien ngoai.
import base64, hashlib, hmac, json, os, time
from fastapi import Request, HTTPException

JWT_SECRET = os.environ.get("JWT_SECRET", "change-me-to-a-long-random-secret").encode("utf-8")


def _b64url_decode(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


# Chi chap nhan HMAC; jjwt o Backend chon HS256/384/512 theo do dai secret - xem
# ai-services/common/auth_scope.py (secret dai tren server ra HS512, truoc day bi 401 het).
_HMAC_ALGS = {"HS256": hashlib.sha256, "HS384": hashlib.sha384, "HS512": hashlib.sha512}


def _verify_jwt(token):
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        digest = _HMAC_ALGS.get(json.loads(_b64url_decode(header_b64)).get("alg"))
        if digest is None:
            return None
        expected = hmac.new(JWT_SECRET, f"{header_b64}.{payload_b64}".encode(), digest).digest()
        if not hmac.compare_digest(expected, _b64url_decode(sig_b64)):
            return None
        payload = json.loads(_b64url_decode(payload_b64))
        if payload.get("exp") and payload["exp"] < time.time():
            return None
        return payload
    except Exception:
        return None


def branch_scope(request: Request, requested=None):
    """None = khong gioi han (cap HO); list = chi cac ma chi nhanh nay."""
    auth = request.headers.get("authorization", "")
    payload = _verify_jwt(auth[7:]) if auth.lower().startswith("bearer ") else None
    if payload is None:
        raise HTTPException(status_code=401, detail="Chua dang nhap hoac token khong hop le")
    if payload.get("tenant") and payload["tenant"] != current_tenant.get():
        raise HTTPException(status_code=401, detail="Token khong thuoc cong ty nay")
    allowed = None if payload.get("ho") else list(payload.get("branches") or [])
    if requested:
        if allowed is not None and requested not in allowed:
            raise HTTPException(status_code=403, detail="Khong duoc xem du lieu chi nhanh nay")
        return [requested]
    return allowed


def scope_sql(scope, column="branch_code"):
    """Dieu kien SQL + tham so cho pham vi chi nhanh."""
    if scope is None:
        return "", {}
    if not scope:
        return " AND 1=0", {}
    return f" AND {column} IN %(scope)s", {"scope": tuple(scope)}


from decimal import Decimal
import datetime

def _fix_encoding(v):
    """MySQL DWH server tra ve latin1 bytes du lieu utf8mb4 → giai ma lai."""
    try:
        return v.encode('latin-1').decode('utf-8')
    except (UnicodeDecodeError, UnicodeEncodeError):
        return v

def _to_json(row):
    result = {}
    for k, v in row.items():
        if isinstance(v, Decimal):
            result[k] = float(v)
        elif isinstance(v, str):
            result[k] = _fix_encoding(v)
        elif isinstance(v, (datetime.date, datetime.datetime)):
            result[k] = v.isoformat()
        else:
            result[k] = v
    return result

def query(sql, params=None):
    conn = pymysql.connect(**DW_CONFIG, database=f"DWH_{current_tenant.get()}")
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params or ())
            return [_to_json(r) for r in cur.fetchall()]
    finally:
        conn.close()


# BC BAN HANG (tong hop) - moi truy van deu loc theo pham vi chi nhanh cua token (branch_scope).
from typing import Optional
from fastapi import Query as QParam


@app.get("/reports/sales")
def sales_report(request: Request, branch_code: Optional[str] = QParam(default=None)):
    w, p = scope_sql(branch_scope(request, branch_code))
    monthly = query(f"""
        SELECT so_order_year AS nam, so_order_month AS thang,
               SUM(line_amount_after_tax) AS doanh_so,
               SUM(quantity) AS so_luong,
               COUNT(DISTINCT so_order_number) AS so_don
        FROM fact_sellout
        WHERE sos_order_type_vn != 'Tra hang' {w}
        GROUP BY so_order_year, so_order_month
        ORDER BY so_order_year, so_order_month
    """, p)

    top_products = query(f"""
        SELECT product_name, product_code,
               SUM(line_amount_after_tax) AS doanh_so,
               SUM(quantity) AS so_luong
        FROM fact_sellout
        WHERE sos_order_type_vn != 'Tra hang' {w}
        GROUP BY product_code, product_name
        ORDER BY doanh_so DESC LIMIT 10
    """, p)

    stages = query(f"""
        SELECT order_stage, COUNT(DISTINCT so_order_number) AS so_don
        FROM fact_sellout
        WHERE 1=1 {w}
        GROUP BY order_stage
        ORDER BY order_stage
    """, p)

    top_customers = query(f"""
        SELECT customer_name, customer_code,
               SUM(line_amount_after_tax) AS doanh_so,
               COUNT(DISTINCT so_order_number) AS so_don
        FROM fact_sellout
        WHERE sos_order_type_vn != 'Tra hang' AND customer_name IS NOT NULL {w}
        GROUP BY customer_code, customer_name
        ORDER BY doanh_so DESC LIMIT 10
    """, p)

    summary = query(f"""
        SELECT
            SUM(CASE WHEN sos_order_type_vn != 'Tra hang' THEN line_amount_after_tax ELSE 0 END) AS tong_doanh_so,
            COUNT(DISTINCT CASE WHEN sos_order_type_vn != 'Tra hang' THEN so_order_number END) AS tong_don,
            SUM(CASE WHEN sos_order_type_vn != 'Tra hang' THEN quantity ELSE 0 END) AS tong_sl,
            SUM(CASE WHEN sos_order_type_vn = 'Tra hang' THEN line_amount_after_tax ELSE 0 END) AS tong_tra_hang
        FROM fact_sellout
        WHERE 1=1 {w}
    """, p)

    return {
        "monthly": [dict(r) for r in monthly],
        "top_products": [dict(r) for r in top_products],
        "stages": [dict(r) for r in stages],
        "top_customers": [dict(r) for r in top_customers],
        "summary": dict(summary[0]) if summary else {},
    }


# BC KHO (tong hop)
@app.get("/reports/inventory")
def inventory_report(request: Request, branch_code: Optional[str] = QParam(default=None)):
    w, p = scope_sql(branch_scope(request, branch_code))
    current_stock = query(f"""
        SELECT product_code, product_name, category_name,
               warehouse_code, warehouse_name, warehouse_type, branch_name,
               quantity_on_hand, avg_unit_price, inventory_value, stock_status
        FROM fact_tonkho
        WHERE 1=1 {w}
        ORDER BY inventory_value DESC
    """, p)

    by_category = query(f"""
        SELECT category_name,
               SUM(quantity_on_hand) AS tong_ton,
               SUM(inventory_value) AS gia_tri
        FROM fact_tonkho
        WHERE 1=1 {w}
        GROUP BY category_name
        ORDER BY gia_tri DESC
    """, p)

    by_warehouse = query(f"""
        SELECT warehouse_name, warehouse_type,
               SUM(quantity_on_hand) AS tong_ton,
               SUM(inventory_value) AS gia_tri
        FROM fact_tonkho
        WHERE 1=1 {w}
        GROUP BY warehouse_name, warehouse_type
        ORDER BY gia_tri DESC
    """, p)

    monthly_movement = query(f"""
        SELECT txn_year AS nam, txn_month AS thang, txn_type_vn AS loai,
               SUM(ABS(quantity)) AS so_luong
        FROM fact_tonkho_movement
        WHERE 1=1 {w}
        GROUP BY txn_year, txn_month, txn_type_vn
        ORDER BY txn_year, txn_month, txn_type_vn
    """, p)

    stock_status_dist = query(f"""
        SELECT stock_status, COUNT(*) AS so_sku
        FROM fact_tonkho
        WHERE 1=1 {w}
        GROUP BY stock_status
    """, p)

    summary = query(f"""
        SELECT
            COUNT(DISTINCT product_code) AS so_sku,
            SUM(quantity_on_hand) AS tong_ton,
            SUM(inventory_value) AS tong_gia_tri,
            SUM(CASE WHEN stock_status = 'Ton thap' THEN 1 ELSE 0 END) AS sku_ton_thap,
            SUM(CASE WHEN stock_status = 'Het hang' THEN 1 ELSE 0 END) AS sku_het_hang
        FROM fact_tonkho
        WHERE 1=1 {w}
    """, p)

    return {
        "current_stock": [dict(r) for r in current_stock],
        "by_category": [dict(r) for r in by_category],
        "by_warehouse": [dict(r) for r in by_warehouse],
        "monthly_movement": [dict(r) for r in monthly_movement],
        "stock_status_dist": [dict(r) for r in stock_status_dist],
        "summary": dict(summary[0]) if summary else {},
    }


# BC BAN HANG chi tiet - JOIN dim_customer + raw_branch/region de fill NULL columns.
# branch_code (tuy chon): cap HO loc them 1 chi nhanh; tai khoan NPP chi duoc chi nhanh minh.
@app.get("/reports/sellout")
def sellout_report(request: Request, branch_code: Optional[str] = QParam(default=None)):
    w, p = scope_sql(branch_scope(request, branch_code), "fs.branch_code")
    rows = query(f"""
        SELECT
            fs.so_order_number, fs.so_order_date, fs.so_order_year, fs.so_order_month,
            fs.sos_order_type_vn, fs.so_order_status_vn, fs.order_stage,
            fs.branch_code, fs.branch_name,
            COALESCE(fs.region_name, rr.name)         AS region_name,
            fs.selling_zone_name,
            fs.route_code, fs.route_name,
            fs.salesperson_code, fs.salesperson_name, fs.supervisor_name,
            fs.customer_code, fs.customer_name,
            COALESCE(fs.customer_province, dc.province_name) AS customer_province,
            COALESCE(fs.customer_district, dc.district_name) AS customer_district,
            COALESCE(fs.customer_ward,     dc.ward_name)     AS customer_ward,
            fs.customer_channel_name,
            fs.product_code, fs.product_name, fs.product_uom_code,
            fs.category_name, fs.parent_category_name,
            fs.quantity, fs.unit_price,
            fs.line_amount_before_discount, fs.discount_amount, fs.line_amount,
            fs.tax_rate, fs.tax_amount, fs.line_amount_after_tax,
            fs.so_link_number, fs.invoice_number
        FROM fact_sellout fs
        LEFT JOIN dim_customer  dc ON fs.customer_code = dc.customer_code
        LEFT JOIN raw_branch    rb ON fs.branch_code   = rb.code
        LEFT JOIN raw_region    rr ON rb.region_id     = rr.id
        WHERE 1=1 {w}
        ORDER BY
            (fs.selling_zone_name IS NULL),
            fs.so_order_date DESC
    """, p)
    return {"rows": rows, "count": len(rows)}


# BC KHO - Ton kho hien tai
@app.get("/reports/tonkho")
def tonkho_detail(request: Request, branch_code: Optional[str] = QParam(default=None)):
    w, p = scope_sql(branch_scope(request, branch_code))
    rows = query(f"""
        SELECT
            snapshot_date, snapshot_year, snapshot_month,
            product_code, product_name,
            category_name, parent_category_name,
            warehouse_code, warehouse_name, warehouse_type, branch_name,
            quantity_on_hand, avg_unit_price, inventory_value, stock_status
        FROM fact_tonkho
        WHERE 1=1 {w}
        ORDER BY branch_name, warehouse_name, product_name
    """, p)
    return {"rows": rows, "count": len(rows)}


# BC KHO - Bien dong kho (Nhap/Xuat/Chuyen)
@app.get("/reports/tonkho-movement")
def tonkho_movement(request: Request, branch_code: Optional[str] = QParam(default=None)):
    w, p = scope_sql(branch_scope(request, branch_code))
    rows = query(f"""
        SELECT
            txn_date, txn_type_vn, reference_type_vn,
            product_code, product_name, category_name,
            warehouse_code, warehouse_name, warehouse_type, branch_name,
            quantity
        FROM fact_tonkho_movement
        WHERE 1=1 {w}
        ORDER BY txn_date DESC
    """, p)
    return {"rows": rows, "count": len(rows)}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8005)
