from pathlib import Path
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(ROOT_DIR / ".env")

# Moi Cong ty (tenant) co database rieng: OLTP = WEB_<ma>, Data Warehouse = DWH_<ma> - khop
# app.tenants trong backend/src/main/resources/application.yml. ETL chay rieng cho tung tenant,
# KHONG BAO GIO doc OLTP cua tenant nay roi ghi vao DWH cua tenant khac.
TENANTS = ["ORN", "ACE", "BEL"]
DEFAULT_TENANT = "ORN"


def _mysql_url(host, port, name, user, password):
    return f"mysql+pymysql://{user}:{password}@{host}:{port}/{name}?charset=utf8mb4"


def _check(tenant):
    tenant = (tenant or DEFAULT_TENANT).upper()
    if tenant not in TENANTS:
        raise ValueError(f"Ma tenant khong hop le: {tenant} (chi chap nhan {TENANTS})")
    return tenant


def get_oltp_engine(tenant=DEFAULT_TENANT):
    url = _mysql_url(
        os.getenv("OLTP_DB_HOST", "localhost"),
        os.getenv("OLTP_DB_PORT", "3306"),
        f"WEB_{_check(tenant)}",
        os.getenv("OLTP_DB_USER", "erp_user"),
        os.getenv("OLTP_DB_PASSWORD", "erp_password"),
    )
    return create_engine(url)


def get_dw_engine(tenant=DEFAULT_TENANT):
    url = _mysql_url(
        os.getenv("DW_DB_HOST", "localhost"),
        os.getenv("DW_DB_PORT", "3307"),
        f"DWH_{_check(tenant)}",
        os.getenv("DW_DB_USER", "erp_user"),
        os.getenv("DW_DB_PASSWORD", "erp_password"),
    )
    return create_engine(url)
