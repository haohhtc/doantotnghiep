import pandas as pd


def extract_products(engine):
    """product.unit/price/uom_id/tax_group_id cu da bi xoa tu V19 - gio dung
    sale_uom_id/sale_tax_group_id (gia/UOM ban) lam thong tin hien thi cho dim_product."""
    sql = """
        SELECT p.id AS product_id, p.code AS product_code, p.name AS product_name,
               c.name AS category_name,
               su.code AS uom_code, su.name AS unit,
               stg.rate_percent AS tax_rate
        FROM product p
        JOIN product_category c ON c.id = p.category_id
        LEFT JOIN uom su ON su.id = p.sale_uom_id
        LEFT JOIN tax_group stg ON stg.id = p.sale_tax_group_id
    """
    return pd.read_sql(sql, engine)


def extract_suppliers(engine):
    sql = "SELECT id AS supplier_id, code AS supplier_code, name AS supplier_name FROM supplier"
    return pd.read_sql(sql, engine)


def extract_warehouses(engine):
    sql = """
        SELECT w.id AS warehouse_id, w.code AS warehouse_code, w.name AS warehouse_name, w.warehouse_type,
               b.code AS branch_code, b.name AS branch_name
        FROM warehouse w
        LEFT JOIN branch b ON b.id = w.branch_id
    """
    return pd.read_sql(sql, engine)


def extract_customers(engine):
    sql = """
        SELECT c.id AS customer_id, c.code AS customer_code, c.name AS customer_name,
               ch.code AS channel_code, ch.name AS channel_name,
               r.name AS region_name, p.name AS province_name, w.name AS ward_name
        FROM customer c
        LEFT JOIN customer_channel ch ON ch.id = c.channel_id
        LEFT JOIN ward w ON w.id = c.ward_id
        LEFT JOIN district d ON d.id = w.district_id
        LEFT JOIN province p ON p.id = d.province_id
        LEFT JOIN region r ON r.id = p.region_id
    """
    return pd.read_sql(sql, engine)


def extract_goods_receipts(engine):
    sql = """
        SELECT gr.id AS goods_receipt_id, gr.doc_date, gr.supplier_id, gr.warehouse_id,
               d.product_id, d.quantity, d.unit_price, d.amount
        FROM goods_receipt gr
        JOIN goods_receipt_detail d ON d.goods_receipt_id = gr.id
        WHERE gr.status = 'CLOSED'
    """
    return pd.read_sql(sql, engine)


def extract_sales_orders(engine):
    sql = """
        SELECT so.id AS sales_order_id, so.doc_date, so.customer_id, so.warehouse_id,
               d.product_id, d.quantity, d.unit_price, d.amount
        FROM sales_order so
        JOIN sales_order_detail d ON d.sales_order_id = so.id
        WHERE so.status = 'CONFIRMED'
    """
    return pd.read_sql(sql, engine)


def extract_stock_transactions(engine):
    sql = """
        SELECT id AS transaction_id, product_id, warehouse_id, type AS movement_type,
               quantity, reference_type, reference_id, created_at
        FROM stock_transaction
    """
    return pd.read_sql(sql, engine)


def extract_stock_snapshot(engine):
    sql = "SELECT product_id, warehouse_id, quantity AS quantity_on_hand FROM stock"
    return pd.read_sql(sql, engine)


if __name__ == "__main__":
    import sys
    from pathlib import Path

    sys.path.append(str(Path(__file__).resolve().parent.parent))
    from config.db_config import get_oltp_engine

    engine = get_oltp_engine()
    products = extract_products(engine)
    print(products.head())
    print(f"\n{len(products)} san pham")
