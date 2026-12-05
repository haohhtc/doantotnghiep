"""Sinh / bo sung du lieu demo cho tung Cong ty (tenant) - chay truc tiep tren MySQL (WEB_<ma>).

Vi sao khong sinh ngau nhien tu dau: chung tu ban hang lien ket chat (Don hang -> Don giao hang nhieu
dot -> Hoa don tung phan -> Tra hang -> So kho 2 tang Main/Van). Viet bo sinh moi cho ~15 bang ma giu
dung moi rang buoc nghiep vu rat de sai. O day NHAN BAN chuoi chung tu DA NHAT QUAN cua Orion (du lieu
tich luy qua nhieu thang dung that), roi bien doi co kiem soat: lay mau ngau nhien, doi diem ban trong
cung tuyen, doi san pham/gia/don vi tinh, danh so chung tu lai. Ton kho luon tinh lai = tong so kho.

Cac lenh (chay theo thu tu):
  python scripts/tenant_data.py fill-gap   --db WEB_ORN   # lap du lieu Orion 14/09 -> hom nay
  python scripts/tenant_data.py supplier2  --db WEB_ORN   # NCC thu 2 (nha may Bac Ninh) cho CN Ha Noi
  python scripts/tenant_data.py ai-tune    --db WEB_ORN   # SP nguy co het hang + 1 ngay nhap bat thuong
  python scripts/tenant_data.py purchasing --db WEB_ORN   # Yeu cau mua -> Phieu nhap -> Tra hang NCC
  python scripts/tenant_data.py clone      --source WEB_ORN --target WEB_ACE --catalog ACE
  python scripts/tenant_data.py ai-tune    --db WEB_ACE
  python scripts/tenant_data.py purchasing --db WEB_ACE
"""
import argparse
import os
import random
from datetime import date, timedelta
from pathlib import Path

import pymysql
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

TODAY = date.today()
CAP = (TODAY - timedelta(days=1)).isoformat()  # du lieu chot den hom qua

# So kho: IN/TRANSFER_IN cong, OUT/TRANSFER_OUT tru, ADJUST mang dau san (dung cong thuc da doi
# chieu khop 78/78 cap san pham x kho tren du lieu Orion that).
SIGNED = ("CASE WHEN type IN ('IN','TRANSFER_IN') THEN quantity "
          "WHEN type IN ('OUT','TRANSFER_OUT') THEN -quantity ELSE quantity END")

UOM_GOI, UOM_THUNG = 2, 4
VAT8_ID = 1

# ---------------------------------------------------------------- Danh muc Acecook Viet Nam
# San pham/thuong hieu that (nguon: acecookvietnam.vn, Bach Hoa Xanh, Lazada): Hao Hao 75g thung 30
# goi (~115.000d/thung ban le), Modern 71g thung 30, Lau Thai 81g thung 30, Pho Do Nhat thung 18...
# Gia = gia si NPP/goi (thap hon ban le), gia von = gia nhap tu Acecook.
# (product_id trung id san pham Orion duoc thay the, de giu nguyen moi lien ket chung tu)
ACE_CATEGORIES = [
    # code, name, parent_code
    ("MIGOI", "Mì ăn liền", None),
    ("PHOBUN", "Phở - Bún - Miến - Hủ tiếu", None),
    ("HAOHAO", "Hảo Hảo", "MIGOI"),
    ("MODERN", "Modern", "MIGOI"),
    ("LAUTHAI", "Lẩu Thái", "MIGOI"),
    ("DENHAT", "Đệ Nhất", "MIGOI"),
    ("PHUHUONG", "Phú Hương", "PHOBUN"),
    ("NHIPSONG", "Nhịp Sống", "PHOBUN"),
    ("HANGNGA", "Hằng Nga", "PHOBUN"),
]
ACE_PRODUCTS = [
    # id, code, name, category, goi/thung, gia si/goi, gia von/goi
    (1, "HH001", "Mì Hảo Hảo tôm chua cay 75g", "HAOHAO", 30, 3800, 3150),
    (2, "HH002", "Mì Hảo Hảo sa tế hành tím 75g", "HAOHAO", 30, 3800, 3150),
    (3, "HH003", "Mì Hảo Hảo gà vàng 74g", "HAOHAO", 30, 3800, 3150),
    (4, "HH004", "Mì Hảo Hảo Big tôm chua cay 100g", "HAOHAO", 30, 5200, 4350),
    (5, "MD001", "Mì Modern thịt bằm 71g", "MODERN", 30, 4500, 3750),
    (6, "MD002", "Mì Modern tôm chua cay 71g", "MODERN", 30, 4500, 3750),
    (7, "LT001", "Mì Lẩu Thái tôm 81g", "LAUTHAI", 30, 4800, 4000),
    (8, "DN001", "Mì Đệ Nhất thịt bằm 85g", "DENHAT", 30, 5000, 4150),
    (9, "DN002", "Phở trộn Đệ Nhất vị bò 80g", "DENHAT", 18, 8500, 7100),
    (10, "PH001", "Miến Phú Hương sườn heo 55g", "PHUHUONG", 24, 6400, 5300),
    (11, "NS001", "Hủ tiếu Nhịp Sống Nam Vang 70g", "NHIPSONG", 30, 6200, 5150),
    (12, "HN001", "Bún Hằng Nga bún bò Huế 75g", "HANGNGA", 24, 6600, 5500),
    (13, "HH005", "Mì Hảo Hảo chay rau nấm 74g", "HAOHAO", 30, 3800, 3150),
]
ACE_SUPPLIERS = [
    (1, "NCC01", "Công ty Cổ phần Acecook Việt Nam",
     "Lô II-3, Đường số 11, KCN Tân Bình, Q. Tân Phú, TP.HCM"),
    (2, "NCC02", "Công ty Cổ phần Acecook Việt Nam - Chi nhánh Bắc Ninh", "Bắc Ninh"),
]


def connect():
    return pymysql.connect(
        host=os.getenv("OLTP_DB_HOST", "localhost"), port=int(os.getenv("OLTP_DB_PORT", "3306")),
        user=os.getenv("OLTP_DB_USER", "erp_user"), password=os.getenv("OLTP_DB_PASSWORD", "erp_password"),
        charset="utf8mb4", autocommit=False)


def scalar(cur, sql, params=None):
    cur.execute(sql, params)
    row = cur.fetchone()
    return row[0] if row else None


def columns(cur, db, table):
    cur.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=%s AND TABLE_NAME=%s "
                "ORDER BY ORDINAL_POSITION", (db, table))
    return [r[0] for r in cur.fetchall()]


def copy_rows(cur, src, dst, table, tail, overrides):
    """INSERT INTO dst.table SELECT ... FROM src.table t <tail> - moi cot lay nguyen ban, tru cac cot
    trong overrides (bieu thuc SQL). tail chua JOIN/WHERE chon dong can chep."""
    cols = columns(cur, dst, table)
    select = ", ".join(overrides.get(c, f"t.`{c}`") for c in cols)
    collist = ", ".join(f"`{c}`" for c in cols)
    cur.execute(f"INSERT INTO {dst}.`{table}` ({collist}) SELECT {select} FROM {src}.`{table}` t {tail}")
    return cur.rowcount


def renumber(cur, db, table, col, prefix, doc_type, where="1=1", order="doc_date, id"):
    """Danh so chung tu tiep theo numbering_config (dinh dang prefix + %04d giong NumberingConfigService)."""
    cur.execute(f"SET @n := (SELECT current_sequence FROM {db}.numbering_config WHERE doc_type=%s)", (doc_type,))
    cur.execute(f"UPDATE {db}.`{table}` SET `{col}` = CONCAT(%s, LPAD(@n := @n + 1, 4, '0')) "
                f"WHERE {where} ORDER BY {order}", (prefix,))
    cur.execute(f"UPDATE {db}.numbering_config SET current_sequence=@n, updated_at=NOW() WHERE doc_type=%s",
                (doc_type,))


def recompute_stock(cur, db):
    agg = (f"SELECT product_id, warehouse_id, SUM({SIGNED}) q FROM {db}.stock_transaction "
           f"GROUP BY product_id, warehouse_id")
    cur.execute(f"UPDATE {db}.stock s LEFT JOIN ({agg}) t ON t.product_id=s.product_id AND t.warehouse_id=s.warehouse_id "
                f"SET s.quantity=COALESCE(t.q,0), s.updated_at=NOW()")
    cur.execute(f"INSERT INTO {db}.stock (product_id, warehouse_id, quantity, updated_at) "
                f"SELECT t.product_id, t.warehouse_id, t.q, NOW() FROM ({agg}) t "
                f"LEFT JOIN {db}.stock s ON s.product_id=t.product_id AND s.warehouse_id=t.warehouse_id WHERE s.id IS NULL")
    neg = scalar(cur, f"SELECT COUNT(*) FROM {db}.stock WHERE quantity < -0.001")
    return neg


def fix_negative_stock(cur, db, when):
    """Neu so kho am (xuat > nhap sau khi nhan ban) -> lap 1 Phieu nhap bo sung that (CLOSED) dau giai
    doan cho dung luong thieu, thay vi de ton am hoac 'dieu chinh tay' (trai nguyen tac kho)."""
    cur.execute(f"SELECT product_id, warehouse_id, -quantity FROM {db}.stock WHERE quantity < -0.001")
    rows = cur.fetchall()
    if not rows:
        return 0
    by_wh = {}
    for p, w, q in rows:
        by_wh.setdefault(w, []).append((p, q))
    supplier = scalar(cur, f"SELECT MIN(id) FROM {db}.supplier")
    user = scalar(cur, f"SELECT MIN(id) FROM {db}.user")
    for wh, items in by_wh.items():
        cur.execute(f"INSERT INTO {db}.goods_receipt (doc_number, doc_date, posting_date, supplier_id, warehouse_id, status, "
                    f"remarks, created_by, created_at) VALUES (CONCAT('TMPFX', UUID_SHORT()), %s, %s, %s, %s, 'CLOSED', "
                    f"'Nhập bổ sung hàng thiếu', %s, %s)", (when, when, supplier, wh, user, f"{when} 08:00:00"))
        gr_id = cur.lastrowid
        for p, q in items:
            qty = int(q) + 50
            price = scalar(cur, f"SELECT COALESCE(AVG(unit_price), 0) FROM {db}.goods_receipt_detail WHERE product_id=%s", (p,))
            cur.execute(f"INSERT INTO {db}.goods_receipt_detail (goods_receipt_id, product_id, quantity, unit_price, amount) "
                        f"VALUES (%s,%s,%s,%s,%s)", (gr_id, p, qty, price, round(qty * float(price), 2)))
            cur.execute(f"INSERT INTO {db}.stock_transaction (product_id, warehouse_id, type, quantity, reference_type, "
                        f"reference_id, created_at) VALUES (%s,%s,'IN',%s,'GOODS_RECEIPT',%s,%s)",
                        (p, wh, qty, gr_id, f"{when} 08:00:00"))
    renumber(cur, db, "goods_receipt", "doc_number", "PN", "GOODS_RECEIPT", "doc_number LIKE 'TMP%%'")
    return len(rows)


def select_orders(cur, src, scratch, where, params, keep, seed):
    """Chon don hang can chep (lay mau keep%) + doi diem ban ngau nhien trong CUNG tuyen (cung chi
    nhanh/NVBH) - don nhan ban khong trung khach y het don goc."""
    cur.execute(f"DROP TABLE IF EXISTS {scratch}._sel_so")
    cur.execute(f"CREATE TABLE {scratch}._sel_so (id BIGINT PRIMARY KEY, new_cust BIGINT)")
    cur.execute(f"INSERT INTO {scratch}._sel_so (id, new_cust) "
                f"SELECT so.id, COALESCE((SELECT rmo.customer_id FROM {src}.route_master_outlet rmo "
                f"WHERE rmo.route_master_id = so.route_master_id ORDER BY RAND() LIMIT 1), so.customer_id) "
                f"FROM {src}.sales_order so WHERE {where} AND RAND({seed}) < {keep}", params)
    return cur.rowcount


# ================================================================ fill-gap
def fill_gap(db, src_from, src_to, shift, keep, seed):
    con = connect()
    cur = con.cursor()
    off = {}
    for t in ["goods_receipt", "goods_receipt_detail", "sales_order", "sales_order_detail", "delivery_order",
              "delivery_order_item", "invoice", "invoice_item", "sales_return", "sales_return_item", "stock_transaction"]:
        off[t] = (int(scalar(cur, f"SELECT COALESCE(MAX(id),0) FROM {db}.`{t}`")) // 10000 + 1) * 10000

    D = lambda c: f"LEAST(DATE_ADD(t.`{c}`, INTERVAL {shift} DAY), '{CAP}')"
    T = lambda c: f"LEAST(DATE_ADD(t.`{c}`, INTERVAL {shift} DAY), '{CAP} 20:00:00')"

    n_so = select_orders(cur, db, db, "so.doc_date BETWEEN %s AND %s", (src_from, src_to), keep, seed)
    cur.execute(f"DROP TABLE IF EXISTS {db}._sel_gr")
    cur.execute(f"CREATE TABLE {db}._sel_gr AS SELECT id FROM {db}.goods_receipt "
                f"WHERE status='CLOSED' AND doc_date BETWEEN %s AND %s", (src_from, src_to))
    so_join = f"JOIN {db}._sel_so s ON s.id = t.sales_order_id"

    print(f"Chep {n_so} don hang ({src_from}..{src_to} +{shift} ngay)")
    copy_rows(cur, db, db, "goods_receipt", f"WHERE t.id IN (SELECT id FROM {db}._sel_gr)", {
        "id": f"t.id + {off['goods_receipt']}", "doc_number": f"CONCAT('TMPGR', t.id)",
        "doc_date": D("doc_date"), "posting_date": D("posting_date"), "created_at": T("created_at"), "updated_at": T("updated_at")})
    copy_rows(cur, db, db, "goods_receipt_detail", f"WHERE t.goods_receipt_id IN (SELECT id FROM {db}._sel_gr)", {
        "id": f"t.id + {off['goods_receipt_detail']}", "goods_receipt_id": f"t.goods_receipt_id + {off['goods_receipt']}"})
    copy_rows(cur, db, db, "sales_order", f"JOIN {db}._sel_so s ON s.id = t.id", {
        "id": f"t.id + {off['sales_order']}", "doc_number": "CONCAT('TMPSO', t.id)", "customer_id": "s.new_cust",
        "doc_date": D("doc_date"), "delivery_date": D("delivery_date"), "created_at": T("created_at"), "updated_at": T("updated_at")})
    copy_rows(cur, db, db, "sales_order_detail", so_join, {
        "id": f"t.id + {off['sales_order_detail']}", "sales_order_id": f"t.sales_order_id + {off['sales_order']}"})
    copy_rows(cur, db, db, "delivery_order", so_join, {
        "id": f"t.id + {off['delivery_order']}", "doc_number": "CONCAT('TMPDO', t.id)",
        "sales_order_id": f"t.sales_order_id + {off['sales_order']}",
        "doc_date": D("doc_date"), "created_at": T("created_at"), "updated_at": T("updated_at")})
    copy_rows(cur, db, db, "delivery_order_item",
              f"JOIN {db}.delivery_order d ON d.id = t.delivery_order_id JOIN {db}._sel_so s ON s.id = d.sales_order_id", {
                  "id": f"t.id + {off['delivery_order_item']}", "delivery_order_id": f"t.delivery_order_id + {off['delivery_order']}"})
    copy_rows(cur, db, db, "invoice", so_join, {
        "id": f"t.id + {off['invoice']}", "invoice_number": "CONCAT('TMPHD', t.id)",
        "sales_order_id": f"t.sales_order_id + {off['sales_order']}",
        "delivery_order_id": f"IF(t.delivery_order_id IS NULL, NULL, t.delivery_order_id + {off['delivery_order']})",
        "invoice_date": D("invoice_date"), "created_at": T("created_at")})
    copy_rows(cur, db, db, "invoice_item",
              f"JOIN {db}.invoice i ON i.id = t.invoice_id JOIN {db}._sel_so s ON s.id = i.sales_order_id", {
                  "id": f"t.id + {off['invoice_item']}", "invoice_id": f"t.invoice_id + {off['invoice']}"})
    copy_rows(cur, db, db, "sales_return", so_join, {
        "id": f"t.id + {off['sales_return']}", "doc_number": "CONCAT('TMPRT', t.id)", "customer_id": "s.new_cust",
        "sales_order_id": f"t.sales_order_id + {off['sales_order']}",
        "invoice_id": f"IF(t.invoice_id IS NULL, NULL, t.invoice_id + {off['invoice']})",
        "doc_date": D("doc_date"), "created_at": T("created_at"), "updated_at": T("updated_at")})
    copy_rows(cur, db, db, "sales_return_item",
              f"JOIN {db}.sales_return r ON r.id = t.sales_return_id JOIN {db}._sel_so s ON s.id = r.sales_order_id", {
                  "id": f"t.id + {off['sales_return_item']}", "sales_return_id": f"t.sales_return_id + {off['sales_return']}"})

    ref = (f"(t.reference_type='GOODS_RECEIPT' AND t.reference_id IN (SELECT id FROM {db}._sel_gr)) OR "
           f"(t.reference_type='SALES_ORDER' AND t.reference_id IN (SELECT id FROM {db}._sel_so)) OR "
           f"(t.reference_type='DELIVERY_ORDER' AND t.reference_id IN (SELECT d.id FROM {db}.delivery_order d JOIN {db}._sel_so s ON s.id=d.sales_order_id)) OR "
           f"(t.reference_type='INVOICE' AND t.reference_id IN (SELECT i.id FROM {db}.invoice i JOIN {db}._sel_so s ON s.id=i.sales_order_id)) OR "
           f"(t.reference_type='SALES_RETURN' AND t.reference_id IN (SELECT r.id FROM {db}.sales_return r JOIN {db}._sel_so s ON s.id=r.sales_order_id))")
    copy_rows(cur, db, db, "stock_transaction", f"WHERE t.id < {off['stock_transaction']} AND ({ref})", {
        "id": f"t.id + {off['stock_transaction']}",
        "reference_id": (f"CASE t.reference_type WHEN 'GOODS_RECEIPT' THEN t.reference_id + {off['goods_receipt']} "
                         f"WHEN 'SALES_ORDER' THEN t.reference_id + {off['sales_order']} "
                         f"WHEN 'DELIVERY_ORDER' THEN t.reference_id + {off['delivery_order']} "
                         f"WHEN 'INVOICE' THEN t.reference_id + {off['invoice']} "
                         f"WHEN 'SALES_RETURN' THEN t.reference_id + {off['sales_return']} END"),
        "created_at": T("created_at")})

    renumber(cur, db, "goods_receipt", "doc_number", "PN", "GOODS_RECEIPT", "doc_number LIKE 'TMP%%'")
    renumber(cur, db, "sales_order", "doc_number", "SO", "SALES_ORDER", "doc_number LIKE 'TMP%%'")
    renumber(cur, db, "delivery_order", "doc_number", "DO", "DELIVERY_ORDER", "doc_number LIKE 'TMP%%'")
    renumber(cur, db, "invoice", "invoice_number", "HD", "INVOICE", "invoice_number LIKE 'TMP%%'", "invoice_date, id")
    renumber(cur, db, "sales_return", "doc_number", "RT", "SALES_RETURN", "doc_number LIKE 'TMP%%'")

    neg = recompute_stock(cur, db)
    if neg:
        print(f"  {neg} cap SP x kho bi am sau khi chep -> lap phieu nhap bo sung")
        fix_negative_stock(cur, db, (date.fromisoformat(src_from) + timedelta(days=shift)).isoformat())
        recompute_stock(cur, db)
    for t in ("_sel_so", "_sel_gr"):
        cur.execute(f"DROP TABLE IF EXISTS {db}.{t}")
    con.commit()
    print("fill-gap xong")


# ================================================================ supplier2
def supplier2(db):
    con = connect()
    cur = con.cursor()
    if not scalar(cur, f"SELECT COUNT(*) FROM {db}.supplier WHERE code='NCC02'"):
        cur.execute(f"INSERT INTO {db}.supplier (code, name, contact_person, phone, address, active, created_at) "
                    f"VALUES ('NCC02', 'Công ty TNHH Thực phẩm Orion Vina - Nhà máy Bắc Ninh', 'Phòng Kinh doanh miền Bắc', "
                    f"'0222 3699 888', 'KCN Yên Phong, Bắc Ninh', 1, NOW())")
    sid = scalar(cur, f"SELECT id FROM {db}.supplier WHERE code='NCC02'")
    cur.execute(f"UPDATE {db}.goods_receipt gr JOIN {db}.warehouse w ON w.id = gr.warehouse_id "
                f"SET gr.supplier_id = %s WHERE w.branch_id = 2", (sid,))
    print(f"NCC02 -> {cur.rowcount} phieu nhap chi nhanh Ha Noi")
    con.commit()


# ================================================================ ai-tune
def reduce_receipts(cur, db, product_id, warehouse_id, qty):
    """Bot luong NHAP gan day cua 1 SP tai 1 kho (de ton xuong thap that - nguy co het hang), sua dong
    bo ca chi tiet phieu nhap lan so kho, khong 'dieu chinh tay' ton kho."""
    cur.execute(f"SELECT d.id, d.goods_receipt_id, d.quantity, d.unit_price FROM {db}.goods_receipt_detail d "
                f"JOIN {db}.goods_receipt g ON g.id = d.goods_receipt_id "
                f"WHERE d.product_id=%s AND g.warehouse_id=%s AND g.status='CLOSED' ORDER BY g.doc_date DESC, d.id DESC",
                (product_id, warehouse_id))
    remaining = qty
    for did, gid, q, price in cur.fetchall():
        if remaining <= 0:
            break
        q = float(q)
        cut = min(q, remaining)
        if cut >= q - 0.001:
            cur.execute(f"DELETE FROM {db}.goods_receipt_detail WHERE id=%s", (did,))
            cur.execute(f"DELETE FROM {db}.stock_transaction WHERE reference_type='GOODS_RECEIPT' AND reference_id=%s "
                        f"AND product_id=%s AND warehouse_id=%s", (gid, product_id, warehouse_id))
            if not scalar(cur, f"SELECT COUNT(*) FROM {db}.goods_receipt_detail WHERE goods_receipt_id=%s", (gid,)):
                cur.execute(f"DELETE FROM {db}.goods_receipt WHERE id=%s", (gid,))
        else:
            newq = round(q - cut)
            cur.execute(f"UPDATE {db}.goods_receipt_detail SET quantity=%s, amount=ROUND(%s*unit_price,2) WHERE id=%s",
                        (newq, newq, did))
            cur.execute(f"UPDATE {db}.stock_transaction SET quantity=%s WHERE reference_type='GOODS_RECEIPT' "
                        f"AND reference_id=%s AND product_id=%s AND warehouse_id=%s", (newq, gid, product_id, warehouse_id))
        remaining -= cut


def ai_tune(db):
    """Du lieu cho widget AI trang chu (chi nhanh CN-HCM, kho chinh):
    - Canh bao ton kho: 2 SP nguy co CAO (ton < nhu cau du bao 14 ngay), 2 SP CAN THEO DOI.
    - Phat hien bat thuong: 1 phieu nhap lon bat thuong 2 ngay truoc."""
    con = connect()
    cur = con.cursor()
    wh = scalar(cur, f"SELECT w.id FROM {db}.warehouse w JOIN {db}.branch b ON b.id=w.branch_id "
                     f"WHERE b.code='CN-HCM' AND w.warehouse_type='MAIN' ORDER BY w.id LIMIT 1")
    since = (TODAY - timedelta(days=29)).isoformat()
    # Nhu cau ~ cach Forecasting tinh (tong so luong dong don CONFIRMED theo ngay, toan cong ty)
    cur.execute(f"SELECT d.product_id, SUM(d.quantity)/28 FROM {db}.sales_order_detail d "
                f"JOIN {db}.sales_order so ON so.id=d.sales_order_id WHERE so.status='CONFIRMED' "
                f"AND so.doc_date >= %s GROUP BY d.product_id ORDER BY 2 DESC", (since,))
    demand = [(p, float(q)) for p, q in cur.fetchall() if q]
    cur.execute(f"SELECT product_id, quantity FROM {db}.stock WHERE warehouse_id=%s", (wh,))
    stock = {p: float(q) for p, q in cur.fetchall()}
    plan = [(0, 0.45), (3, 0.6), (1, 1.2), (5, 1.3)]  # (hang theo nhu cau, ty le ton/nhu cau 14 ngay)
    for rank, ratio in plan:
        if rank >= len(demand):
            continue
        p, daily = demand[rank]
        target = ratio * 14 * daily
        cur_stock = stock.get(p, 0)
        if cur_stock > target:
            reduce_receipts(cur, db, p, wh, cur_stock - target)
            print(f"  SP#{p}: ton {cur_stock:.0f} -> ~{target:.0f} (nhu cau 14 ngay {14 * daily:.0f}, ty le {ratio})")

    # Phieu nhap bat thuong: SP nhu cau thap nhat trong top 8, so luong ~4 lan lan nhap lon nhat tung co
    if len(demand) >= 8:
        p = demand[7][0]
        maxq = float(scalar(cur, f"SELECT COALESCE(MAX(d.quantity), 100) FROM {db}.goods_receipt_detail d "
                                 f"JOIN {db}.goods_receipt g ON g.id=d.goods_receipt_id WHERE d.product_id=%s", (p,)))
        price = float(scalar(cur, f"SELECT AVG(unit_price) FROM {db}.goods_receipt_detail WHERE product_id=%s", (p,)) or 0)
        qty = round(maxq * 4)
        day = (TODAY - timedelta(days=2)).isoformat()
        supplier = scalar(cur, f"SELECT MIN(id) FROM {db}.supplier")
        user = scalar(cur, f"SELECT created_by FROM {db}.goods_receipt WHERE warehouse_id=%s ORDER BY id DESC LIMIT 1", (wh,))
        cur.execute(f"INSERT INTO {db}.goods_receipt (doc_number, doc_date, posting_date, supplier_id, warehouse_id, status, "
                    f"remarks, created_by, created_at) VALUES ('TMPANOM', %s, %s, %s, %s, 'CLOSED', "
                    f"'Nhập gom hàng chuẩn bị chương trình khuyến mãi cuối năm', %s, %s)",
                    (day, day, supplier, wh, user, f"{day} 09:30:00"))
        gid = cur.lastrowid
        cur.execute(f"INSERT INTO {db}.goods_receipt_detail (goods_receipt_id, product_id, quantity, unit_price, amount) "
                    f"VALUES (%s,%s,%s,%s,%s)", (gid, p, qty, round(price, 2), round(qty * price, 2)))
        cur.execute(f"INSERT INTO {db}.stock_transaction (product_id, warehouse_id, type, quantity, reference_type, "
                    f"reference_id, created_at) VALUES (%s,%s,'IN',%s,'GOODS_RECEIPT',%s,%s)",
                    (p, wh, qty, gid, f"{day} 09:30:00"))
        renumber(cur, db, "goods_receipt", "doc_number", "PN", "GOODS_RECEIPT", "doc_number LIKE 'TMP%%'")
        print(f"  Phieu nhap bat thuong ngay {day}: SP#{p} x {qty}")

    recompute_stock(cur, db)
    con.commit()
    print("ai-tune xong")


# ================================================================ purchasing
PR_REASONS = ["Bổ sung tồn kho định kỳ theo kế hoạch bán hàng tuần", "Tồn kho xuống dưới mức an toàn",
              "Chuẩn bị hàng cho chương trình khuyến mãi", "Bổ sung hàng cho kho xe tải giao tuyến"]
RETURN_REASONS = ["Hàng móp méo, rách bao bì khi vận chuyển", "Giao thiếu/sai quy cách so với đơn đặt",
                  "Hàng cận hạn sử dụng", "Lỗi in ấn hạn sử dụng trên bao bì"]


def purchasing(db, seed=5):
    """Luong mua hang day du: moi Phieu nhap (da CLOSED) deu di tu 1 Yeu cau mua hang da duyet (dung
    PurchaseRequestService.convertToGoodsReceipt: don gia phieu nhap = gia sau chiet khau), + vai Yeu
    cau dang mo/cho duyet, + Tra hang NCC (ghi so OUT PURCHASE_RETURN giong PurchaseReturnService)."""
    rnd = random.Random(seed)
    con = connect()
    cur = con.cursor()
    reasons = "ELT(1 + MOD(gr.id*13, 4), " + ", ".join(f"'{r}'" for r in PR_REASONS) + ")"
    cur.execute(f"INSERT INTO {db}.purchase_request (doc_number, doc_date, request_date, posting_date, supplier_id, "
                f"warehouse_id, reason, status, subtotal_amount, tax_amount, total_amount, created_by, created_at, "
                f"updated_at, goods_receipt_id) "
                f"SELECT CONCAT('TMPPR', gr.id), DATE_SUB(gr.doc_date, INTERVAL 1 + MOD(gr.id*7, 4) DAY), gr.doc_date, "
                f"gr.doc_date, gr.supplier_id, gr.warehouse_id, {reasons}, 'CLOSED', 0, 0, 0, gr.created_by, "
                f"DATE_SUB(gr.created_at, INTERVAL 1 + MOD(gr.id*7, 4) DAY), gr.created_at, gr.id "
                f"FROM {db}.goods_receipt gr LEFT JOIN {db}.purchase_request pr ON pr.goods_receipt_id = gr.id "
                f"WHERE gr.status='CLOSED' AND pr.id IS NULL")
    print(f"  {cur.rowcount} yeu cau mua hang (da chuyen phieu nhap)")
    disc = "(CASE MOD(pr.goods_receipt_id*3, 5) WHEN 2 THEN 2.00 WHEN 3 THEN 3.00 ELSE 0.00 END)"
    cur.execute(f"INSERT INTO {db}.purchase_request_item (purchase_request_id, product_id, quantity, unit_price, "
                f"discount_percent, discount_amount, line_subtotal, tax_rate, tax_amount, line_total) "
                f"SELECT pr.id, d.product_id, d.quantity, ROUND(d.unit_price / (1 - {disc}/100), 2), {disc}, "
                f"GREATEST(0, ROUND(d.quantity * ROUND(d.unit_price / (1 - {disc}/100), 2), 2) - d.amount), d.amount, "
                f"8.00, ROUND(d.amount * 0.08, 2), d.amount + ROUND(d.amount * 0.08, 2) "
                f"FROM {db}.goods_receipt_detail d JOIN {db}.purchase_request pr ON pr.goods_receipt_id = d.goods_receipt_id "
                f"LEFT JOIN {db}.purchase_request_item x ON x.purchase_request_id = pr.id WHERE x.id IS NULL")
    # Yeu cau dang xu ly (chua thanh phieu nhap) - uu tien SP ton thap o CN-HCM
    wh = scalar(cur, f"SELECT w.id FROM {db}.warehouse w JOIN {db}.branch b ON b.id=w.branch_id "
                     f"WHERE b.code='CN-HCM' AND w.warehouse_type='MAIN' ORDER BY w.id LIMIT 1")
    cur.execute(f"SELECT product_id FROM {db}.stock WHERE warehouse_id=%s ORDER BY quantity LIMIT 6", (wh,))
    low = [r[0] for r in cur.fetchall()]
    supplier = scalar(cur, f"SELECT MIN(id) FROM {db}.supplier")
    user = scalar(cur, f"SELECT created_by FROM {db}.goods_receipt WHERE warehouse_id=%s ORDER BY id DESC LIMIT 1", (wh,))
    if not scalar(cur, f"SELECT COUNT(*) FROM {db}.purchase_request WHERE status IN ('OPEN','PENDING_APPROVAL')"):
        for i, status in enumerate(["PENDING_APPROVAL", "PENDING_APPROVAL", "OPEN", "OPEN", "OPEN"]):
            day = (TODAY - timedelta(days=[3, 2, 1, 1, 0][i])).isoformat()
            items = low[i:i + 2] if i < 2 else rnd.sample(low, 2)
            cur.execute(f"INSERT INTO {db}.purchase_request (doc_number, doc_date, request_date, supplier_id, warehouse_id, "
                        f"reason, status, subtotal_amount, tax_amount, total_amount, created_by, created_at) "
                        f"VALUES (CONCAT('TMPPRX', %s), %s, %s, %s, %s, %s, %s, 0, 0, 0, %s, %s)",
                        (i, day, (TODAY + timedelta(days=3)).isoformat(), supplier, wh,
                         PR_REASONS[1] if i < 2 else PR_REASONS[0], status, user, f"{day} 10:00:00"))
            pr_id = cur.lastrowid
            for p in items:
                cur.execute(f"SELECT AVG(quantity), AVG(unit_price) FROM {db}.goods_receipt_detail WHERE product_id=%s", (p,))
                avgq, avgp = cur.fetchone()
                qty = round(float(avgq or 100) * rnd.uniform(1.0, 1.6))
                price = round(float(avgp or 0), 2)
                sub = round(qty * price, 2)
                cur.execute(f"INSERT INTO {db}.purchase_request_item (purchase_request_id, product_id, quantity, unit_price, "
                            f"discount_percent, discount_amount, line_subtotal, tax_rate, tax_amount, line_total) "
                            f"VALUES (%s,%s,%s,%s,0,0,%s,8.00,%s,%s)", (pr_id, p, qty, price, sub, round(sub * 0.08, 2),
                                                                        round(sub * 1.08, 2)))
    cur.execute(f"UPDATE {db}.purchase_request pr JOIN (SELECT purchase_request_id id, SUM(line_subtotal) s, SUM(tax_amount) t, "
                f"SUM(line_total) tt FROM {db}.purchase_request_item GROUP BY purchase_request_id) x ON x.id = pr.id "
                f"SET pr.subtotal_amount = x.s, pr.tax_amount = x.t, pr.total_amount = x.tt")
    renumber(cur, db, "purchase_request", "doc_number", "YCM", "PURCHASE_REQUEST", "doc_number LIKE 'TMP%%'")
    cur.execute(f"UPDATE {db}.goods_receipt gr JOIN {db}.purchase_request pr ON pr.goods_receipt_id = gr.id "
                f"SET gr.remarks = CONCAT('Tu Yeu cau mua hang ', pr.doc_number)")

    # Tra hang NCC ~3% phieu nhap: tra 2-6% so luong 1 dong
    if not scalar(cur, f"SELECT COUNT(*) FROM {db}.purchase_return"):
        rr = "ELT(1 + MOD(gr.id, 4), " + ", ".join(f"'{r}'" for r in RETURN_REASONS) + ")"
        cur.execute(f"INSERT INTO {db}.purchase_return (doc_number, doc_date, posting_date, supplier_id, warehouse_id, "
                    f"goods_receipt_id, reason, status, created_by, created_at) "
                    f"SELECT CONCAT('TMPPRT', gr.id), LEAST(DATE_ADD(gr.doc_date, INTERVAL 3 + MOD(gr.id, 4) DAY), '{CAP}'), "
                    f"LEAST(DATE_ADD(gr.doc_date, INTERVAL 3 + MOD(gr.id, 4) DAY), '{CAP}'), gr.supplier_id, gr.warehouse_id, "
                    f"gr.id, {rr}, 'CLOSED', gr.created_by, "
                    f"LEAST(DATE_ADD(gr.created_at, INTERVAL 3 + MOD(gr.id, 4) DAY), '{CAP} 16:00:00') "
                    f"FROM {db}.goods_receipt gr WHERE gr.status='CLOSED' AND MOD(gr.id * 17, 29) = 0")
        cur.execute(f"INSERT INTO {db}.purchase_return_item (purchase_return_id, product_id, quantity, note) "
                    f"SELECT r.id, d.product_id, GREATEST(1, ROUND(d.quantity * (0.02 + MOD(d.id, 5) * 0.01))), r.reason "
                    f"FROM {db}.purchase_return r JOIN {db}.goods_receipt_detail d ON d.id = "
                    f"(SELECT MIN(d2.id) FROM {db}.goods_receipt_detail d2 WHERE d2.goods_receipt_id = r.goods_receipt_id)")
        cur.execute(f"INSERT INTO {db}.stock_transaction (product_id, warehouse_id, type, quantity, reference_type, "
                    f"reference_id, created_at) SELECT i.product_id, r.warehouse_id, 'OUT', i.quantity, 'PURCHASE_RETURN', "
                    f"r.id, r.created_at FROM {db}.purchase_return_item i JOIN {db}.purchase_return r ON r.id = i.purchase_return_id")
        renumber(cur, db, "purchase_return", "doc_number", "PRT", "PURCHASE_RETURN", "doc_number LIKE 'TMP%%'")
        print(f"  {scalar(cur, f'SELECT COUNT(*) FROM {db}.purchase_return')} phieu tra hang NCC")

    neg = recompute_stock(cur, db)
    if neg:
        fix_negative_stock(cur, db, CAP)
        recompute_stock(cur, db)
    con.commit()
    print("purchasing xong")


# ================================================================ clone
def clone(src, dst, keep, seed):
    con = connect()
    cur = con.cursor()
    if scalar(cur, f"SELECT COUNT(*) FROM {dst}.sales_order") or scalar(cur, f"SELECT COUNT(*) FROM {dst}.product"):
        raise SystemExit(f"{dst} da co du lieu - dung lai, khong ghi de.")

    # Bang tam (DDL) tao TRUOC - MySQL tu commit khi gap CREATE/DROP TABLE, de giua chung se lam
    # du lieu da chen bi commit dở dang neu buoc sau loi.
    cur.execute(f"DROP TABLE IF EXISTS {dst}._pmap")
    cur.execute(f"CREATE TABLE {dst}._pmap (product_id BIGINT PRIMARY KEY, f INT, price DECIMAL(18,2), cost DECIMAL(18,2))")
    n_so = select_orders(cur, src, dst, "1=1", None, keep, seed)
    cur.executemany(f"INSERT INTO {dst}._pmap VALUES (%s,%s,%s,%s)", [(p[0], p[4], p[5], p[6]) for p in ACE_PRODUCTS])
    con.commit()

    # --- Danh muc
    cat_ids = {}
    for code, name, parent in ACE_CATEGORIES:
        cur.execute(f"INSERT INTO {dst}.product_category (code, name, parent_id, created_at) VALUES (%s,%s,%s,NOW())",
                    (code, name, cat_ids.get(parent)))
        cat_ids[code] = cur.lastrowid
    groups = {}
    for f in sorted({p[4] for p in ACE_PRODUCTS}):
        cur.execute(f"INSERT INTO {dst}.uom_group (code, name, base_uom_id, created_at) VALUES (%s,%s,%s,NOW())",
                    (f"QC-ACE-{f}", f"Mì/phở gói: thùng {f} gói", UOM_GOI))
        groups[f] = cur.lastrowid
        cur.execute(f"INSERT INTO {dst}.uom_conversion (uom_group_id, uom_id, factor) VALUES (%s,%s,1),(%s,%s,%s)",
                    (groups[f], UOM_GOI, groups[f], UOM_THUNG, f))
    for pid, code, name, cat, f, price, cost in ACE_PRODUCTS:
        cur.execute(f"INSERT INTO {dst}.product (id, code, name, category_id, active, created_at, uom_group_id, purchase_uom_id, "
                    f"purchase_tax_group_id, sale_uom_id, sale_tax_group_id, inventory_uom_id, inventory_tax_group_id) "
                    f"VALUES (%s,%s,%s,%s,1,NOW(),%s,%s,%s,%s,%s,%s,%s)",
                    (pid, code, name, cat_ids[cat], groups[f], UOM_THUNG, VAT8_ID, UOM_THUNG, VAT8_ID, UOM_GOI, VAT8_ID))
    for sid, code, name, addr in ACE_SUPPLIERS:
        cur.execute(f"INSERT INTO {dst}.supplier (id, code, name, contact_person, address, active, created_at) "
                    f"VALUES (%s,%s,%s,'Phòng Kinh doanh kênh phân phối',%s,1,NOW())", (sid, code, name, addr))
    copy_rows(cur, src, dst, "price_list", "", {})
    for pid, code, name, cat, f, price, cost in ACE_PRODUCTS:
        for pl, unit in ((1, price), (2, price), (3, cost)):
            for uom, mult in ((UOM_GOI, 1), (UOM_THUNG, f)):
                cur.execute(f"INSERT INTO {dst}.price_list_item (price_list_id, product_id, uom_id, price, created_at, start_date) "
                            f"VALUES (%s,%s,%s,%s,NOW(),'2025-01-01')", (pl, pid, uom, unit * mult))
    copy_rows(cur, src, dst, "item_branch", "", {})

    print(f"Chep {n_so} don hang tu {src}")

    # Doi DVT/so luong/don gia theo quy cach Acecook. So luong quy doi (goi) = so luong goc x so goi/thung
    # cua SP: NPP mi goi ban si theo THUNG, dong Orion "2" thanh "2 thung" (60 goi) chu khong phai 2 goi
    # le. Nhan DONG NHAT cho ca phieu nhap, so kho, kiem ke -> ton kho van = tong so kho.
    B = "(IF(t.base_quantity IS NULL OR t.base_quantity = 0, t.quantity, t.base_quantity) * m.f)"
    is_thung = f"(MOD({B}, m.f) = 0 AND {B} > 0)"
    uom = f"IF({is_thung}, {UOM_THUNG}, {UOM_GOI})"
    qty = f"IF({is_thung}, {B} / m.f, {B})"
    price = lambda sample: f"IF({sample}, 0, IF({is_thung}, m.price * m.f, m.price))"
    pm = f"JOIN {dst}._pmap m ON m.product_id = t.product_id"

    copy_rows(cur, src, dst, "goods_receipt", "WHERE t.status = 'CLOSED'",
              {"doc_number": "CONCAT('TMPGR', t.id)", "supplier_id": "1", "remarks": "NULL"})
    copy_rows(cur, src, dst, "goods_receipt_detail", f"{pm} JOIN {src}.goods_receipt g ON g.id = t.goods_receipt_id AND g.status='CLOSED'", {
        "quantity": "t.quantity * m.f",
        "unit_price": "ROUND(m.cost * (0.97 + MOD(t.id, 7) * 0.01), 2)",
        "amount": "ROUND(t.quantity * m.f * ROUND(m.cost * (0.97 + MOD(t.id, 7) * 0.01), 2), 2)"})
    copy_rows(cur, src, dst, "sales_order", f"JOIN {dst}._sel_so s ON s.id = t.id", {
        "doc_number": "CONCAT('TMPSO', t.id)", "customer_id": "s.new_cust", "sales_request_id": "NULL"})
    copy_rows(cur, src, dst, "sales_order_detail",
              f"{pm} JOIN {dst}._sel_so s ON s.id = t.sales_order_id JOIN {src}.sales_order so ON so.id = t.sales_order_id", {
                  "uom_id": uom, "quantity": qty, "base_quantity": B, "unit_price": price("so.order_type='SAMPLE'"),
                  "amount": f"ROUND({qty} * {price('so.order_type=' + chr(39) + 'SAMPLE' + chr(39))}, 2)"})
    copy_rows(cur, src, dst, "delivery_order", f"JOIN {dst}._sel_so s ON s.id = t.sales_order_id",
              {"doc_number": "CONCAT('TMPDO', t.id)"})
    copy_rows(cur, src, dst, "delivery_order_item",
              f"{pm} JOIN {src}.delivery_order d ON d.id = t.delivery_order_id JOIN {dst}._sel_so s ON s.id = d.sales_order_id",
              {"uom_id": uom, "quantity": qty, "base_quantity": B})
    copy_rows(cur, src, dst, "invoice", f"JOIN {dst}._sel_so s ON s.id = t.sales_order_id",
              {"invoice_number": "CONCAT('TMPHD', t.id)"})
    sample = "so.order_type='SAMPLE'"
    line = f"ROUND({qty} * {price(sample)}, 2)"
    copy_rows(cur, src, dst, "invoice_item",
              f"{pm} JOIN {src}.invoice i ON i.id = t.invoice_id JOIN {dst}._sel_so s ON s.id = i.sales_order_id "
              f"JOIN {src}.sales_order so ON so.id = i.sales_order_id", {
                  "uom_id": uom, "quantity": qty, "base_quantity": B, "unit_price": price(sample), "tax_rate": "8.00",
                  "line_tax_amount": f"ROUND({line} * 0.08, 2)", "line_total": f"{line} + ROUND({line} * 0.08, 2)"})
    copy_rows(cur, src, dst, "sales_return", f"JOIN {dst}._sel_so s ON s.id = t.sales_order_id",
              {"doc_number": "CONCAT('TMPRT', t.id)", "customer_id": "s.new_cust"})
    copy_rows(cur, src, dst, "sales_return_item",
              f"{pm} JOIN {src}.sales_return r ON r.id = t.sales_return_id JOIN {dst}._sel_so s ON s.id = r.sales_order_id",
              {"uom_id": uom, "quantity": qty, "base_quantity": B})
    cur.execute(f"UPDATE {dst}.sales_order so JOIN (SELECT sales_order_id id, SUM(amount) a FROM {dst}.sales_order_detail "
                f"GROUP BY sales_order_id) x ON x.id = so.id SET so.total_amount = x.a")
    cur.execute(f"UPDATE {dst}.invoice i JOIN (SELECT invoice_id id, SUM(line_total - line_tax_amount) s, SUM(line_tax_amount) t "
                f"FROM {dst}.invoice_item GROUP BY invoice_id) x ON x.id = i.id "
                f"SET i.subtotal_amount = x.s, i.tax_amount = x.t, i.total_amount = x.s + x.t")

    ref = (f"(t.reference_type='GOODS_RECEIPT' AND t.reference_id IN (SELECT id FROM {dst}.goods_receipt)) OR "
           f"(t.reference_type='SALES_ORDER' AND t.reference_id IN (SELECT id FROM {dst}.sales_order)) OR "
           f"(t.reference_type='DELIVERY_ORDER' AND t.reference_id IN (SELECT id FROM {dst}.delivery_order)) OR "
           f"(t.reference_type='INVOICE' AND t.reference_id IN (SELECT id FROM {dst}.invoice)) OR "
           f"(t.reference_type='SALES_RETURN' AND t.reference_id IN (SELECT id FROM {dst}.sales_return)) OR "
           f"t.reference_type IN ('STOCK_TAKE', 'SEED_ADJUSTMENT')")
    copy_rows(cur, src, dst, "stock_transaction", f"{pm} WHERE {ref}", {"quantity": "t.quantity * m.f"})
    copy_rows(cur, src, dst, "stock_take", "", {})
    copy_rows(cur, src, dst, "stock_take_detail", pm, {
        "system_quantity": "t.system_quantity * m.f", "actual_quantity": "t.actual_quantity * m.f",
        "difference": "t.difference * m.f"})
    copy_rows(cur, src, dst, "stock_alert", pm, {"min_quantity": "t.min_quantity * m.f"})

    for doc_type in ("SALES_ORDER", "DELIVERY_ORDER", "INVOICE", "GOODS_RECEIPT", "SALES_RETURN",
                     "PURCHASE_REQUEST", "PURCHASE_RETURN"):
        cur.execute(f"UPDATE {dst}.numbering_config SET current_sequence = 0 WHERE doc_type=%s", (doc_type,))
    renumber(cur, dst, "goods_receipt", "doc_number", "PN", "GOODS_RECEIPT")
    renumber(cur, dst, "sales_order", "doc_number", "SO", "SALES_ORDER")
    renumber(cur, dst, "delivery_order", "doc_number", "DO", "DELIVERY_ORDER")
    renumber(cur, dst, "invoice", "invoice_number", "HD", "INVOICE", order="invoice_date, id")
    renumber(cur, dst, "sales_return", "doc_number", "RT", "SALES_RETURN")
    cur.execute(f"UPDATE {dst}.goods_receipt gr JOIN {dst}.warehouse w ON w.id = gr.warehouse_id "
                f"SET gr.supplier_id = IF(w.branch_id = 2, 2, 1)")

    neg = recompute_stock(cur, dst)
    if neg:
        fix_negative_stock(cur, dst, scalar(cur, f"SELECT MIN(doc_date) FROM {dst}.goods_receipt").isoformat())
        recompute_stock(cur, dst)
    con.commit()
    for t in ("_sel_so", "_pmap"):
        cur.execute(f"DROP TABLE IF EXISTS {dst}.{t}")
    print("clone xong")


RESET_TABLES = ["purchase_return_item", "purchase_return", "purchase_request_item", "purchase_request",
                "sales_return_item", "sales_return", "invoice_item", "invoice", "delivery_order_item", "delivery_order",
                "sales_order_detail", "sales_order", "goods_receipt_detail", "goods_receipt", "stock_transaction", "stock",
                "stock_take_detail", "stock_take", "stock_alert", "price_list_item", "price_list", "item_branch",
                "product", "product_category", "supplier"]


def reset(db):
    """Xoa du lieu da sinh (danh muc + chung tu) cua 1 tenant de chay lai clone - KHONG cho phep voi
    WEB_ORN (du lieu Orion goc)."""
    if db.upper() == "WEB_ORN":
        raise SystemExit("Khong reset WEB_ORN (du lieu goc).")
    con = connect()
    cur = con.cursor()
    cur.execute("SET FOREIGN_KEY_CHECKS=0")
    for t in RESET_TABLES:
        cur.execute(f"DELETE FROM {db}.`{t}`")
    cur.execute(f"DELETE FROM {db}.uom_conversion WHERE uom_group_id IN "
                f"(SELECT id FROM {db}.uom_group WHERE code LIKE 'QC-ACE-%%')")
    cur.execute(f"DELETE FROM {db}.uom_group WHERE code LIKE 'QC-ACE-%%'")
    cur.execute("SET FOREIGN_KEY_CHECKS=1")
    con.commit()
    print(f"reset {db} xong")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["fill-gap", "supplier2", "ai-tune", "purchasing", "clone", "reset"])
    ap.add_argument("--db", default="WEB_ORN")
    ap.add_argument("--source", default="WEB_ORN")
    ap.add_argument("--target", default="WEB_ACE")
    ap.add_argument("--catalog", default="ACE")
    ap.add_argument("--keep", type=float, default=None)
    ap.add_argument("--seed", type=int, default=11)
    a = ap.parse_args()
    if a.cmd == "fill-gap":
        last = scalar(connect().cursor(), f"SELECT MAX(doc_date) FROM {a.db}.goods_receipt")
        start = last + timedelta(days=1)                       # ngay dau tien bi trong
        shift = 92
        fill_gap(a.db, (start - timedelta(days=shift)).isoformat(),
                 (date.fromisoformat(CAP) - timedelta(days=shift + 2)).isoformat(), shift, a.keep or 0.9, a.seed)
    elif a.cmd == "supplier2":
        supplier2(a.db)
    elif a.cmd == "ai-tune":
        ai_tune(a.db)
    elif a.cmd == "purchasing":
        purchasing(a.db)
    elif a.cmd == "clone":
        clone(a.source, a.target, a.keep or 0.88, a.seed)
    elif a.cmd == "reset":
        reset(a.db)


if __name__ == "__main__":
    main()
