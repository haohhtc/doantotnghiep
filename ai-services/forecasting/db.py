# Ket noi toi Data Warehouse - service doc du lieu TU DW, khong doc OLTP (dung chuan kien truc da
# thong nhat, xem docs/02-architecture/system-architecture.md).
#
# Multi-tenant: moi Cong ty 1 Data Warehouse rieng (DWH_ORN / DWH_ACE / DWH_BEL). Frontend gui
# header X-Tenant theo Cong ty dang dang nhap -> middleware (install_tenant_middleware) dat vao
# contextvar -> get_dw_engine() tra dung engine cua tenant do. Code cac endpoint KHONG can sua.
import contextvars
from pathlib import Path
import os

from dotenv import load_dotenv
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(ROOT_DIR / ".env")

TENANTS = ("ORN", "ACE", "BEL")
DEFAULT_TENANT = "ORN"
current_tenant = contextvars.ContextVar("current_tenant", default=DEFAULT_TENANT)

_engines = {}


def get_dw_engine():
    tenant = current_tenant.get()
    if tenant not in _engines:
        url = (
            f"mysql+pymysql://{os.getenv('DW_DB_USER', 'erp_user')}:"
            f"{os.getenv('DW_DB_PASSWORD', 'erp_password')}@"
            f"{os.getenv('DW_DB_HOST', 'localhost')}:"
            f"{os.getenv('DW_DB_PORT', '3307')}/"
            f"DWH_{tenant}?charset=utf8mb4"
        )
        _engines[tenant] = create_engine(url, pool_pre_ping=True)
    return _engines[tenant]


def install_tenant_middleware(app):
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


# Phan quyen du lieu theo chi nhanh/NPP (xem ai-services/common/auth_scope.py): adminNPP chi xem
# duoc ket qua AI cua chinh NPP minh, adminHO xem moi chi nhanh.
import sys as _sys

_sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import auth_scope as _auth_scope  # noqa: E402


def resolve_branch(request, requested=None):
    return _auth_scope.resolve_branch(request, current_tenant.get(), requested)


def token_payload(request):
    return _auth_scope.token_payload(request, current_tenant.get())
